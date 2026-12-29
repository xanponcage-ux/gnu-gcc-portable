import oracledb from "oracledb";
import query from "../infrastructure/database/querys";
import {
  agricoPlant,
  PlanError,
  RawMaterialStock,
  ScheduleUpload,
} from "../utils/agricoPlan";

export async function getScheduleDefaults() {
  const result = await query.executeQuery(
    `SELECT TO_CHAR(TRUNC(SYSDATE), 'YYYY-MM-DD') AS SCHEDULE_DATE,
            SUBSTR(F_TATADATE(SYSDATE), 1, 1) AS SHIFT
       FROM DUAL`
  );
  const [[scheduleDate, shift]] = result.rows;
  return { scheduleDate, shift };
}

export async function getRawMaterials(connection?: oracledb.Connection): Promise<RawMaterialStock[]> {
  // TCT_RM_QTY stores MT to three decimals, so allocate in whole kg.
  const { rows } = await query.executeQuery<[string, string | null, number]>(
    `SELECT stock.material_no,
            (SELECT MAX(maktx) FROM AGRIDBA.T_MAKT_AG
              WHERE mandt = '600' AND matnr = stock.material_no) AS material_desc,
            stock.available_kg
       FROM (
         SELECT TRIM(EIC_NO_MATNR) AS material_no,
                FLOOR(SUM(EIC_MS_PIECE_ACTL) * 1000) AS available_kg
           FROM V_INPUT_COIL_AG
          WHERE EIC_CD_EPA = :plant AND EIC_CD_STATUS = 'VF'
            AND TRIM(EIC_NO_MATNR) IS NOT NULL
          GROUP BY TRIM(EIC_NO_MATNR)
         HAVING FLOOR(SUM(EIC_MS_PIECE_ACTL) * 1000) > 0
       ) stock
      ORDER BY stock.material_no`,
    { plant: agricoPlant },
    { connection, outFormat: oracledb.OUT_FORMAT_ARRAY }
  );
  return (rows || []).map(([materialNo, description, availableKg]) => ({ materialNo, description, availableKg }));
}

function allocateRawMaterials(upload: ScheduleUpload, stock: RawMaterialStock[]) {
  const available = new Map(stock.map(row => [row.materialNo, row.availableKg]));
  return upload.blocks.flatMap(block => block.rows).flatMap((row, index) => {
    const seq = index + 1;
    let outstanding = row.totalWeight;
    const allocations = row.rmMaterialNos.map((materialNo, materialIndex) => {
      if (!outstanding) {
        throw new PlanError(`FG row ${seq} is already covered. Remove RM ${materialNo} from its sequence.`);
      }
      const balance = available.get(materialNo) ?? 0;
      if (balance <= 0) throw new PlanError(`FG row ${seq}. No stock remains for RM ${materialNo}.`, 409);
      const allocated = Math.min(outstanding, balance);
      outstanding -= allocated;
      available.set(materialNo, balance - allocated);
      return { seq, rmSeq: materialIndex + 1, rmMaterialNo: materialNo, rmQtyMt: allocated / 1000 };
    });
    if (outstanding) throw new PlanError(`FG row ${seq} needs another ${outstanding} kg of raw material.`, 409);
    return allocations;
  });
}

