"use strict";

// Load the web client in an isolated browser context and send requests through an in-memory Axios adapter.
const assert = require("node:assert/strict");
const {
  createRequire
} = require("node:module");
const r = createRequire(require("node:path").resolve(__dirname, "../Agrico_UI/package.json"));
const fs = require("node:fs"),
  vm = require("node:vm");
const babel = r("@babel/core");
const axios = r("axios");
const input = fs.readFileSync(r.resolve("./src/agricoApi.js"), "utf8");
const code = babel.transformSync(input, {
  babelrc: false,
  configFile: false,
  plugins: [r("@babel/plugin-transform-modules-commonjs")]
}).code;
const ls = new Map();
const exportsTest = {};
const win = Object.assign(new EventTarget(), {
  location: {
    hash: '#/navigate'
  }
});
const pause = ms => new Promise(res => setTimeout(res, ms));
const settings = {
  baseURL: 'https://test.invalid/'
};
const storage = {
  getItem: k => ls.get(k) || null,
  setItem: (k, v) => ls.set(k, String(v)),
  removeItem: k => ls.delete(k)
};
const credentials = i => ({
  accessToken: 'test' + i,
  userId: 'test',
  sessionId: "s",
  idleUntil: Date.now() + 3600000,
  expiresAt: Date.now() + 43200000,
  status: true
});
let refreshed = 0,
  mode = '',
  processed = 0,
  attempts = 0;
axios.defaults.adapter = async config => {
  const {
    url,
    headers
  } = config;
  const result = (data, status = 200) => ({
    data,
    status,
    config,
    headers: {},
    statusText: status === 200 ? 'OK' : 'Error'
  });
  const reject = (status, data) => {
    throw Object.assign(new Error("test"), {
      config,
      response: result(data, status)
    });
  };
  assert.equal(headers.get('X-Agrico-Client'), 'web');
  assert.equal(config.withCredentials, true);
  if (url === 'api/users/login') {
    assert(!headers.Authorization);
    return result(credentials(refreshed));
  }
  if (url === 'api/users/logout') {
    assert(!headers.Authorization);
    return result({
      status: true
    });
  }
  if (url === 'api/users/refresh_token') {
    assert(!headers.Authorization);
    refreshed++;
    await pause(40);
    if (mode === 'offline') reject(503, {
      message: 'offline'
    });
    if (mode === 'invalid') return result({
      Err: 'expired'
    });
    if (mode === 'malformed') return result({
      status: true
    });
    if (mode === 'dead') reject(401, {
      code: 'SESSION_EXPIRED'
    });
    return result(credentials(refreshed));
  }
  attempts++;
  assert(headers.Authorization);
  if (mode === 'late') await pause(60);
  if (mode === 'denied') reject(401, {
    error: "Not Authorized"
  });
  if (mode === 'forbidden') reject(403, {
    message: 'denied'
  });
  if (mode === 'ora') reject(400, {
    message: 'insufficient privileges'
  });
  if (mode === 'server') reject(500, {
    message: 'server'
  });
  if (mode === 'network') throw Object.assign(new Error("offline"), {
    config
  });
  if (mode === 'expired' || mode === 'dead' || mode === 'invalid' || mode === 'malformed' || mode === 'offline' || mode === 'always') {
    if (!config.retried || mode === 'always') {
      if (mode === 'expired' && config.url.endsWith('late')) await pause(100);
      reject(401, {
        code: 'ACCESS_TOKEN_EXPIRED'
      });
    }
  }
  assert.equal(headers.Authorization, 'Bearer test' + refreshed);
  if (url === 'api/agsm003/save') assert.deepEqual(JSON.parse(config.data), {
    dt: [{
      id: 1
    }]
  });
  processed++;
  return result({
    status: 'Y'
  });
};
vm.runInNewContext(code, {
  require: name => name === 'axios' ? axios : settings,
  localStorage: storage,
  window: win,
  Event,
  AbortController,
  navigator: {
    locks: {
      request: (_, fn) => Promise.resolve().then(fn)
    }
  },
  exports: exportsTest
});
const {
  default: api,
  signIn,
  signOut,
  currentSession
} = exportsTest;
const save = () => api.post('api/agsm003/save', {
  dt: [{
    id: 1
  }]
});
async function verify() {
  await signIn({});
  await Promise.all(Array.from({
    length: 10
  }, save));
  assert.equal(refreshed, 0);
  assert.equal(processed, 10);
  // The final stale response arrives after renewal and must reuse the current token.
  mode = "expired";
  await Promise.all([save(), ...Array.from({
    length: 8
  }, () => api.get('api/agsm003/status')), api.get('api/agsm003/late')]);
  assert.equal(processed, 20);
  assert.equal(refreshed, 1);
  assert.equal(attempts, 30);
  for (const m of ['denied', 'forbidden', 'ora', 'server', 'network']) {
    mode = m;
    await assert.rejects(save());
    assert.equal(refreshed, 1);
  }
  assert.equal(attempts, 35);
  assert.equal(processed, 20);
  mode = 'always';
  await assert.rejects(save());
  assert.equal(attempts, 37);
  assert.equal(refreshed, 2);
  mode = 'expired';
  for (const n of ['execQuery', 'confirmExecQuery', 'testConnection', 'changePassword']) {
    const before = attempts;
    await assert.rejects(api.post('api/users/' + n, {}), /Submit this action again/);
    assert.equal(attempts, before + 1);
  }
  // A failed renewal must settle every pending request and allow a later retry.
  mode = "offline";
  const prior = refreshed;
  const batch = await Promise.allSettled(Array.from({
    length: 10
  }, save));
  assert.equal(batch.filter(x => x.status === 'rejected').length, 10);
  assert.equal(refreshed, prior + 1);
  assert.ok(currentSession());
  await assert.rejects(api.get('https://other.invalid/api/users'), /Unexpected/);
  mode = 'late';
  const late = save();
  await pause(20);
  await signOut();
  await assert.rejects(late);
  assert.equal(currentSession(), undefined);
  for (const bad of ['invalid', 'malformed', 'dead']) {
    mode = bad;
    await signIn({});
    await assert.rejects(save());
    assert.equal(currentSession(), undefined);
  }
  mode = 'expired';
  await signIn({});
  const old = save();
  await pause(10);
  await signOut();
  await assert.rejects(old);
  assert.equal(currentSession(), undefined);
  assert.ok(!JSON.stringify([...ls]).includes('test'));
  console.log("PASS client. 10 concurrent expired calls, one renewal, one processed save. All failures settle. No replay on denial, SQL, Oracle, network or 5xx. Late and malformed responses rejected.");
}
verify().catch(e => {
  console.error(e.message, e.stack?.slice(0, 650));
  process.exitCode = 1;
});
