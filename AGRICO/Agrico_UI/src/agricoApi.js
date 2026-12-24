import axios from "axios";
import serverDetails from "./variables/serverDetails";

const options = {
  baseURL: serverDetails.baseURL, withCredentials: true, timeout: 120000,
  headers: { "X-Agrico-Client": "web" },
};
const api = axios.create(options);
// This client never attaches a bearer or replays credentials.
export const account = axios.create({ ...options, timeout: 30000 });
const marker = "agrico.session";
const channel = "agrico.session.change";
const lockName = "agrico.session.cookie";
const lock = work => navigator.locks ? navigator.locks.request(lockName, work) : work();
let session;
let pending;
let generation = 0;
let requests = new AbortController();
let version = localStorage.getItem(marker);
let signingOut;

export const currentSession = () => session;
export const sessionEvent = channel;

function clear() {
  generation++;
  requests.abort();
  requests = new AbortController();
  session = undefined;
  pending = undefined;
  serverDetails.PersonalNo = serverDetails.Company = serverDetails.Plant = "";
  window.dispatchEvent(new Event(channel));
}

function redirect() {
  if (window.location.hash !== "#/signin") window.location.hash = "/signin";
}

window.addEventListener("storage", e => {
  if (e.key !== marker || localStorage.getItem(marker) === version) return;
  version = localStorage.getItem(marker);
  clear();
  redirect();
});

function checkGeneration(start) {
  if (start !== generation || version !== localStorage.getItem(marker)) {
    throw new Error("The signed-in user has changed.");
  }
}

function accept(data, expected) {
  if (data?.status !== true || data.Err || !data.sessionId || !data.userId ||
      typeof data.accessToken !== "string" || !data.accessToken.trim() ||
      !Number.isFinite(data.expiresAt) || !Number.isFinite(data.idleUntil) ||
      (expected && (expected.sessionId !== data.sessionId || expected.userId !== data.userId))) {
    throw new Error(data?.Err || "Invalid sign-in response.");
  }
  session = data;
  serverDetails.PersonalNo = data.userId;
  serverDetails.Plant = data.plant;
  serverDetails.Company = data.company || "";
  window.dispatchEvent(new Event(channel));
  return data;
}

export function signIn(body) {
  const start = generation;
  return lock(async () => {
    checkGeneration(start);
    const { data } = await account.post("api/users/login", body);
    checkGeneration(start);
    if (data?.status !== true || !data.accessToken) return data;
    clear();
    localStorage.removeItem("agrico.lastActivity");
    version = String(Date.now()) + "-" + Math.random();
    localStorage.setItem(marker, version);
    return accept(data);
  });
}

export function signOut() {
  if (signingOut) return signingOut;
  const sessionId = session?.sessionId;
  clear();
  localStorage.removeItem("agrico.lastActivity");
  localStorage.removeItem("agrico.passwordChecked");
  version = "signed-out-" + Date.now();
  localStorage.setItem(marker, version);
  const start = generation;
  redirect();
  signingOut = lock(async () => {
    checkGeneration(start);
    await account.post("api/users/logout", { sessionId });
  }).catch(() => {
    // A failed logout must still prevent automatic restore in this browser.
  }).finally(() => { signingOut = undefined; });
  return signingOut;
}

function renew() {
  if (pending) return pending;
  const start = generation;
  const previous = session;
  pending = lock(async () => {
    checkGeneration(start);
    if (version?.startsWith("signed-out-")) {
      redirect();
      throw new Error("Sign in to continue.");
    }
    // Finish cookie rotation under the lock so a queued logout revokes the latest grant.
    const { data } = await account.post("api/users/refresh_token", {
      sessionId: previous?.sessionId,
    });
    checkGeneration(start);
    try {
      return accept(data, previous);
    } catch (error) {
      clear();
      redirect();
      throw error;
    }
  }).catch(error => {
    if (start === generation && error.response?.status === 401) {
      clear();
      redirect();
    }
    throw new Error(error.response?.data?.message || error.message || "Unable to renew session.");
  }).finally(() => {
    if (start === generation) pending = undefined;
  });
  return pending;
}

export const restore = () => session ? Promise.resolve(session) : renew();

api.interceptors.request.use(async config => {
  if (config.baseURL !== options.baseURL || !/^api\/[\w/-]+$/.test(config.url)) {
    throw new Error("Unexpected Agrico API address.");
  }
  if (config.generation === undefined) config.generation = generation;
  checkGeneration(config.generation);
  const active = await restore();
  checkGeneration(config.generation);
  config.headers.Authorization = "Bearer " + active.accessToken;
  config.signal = requests.signal;
  return config;
});

const neverReplay = /^api\/users\/(login|genaratePasscode|resetPassword|changePassword|logout|refresh_token|execQuery|confirmExecQuery|testConnection)$/i;

api.interceptors.response.use(response => {
  checkGeneration(response.config.generation);
  return response;
}, async error => {
  const { response, config } = error;
  if (!config) throw error;
  checkGeneration(config.generation);
  const body = response?.data;
  if (response?.status === 401 && body?.code === "ACCESS_TOKEN_EXPIRED" && !config.retried) {
    config.retried = true;
    if (config.headers.Authorization === "Bearer " + session?.accessToken) await renew();
    checkGeneration(config.generation);
    if (!neverReplay.test(config.url)) return api.request(config);
    throw new Error("Session renewed. Submit this action again.");
  }
  if (response?.status === 401 &&
      ["SESSION_INVALID", "SESSION_EXPIRED", "SESSION_CHANGED", "POOL_MISSING", "ACCESS_TOKEN_INVALID"].includes(body?.code)) {
    clear();
    redirect();
  }
  const message = body?.message || body?.Err || body?.error || body?.name;
  throw new Error(typeof message === "string" ? message.replace(/^ORA-\d+:\s*/, "") : error.message || "Agrico request failed.");
});

export async function screenAccess(page) {
  const { data } = await api.post("api/users/screenAuth", {
    plantCd: serverDetails.Plant, user: serverDetails.PersonalNo, page,
  });
  if (!data?.payload?.PS_AUTH_DML) throw new Error("Unable to verify screen access.");
  return data.payload;
}

export default api;
