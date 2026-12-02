import { Request, Response } from "express";
import moment from "moment";
import LD0YS001 from "../models/LD0YS001Model";
import { Post } from "../typed/typed";
import { ResponceData } from "./LDSM016Controller";

export const getRmList = async (req: Request, res: Response) => {
  try {
    let status = req.body.status;
    const results: any = await LD0YS001.prototype.getRmList(status);
    console.log(results);
    console.log(await ResponceData(results));
    return res.status(200).json(await ResponceData(results));
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const getPipeWeight = async (req: Request, res: Response) => {
  try {
    let data = req.body;
    const results: any = await LD0YS001.prototype.getPipeWeight(data);
    return res.status(200).json(await ResponceData(results));
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const getPipeNoList = async (req: Request, res: Response) => {
  try {
    let status = req.body.status;
    let rmBatch = req.body.rmBatch;

    const results: any = await LD0YS001.prototype.getPipeNoList(
      rmBatch,
      status
    );
    console.log(results);
    console.log(await ResponceData(results));
    return res.status(200).json(await ResponceData(results));
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const getPipeId = async (req: Request, res: Response) => {
  try {
    const results: any = await LD0YS001.prototype.getPipeId(req.body);
    console.log(results);
    return res.status(200).json(await ResponceData(results));
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const getPipeInfo = async (req: Request, res: Response) => {
  try {
    const results: any = await LD0YS001.prototype.getPipeInfo(req.body);
    console.log(results);
    return res.status(200).json(await ResponceData(results));
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const getFillData = async (req: Request, res: Response) => {
  try {
    let status = req?.body?.status;
    let rmBatch = req?.body?.RM_BATCH;
    let pipeid = req?.body?.PIPE_NO;
    const results: any = await LD0YS001.prototype.getFillData(
      rmBatch,
      status,
      pipeid
    );
    const table: any = [];
    const header: any = [];
    const columns: any = [];
    const fullData: any = [];

    for (let i = 0; i < results.metaData.length; i++) {
      header.push((results.metaData[i].name as string).replace(/ /g, ""));
    }

    for (let i = 0; i < results.metaData.length; i++) {
      var obj: any = {};
      obj.title = results.metaData[i].name as string;
      obj.field = header[i];
      columns.push(obj);
    }

    for (let i = 0; i < results.rows.length; i++) {
      const arr = results.rows[i];
      var jsonObj: any = {};
      header.forEach((key: any, i: any) => (jsonObj[key] = arr[i]));
      table.push(jsonObj);
    }

    fullData.push(columns);
    fullData.push(table);
    return res.status(200).json(fullData);
  } catch (error) {
    console.log(error);
    return res.status(400).json(error);
  }
};

export const insertpipedetails = async (req: Request, res: Response) => {
  try {
    const { newReworkData } = req.body;

    const perPipeResults: Array<{
      pipeId: string;
      status: string;
      message: string;
    }> = [];

    const successfulPipes: string[] = [];

    for (let i = 0; i < newReworkData.length; i++) {
      const row = newReworkData[i];
      const pipeId = row?.pipeId ?? row?.PIPEID ?? "";

      try {
        // STEP 1 : TEMP INSERT
        const tempRes: any = await LD0YS001.prototype.tempInsert(row);

        const tempFlag = (
          tempRes?.outBinds?.LS_OUT_FLAG ??
          tempRes?.outBinds?.ls_out_flag ??
          ""
        ).toString();

        if (!tempFlag.startsWith("Y")) {
          const procedureMessage = tempFlag.replace(/^N-?/, "");

          return res.status(200).json({
            error: true,
            message:
              `Processing stopped. ` +
              `Successful Pipes: [${successfulPipes.join(", ")}]. ` +
              `Failed Pipe: ${pipeId}. ` +
              `Temp Insert Failed. ` +
              `Procedure Message: ${procedureMessage}`,
            perPipeResults,
          });
        }

        // STEP 2 : INSERT PIPE DETAILS
        const insertRes: any = await LD0YS001.prototype.insertPipeDetails(row);

        const insertFlag = (
          insertRes?.outBinds?.LS_OUT_FLAG ??
          insertRes?.outBinds?.ls_out_flag ??
          ""
        ).toString();

        if (!insertFlag.startsWith("Y")) {
          const procedureMessage = insertFlag.replace(/^N-?/, "");

          return res.status(200).json({
            error: true,
            message:
              `Processing stopped. ` +
              `Successful Pipes: [${successfulPipes.join(", ")}]. ` +
              `Failed Pipe: ${pipeId}. ` +
              `Insert Pipe Details Failed. ` +
              `Procedure Message: ${procedureMessage}`,
            perPipeResults,
          });
        }

        // BOTH STEPS SUCCESS
        successfulPipes.push(pipeId);

        perPipeResults.push({
          pipeId,
          status: "Y",
          message: insertFlag,
        });
      } catch (err: any) {
        return res.status(200).json({
          error: true,
          message:
            `Processing stopped. ` +
            `Successful Pipes: [${successfulPipes.join(", ")}]. ` +
            `Failed Pipe: ${pipeId}. ` +
            `Exception: ${err?.message ?? err}`,
          perPipeResults,
        });
      }
    }

    // ALL SUCCESS
    return res.status(200).json({
      error: false,
      overallFlag: "Y-SUCCESS",
      perPipeResults,
    });
  } catch (error) {
    console.log(error);
    return res.status(400).json(error);
  }
};
