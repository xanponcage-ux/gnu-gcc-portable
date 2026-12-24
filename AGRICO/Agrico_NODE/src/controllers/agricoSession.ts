import { createHash, randomBytes } from "crypto";
import { Request, Response } from "express";
import oracledb from "oracledb";
import env from "../env";
import tokens, { sessionSeconds } from "./token";

const minute = 60_000;
const idle = 60 * minute;
const shift = sessionSeconds * 1000;
export const sessionReference = (id: string) => digest(id).slice(0, 12);
const cookie = "agrico_refresh";
type Session = {
  id: string;
  user: string;
  web: boolean;
  pool: oracledb.Pool;
  expires: number;
  lastActivity: number;
  refresh: string;
};

// Session ownership follows the existing, process-local Oracle pool alias.
const sessions = new Map<string, Session>();
const grants = new Map<string, Session>();
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const webClient = (req: Request) => req.get("X-Agrico-Client") === "web";
export const sessionId = () => randomBytes(18).toString("hex");

export async function closePool(pool?: oracledb.Pool) {
  if (!pool) return;
  try {
    await pool.close(10);
  } catch (error: any) {
    console.error("Agrico pool close", error?.errorNum || error?.code || "failed");
  }
}

function audit(session: Session, event: string) {
  console.info("Agrico session", {
    event, time: new Date().toISOString(), worker: process.pid, ref: sessionReference(session.id),
    user: "***" + session.user.slice(-2),
  });
}

function revoke(session: Session, reason = "expired") {
  if (!sessions.delete(session.id)) return;
  grants.delete(session.refresh);
  audit(session, reason);
  void closePool(session.pool);
}

function expired(session: Session) {
  const now = Date.now();
  return now >= session.expires || now >= session.lastActivity + idle;
}

setInterval(() => {
  for (const session of sessions.values()) if (expired(session)) revoke(session);
}, minute).unref();

function grant(req: Request) {
  const web = webClient(req);
  const value = web
    ? req.headers.cookie?.split(/;\s*/).find(pair => pair.startsWith(cookie + "="))?.slice(cookie.length + 1)
    : req.body?.refreshToken;
  if (!value || typeof value !== "string") return;
  const session = grants.get(digest(value));
  if (session?.web === web) return session;
}

// Omit Path so the browser scopes the cookie to the external .../api/users
// directory, even when IIS strips the application prefix before forwarding.
function writeCookie(res: Response, value: string, seconds: number) {
  res.set("Set-Cookie", cookie + "=" + value + "; Max-Age=" + seconds +
    "; HttpOnly; SameSite=Strict" + (env.deploy === "N" ? "" : "; Secure"));
}

export function deny(res: Response, code: string) {
  const message = code === "ACCESS_TOKEN_EXPIRED" ? "Access token expired." :
    code === "POOL_MISSING" ? "Database session unavailable. Sign in again." :
    "Your session has ended. Sign in again.";
  return res.status(401).json({ code, error: message, message, Err: message });
}

function check(session: Session) {
  if (expired(session)) return "SESSION_EXPIRED";
  try {
    if (oracledb.getPool(session.user + "_" + session.id) !== session.pool) return "POOL_MISSING";
  } catch {
    return "POOL_MISSING";
  }
}

export function validateSession(id: string, user: string, activity: boolean) {
  const session = sessions.get(id);
  if (!session || session.user !== user) return "SESSION_INVALID";
  const failure = check(session);
  if (failure) {
    revoke(session, failure);
    return failure;
  }
  if (activity) session.lastActivity = Date.now();
}

function issue(session: Session, res: Response, results?: unknown) {
  const accessToken = tokens.access.create(session.user, session.id);
  const refreshToken = session.web ? randomBytes(32).toString("hex")
    : tokens.refresh.create(session.user, "", "", session.id);
  // Rotation is synchronous. Two callers cannot spend the same grant.
  grants.delete(session.refresh);
  session.refresh = digest(refreshToken);
  grants.set(session.refresh, session);
  sessions.set(session.id, session);
  res.set("Cache-Control", "no-store");
  if (session.web) writeCookie(res, refreshToken, Math.ceil((session.expires - Date.now()) / 1000));
  else res.set("Authorization", accessToken);
  return res.json({
    status: true, accessToken, sessionId: session.id, userId: session.user,
    plant: "4603", idleTime: idle / minute, expiresAt: session.expires,
    idleUntil: session.lastActivity + idle, serverTime: Date.now(),
    ...(session.web ? {} : { refreshToken, results }),
  });
}

export function startSession(req: Request, res: Response, user: string, id: string,
  pool: oracledb.Pool, results: unknown) {
  const previous = grant(req);
  const now = Date.now();
  const response = issue({ id, user, pool, web: webClient(req), expires: now + shift,
    lastActivity: now, refresh: "" }, res, results);
  audit(sessions.get(id)!, "login");
  if (previous) revoke(previous, "replaced");
  return response;
}

export function getNewToken(req: Request, res: Response) {
  const session = grant(req);
  if (!session) return deny(res, "SESSION_INVALID");
  if (req.body?.sessionId && req.body.sessionId !== session.id) return deny(res, "SESSION_CHANGED");
  const failure = check(session);
  if (failure) {
    revoke(session, failure);
    return deny(res, failure);
  }
  audit(session, "refresh");
  return issue(session, res);
}

export function logout(req: Request, res: Response) {
  const session = grant(req);
  if (session && req.body?.sessionId && req.body.sessionId !== session.id) {
    return deny(res, "SESSION_CHANGED");
  }
  if (session) revoke(session, "logout");
  if (webClient(req)) writeCookie(res, "", 0);
  return res.json({ status: true, message: "Logout successful" });
}
