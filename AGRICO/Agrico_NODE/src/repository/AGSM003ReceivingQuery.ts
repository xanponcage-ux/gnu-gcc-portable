import { randomInt } from "crypto";
import oracledb from "oracledb";
import { getValue } from "express-ctx";
import query from "../infrastructure/database/querys";

export interface ReceivingFilters {
  Plant: string;
  view: "intransit" | "received";
  invoiceDate: string;
  invoiceNo: string;
  deliveryNo: string;
  coilId: string;
}

export interface ReceivingRow {
  EIC_ID_MESSAGE: string;
  EIC_ID_COIL: string;
  EIC_NO_INVOICE: string;
  EIC_NO_DELIVERY: string;
}

export const getReceivingCoils = async (filters: ReceivingFilters) => {
  const received = filters.view === "received";
  const source = received ? "V_INPUT_COIL_AG" : "V_INPUT_COIL_INT_AG";
  const statusFilter = received ? "EIC_CD_STATUS = 'VF'" : "EIC_READ_FLAG = 'N'";
  let sql = `SELECT coils.*,
                    (SELECT MAX(status.CD_DESC) FROM V_CODES_AG status
                      WHERE status.CD_TYPE = 'AGRIST'
                        AND status.CD_VALUE = coils.EIC_CD_STATUS) AS STATUS_DESC,
                    (SELECT MAX(material.MAKTX) FROM V_MAKT material
                      WHERE material.MANDT = '600'
                        AND material.MATNR = TRIM(coils.EIC_NO_MATNR)) AS MATERIAL_DESC,
                    (SELECT MAX(plant.EPL_EPA_DESC) FROM V_EPA_PROC_LINE_AG plant
                      WHERE plant.EPL_CD_EPA = coils.EIC_CD_EPA) AS PLANT_NAME
               FROM ${source} coils
              WHERE EIC_CD_EPA = :Plant AND ${statusFilter}`;
  const binds: any = { Plant: filters.Plant };
  if (filters.invoiceDate) {
    sql +=
      " AND EIC_DT_INVOICE >= TO_DATE(:invoiceDate, 'YYYY-MM-DD') AND EIC_DT_INVOICE < TO_DATE(:invoiceDate, 'YYYY-MM-DD') + 1";
    binds.invoiceDate = filters.invoiceDate;
  }
  if (filters.invoiceNo) {
    sql += " AND EIC_NO_INVOICE = :invoiceNo";
    binds.invoiceNo = filters.invoiceNo;
  }
  if (filters.deliveryNo) {
    sql += " AND EIC_NO_DELIVERY = :deliveryNo";
    binds.deliveryNo = filters.deliveryNo;
  }
  if (filters.coilId) {
    sql += " AND EIC_ID_COIL = :coilId";
    binds.coilId = filters.coilId;
  }
  sql +=
    received
      ? " ORDER BY EIC_DT_INVOICE, EIC_ID_COIL"
      : " ORDER BY EIC_DT_INVOICE, EIC_ID_MESSAGE";
  return query.executeQuery(sql, binds);
};

