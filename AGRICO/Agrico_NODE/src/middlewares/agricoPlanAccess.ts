import { NextFunction, Request, Response } from "express";
import CommonModel from "../models/CommonModel";
import UserModel from "../models/usersModel";
import { agricoErrorMessage } from "../utils/agricoErrorMessage";
import { agricoPlant } from "../utils/agricoPlan";

export default function agricoPlanAccess(screenId: "AGSM001" | "AGSM002", write = false) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const userId = String((req as Request & { user?: unknown }).user || "").trim();
    if (!userId) return res.status(401).json({ message: "Sign in to open this screen." });

    try {
      // Reuse the authorization routine used by the project's screenAuth API.
      const permissions = (await UserModel.prototype.AuthDetails(userId, screenId, agricoPlant)).outBinds;
      const canOpen = permissions?.PS_AUTH_USER_TSM === "Y" && permissions?.PS_AUTH_USER_SCR === "Y";
      const canWrite = permissions?.LS_READ_WRITE_FLAG === "RL_RW";
      if (!canOpen || (write && !canWrite)) {
        return res.status(403).json({ message: "You do not have permission for this action." });
      }

      const plants = await CommonModel.prototype.getGroupPlant(userId);
      const plant = plants.rows?.find((row: unknown[]) => String(row[1]) === agricoPlant);
      if (!plant) return res.status(403).json({ message: "You do not have access to Agrico plant 4603." });

      res.locals.planAccess = { userId, canWrite, plant: { value: agricoPlant, label: plant[0] } };
      return next();
    } catch (error) {
      console.error("Agrico plan authorization", error);
      return res.status(500).json({ message: agricoErrorMessage(error, "Unable to verify your Agrico access.") });
    }
  };
}
