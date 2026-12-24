import { randomBytes } from "crypto";
import { deny, sessionReference, validateSession } from "../controllers/agricoSession";
import { Request, Response, NextFunction } from "express";
import { setValue } from "express-ctx";
import passport from "../controllers/StrategyAuthentication";
import tokens from "../controllers/token";
import UserModel from "../models/usersModel";
import jwt from "jsonwebtoken";
import env from "../env";

export default {
  local(req: Request, res: Response, next: any) {
    // passport.authenticate("local", { session: false }, (error, user, info) => {
passport.authenticate(
  "local",
  { session: false },
  (error: any, user: any, info: any) => {

      if (error) {
        return next(error);
      }
      req.user = user;
      return next();
    })(req, res, next);
  },

  bearer(req: any, res: Response, next: NextFunction) {
    passport.authenticate("bearer", { session: false }, (error: any, user: string, info: any) => {
      if (error instanceof jwt.TokenExpiredError) return deny(res, "ACCESS_TOKEN_EXPIRED");
      if (error || !user || !info?.sessionId) return deny(res, "ACCESS_TOKEN_INVALID");
      const activity = !req.path.endsWith("/checkPasswordExpiry");
      const requestId = randomBytes(10).toString("hex");
      res.set("X-Agrico-Request-Id", requestId);
      const ref = sessionReference(info.sessionId);
      const failure = validateSession(info.sessionId, user, activity);
      if (failure) {
        console.warn("Agrico session check", { requestId, ref, worker: process.pid, failure });
        return deny(res, failure);
      }
      setValue("agricoTrace", { requestId, ref });
      req.user = user;
      req.token = info.token;
      setValue("user", user + "_" + info.sessionId);
      return next();
    })(req, res, next);
  },
  none(req: any, res: Response, next: any) {
    next();
  },

  refresh(_req: Request, _res: Response, next: NextFunction) {
    // Legacy route hook. Refresh grants are checked and rotated by getNewToken.
    return next();
  },

  async verifyEmail(req: Request, res: Response, next: any) {
    try {
      const { token } = req.params;
      const id: any = await tokens.verifyEmail.verify(token);
      const user = await UserModel.prototype.getUserById(id);
      req.user = user;
      next();
    } catch (erro) {
      next(erro);
    }
  },
  async reader(req: Request, res: Response, next: any) {
    try {
      var ls_line = "";
      var user: any = req.user;

      var baseUrlArr = req.baseUrl.split("/");
      var page = baseUrlArr[2].toUpperCase();

      if (env.devMode == "Y") {
        //(user = "198447"), (page = "TSMCRMF001");
      }

      const authDetails: any = await UserModel.prototype.AuthDetails(
        user,
        page,
        ""
      );
      var PS_AUTH_DML = "N";
      var roles = authDetails.rows;
      if (roles && roles.length > 0) {
        var rolesFlat = roles.toString();
        if (rolesFlat.includes("RL_RW") || rolesFlat.includes("RL_R")) {
          PS_AUTH_DML = "Y";
        }
      }


      if (PS_AUTH_DML == "Y") {
        return next();
      } else {
        return res.status(401).json({ error: "Not Authorized" });
      }
    } catch (error) {
      next(error);
    }
  },
  async admin(req: Request, res: Response, next: any) {
    try {
      var ls_line = "";
      var user: any = req.user;

      var baseUrlArr = req.baseUrl.split("/");
      var page = baseUrlArr[2].toUpperCase();

      if (env.devMode == "Y") {
        //(user = "198447"), (page = "TSMCRMF001");
      }

      const authDetails: any = await UserModel.prototype.AuthDetails(
        user,
        page,
        ""
      );
      var PS_AUTH_DML = "N";
      var roles = authDetails.rows;
      if (roles && roles.length > 0) {
        var rolesFlat = roles.toString();
        if (rolesFlat.includes("RL_RW")) {
          PS_AUTH_DML = "Y";
        }
      }
      if (PS_AUTH_DML == "Y") {
        return next();
      } else {
        return res.status(401).json({ error: "Not Authorized" });
      }
    } catch (error) {
      next(error);
    }
  },
};