// Inspect only the session that failed, before the transaction is rolled back.
// These details are restricted to the API log and never replace the original error.
async function receiptError(connection: oracledb.Connection, step: string, error: any): Promise<never> {
  if (error?.errorNum === 1031 || /^ORA-01031:/.test(error?.message || "")) {
    const details = { step, worker: process.pid, code: "ORA-01031" };
    try {
      const context = await query.executeQuery(
        `SELECT SYS_CONTEXT('USERENV','SESSION_USER') AS SESSION_USER_NAME,
                SYS_CONTEXT('USERENV','CURRENT_SCHEMA') AS SCHEMA_NAME,
                SYS_CONTEXT('USERENV','SERVICE_NAME') AS SERVICE_NAME,
                (SELECT LISTAGG(ROLE, ',') WITHIN GROUP (ORDER BY ROLE) FROM SESSION_ROLES) AS ENABLED_ROLES
           FROM DUAL`, {}, { connection, outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      console.error("Agrico AGSM003 privilege failure", {
        ...details, trace: getValue("agricoTrace"), database: context.rows?.[0],
      });
    } catch {
      console.error("Agrico AGSM003 privilege failure", details);
    }
  }
  throw error;
}

export const saveReceivingLot = async (
  Plant: string,
  invoiceNo: string,
  rows: ReceivingRow[],
  userId: string
) => {
  return query.withTransaction(async (connection) => {
    let transactionNo = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = randomInt(1000000000, 10000000000).toString();
      const existing = await query.executeQuery<[number]>(
        "SELECT COUNT(*) FROM V_RM_RECV_TEMP_AG WHERE CRT_TRANS_NO = :transactionNo",
        { transactionNo: candidate },
        { connection, outFormat: oracledb.OUT_FORMAT_ARRAY }
      ).catch(error => receiptError(connection, "check V_RM_RECV_TEMP_AG", error));
      if (Number(existing.rows?.[0]?.[0]) === 0) {
        transactionNo = candidate;
        break;
      }
    }
    if (!transactionNo)
      throw new Error(
        "Unable to allocate a receipt transaction. Please retry."
      );

    const stagedRows = [];
    // Re-read and lock each selected interface record. A stale selection must
    // never stage a row already processed by another user.
    for (const row of [...rows].sort((a, b) =>
      a.EIC_ID_MESSAGE.localeCompare(b.EIC_ID_MESSAGE)
    )) {
      const result = await query.executeQuery<
        [string, string, string, string | null]
      >(
        `SELECT EIC_ID_MESSAGE, EIC_ID_COIL, EIC_NO_INVOICE, EIC_NO_DELIVERY
           FROM V_INPUT_COIL_INT_AG
          WHERE EIC_CD_EPA = :Plant AND EIC_READ_FLAG = 'N'
            AND EIC_ID_MESSAGE = :messageId AND EIC_ID_COIL = :coilId
            AND EIC_NO_INVOICE = :invoiceNo
            AND NVL(EIC_NO_DELIVERY, ' ') = NVL(:deliveryNo, ' ')
          FOR UPDATE NOWAIT`,
        {
          Plant,
          invoiceNo,
          messageId: row.EIC_ID_MESSAGE,
          coilId: row.EIC_ID_COIL,
          deliveryNo: row.EIC_NO_DELIVERY,
        },
        { connection, outFormat: oracledb.OUT_FORMAT_ARRAY }
      ).catch(error => receiptError(connection, "lock V_INPUT_COIL_INT_AG", error));
      if (!result.rows || result.rows.length !== 1) {
        throw new Error(
          "A selected coil has changed or has already been received. Refresh the list."
        );
      }
      const source = result.rows[0];
      stagedRows.push({
        messageId: String(source[0]),
        coilId: String(source[1]),
        invoiceNo: String(source[2]),
        deliveryNo: source[3] == null ? null : String(source[3]),
        userId,
        transactionNo,
      });
    }

    await query.executeMany(
      `INSERT INTO V_RM_RECV_TEMP_AG
         (CRT_ID_MESSAGE, CRT_ID_COIL, CRT_INV_NO, CRT_DELV_NO, CRT_USER_ID, CRT_TRANS_NO)
       VALUES (:messageId, :coilId, :invoiceNo, :deliveryNo, :userId, :transactionNo)`,
      stagedRows,
      {
        connection,
        bindDefs: {
          messageId: { type: oracledb.STRING, maxSize: 30 },
          coilId: { type: oracledb.STRING, maxSize: 10 },
          invoiceNo: { type: oracledb.STRING, maxSize: 10 },
          deliveryNo: { type: oracledb.STRING, maxSize: 10 },
          userId: { type: oracledb.STRING, maxSize: 10 },
          transactionNo: { type: oracledb.STRING, maxSize: 10 },
        },
      }
    ).catch(error => receiptError(connection, "insert V_RM_RECV_TEMP_AG", error));
    const result = await query.executeQuery(
      "BEGIN AGRIDBA.A1AEB002(:ls_user, :ls_trn_no, :LS_OUT_FLAG); END;",
      {
        ls_user: userId,
        ls_trn_no: transactionNo,
        LS_OUT_FLAG: {
          type: oracledb.STRING,
          dir: oracledb.BIND_OUT,
          maxSize: 4000,
        },
      },
      { connection }
    ).catch(error => receiptError(connection, "call AGRIDBA.A1AEB002", error));
    const out = result.outBinds as { LS_OUT_FLAG?: string } | undefined;
    const flag = out?.LS_OUT_FLAG?.trim() || "";
    if (flag !== "Y" && !flag.startsWith("Y-")) {
      const message = flag.startsWith("N-") ? flag.slice(2).trim() : flag;
      throw new Error(
        message && message !== "N"
          ? message
          : "The receiving procedure did not confirm success."
      );
    }
    return {
      status: "Y",
      transactionNo,
      count: rows.length,
      message:
        flag === "Y"
          ? "Selected material received successfully"
          : flag.substring(2).trim(),
    };
  });
};