export function saveSchedule(upload: ScheduleUpload, userId: string) {
  if (Buffer.byteLength(userId, "utf8") > 10) {
    throw new PlanError("The signed-in user ID exceeds the 10-byte staging limit.");
  }

  return query.withTransaction(async connection => {
    const allocations = allocateRawMaterials(upload, await getRawMaterials(connection));
    const result = await query.executeQuery<[string, string]>(
      `SELECT TO_CHAR(SCH_SEQ.NEXTVAL, 'TM9'), TO_CHAR(SYSTIMESTAMP, 'YYYY-MM-DD HH24:MI:SS.FF6')
         FROM DUAL`,
      {},
      { connection, outFormat: oracledb.OUT_FORMAT_ARRAY }
    );
    const [scheduleId, batchTimestamp] = result.rows?.[0] ?? [];
    if (!scheduleId || !/^\d{1,10}$/.test(scheduleId) || !batchTimestamp || batchTimestamp.length !== 26) {
      throw new Error("Oracle did not return a valid schedule ID and staging timestamp.");
    }

    const uploadKey = { plant: agricoPlant, scheduleId, batchTimestamp, userId };
    let seq = 0;
    const rows = upload.blocks.flatMap(block => block.rows.map(row => ({
      ...uploadKey,
      scheduleDate: upload.scheduleDate,
      shift: upload.shift,
      seq: ++seq,
      route: block.route,
      truckSize: block.truckSize,
      dayNight: block.dayNight,
      dispatchDate: block.dispatchDate,
      materialNo: row.materialNo,
      description: row.description,
      weightPerPiece: row.weightPerPiece,
      bundleSize: row.bundleSize,
      quantity: row.quantity,
      totalBundles: row.totalBundles,
      totalWeight: row.totalWeight,
    })));

    const keyBindDefs = {
      batchTimestamp: { type: oracledb.STRING, maxSize: 26 },
      plant: { type: oracledb.STRING, maxSize: 4 },
      scheduleId: { type: oracledb.STRING, maxSize: 10 },
      userId: { type: oracledb.STRING, maxSize: 10 },
      seq: { type: oracledb.NUMBER },
    };
    const stagedSchedule = await query.executeMany(
      `INSERT INTO AGRIDBA.T_SCHEDULE_TEMP_AG (
         TST_TIMESTAMP, TST_CD_PLANT, TST_SCH_DT, TST_SHIFT, TST_SCH_ID, TST_NO_MATNR,
         TST_MATNR_DESC, TST_SEQ, TST_WT_PP, TST_BUNDLE_SIZE, TST_SCH_QNTY,
         TST_TOT_BUNDLE, TST_TOT_QNTY, TST_CD_STATUS, TST_CUST_ROUTE, TST_TRUCK_SIZE,
         TST_CRT_DT, TST_CRT_BY, TST_SHIFT_DN, TST_SCH_USER_DT
       ) VALUES (
         :batchTimestamp, :plant, TO_DATE(:scheduleDate, 'YYYY-MM-DD'), :shift, TO_NUMBER(:scheduleId),
         :materialNo, :description, :seq, :weightPerPiece, :bundleSize, :quantity,
         :totalBundles, :totalWeight, 'WC', :route, :truckSize, SYSDATE, :userId,
         :dayNight, TO_DATE(:dispatchDate, 'YYYY-MM-DD')
       )`,
      rows,
      {
        connection,
        bindDefs: {
          ...keyBindDefs,
          scheduleDate: { type: oracledb.STRING, maxSize: 10 },
          shift: { type: oracledb.STRING, maxSize: 1 },
          materialNo: { type: oracledb.STRING, maxSize: 18 },
          description: { type: oracledb.STRING, maxSize: 40 },
          weightPerPiece: { type: oracledb.NUMBER },
          bundleSize: { type: oracledb.NUMBER },
          quantity: { type: oracledb.NUMBER },
          totalBundles: { type: oracledb.NUMBER },
          totalWeight: { type: oracledb.NUMBER },
          route: { type: oracledb.STRING, maxSize: 60 },
          truckSize: { type: oracledb.NUMBER },
          dayNight: { type: oracledb.STRING, maxSize: 1 },
          dispatchDate: { type: oracledb.STRING, maxSize: 10 },
        },
      }
    );
    if (stagedSchedule.rowsAffected !== rows.length) throw new Error("Staged FG row count did not match the schedule.");

    const stagedConsumption = await query.executeMany(
      `INSERT INTO AGRIDBA.T_SCHEDULE_CONS_TEMP_AG (
         TCT_TIMESTAMP, TCT_CD_PLANT, TCT_SCH_ID, TCT_RM_NO_MATNR, TCT_SEQ_NO,
         TCT_RM_QTY, TCT_USER, TCT_RM_SEQ_NO
       ) VALUES (
         :batchTimestamp, :plant, TO_NUMBER(:scheduleId), :rmMaterialNo, :seq, :rmQtyMt, :userId, :rmSeq
       )`,
      allocations.map(row => ({ ...uploadKey, ...row })),
      {
        connection,
        bindDefs: {
          ...keyBindDefs,
          rmMaterialNo: { type: oracledb.STRING, maxSize: 18 },
          rmQtyMt: { type: oracledb.NUMBER },
          rmSeq: { type: oracledb.NUMBER },
        },
      }
    );
    if (stagedConsumption.rowsAffected !== allocations.length) {
      throw new Error("Staged RM row count did not match the schedule allocations.");
    }

    const procedure = await query.executeQuery(
      `BEGIN AGRIDBA.A1AEB003(:plant, :scheduleId, :LS_OUT_FLAG); END;`,
      {
        plant: agricoPlant,
        scheduleId,
        LS_OUT_FLAG: { type: oracledb.STRING, dir: oracledb.BIND_OUT, maxSize: 4000 },
      },
      { connection }
    );
    const out = procedure.outBinds as { LS_OUT_FLAG?: string } | undefined;
    const flag = out?.LS_OUT_FLAG?.trim() || "";
    if (flag !== "Y" && !flag.startsWith("Y-")) {
      const message = flag.startsWith("N-") ? flag.slice(2).trim() : flag;
      throw new PlanError(message && message !== "N" ? message : "The planning procedure did not confirm success.", 422);
    }
    return { scheduleId, rowCount: rows.length, message: flag.slice(2).trim() || "Schedule saved successfully." };
  });
}
