import { Request, Response } from "express";
import AGSM001 from "../models/AGSM001Model";
import { getDispatchSubject, sendDispatchMail } from "../utils/agricoDispatchMail";
import { agricoErrorMessage } from "../utils/agricoErrorMessage";
import { parseScheduleUpload, PlanError } from "../utils/agricoPlan";

export async function defaults(req: Request, res: Response) {
  try {
    const filters = await AGSM001.prototype.getScheduleDefaults();
    const { plant, canWrite } = res.locals.planAccess;
    return res.status(200).json({ ...filters, plant, canWrite });
  } catch (error) {
    console.error("AGSM001 defaults", error);
    return res.status(500).json({ message: agricoErrorMessage(error, "Unable to load the Agrico schedule date and shift.") });
  }
}

export async function rawMaterials(req: Request, res: Response) {
  try {
    const materials = await AGSM001.prototype.getRawMaterials();
    return res.status(200).json({ materials });
  } catch (error) {
    console.error("AGSM001 raw materials", error);
    return res.status(500).json({ message: agricoErrorMessage(error, "Unable to load raw material stock.") });
  }
}

export async function save(req: Request, res: Response) {
  try {
    const upload = parseScheduleUpload(req.body);
    const subject = getDispatchSubject(req.body.subject, upload.blocks);
    const result = await AGSM001.prototype.saveSchedule(upload, res.locals.planAccess.userId);

    // Send only after Oracle commits. A mail failure must not prompt a duplicate upload.
    let mailSent = true;
    let mailMessage: string | undefined;
    try {
      await sendDispatchMail(subject, upload.blocks);
    } catch (error) {
      console.error("AGSM001 dispatch email", error);
      mailSent = false;
      mailMessage = agricoErrorMessage(error, "") || undefined;
    }

    return res.status(201).json({ ...result, mailSent, mailMessage });
  } catch (error) {
    const status = error instanceof PlanError ? error.status : 500;
    if (status === 500) console.error("AGSM001 save", error);
    return res.status(status).json({ message: agricoErrorMessage(error, "Unable to save the schedule.") });
  }
}
