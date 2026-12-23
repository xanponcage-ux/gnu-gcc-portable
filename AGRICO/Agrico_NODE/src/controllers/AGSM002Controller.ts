import { Request, Response } from "express";
import AGSM002 from "../models/AGSM002Model";
import { agricoErrorMessage } from "../utils/agricoErrorMessage";
import { planRowLimit, PlanError, wholeNumber } from "../utils/agricoPlan";

function scheduleId(body: any): string {
  const id = body?.scheduleId;
  if (typeof id !== "string" || !/^[1-9]\d{0,37}$/.test(id)) {
    throw new PlanError("Select a valid schedule.");
  }
  return id;
}

function actionError(res: Response, error: unknown) {
  const message = agricoErrorMessage(error, "Unable to process the plan. Refresh the list before retrying.");
  if (error instanceof PlanError) return res.status(error.status).json({ message });
  if ((error as { errorNum?: number } | undefined)?.errorNum === 54) {
    return res.status(409).json({ message });
  }
  console.error("AGSM002 action", error);
  return res.status(500).json({ message });
}

export async function pending(req: Request, res: Response) {
  try {
    const plans = await AGSM002.prototype.getPendingPlans();
    const { plant, canWrite } = res.locals.planAccess;
    return res.status(200).json({ plant, canWrite, plans });
  } catch (error) {
    console.error("AGSM002 pending", error);
    return res.status(500).json({ message: agricoErrorMessage(error, "Unable to load pending plans.") });
  }
}

export async function save(req: Request, res: Response) {
  try {
    const id = scheduleId(req.body);
    const rows = req.body.rows;
    if (!Array.isArray(rows) || !rows.length || rows.length > planRowLimit) {
      throw new PlanError("Provide the material rows for the plan.");
    }
    const seen = new Set<number>();
    const edits = rows.map(row => {
      const seq = wholeNumber(row?.seq, "Sequence");
      if (seen.has(seq)) throw new PlanError("A plan row appears more than once.");
      seen.add(seq);
      return {
        seq,
        bundleSize: wholeNumber(row.bundleSize, `Bundle Size for row ${seq}`),
        quantity: wholeNumber(row.quantity, `Quantity for row ${seq}`),
      };
    });
    const result = await AGSM002.prototype.confirmPlan(id, edits, res.locals.planAccess.userId);
    return res.status(200).json(result);
  } catch (error) {
    return actionError(res, error);
  }
}

export async function reject(req: Request, res: Response) {
  try {
    const result = await AGSM002.prototype.rejectPlan(scheduleId(req.body), res.locals.planAccess.userId);
    return res.status(200).json(result);
  } catch (error) {
    return actionError(res, error);
  }
}
