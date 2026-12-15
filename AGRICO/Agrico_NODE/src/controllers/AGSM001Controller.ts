import { Request, Response } from "express";
import AGSM001 from "../models/AGSM001Model";
import { getDispatchSubject, sendDispatchMail } from "../utils/agricoDispatchMail";
import { parseScheduleUpload, PlanError } from "../utils/agricoPlan";

export async function defaults(req: Request, res: Response) {
  try {
    const filters = await AGSM001.prototype.getScheduleDefaults();
    const { plant, canWrite } = res.locals.planAccess;
    return res.status(200).json({ ...filters, plant, canWrite });
  } catch (error) {
    console.error("AGSM001 defaults", error);
    return res.status(500).json({ message: "Unable to load the Agrico schedule date and shift." });
  }
}

export async function save(req: Request, res: Response) {
  try {
    const upload = parseScheduleUpload(req.body);
    const subject = getDispatchSubject(req.body.subject, upload.blocks);
    const result = await AGSM001.prototype.saveSchedule(upload, res.locals.planAccess.userId);

    // Send only after Oracle commits. A mail failure must not prompt a duplicate upload.
    let mailSent = true;
    try {
      await sendDispatchMail(subject, upload.blocks);
    } catch (error) {
      console.error("AGSM001 dispatch email", error);
      mailSent = false;
    }

    return res.status(201).json({ ...result, mailSent });
  } catch (error) {
    if (error instanceof PlanError) return res.status(error.status).json({ message: error.message });
    console.error("AGSM001 save", error);
    return res.status(500).json({ message: "Unable to save the schedule. Check Plan Confirmation before retrying." });
  }
}
