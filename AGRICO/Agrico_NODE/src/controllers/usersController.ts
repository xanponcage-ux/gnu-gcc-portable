import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import UserModel from "../models/usersModel";
import { User } from "../typed/typed";
import tokens from "./token";
import soapHandeler from "../utils/soapHandeler";
import env from "../env";
import { setValue } from "express-ctx";
import oracledb from "oracledb";
var CryptoJS = require("crypto-js");
import transporter from "../mailler";

import {
  closePool,
  sessionId as generateSession,
  startSession,
  webClient,
} from "./agricoSession";
import { agricoErrorMessage } from "../utils/agricoErrorMessage";
export { getNewToken, logout } from "./agricoSession";

export const insertUser = async (req: Request, res: Response) => {
  const user: User = {
    name: req.body.name,
    email: req.body.email,
    passwordHash: req.body.passwordHash,
    abilitys: req.body.abilitys,
    photo: req.body.photo,
    emailVerify: req.body.emailVerify,
  };
  try {
    const id = await UserModel.prototype.insert(user);
    const token = tokens.verifyEmail.create(id);
    const address = generateAddress("/api/users/verify_email/", token);
    UserModel.prototype.sendEmail(address, user);
    return res.status(201).json({ message: "Inserido com sucesso" });
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const getUsers = async (req: Request, res: Response) => {
  try {
    const results = await UserModel.prototype.getUsers();
    return res.status(200).json(results);
  } catch (error) {
    // return res.status(400).json(error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const getUserById = async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  try {
    const results = await UserModel.prototype.getUserById("");
    return res.status(200).json(results);
  } catch (error) {
    //return res.status(400).json(error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const editUser = async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  const user: User = {
    name: req.body.name,
    email: req.body.email,
    passwordHash: req.body.passwordHash,
    abilitys: req.body.abilitys,
    photo: req.body.photo,
    emailVerify: req.body.emailVerify,
  };
  try {
    const results = await UserModel.prototype.editUser(req.body, id);
    return res.status(200).json(results);
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const deletetUser = async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  try {
    const results = await UserModel.prototype.deleteUser(id);
    return res.status(200).json(results);
  } catch (error) {
    return res.status(400).json(error);
  }
};

function openPool(user: string, password: string, id: string) {
  setValue("user", user + "_" + id);
  // poolMin=1 checks credentials without an extra standalone password attempt.
  return oracledb.createPool({
    user,
    password,
    connectString: env.dbUri as string,
    poolMin: 1,
    poolMax: 10,
    poolAlias: user + "_" + id,
  });
}

export const login = async (req: Request, res: Response) => {
  const sessionId = generateSession();
  let pending: oracledb.Pool | undefined;
  try {
    var t = "21144S3984CEF5c659C44ZCK37299B4208375IG7DC792A30";
    var key = CryptoJS.MD5(t).toString();
    var text = req.body.userDetails as string;
    var decrypted = JSON.parse(
      CryptoJS.TripleDES.decrypt(text, key).toString(CryptoJS.enc.Utf8)
    );
    const username = decrypted.username;
    const password = decrypted.password;
    if (!username || !password || !/^\d{6}$/.test(String(decrypted.passcode))) {
      return res.json({
        status: false,
        Err: "Enter your username, password and six-digit passcode.",
      });
    }
    pending = await openPool(username, password, sessionId);
    let passcodeDetails = await UserModel.prototype.getPasscode(
      username,
      "USR_PCODE_NEW_FL, AGRIDBA.F_PASS_DECRYPT(USR_PASSCODE)"
    );
    passcodeDetails.rows = passcodeDetails.rows?.[0];
    if (!passcodeDetails.rows)
      return res.json({ status: false, Err: "User not found" });
    if (passcodeDetails.rows[0] !== "N") {
      if (
        passcodeDetails.rows[1]?.toString() !== decrypted.passcode?.toString()
      ) {
        return res.status(200).json({
          status: false,
          Err: "Wrong Passcode",
        });
      } else if (!decrypted.newPasscode) {
        return res.status(200).json({
          status: false,
          Err: "NP-New passcode Required!",
        });
      } else if (!/^\d{6}$/.test(String(decrypted.newPasscode))) {
        return res.status(200).json({
          status: false,
          Err: "New Passcode Error",
        });
      } else {
        const results = await UserModel.prototype.updatePasscode(
          username,
          decrypted.newPasscode?.toString(),
          "N"
        );
        return res.status(200).json({
          status: true,
          message: "Passcode Updated Successfully",
        });
      }
    } else {
      if (
        passcodeDetails.rows[1]?.toString() !== decrypted.passcode?.toString()
      ) {
        return res.status(200).json({
          status: false,
          Err: "Wrong Passcode",
        });
      }
    }

    const results = await UserModel.prototype.getUserById(username);
    if (!results?.rows?.length)
      return res.json({ status: false, Err: "User not found" });
    const response = startSession(
      req,
      res,
      username,
      sessionId,
      pending,
      results
    );
    pending = undefined;
    return response;
  } catch (error: any) {
    console.error("Agrico sign-in", {
      worker: process.pid,
      code: error?.errorNum || error?.code || "failed",
    });
    const databaseError =
      error?.errorNum || /^ORA-\d{5}/.test(error?.name || "");
    return res.json({
      status: false,
      Err: databaseError
        ? agricoErrorMessage(error, "Sign-in failed.")
        : "Unable to sign in. Please contact support.",
    });
  } finally {
    await closePool(pending);
  }
};

export const verifyEmail = async (req: any, res: Response, next: any) => {
  try {
    const user = req.user;
    await UserModel.prototype.verifyEmail(user);
    res.status(200).json();
  } catch (error) {
    // next(error);
    return res.status(400).json({ error: "Bad request" });
  }
};

export const genaratePasscode = async (req: any, res: Response) => {
  let pending: oracledb.Pool | undefined;
  try {
    const sessionId = generateSession();
    var t = "21144S3984CEF5c659C44ZCK37299B4208375IG7DC792A30";
    var key = CryptoJS.MD5(t).toString();
    var text = req.body.userDetails as string;
    var decrypted = CryptoJS.TripleDES.decrypt(text, key).toString(
      CryptoJS.enc.Utf8
    );
    const separator = decrypted.indexOf(":");
    if (separator <= 0)
      return res.json({ status: false, Err: "Missing credentials." });
    const username = decrypted.slice(0, separator);
    const password = decrypted.slice(separator + 1);
    pending = await openPool(username, password, sessionId);
    let passcodeDetails = await UserModel.prototype.getPasscode(
      username,
      "USR_PCODE_NEW_FL, AGRIDBA.F_PASS_DECRYPT(USR_PASSCODE), USR_MAILID"
    );
    passcodeDetails = passcodeDetails.rows?.[0];
    if (!passcodeDetails)
      return res.json({ status: false, Err: "User not found" });
    if (req.body.isForgot) {
      if (
        !passcodeDetails[2]
          ?.toLowerCase()
          ?.match(
            /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|.(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
          )
      ) {
        // await UserModel.prototype.updatePasscode(username, '', '')
        return res.status(200).json({
          status: true,
          message: "Please generate your passcode for login.",
        });
      } else if (
        passcodeDetails[1] &&
        passcodeDetails[1]?.toString()?.length === 6
      ) {
        // Cancelling the dialog must leave the existing passcode valid.
        return res.status(200).json({
          status: true,
          message: "Enter a new six-digit passcode.",
        });
      } else {
        return res.status(200).json({
          status: false,
          Err: "Please generate your passcode!",
        });
      }
    } else {
      if (
        passcodeDetails[1] &&
        passcodeDetails[1]?.length === 6 &&
        !req.body.onReset
      ) {
        return res.status(200).json({
          status: false,
          Err: "Passcode is only Generated for first time!",
        });
      } else {
        if (!req.body.newPasscode) {
          return res.status(200).json({
            status: false,
            Err: "NP-New passcode Required!",
          });
        } else if (!/^\d{6}$/.test(String(req.body.newPasscode))) {
          return res.status(200).json({
            status: false,
            Err: "New Passcode Error",
          });
        } else {
          const newPasscode = req.body.newPasscode;
          const results = await UserModel.prototype.updatePasscode(
            username,
            newPasscode?.toString(),
            "N"
          );
          return res.status(200).json({
            status: true,
            message: "New Passcode Generated.",
          });
        }
      }
    }
  } catch (error: any) {
    return res.json({
      status: false,
      Err: agricoErrorMessage(error, "Could not generate passcode."),
    });
  } finally {
    await closePool(pending);
  }
};

export const resetPassword = async (req: any, res: Response) => {
  let pending: oracledb.Pool | undefined;
  try {
    const sessionId = generateSession();
    var key = "21144S3984CEF5c659C44ZCK37299B4208375IG7DC792A30";
    let requestedUserID: string = "";
    if (req.body.id) {
      requestedUserID = req.body.id;
    } else if (req.body.url && req.body.password) {
      var bytes = CryptoJS.AES.decrypt(req.body.url, key);
      var decryptedData = JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
      if (decryptedData?.valid && Date.now() < decryptedData?.valid) {
        requestedUserID = decryptedData.user;
      } else {
        return res.status(200).json({
          status: false,
          Err: "Not valid user!",
        });
      }
    }
    const username = "KHOPADMIN";
    const password = "mew_82dwa";
    try {
      pending = await openPool(username, password, sessionId);
      if (req.body.id) {
        let emailDetails = await UserModel.prototype.getPasscode(
          requestedUserID,
          "USR_MAILID"
        );
        emailDetails = emailDetails.rows?.[0];
        if (
          emailDetails?.[0]
            ?.toLowerCase()
            ?.match(
              /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|.(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
            )
        ) {
          var data = { user: requestedUserID, valid: Date.now() + 60000 * 15 };
          var ciphertext = CryptoJS.AES.encrypt(
            JSON.stringify(data),
            key
          ).toString();
          var WHITELISTURL: any = env.whitelistdUrl;
          const origin =
            WHITELISTURL?.[0]?.length > 10
              ? WHITELISTURL[0]
              : "http://localhost:3000";
          const resetUrl =
            origin +
            "/AGRICOMES/#/resetPassword/" +
            encodeURIComponent(ciphertext);
          const mailOptions = {
            from: "epaissupport@tatasteel.com", // sender address
            to: emailDetails[0], // list of receivers
            subject: "Agrico MES password reset",
            html: `<p><a href="${resetUrl}">Reset your Agrico MES password</a></p><p>This link is valid for 15 minutes.</p>`,
          };
          transporter().sendMail(mailOptions, function (error: any, info: any) {
            if (error) {
              return res.status(200).json({
                status: false,
                Err: error?.message?.toString(),
              });
            } else {
              return res.status(200).json({
                status: true,
                message: "Email sent successfully!",
              });
            }
          });
        } else {
          return res.status(200).json({
            status: false,
            Err: "Email ID missing!",
          });
        }
      } else if (req.body.url && req.body.password) {
        try {
          await UserModel.prototype.changePassword(
            requestedUserID,
            req.body.password
          );
          return res.status(200).json({
            status: true,
            message: "Password change successfully!",
          });
        } catch (error: any) {
          return res.status(200).json({
            status: false,
            Err: error?.message?.toString(),
          });
        }
      } else {
        return res.status(200).json({
          status: false,
          Err: "Wrong Param!",
        });
      }
    } catch (error: any) {
      return res.status(200).json({
        status: false,
        Err: error.message.split(": ")?.[0] ?? "Something went wrong",
      });
    }
  } catch (error: any) {
    return res.status(400).json({ Err: "Unable to reset your password." });
  } finally {
    await closePool(pending);
  }
};

export const screenAuth = async (req: Request, res: Response) => {
  try {
    const user = webClient(req) ? req.user : req.body.user;
    const permission = (code: string, access: string) =>
      webClient(req)
        ? { payload: { PS_AUTH_DML: code, LS_READ_WRITE_FLAG: access } }
        : encryptUserInfo(code, access);
    var page = req.body.page;
    var plantCd = req.body.plantCd;

    const authDetails: any = await UserModel.prototype.AuthDetails(
      user,
      page,
      plantCd
    );
    var PS_AUTH_DML = "N";

    var permisson = authDetails.outBinds;

    if (
      permisson.PS_AUTH_USER_SCR == "Y" &&
      permisson.PS_AUTH_USER_TSM == "Y"
    ) {
      PS_AUTH_DML = "Y";
      return res.json(permission(PS_AUTH_DML, permisson.LS_READ_WRITE_FLAG));
    }
    return res.json(permission("Z", ""));
  } catch (error) {
    console.log(error);
    return res
      .status(400)
      .json({
        message: agricoErrorMessage(error, "Could not check screen access."),
      });
  }
};

export const downTime = async (req: Request, res: Response) => {
  try {
    const results: any = await UserModel.prototype.downTime(req);
    return res.status(200).json(results);
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const execQueryScreenAccess = async (req: Request, res: Response) => {
  try {
    if (webClient(req)) req.body.user = req.user;
    const results: any = await UserModel.prototype.execQueryScreenAccess(req);
    return res.status(200).json(results);
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const execQuery = async (req: Request, res: Response) => {
  try {
    var salt = "21144S3984CEF5c659C44ZCK37299B4208375IG7DC792A30";
    var o = req.body.dt;

    o = decodeURI(o);
    if (salt && o.indexOf(salt) != 0)
      throw new Error("object cannot be decrypted");
    o = o.substring(salt.length).split("");
    for (var i = 0, l = o.length; i < l; i++)
      if (o[i] == "{") o[i] = "}";
      else if (o[i] == "}") o[i] = "{";
    var d = JSON.parse(o.join(""));

    let queryType = req.body.queryType;
    let qry = req.body.query;

    let dbUri = d.dbUri;
    let testId = d.testId;
    let testCode = d.testCode;

    setValue("userad", `${testId}`);
    setValue("userps", `${testCode}`);
    setValue("userdb", `${dbUri}`);
    if (queryType == "SelectOperation") {
      const results: any = await UserModel.prototype.execQuery(qry);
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
        obj.headerFilter = "input";
        obj.headerFilterPlaceholder = "search...";
        obj.hozAlign = "center";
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
    } else if (queryType == "ExecuteOperation") {
      const results: any = await UserModel.prototype.execQuery(qry);
      return res.status(200).json(results);
    } else if (queryType == "DECLARE") {
      const results: any = await UserModel.prototype.execQuery(qry);
      return res.status(200).json(results);
    }
    return res.status(200).json("queryType Not Matched");
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const confirmExecQuery = async (req: Request, res: Response) => {
  try {
    var salt = "21144S3984CEF5c659C44ZCK37299B4208375IG7DC792A30";
    var o = req.body.dt;

    o = decodeURI(o);
    if (salt && o.indexOf(salt) != 0)
      throw new Error("object cannot be decrypted");
    o = o.substring(salt.length).split("");
    for (var i = 0, l = o.length; i < l; i++)
      if (o[i] == "{") o[i] = "}";
      else if (o[i] == "}") o[i] = "{";
    var d = JSON.parse(o.join(""));

    let queryType = req.body.queryType;
    let qry = req.body.query;

    var a = qry.split(" ");
    var c = "";

    if (a[0].toUpperCase() == "UPDATE") {
      let result = qry?.toUpperCase()?.replace("UPDATE", "SELECT * FROM");
      let s = result?.toUpperCase()?.split("SET");
      var g = s[1]?.toUpperCase()?.split("WHERE");
      c = s[0] + " WHERE " + g[1];
    } else if (a[0].toUpperCase() == "DELETE") {
      let result = qry?.toUpperCase()?.replace("DELETE", "SELECT * FROM");
      c = result;
    }

    let dbUri = d.dbUri;
    let testId = d.testId;
    let testCode = d.testCode;

    setValue("userad", `${testId}`);
    setValue("userps", `${testCode}`);
    setValue("userdb", `${dbUri}`);

    if (queryType == "ExecuteOperation") {
      const results: any = await UserModel.prototype.confirmExecQuery(c);
      return res.status(200).json(results);
    }
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const testConnection = async (req: Request, res: Response) => {
  try {
    let dbUri = req.body.dbUri;
    let testId = req.body.testId;
    let testCode = req.body.testCode;
    setValue("userad", `${testId}`);
    setValue("userps", `${testCode}`);
    setValue("userdb", `${dbUri}`);

    const results: any = await UserModel.prototype.testConnection();
    return res.status(200).json(results);
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const checkPasswordExpiry = async (req: Request, res: Response) => {
  try {
    if (webClient(req)) req.body.user = req.user;
    const results: any = await UserModel.prototype.checkPasswordExpiry(req);
    return res.status(200).json(results.rows);
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const changePasswordDb = async (req: Request, res: Response) => {
  try {
    if (webClient(req)) req.body.user = req.user;
    const results: any = await UserModel.prototype.changePasswordDb(req);
    return res.status(200).json(results);
  } catch (error) {
    return res.status(400).json(error);
  }
};

export const test = async (req: Request, res: Response) => {
  try {
    return res.status(200).json("Test");
  } catch (error) {
    return res.status(400).json(error);
  }
};

const encryptUserInfo = (PS_AUTH_DML: any, LS_READ_WRITE_FLAG: any) => {
  const payload = {
    PS_AUTH_DML: PS_AUTH_DML,
    LS_READ_WRITE_FLAG: LS_READ_WRITE_FLAG,
  };

  // Create token
  const privateKey: any = env.SCREEN_AUTH_KEY;

  const token = jwt.sign(
    {
      payload,
      apikey: env.API_KEY,
      appName: "tsmmes",
      iat: Math.floor(Date.now() / 1000) - 60,
    },
    privateKey,
    {
      algorithm: "HS256",
      notBefore: 0,
      expiresIn: 300 * 1000,
      audience: "TSM_MES_API",
      issuer: "tslcrmmesProgram",
    }
  );
  return token;
};

const generateAddress = (route: string, token: string) => {
  const URL = "localhost:3000";
  return `${URL}${route}${token}`;
};
