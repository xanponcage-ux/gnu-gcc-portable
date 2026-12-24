import jwt from "jsonwebtoken";
import { randomBytes } from "crypto";
import env from "../env";

const issuer = "tsmmesProgram";
const audience = "TSM_MES_API";
export const accessSeconds = 60 * 60;
export const sessionSeconds = 12 * 60 * 60;
const emailSeconds = 60 * 60;

function sign(kind: "access" | "refresh" | "email", payload: unknown,
  sessionId: string, expiresIn: number) {
  const key = kind === "refresh" ? env.REFRESH_KEY : env.CHAVE_JWT;
  return jwt.sign({ payload, kind, appName: "tsmmes", sessionId }, key as string, {
    algorithm: "HS256", issuer, audience, expiresIn,
    jwtid: randomBytes(16).toString("hex"),
  });
}

function verify(token: string, kind: "access" | "email") {
  const options: jwt.VerifyOptions & { complete?: false } = { algorithms: ["HS256"], issuer, audience };
  try {
    const claims = jwt.verify(token, env.CHAVE_JWT as string, options);
    if (typeof claims === "string" || claims.kind !== kind || !Number.isFinite(claims.exp)) {
      throw new jwt.JsonWebTokenError("Invalid token purpose");
    }
    return claims;
  } catch (error) {
    // jsonwebtoken checks expiry before issuer and audience. Only report an
    // expired access token if the rest of the signed claims also verify.
    if (kind === "access" && error instanceof jwt.TokenExpiredError) {
      const data = jwt.verify(token, env.CHAVE_JWT as string, { ...options, ignoreExpiration: true });
      if (typeof data === "string" || data.kind !== kind || !data.sessionId ||
          typeof data.payload !== "string") throw new jwt.JsonWebTokenError("Invalid token purpose");
    }
    throw error;
  }
}

export default {
  access: {
    name: "access token",
    expiration: [1, "h"],
    create(id: string, sessionId: string) {
      return sign("access", id, sessionId, accessSeconds);
    },
    verify(token: string) { return verify(token, "access"); },
    invalid(token: string, blockedTokenList: string[]) {
      return blockedTokenList.push(token);
    },
  },
  refresh: {
    // Older JSON clients still receive a signed token. Web clients use the
    // rotating HttpOnly grant managed by agricoSession instead.
    name: "refresh token",
    expiration: [12, "h"],
    create(id: string, plant: string, company: string, sessionId: string) {
      return sign("refresh", { id, plant, company }, sessionId, sessionSeconds);
    },
  },
  verifyEmail: {
    name: "token verify email",
    expiration: [1, "h"],
    create(id: number, sessionId = "") {
      return sign("email", id, sessionId, emailSeconds);
    },
    verify(token: string) { return verify(token, "email").payload; },
  },
};
