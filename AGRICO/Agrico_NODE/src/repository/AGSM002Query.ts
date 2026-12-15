import { randomInt } from "crypto";
import oracledb from "oracledb";
import query from "../infrastructure/database/querys";
import {
  agricoPlant,
  calculateTotals,
  PlanError,
  PlanMaterial,
  withPlanTransaction,
} from "../utils/agricoPlan";

export interface PlanEdit {
  seq: number;
  bundleSize: number;
  quantity: number;
}

interface PendingPlan {
  scheduleId: string;
  heading: string;
  scheduleDate: string;
  shift: string;
  rows: Array<PlanMaterial & { seq: number }>;
}

const currentMonth = `TSA_SCH_DT >= TRUNC(SYSDATE, 'MM')
                     AND TSA_SCH_DT < ADD_MONTHS(TRUNC(SYSDATE, 'MM'), 1)`;

const planKey = `TSA_CD_PLANT = :plant AND TSA_SCH_ID = TO_NUMBER(:scheduleId)`;

export async function getPendingPlans(): Promise<PendingPlan[]> {
  const result = await query.executeQuery(
    `SELECT TO_CHAR(TSA_SCH_ID, 'TM9'), TSA_DISPATCH_HEADING,
            TO_CHAR(TSA_SCH_DT, 'YYYY-MM-DD'), TSA_SHIFT, TSA_SEQ, TSA_NO_MATNR,
            TSA_MATNR_DESC, TSA_WT_PP, TSA_BUNDLE_SIZE, TSA_SCH_QNTY, TSA_TOT_BUNDLE,
            TSA_TOT_QNTY, TSA_CUST_ROUTE, TSA_TRUCK_SIZE
       FROM V_SCHEDULE_AG
      WHERE TSA_CD_PLANT = :plant AND TSA_CD_STATUS = 'WC' AND ${currentMonth}
      ORDER BY TSA_SCH_DT DESC, TSA_SCH_ID DESC, TSA_SEQ`,
    { plant: agricoPlant }
  );

  const plans = new Map<string, PendingPlan>();
  for (const record of result.rows) {
    const [scheduleId, heading, scheduleDate, shift, seq, materialNo, description, weightPerPiece,
      bundleSize, quantity, totalBundles, totalWeight, route, truckSize] = record;
    let plan = plans.get(scheduleId);
    if (!plan) {
      plan = {
        scheduleId, scheduleDate, shift,
        heading: heading || [route, scheduleDate, truckSize && `(${truckSize} MT)`].filter(Boolean).join(" "),
        rows: [],
      };
      plans.set(scheduleId, plan);
    }
    plan.rows.push({ seq, materialNo, description, weightPerPiece, bundleSize, quantity, totalBundles, totalWeight });
  }
  return Array.from(plans.values());
}

async function lockPlan(connection: oracledb.Connection, scheduleId: string) {
  const result = await connection.execute<[number, number, string]>(
    `SELECT TSA_SEQ, TSA_WT_PP, TSA_CD_STATUS
       FROM V_SCHEDULE_AG
      WHERE ${planKey} AND ${currentMonth}
      ORDER BY TSA_SEQ
      FOR UPDATE NOWAIT`,
    { plant: agricoPlant, scheduleId },
    { outFormat: oracledb.OUT_FORMAT_ARRAY, autoCommit: false }
  );
  const rows = result.rows || [];
  const sequences = new Set(rows.map(row => row[0]));
  if (!rows.length || sequences.size !== rows.length || rows.some(row => row[2] !== "WC")) {
    throw new PlanError("This plan is no longer pending. Refresh the list.", 409);
  }
  return rows;
}

export function rejectPlan(scheduleId: string, userId: string) {
  return withPlanTransaction(async connection => {
    const rows = await lockPlan(connection, scheduleId);
    const result = await connection.execute(
      `UPDATE V_SCHEDULE_AG
          SET TSA_CD_STATUS = 'RJ', TSA_UPD_DT = SYSDATE, TSA_UPD_BY = :userId
        WHERE ${planKey} AND TSA_CD_STATUS = 'WC' AND ${currentMonth}`,
      { plant: agricoPlant, scheduleId, userId },
      { autoCommit: false }
    );
    if (result.rowsAffected !== rows.length) throw new PlanError("The plan changed. Refresh the list.", 409);
    return { rowCount: rows.length };
  });
}

