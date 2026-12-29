"use strict";

// Exercise the actual query helpers and transaction boundaries with a fake Oracle connection.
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
const db = {
  initOracleClient() {},
  getPool: alias => {
    assert.equal(alias, "testAlias");
    return {
      getConnection: async () => connection
    };
  },
  OUT_FORMAT_ARRAY: 1,
  OUT_FORMAT_OBJECT: 2
};
mock("oracledb", db);
mock("./src/env", {
  deploy: "N"
});
mock("express-ctx", {
  getValue: k => k === 'user' ? 'testAlias' : {
    requestId: "req",
    ref: "ref"
  }
});
let fail, phase, diagnosed, rolled, closed, committed, history, receivingSql;
const privilegeError = Object.assign(Error('ORA-01031: insufficient privileges'), {
  errorNum: 1031
});
function step(result) {
  phase++;
  if (phase === fail) throw privilegeError;
  return result;
}
const connection = {
  async execute(sql, bind, options) {
    if (sql.startsWith("SELECT coils.*")) {
      receivingSql = sql;
      assert.deepEqual(bind, { Plant: "4603", invoiceNo: "123" });
      return { rows: [] };
    }
    assert.equal(options.autoCommit, false);
    if (sql.includes("SYS_CONTEXT")) {
      diagnosed++;
      if (fail === 1) throw Error("diagnostic failure");
      return {
        rows: [{
          SESSION_USER_NAME: "mock",
          ENABLED_ROLES: "mock-role"
        }]
      };
    }
    if (sql.includes('COUNT(*)')) return step({
      rows: [[0]]
    });
    if (sql.includes('FOR UPDATE')) return step({
      rows: [['a', 'b', 'c', 'd']]
    });
    assert(sql.includes("A1AEB002"));
    return step({
      outBinds: {
        LS_OUT_FLAG: "Y"
      }
    });
  },
  async executeMany(sql, bind, options) {
    assert.equal(options.autoCommit, false);
    assert.equal(bind.length, 1);
    return step({});
  },
  async rollback() {
    rolled++;
  },
  async close() {
    closed++;
  },
  async commit() {
    committed++;
  }
};
const {
  getReceivingCoils,
  saveReceivingLot
} = r("./src/repository/AGSM003ReceivingQuery");
async function test() {
  const filters = { Plant: "4603", invoiceNo: "123", invoiceDate: "", deliveryNo: "", coilId: "" };
  for (const view of ["intransit", "received"]) {
    await getReceivingCoils({ ...filters, view });
    assert.match(receivingSql, /V_CODES_AG status[\s\S]*?status.CD_TYPE = 'AGRIST'[\s\S]*?status.CD_VALUE = coils.EIC_CD_STATUS\) AS STATUS_DESC/);
    assert.match(receivingSql, /V_MAKT material[\s\S]*?material.MANDT = '600'[\s\S]*?material.MATNR = TRIM\(coils.EIC_NO_MATNR\)\) AS MATERIAL_DESC/);
    assert.match(receivingSql, /V_EPA_PROC_LINE_AG plant[\s\S]*?plant.EPL_CD_EPA = coils.EIC_CD_EPA\) AS PLANT_NAME/);
    assert.match(receivingSql, /AND EIC_NO_INVOICE = :invoiceNo/);
    if (view === "received") {
      assert.match(receivingSql, /FROM V_INPUT_COIL_AG coils[\s\S]*?EIC_CD_STATUS = 'VF'/);
    } else {
      assert.match(receivingSql, /FROM V_INPUT_COIL_INT_AG coils[\s\S]*?EIC_READ_FLAG = 'N'/);
    }
  }

  const original = console.error;
  try {
    for (fail = 0; fail < 5; fail++) {
      history = [];
      console.error = (...args) => history.push(args);
      diagnosed = rolled = closed = committed = phase = 0;
      let result = saveReceivingLot("4603", "c", [{
        EIC_ID_MESSAGE: "a",
        EIC_ID_COIL: "b",
        EIC_NO_INVOICE: "c",
        EIC_NO_DELIVERY: "d"
      }], "tester");
      if (fail) {
        await assert.rejects(result, e => e === privilegeError);
        assert.equal(diagnosed, 1);
        assert.equal(rolled, 1);
        assert.equal(committed, 0);
        assert.equal(history.length, 1);
        assert.ok(history[0][1].step.startsWith(["", "check", "lock", "insert", "call"][fail]));
        if (fail > 1) assert.equal(history[0][1].trace.requestId, 'req');
      } else {
        assert.equal((await result).count, 1);
        assert.equal(committed, 1);
        assert.equal(rolled, 0);
        assert.equal(diagnosed, 0);
      }
      assert.equal(closed, 1);
    }
  } finally {
    console.error = original;
  }
  console.log("PASS receipt lookups for both views and bound invoice filter. All 4 failures preserved, same connection, diagnostic failure also safe, rollback on error and commit once on success.");
}
test().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
