"use strict";

// Real Express and Passport handlers with synthetic credentials, a simulated clock and fake Oracle pools.
const assert = require("node:assert/strict");
const {
  createRequire
} = require("node:module");
const root = require("node:path").resolve(__dirname, "../Agrico_NODE");
const r = createRequire(root + "/package.json");
r("ts-node").register({
  transpileOnly: true,
  project: root + "/tsconfig.json"
});
function mock(name, exports) {
  const file = r.resolve(name);
  require.cache[file] = {
    id: file,
    filename: file,
    loaded: true,
    exports
  };
}
const key = () => require("crypto").randomBytes(32).toString("hex");
const env = {
  CHAVE_JWT: key(),
  REFRESH_KEY: key(),
  deploy: "Y",
  whitelistdUrl: ["https://dev.example.invalid"]
};
mock("./src/env", env);
mock("./src/mailler", () => ({
  sendMail: async () => ({})
}));
mock("./src/utils/soapHandeler", {});
const db = new Map();
let opens = 0,
  closes = 0,
  saved = 0;
const now = Math.floor(Date.now() / 1000) * 1000;
let clock = now;
Date.now = () => clock;
const ctx = r("express-ctx");
const driver = {
  initOracleClient() {},
  createPool: async args => {
    assert.equal(args.poolMin, 1);
    opens++;
    if (args.password === "bad") throw Object.assign(new Error("ORA-01017: invalid login"), {
      errorNum: 1017
    });
    const pool = {
      close: async () => {
        closes++;
        db.delete(args.poolAlias);
      }
    };
    db.set(args.poolAlias, pool);
    return pool;
  },
  getPool: alias => {
    if (!db.has(alias)) throw Error("Missing pool");
    return db.get(alias);
  }
};
mock("oracledb", driver);
mock("crypto-js", {
  MD5: () => "test",
  TripleDES: {
    decrypt: value => ({
      toString: () => value
    })
  },
  enc: {
    Utf8: ""
  }
});
const Model = r("./src/models/usersModel").default;
let flag = "N",
  role = "Y",
  passcodeWrites = 0;
