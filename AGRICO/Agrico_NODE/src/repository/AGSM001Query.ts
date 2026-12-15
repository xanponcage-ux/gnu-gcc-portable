import oracledb from "oracledb";
import query from "../infrastructure/database/querys";
import {
  agricoPlant,
  planHeadingLimit,
  ScheduleUpload,
  withPlanTransaction,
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

export function saveSchedule(upload: ScheduleUpload, userId: string) {
  return withPlanTransaction(async connection => {
    const scheduleIds: string[] = [];
    const rows = [];
    for (const block of upload.blocks) {
      const result = await connection.execute<[string]>(
        "SELECT TO_CHAR(SCH_SEQ.NEXTVAL, 'TM9') FROM DUAL",
        {},
        { outFormat: oracledb.OUT_FORMAT_ARRAY, autoCommit: false }
      );
      const scheduleId = result.rows?.[0]?.[0];
      if (!scheduleId) throw new Error("Schedule sequence returned no ID.");
      scheduleIds.push(scheduleId);

      for (const [index, row] of block.rows.entries()) {
        rows.push({
          plant: agricoPlant,
          scheduleDate: upload.scheduleDate,
          shift: upload.shift,
          scheduleId,
          seq: index + 1,
          heading: block.heading,
          route: block.route,
          truckSize: block.truckSize,
          userId,
          ...row,
        });
      }
    }

    const inserted = await connection.executeMany(
      `INSERT INTO V_SCHEDULE_AG (
         TSA_CD_PLANT, TSA_SCH_DT, TSA_SHIFT, TSA_SCH_ID, TSA_NO_MATNR,
         TSA_MATNR_DESC, TSA_SEQ, TSA_WT_PP, TSA_BUNDLE_SIZE, TSA_SCH_QNTY,
         TSA_TOT_BUNDLE, TSA_TOT_QNTY, TSA_CD_STATUS, TSA_CUST_ROUTE, TSA_TRUCK_SIZE,
         TSA_DISPATCH_HEADING, TSA_CRT_DT, TSA_CRT_BY, TSA_SCH_APPR_DT, TSA_SCH_APPR_BY,
         TSA_FINAL_BUNDLE_SIZE, TSA_FINAL_SCH_QNTY, TSA_FINAL_TOT_BUNDLE, TSA_FINAL_TOT_QNTY,
         TSA_UPD_DT, TSA_UPD_BY
       ) VALUES (
         :plant, TO_DATE(:scheduleDate, 'YYYY-MM-DD'), :shift, TO_NUMBER(:scheduleId),
         :materialNo, :description, :seq, :weightPerPiece, :bundleSize, :quantity,
         :totalBundles, :totalWeight, 'WC', :route, :truckSize, :heading, SYSDATE, :userId,
         NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
       )`,
      rows,
      {
        autoCommit: false,
        bindDefs: {
          plant: { type: oracledb.STRING, maxSize: 4 },
          scheduleDate: { type: oracledb.STRING, maxSize: 10 },
          shift: { type: oracledb.STRING, maxSize: 1 },
          scheduleId: { type: oracledb.STRING, maxSize: 38 },
          materialNo: { type: oracledb.STRING, maxSize: 40 },
          description: { type: oracledb.STRING, maxSize: 255 },
          seq: { type: oracledb.NUMBER },
          weightPerPiece: { type: oracledb.NUMBER },
          bundleSize: { type: oracledb.NUMBER },
          quantity: { type: oracledb.NUMBER },
          totalBundles: { type: oracledb.NUMBER },
          totalWeight: { type: oracledb.NUMBER },
          route: { type: oracledb.STRING, maxSize: planHeadingLimit },
          truckSize: { type: oracledb.NUMBER },
          heading: { type: oracledb.STRING, maxSize: planHeadingLimit },
          userId: { type: oracledb.STRING, maxSize: Buffer.byteLength(userId, "utf8") },
        },
      }
    );
    if (inserted.rowsAffected !== rows.length) throw new Error("Inserted row count did not match the schedule.");
    return { scheduleIds, rowCount: rows.length };
  });
}
