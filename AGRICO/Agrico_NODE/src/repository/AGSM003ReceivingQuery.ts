import { randomInt } from "crypto";
import { getValue } from "express-ctx";
import oracledb from "oracledb";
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
  // V_* names are the existing Agrico synonyms, not database views.
  let sql = filters.view === "received"
    ? "SELECT * FROM V_INPUT_COIL_AG WHERE EIC_READ_FLAG NOT LIKE 'N' AND EIC_CD_EPA = :Plant"
    : "SELECT * FROM V_INPUT_COIL_INT_AG WHERE EIC_READ_FLAG = 'N' AND EIC_CD_EPA = :Plant";
  const binds: any = { Plant: filters.Plant };
  if (filters.invoiceDate) {
    sql += " AND EIC_DT_INVOICE >= TO_DATE(:invoiceDate, 'YYYY-MM-DD') AND EIC_DT_INVOICE < TO_DATE(:invoiceDate, 'YYYY-MM-DD') + 1";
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
  sql += filters.view === "received"
    ? " ORDER BY EIC_DT_INVOICE, EIC_ID_COIL"
    : " ORDER BY EIC_DT_INVOICE, EIC_ID_MESSAGE";
  return query.executeQuery(sql, binds);
};

export const saveReceivingLot = async (
  Plant: string, invoiceNo: string, rows: ReceivingRow[], userId: string
) => {
  // Use the existing authenticated user's pool. Staging and the procedure must
  // share one connection; the shared query helper defaults to autoCommit=true.
  const connection = await oracledb.getPool(getValue("user")).getConnection();
  try {
    let transactionNo = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = randomInt(1000000000, 10000000000).toString();
      const existing = await connection.execute(
        "SELECT COUNT(*) FROM V_RM_RECV_TEMP_AG WHERE CRT_TRANS_NO = :transactionNo",
        { transactionNo: candidate }, { outFormat: oracledb.OUT_FORMAT_ARRAY, autoCommit: false }
      );
      if (Number((existing.rows as any[][])[0][0]) === 0) {
        transactionNo = candidate;
        break;
      }
    }
    if (!transactionNo) throw new Error("Unable to allocate a receipt transaction. Please retry.");

    const stagedRows: any[] = [];
    // Re-read and lock each selected interface record. A stale selection must
    // never stage a row already processed by another user.
    for (const row of [...rows].sort((a, b) => a.EIC_ID_MESSAGE.localeCompare(b.EIC_ID_MESSAGE))) {
      const result = await connection.execute(
        `SELECT EIC_ID_MESSAGE, EIC_ID_COIL, EIC_NO_INVOICE, EIC_NO_DELIVERY
           FROM V_INPUT_COIL_INT_AG
          WHERE EIC_CD_EPA = :Plant AND EIC_READ_FLAG = 'N'
            AND EIC_ID_MESSAGE = :messageId AND EIC_ID_COIL = :coilId
            AND EIC_NO_INVOICE = :invoiceNo
            AND NVL(EIC_NO_DELIVERY, ' ') = NVL(:deliveryNo, ' ')
          FOR UPDATE NOWAIT`,
        { Plant, invoiceNo, messageId: row.EIC_ID_MESSAGE,
          coilId: row.EIC_ID_COIL, deliveryNo: row.EIC_NO_DELIVERY },
        { outFormat: oracledb.OUT_FORMAT_ARRAY, autoCommit: false }
      );
      if (!result.rows || result.rows.length !== 1) {
        throw new Error("A selected coil has changed or has already been received. Refresh the list.");
      }
      const source = result.rows[0] as any[];
      stagedRows.push({ messageId: String(source[0]), coilId: String(source[1]), invoiceNo: String(source[2]),
        deliveryNo: source[3] == null ? null : String(source[3]), userId, transactionNo });
    }

    await connection.executeMany(
      `INSERT INTO V_RM_RECV_TEMP_AG
         (CRT_ID_MESSAGE, CRT_ID_COIL, CRT_INV_NO, CRT_DELV_NO, CRT_USER_ID, CRT_TRANS_NO)
       VALUES (:messageId, :coilId, :invoiceNo, :deliveryNo, :userId, :transactionNo)`,
      stagedRows,
      { autoCommit: false, bindDefs: {
        messageId: { type: oracledb.STRING, maxSize: 30 },
        coilId: { type: oracledb.STRING, maxSize: 10 },
        invoiceNo: { type: oracledb.STRING, maxSize: 10 },
        deliveryNo: { type: oracledb.STRING, maxSize: 10 },
        userId: { type: oracledb.STRING, maxSize: 10 },
        transactionNo: { type: oracledb.STRING, maxSize: 10 }
      } }
    );
    const result = await connection.execute(
      "BEGIN AGRIDBA.A1AEB002(:ls_user, :ls_trn_no, :LS_OUT_FLAG); END;",
      { ls_user: userId, ls_trn_no: transactionNo,
        LS_OUT_FLAG: { type: oracledb.STRING, dir: oracledb.BIND_OUT, maxSize: 4000 } },
      { autoCommit: false }
    );
    const flag = String((result.outBinds as any)?.LS_OUT_FLAG || "").trim();
    if (flag !== "Y" && !flag.startsWith("Y-")) {
      throw new Error(flag || "The receiving procedure did not confirm success.");
    }
    await connection.commit();
    return { status: "Y", transactionNo, count: rows.length,
      message: flag === "Y" ? "Selected material received successfully" : flag.substring(2).trim() };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.close();
  }
};