export function confirmPlan(scheduleId: string, edits: PlanEdit[], userId: string) {
  return withPlanTransaction(async connection => {
    const rows = await lockPlan(connection, scheduleId);
    const editsBySeq = new Map(edits.map(edit => [edit.seq, edit]));
    if (rows.length !== edits.length || rows.some(row => !editsBySeq.has(row[0]))) {
      throw new PlanError("The plan rows have changed. Refresh the list.", 409);
    }

    const transactionNo = randomInt(1000000000, 10000000000).toString();
    const finalRows = rows.map(([seq, weightPerPiece]) => {
      const { bundleSize, quantity } = editsBySeq.get(seq)!;
      try {
        return {
          plant: agricoPlant, scheduleId, seq, userId, bundleSize, quantity,
          ...calculateTotals(weightPerPiece, bundleSize, quantity),
        };
      } catch (error) {
        if (!(error instanceof PlanError)) throw error;
        throw new PlanError(`Plan row ${seq}. ${error.message}`);
      }
    });
    const bindDefs = {
      plant: { type: oracledb.STRING, maxSize: 4 },
      scheduleId: { type: oracledb.STRING, maxSize: 38 },
      seq: { type: oracledb.NUMBER },
      userId: { type: oracledb.STRING, maxSize: Buffer.byteLength(userId, "utf8") },
      bundleSize: { type: oracledb.NUMBER },
      quantity: { type: oracledb.NUMBER },
      totalBundles: { type: oracledb.NUMBER },
      totalWeight: { type: oracledb.NUMBER },
    };

    // These two Oracle objects are the agreed sample integration points.
    const staged = await connection.executeMany(
      `INSERT INTO V_SCHEDULE_TEMP_AG (
         TST_TRANS_NO, TST_CD_PLANT, TST_SCH_ID, TST_SEQ, TST_USER_ID,
         TST_BUNDLE_SIZE, TST_SCH_QNTY, TST_TOT_BUNDLE, TST_TOT_QNTY
       ) VALUES (
         :transactionNo, :plant, TO_NUMBER(:scheduleId), :seq, :userId,
         :bundleSize, :quantity, :totalBundles, :totalWeight
       )`,
      finalRows.map(row => ({ ...row, transactionNo })),
      { autoCommit: false, bindDefs: { ...bindDefs, transactionNo: { type: oracledb.STRING, maxSize: 10 } } }
    );
    if (staged.rowsAffected !== finalRows.length) throw new Error("Staged row count did not match the plan.");

    const procedure = await connection.execute(
      `BEGIN
         AGRIDBA.P_AGR_PLAN_CONFIRM(:userId, :transactionNo, TO_NUMBER(:scheduleId), :KA_OUT_FLAG);
       END;`,
      {
        userId, transactionNo, scheduleId,
        KA_OUT_FLAG: { type: oracledb.STRING, dir: oracledb.BIND_OUT, maxSize: 500 },
      },
      { autoCommit: false }
    );
    const out = procedure.outBinds as { KA_OUT_FLAG?: string } | undefined;
    const flag = out?.KA_OUT_FLAG?.trim() || "";
    if (flag !== "Y" && !flag.startsWith("Y-")) {
      const message = flag.startsWith("N-") && flag.slice(2).trim();
      throw new PlanError(message || "The Oracle procedure did not confirm the plan.", 422);
    }

    const result = await connection.executeMany(
      `UPDATE V_SCHEDULE_AG
          SET TSA_CD_STATUS = 'CN', TSA_SCH_APPR_DT = SYSDATE, TSA_SCH_APPR_BY = :userId,
              TSA_FINAL_BUNDLE_SIZE = :bundleSize, TSA_FINAL_SCH_QNTY = :quantity,
              TSA_FINAL_TOT_BUNDLE = :totalBundles, TSA_FINAL_TOT_QNTY = :totalWeight,
              TSA_UPD_DT = SYSDATE, TSA_UPD_BY = :userId
        WHERE ${planKey} AND TSA_SEQ = :seq AND TSA_CD_STATUS = 'WC'`,
      finalRows,
      { autoCommit: false, bindDefs }
    );
    if (result.rowsAffected !== finalRows.length) throw new PlanError("The plan changed. Refresh the list.", 409);

    await connection.execute(
      `DELETE FROM V_SCHEDULE_TEMP_AG
        WHERE TST_TRANS_NO = :transactionNo AND TST_CD_PLANT = :plant
          AND TST_SCH_ID = TO_NUMBER(:scheduleId) AND TST_USER_ID = :userId`,
      { transactionNo, plant: agricoPlant, scheduleId, userId },
      { autoCommit: false }
    );

    return { rowCount: finalRows.length, transactionNo };
  });
}
