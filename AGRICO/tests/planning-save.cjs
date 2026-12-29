"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "../Agrico_NODE");
const load = createRequire(path.join(root, "package.json"));
load("ts-node").register({ transpileOnly: true, project: path.join(root, "tsconfig.json") });

function stub(name, exports) {
  const filename = load.resolve(name);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
}

const testTimestamp = "2026-12-29 08:09:10.123456";
const scheduleId = "548";
let calls;
let outcome;

const connection = {
  async execute(sql, bind, options) {
    assert.equal(options.autoCommit, false);
    if (sql.includes("stock.available_kg")) {
      assert.match(sql, /FROM V_MAKT\s+WHERE mandt = '600' AND matnr = stock\.material_no/);
      assert.match(sql, /FROM V_INPUT_COIL_AG/);
      assert.match(sql, /EIC_CD_STATUS = 'VF'/);
      assert.match(sql, /SUM\(EIC_MS_PIECE_ACTL\) \* 1000/);
      assert.equal(bind.plant, "4603");
      calls.push("stock");
      return { rows: [["001", "RM one", 2050], ["002", "RM two", 3000], ["003", "RM three", 4000]] };
    }
    if (sql.includes("SCH_SEQ.NEXTVAL")) {
      calls.push("sequence");
      return { rows: [[scheduleId, testTimestamp]] };
    }
    assert.equal(sql, "BEGIN AGRIDBA.A1AEB003(:plant, :scheduleId, :LS_OUT_FLAG); END;");
    assert.equal(bind.plant, "4603");
    assert.equal(bind.scheduleId, scheduleId);
    assert.equal(bind.LS_OUT_FLAG.dir, 3003);
    calls.push("procedure");
    return { outBinds: { LS_OUT_FLAG: outcome === "rejected" ? "N-Stock was reserved" : "Y-Staged" } };
  },
  async executeMany(sql, rows, options) {
    assert.equal(options.autoCommit, false);
    for (const row of rows) {
      assert.deepEqual(Object.keys(options.bindDefs).sort(), Object.keys(row).sort());
      assert.equal(row.batchTimestamp, testTimestamp);
      assert.equal(row.scheduleId, scheduleId);
      assert.equal(row.userId, "tester");
    }
    if (sql.includes("AGRIDBA.T_SCHEDULE_TEMP_AG")) {
      assert.match(sql, /TST_SHIFT_DN, TST_SCH_USER_DT/);
      assert.deepEqual(rows.map(row => [row.seq, row.materialNo, row.totalWeight, row.dayNight, row.dispatchDate]), [
        [1, "000001", 1000, "N", "2026-12-29"],
        [2, "000002", 1500, "D", "2026-12-30"],
      ]);
      calls.push("fg");
      return { rowsAffected: rows.length };
    }
    assert.match(sql, /AGRIDBA\.T_SCHEDULE_CONS_TEMP_AG/);
    assert.match(sql, /TCT_RM_QTY/);
    assert.deepEqual(rows.map(row => [row.seq, row.rmSeq, row.rmMaterialNo, row.rmQtyMt]), [
      [1, 1, "001", 1],
      [2, 1, "001", 1.05],
      [2, 2, "002", 0.45],
    ]);
    calls.push("rm");
    return { rowsAffected: outcome === "partial" ? rows.length - 1 : rows.length };
  },
  async commit() { calls.push("commit"); },
  async rollback() { calls.push("rollback"); },
  async close() { calls.push("close"); },
};
stub("oracledb", {
  initOracleClient() {},
  getPool: () => ({ getConnection: async () => connection }),
  NUMBER: 2010,
  STRING: 2001,
  BIND_OUT: 3003,
  OUT_FORMAT_ARRAY: 4001,
});
stub("./src/env", { deploy: "N" });
stub("express-ctx", { getValue: () => "mock-pool" });

const { parseScheduleUpload } = load("./src/utils/agricoPlan");
const { saveSchedule } = load("./src/repository/AGSM001Query");

const fgRow = (materialNo, totalWeight, rmMaterialNos) => ({
  materialNo, totalWeight, rmMaterialNos, description: "Sample FG", weightPerPiece: 10,
  bundleSize: 5, quantity: 100,
});
const upload = rawMaterials => parseScheduleUpload({
  scheduleDate: "2026-12-29",
  shift: "A",
  blocks: [
    {
      route: "First route", truckSize: 19, dayNight: "N", dispatchDate: "2026-12-29",
      rows: [fgRow("000001", 1000, ["001"])],
    },
    {
      route: "Second route", truckSize: 25.25, dayNight: "D", dispatchDate: "2026-12-30",
      rows: [fgRow("000002", 1500, rawMaterials)],
    },
  ],
});

async function main() {
  const valid = upload(["001", "002"]);
  assert.match(valid.blocks[1].heading, /Second route 30-12-2026 \(25\.25 MT\) \(Day\)/);
  assert.throws(() => upload(["001", "001"]), /only once/);
  calls = [];
  assert.deepEqual(await saveSchedule(valid, "tester"), { scheduleId, rowCount: 2, message: "Staged" });
  assert.deepEqual(calls, ["stock", "sequence", "fg", "rm", "procedure", "commit", "close"]);

  calls = [];
  await assert.rejects(() => saveSchedule(upload(["001"]), "tester"), /450 kg/);
  assert.deepEqual(calls, ["stock", "rollback", "close"]);

  calls = [];
  await assert.rejects(() => saveSchedule(upload(["001", "002", "003"]), "tester"), /already covered/);
  assert.deepEqual(calls, ["stock", "rollback", "close"]);

  calls = [];
  outcome = "partial";
  await assert.rejects(() => saveSchedule(valid, "tester"), /Staged RM row count/);
  assert.deepEqual(calls, ["stock", "sequence", "fg", "rm", "rollback", "close"]);

  calls = [];
  outcome = "rejected";
  await assert.rejects(() => saveSchedule(valid, "tester"), /Stock was reserved/);
  assert.deepEqual(calls, ["stock", "sequence", "fg", "rm", "procedure", "rollback", "close"]);

  console.log("Planning save passed. Verified workbook-wide allocation, MT conversion, staging and rollback.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