Object.assign(Model.prototype, {
  getPasscode: async () => ({
    rows: [[flag, "012345", "test@example.invalid"]]
  }),
  getUserById: async () => ({
    rows: [[1]]
  }),
  updatePasscode: async () => {
    passcodeWrites++;
    return {
      rowsAffected: 1
    };
  },
  AuthDetails: async (user, page, plant) => {
    assert.equal(user, "test-user");
    assert.equal(page, "AGSM003");
    return {
      outBinds: {
        PS_AUTH_USER_SCR: role,
        PS_AUTH_USER_TSM: "Y",
        LS_READ_WRITE_FLAG: "RL_R"
      }
    };
  }
});
const users = r("./src/routes/userRoutes").default;
const middleware = r("./src/middlewares/authenticationMiddleware").default;
const express = r("express");
const jwt = r("jsonwebtoken");
const app = express();
app.use(ctx.middleware, express.json());
app.use('/api', users);
app.post('/api/users/save', middleware.bearer, (req, res) => {
  assert.equal(ctx.getValue("user"), "test-user_" + jwt.decode(req.token).sessionId);
  assert.equal(req.user, "test-user");
  saved++;
  res.json({
    status: "Y"
  });
});
const server = app.listen(0, "127.0.0.1", async () => {
  try {
    const post = async (url, body = {}, token, cookie, web = true) => {
      const resp = await fetch("http://127.0.0.1:" + server.address().port + "/api/users/" + url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(web ? {
            "X-Agrico-Client": "web"
          } : {}),
          ...(cookie ? {
            Cookie: cookie
          } : {}),
          ...(token ? {
            Authorization: "Bearer " + token
          } : {})
        },
        body: JSON.stringify(body)
      });
      const raw = await resp.text();
      if (!raw.startsWith("{") && resp.status !== 204) throw Error("Unexpected HTTP " + resp.status);
      const data = raw ? JSON.parse(raw) : {};
      const set = resp.headers.get("set-cookie");
      return {
        data,
        status: resp.status,
        set,
        cookie: set?.split(";")[0],
        token: data.accessToken
      };
    };
    const login = (extra = {}, web = true) => post("login", {
      userDetails: JSON.stringify({
        username: "test-user",
        password: "ok",
        passcode: "012345",
        ...extra
      })
    }, null, null, web);
    let first = await login();
    assert.equal(first.data.status, true, first.data.Err);
    assert.equal(first.data.refreshToken, undefined);
    assert.match(first.set, /HttpOnly; SameSite=Strict; Secure/);
    assert.equal(first.data.expiresAt, now + 43200000);
    const info = jwt.verify(first.token, env.CHAVE_JWT);
    assert.equal(info.exp - info.iat, 3600);
    assert.equal(info.signature, undefined);
    assert.equal(db.size, 1);
    const wrong = await login({
      password: "bad",
      sessionId: first.data.sessionId
    });
    assert.equal(wrong.data.Err, "invalid login");
    assert.equal(db.size, 1);
    assert.equal(opens, 2);
    const invalid = await login({
      passcode: "222222"
    });
    assert.equal(invalid.data.Err, "Wrong Passcode");
    assert.equal(db.size, 1);
    assert.equal(closes, 1);
    flag = 'Y';
    assert.match((await login()).data.Err, /^NP-/);
    assert.equal((await login({
      newPasscode: "123456"
    })).data.status, true);
    assert.equal(db.size, 1);
    flag = 'N';

    // A cancelled passcode prompt should leave the existing code valid.
    const writes = passcodeWrites;
    const forgot = await post("genaratePasscode", {
      userDetails: "test-user:ok",
      isForgot: true
    });
    assert.equal(forgot.data.status, true);
    assert.equal(passcodeWrites, writes);
    assert.equal(db.size, 1);
    let auth = await post("screenAuth", {
      page: "AGSM003",
      user: "wrong"
    }, first.token);
    assert.equal(auth.data.payload.PS_AUTH_DML, "Y");
    role = "N";
    auth = await post("screenAuth", {
      page: "AGSM003"
    }, first.token);
    assert.equal(auth.data.payload.PS_AUTH_DML, "Z");
    assert.equal((await post("save", {}, "invalid")).data.code, 'ACCESS_TOKEN_INVALID');
    assert.equal((await post("save", {}, first.token)).status, 200);
    assert.equal(saved, 1);
    // Typing on a long form counts as activity without submitting the form.
    // The first bearer remains usable just before the hour. At the boundary
    // the middleware rejects the expired bearer before the save can run.
    clock += 59 * 60 * 1000 + 59000;
    assert.equal((await post("activity", {}, first.token)).status, 204);
    const activeUntil = clock + 3600000;
    clock += 1000;
    assert.equal((await post("save", {}, first.token)).data.code, 'ACCESS_TOKEN_EXPIRED');
    assert.equal(saved, 1);
    // Only one caller can spend a rotating cookie.
    const renewals = await Promise.all(Array.from({
      length: 2
    }, () => post("refresh_token", {}, null, first.cookie)));
    assert.deepEqual(renewals.map(x => x.status).sort(), [200, 401]);
    let current = renewals.find(x => x.status === 200);
    assert.notEqual(current.cookie, first.cookie);
    assert.equal(current.data.idleUntil, activeUntil);
    assert.equal(current.data.expiresAt, first.data.expiresAt);
    assert.equal(jwt.verify(current.token, env.CHAVE_JWT).exp - info.exp, 3600);
    assert.equal((await post("refresh_token", {}, null, first.cookie, false)).status, 401);
    assert.equal((await post("refresh_token", {
      sessionId: "wrong"
    }, null, current.cookie)).data.code, "SESSION_CHANGED");
    assert.equal((await post("save", {}, current.token)).status, 200);
    assert.equal(saved, 2);
    // A background renewal alone cannot extend the idle limit.
    const inactiveAt = clock;
    clock += 55 * 60 * 1000;
    const quiet = await post("refresh_token", {}, null, current.cookie);
    assert.equal(quiet.status, 200);
    assert.equal(quiet.data.idleUntil, inactiveAt + 3600000);
    clock += 5 * 60 * 1000;
    assert.equal((await post("save", {}, quiet.token)).data.code, "SESSION_EXPIRED");
    assert.equal(saved, 2);
    assert.equal((await post("refresh_token", {}, null, quiet.cookie)).status, 401);
    assert.equal(db.size, 0);
    // Half-hour activity keeps the session alive up to the fixed shift limit.
    let shift = await login();
    for (let i = 1; i < 24; i++) {
      clock += 1800000;
      shift = await post("refresh_token", {}, null, shift.cookie);
      assert.equal(shift.status, 200);
      assert.equal((await post("activity", {}, shift.token)).status, 204);
    }
    clock += 1800000;
    assert.equal((await post("refresh_token", {}, null, shift.cookie)).data.code, "SESSION_EXPIRED");
    assert.equal(db.size, 0);
    let restart = await login();
    db.clear();
    assert.equal((await post("save", {}, restart.token)).data.code, "POOL_MISSING");
    let logged = await login();
    assert.match((await post("logout", {}, null, logged.cookie)).set, /Max-Age=0/);
    assert.equal((await post("save", {}, logged.token)).data.code, "SESSION_INVALID");
    assert.equal((await post("refresh_token", {}, null, logged.cookie)).status, 401);
    let legacy = await login({}, false);
    assert.equal(jwt.verify(legacy.data.refreshToken, env.REFRESH_KEY).payload.id, 'test-user');
    let re = await post("refresh_token", {
      refreshToken: legacy.data.refreshToken
    }, legacy.token, null, false);
    assert.equal(re.status, 200);
    assert.notEqual(re.data.refreshToken, legacy.data.refreshToken);
    assert.equal((await post("logout", {
      refreshToken: re.data.refreshToken
    }, re.token, null, false)).data.status, true);
    assert.equal(db.size, 0);
    console.log("PASS real Express/Passport with fake Oracle, clock, credentials. Rotation, wrong password/passcode, screen access, revocation, pool identity, 1 h access / 60 min idle / 12 h maximum, legacy JSON.");
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
