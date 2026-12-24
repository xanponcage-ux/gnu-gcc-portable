import { useState, useEffect } from "react";

// react-router components
import { Routes, Route, Navigate, useLocation } from "react-router-dom";

// @mui material components
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";

// Material Dashboard 2 React themes
import theme from "assets/theme";

// Material Dashboard 2 React routes
import routes from "routes";

// Material Dashboard 2 React contexts
import { useMaterialUIController } from "context";
import "./alertify.css";
import monitorSession from "./IdleTimer";
import api, { currentSession, restore, sessionEvent, signOut } from "./agricoApi";
import moment from "moment";
import alertify from "alertifyjs";

function ProtectedRoutes({ children }) {
  const { pathname } = useLocation();
  const [active, setActive] = useState(currentSession);
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const update = () => setActive(currentSession());
    let mounted = true;
    window.addEventListener(sessionEvent, update);
    restore().then(update).catch(error => { if (mounted) setFailure(error.message); });
    return () => {
      mounted = false;
      window.removeEventListener(sessionEvent, update);
    };
  }, [attempt]);

  // Track only screen paths for the desktop menu's duplicate-tab warning.
  // The previous HTML load handler also captured reset links and cleared other apps.
  useEffect(() => {
    if (!active || !/^\/agsm\d{3}$/i.test(pathname)) return;
    const route = pathname.toLowerCase();
    const name = "agrico_routes";
    let registered = false;
    const update = add => {
      if (registered === add) return;
      const item = document.cookie.split(/;\s*/).find(pair => pair.startsWith(name + "="));
      const open = (item?.slice(name.length + 1) || "").split("|").filter(Boolean);
      if (add) open.push(route);
      else if (open.includes(route)) open.splice(open.indexOf(route), 1);
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = name + "=" + open.join("|") + "; SameSite=Strict" + secure;
      registered = add;
    };
    const show = () => update(true);
    const hide = () => update(false);
    show();
    window.addEventListener("pageshow", show);
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pageshow", show);
      window.removeEventListener("pagehide", hide);
      hide();
    };
  }, [active?.sessionId, pathname]);

  useEffect(() => {
    if (!active) return;
    const stop = monitorSession(active);
    const checked = "agrico.passwordChecked";
    const login = localStorage.getItem("agrico.session");
    if (localStorage.getItem(checked) !== login) {
      localStorage.setItem(checked, login);
      api.post("api/users/checkPasswordExpiry", {}).then(({ data }) => {
        const expiry = data?.[0]?.[1];
        if (!expiry) return;
        const days = moment(expiry).diff(moment(), "days");
        if (days <= 15) alertify.warning("Your password expires in " + days + " days (" +
          moment(expiry).format("DD-MMM-YYYY") + "). Please change your password.");
      }).catch(() => {
        if (localStorage.getItem(checked) === login) localStorage.removeItem(checked);
      });
    }
    return stop;
  }, [active]);

  if (active) return children;
  if (failure) return <div role="alert">
    Unable to restore your Agrico session. {failure}
    <button onClick={() => { setFailure(""); setAttempt(n => n + 1); }}>Retry</button>
    <button onClick={() => signOut()}>Sign in again</button>
  </div>;
  return <div role="status">Checking your session…</div>;
}

export default function App() {
  const [{ direction }] = useMaterialUIController();
  const { pathname } = useLocation();
  const isPublic = ["/", "/signin", "/undermaintenance"].includes(pathname) ||
    pathname.startsWith("/resetPassword/");

  // Setting the dir attribute for the body element
  useEffect(() => {
    document.body.setAttribute("dir", direction);
  }, [direction]);

  // Setting page scroll to 0 when changing the route
  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.scrollingElement.scrollTop = 0;
    if (pathname == "/signin" || pathname?.includes('/resetPassword')) {
      document.body.style.zoom = "100%";
    }
    else {
      document.body.style.zoom = "90%";
    }
  }, [pathname]);

  const getRoutes = (allRoutes) =>
    allRoutes.map((route) => {
      if (route.collapse) {
        return getRoutes(route.collapse);
      }

      if (route.route) {
        return (
          <Route
            exact
            path={route.route}
            element={route.component}
            key={route.key || route.route}
          />
        );
      }

      return null;
    });

  const pages = (
    <Routes>
      {getRoutes(routes)}
      <Route path="/" element={<Navigate to="/signin" replace />} />
    </Routes>
  );
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {isPublic ? pages : <ProtectedRoutes>{pages}</ProtectedRoutes>}
    </ThemeProvider>
  );
}
