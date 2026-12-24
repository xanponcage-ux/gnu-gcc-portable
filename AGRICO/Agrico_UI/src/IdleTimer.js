import api, { signOut } from "./agricoApi";

const idleMs = 60 * 60 * 1000;
const activityKey = "agrico.lastActivity";

export default function monitorSession(active) {
  const events = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"];
  const offset = (active.serverTime || Date.now()) - Date.now();
  const now = () => Date.now() + offset;
  let last = active.idleUntil - idleMs;
  let sent = last;
  let timer;
  const check = () => {
    const shared = Number(localStorage.getItem(activityKey));
    if (shared > last && shared <= now()) last = shared;
    if (now() >= active.expiresAt || now() >= last + idleMs) {
      signOut();
      return false;
    }
    return true;
  };
  const activity = event => {
    if (!event.isTrusted || !check() || now() - last < 1000) return;
    last = now();
    localStorage.setItem(activityKey, String(last));
    // Only trusted input schedules activity. Polling and refresh never do.
    if (!timer) timer = setTimeout(() => {
      timer = undefined;
      if (last > sent && check()) {
        sent = last;
        api.post("api/users/activity", {}).catch(() => {});
      }
    }, 30000);
  };
  const interval = setInterval(check, 1000);
  events.forEach(name => window.addEventListener(name, activity, { passive: true }));
  document.addEventListener("visibilitychange", check);
  return () => {
    clearInterval(interval);
    clearTimeout(timer);
    events.forEach(name => window.removeEventListener(name, activity));
    document.removeEventListener("visibilitychange", check);
  };
}
