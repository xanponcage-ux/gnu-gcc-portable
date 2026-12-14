// Agrico office configuration — explicit profiles

const local = {
  CHAVE_JWT: "4eab6260-ef82-46bb-9027-69fbbb31377f",

  API_KEY: "6cc0a083-237c-4947-ba25-afeb388e54e9",

  REFRESH_KEY: "9231f9cc-557c-4dd8-ac5c-babc20aad792",

  SCREEN_AUTH_KEY: "8e38c77d-ec78-481d-8658-8911d5a1e142",

  ORACLE: "6cc0a083-237c-4947-ba25-afeb388e54e9",

  JWT_KEY: "secret",

  appport: 5550,

  dbUri: "176.0.7.18:1521/EPATEST",

  saltWorkFactor: "10",

  accessTokenTtl: "15m",

  refreshTokenTtl: "1y",

  host: "176.0.7.18",

  port: 1521,

  database: "EPATEST",

  whitelistdUrl: ["*"],

  SOAP_URL: "https://tslapiadso.corp.tatasteel.com/FSSO/Service.asmx?WSDL",

  devMode: "N",

  deploy: "N",

  appserver: "LOCAL",

  pythonURL: "https://tsldev19.corp.tatasteel.com:8226",
};

const devAgrico = {
  CHAVE_JWT: "4eab6260-ef82-46bb-9027-69fbbb31377f",
  API_KEY: "6cc0a083-237c-4947-ba25-afeb388e54e9",
  REFRESH_KEY: "9231f9cc-557c-4dd8-ac5c-babc20aad792",
  SCREEN_AUTH_KEY: "8e38c77d-ec78-481d-8658-8911d5a1e142",
  ORACLE: "6cc0a083-237c-4947-ba25-afeb388e54e9",
  JWT_KEY: "secret",
  appport: 5550,
  dbUri: "176.0.7.18:1521/epatest", //QA
  saltWorkFactor: "10",
  accessTokenTtl: "15m",
  refreshTokenTtl: "1y",
  host: "176.0.7.18", //QA
  port: 1521,
  database: "epatest", //QA
  whitelistdUrl: ["https://mesdev.corp.tatasteel.com"],
  SOAP_URL: "https://tslapiadso.corp.tatasteel.com/FSSO/Service.asmx?WSDL",
  devMode: "N",
  deploy: "Y",
};

const prdAgrico = {
  CHAVE_JWT: "4eab6260-ef82-46bb-9027-69fbbb31377f",

  API_KEY: "6cc0a083-237c-4947-ba25-afeb388e54e9",

  REFRESH_KEY: "9231f9cc-557c-4dd8-ac5c-babc20aad792",

  SCREEN_AUTH_KEY: "8e38c77d-ec78-481d-8658-8911d5a1e142",

  ORACLE: "6cc0a083-237c-4947-ba25-afeb388e54e9",

  JWT_KEY: "secret",

  appport: 5554,

  dbUri: process.env.AGRINXT_PRD_DB_CONNECT_STRING!,

  saltWorkFactor: "10",

  accessTokenTtl: "15m",

  refreshTokenTtl: "1y",

  host: process.env.AGRINXT_PRD_DB_HOST || "",

  port: 1521,

  database: process.env.AGRINXT_PRD_DB_SERVICE!,

  whitelistdUrl: [process.env.AGRINXT_PRD_UI_ORIGIN!],

  SOAP_URL: "https://tslapiadso.corp.tatasteel.com/FSSO/Service.asmx?WSDL",

  hashRoute: "agrigomes",

  devMode: "N",

  deploy: "Y",

  appserver: "PRD",

  pythonURL: "https://tslaiappprd01.corp.tatasteel.com/aimlfptb",
  // Optional platform-specific paths (set these in your environment for Windows builds)
  AGRINXT_ORACLE_DRIVER_PATH: process.env.AGRINXT_ORACLE_DRIVER_PATH || "",
  AGRINXT_SSL_PATH: process.env.AGRINXT_SSL_PATH || "",
};

export const GetIp = () => {
  var interfaces = require("os").networkInterfaces();

  for (var devName in interfaces) {
    var iface = interfaces[devName];

    for (var i = 0; i < iface.length; i++) {
      var alias = iface[i];

      if (
        alias.family === "IPv4" &&
        alias.address !== "127.0.0.1" &&
        !alias.internal
      )
        return alias.address;
    }
  }

  return "0.0.0.0";
};

let varVal = "local";

if (
  GetIp() === "176.0.10.87" ||
  GetIp() === "176.0.10.94" ||
  GetIp() === "176.0.10.95"
) {
  varVal = "dev";
}
if (GetIp() === "176.0.15.247") {
  varVal = "uat";
}
if (!["local", "dev", "prd"].includes(varVal))
  throw new Error("Unknown Agrico environment: " + varVal);

const env = {
  ...(varVal === "local" && local),

  ...(varVal === "dev" && devAgrico),

  ...(varVal === "prd" && prdAgrico),
};

if (
  varVal === "prd" &&
  (!env.dbUri || !env.database || !env.whitelistdUrl?.[0])
) {
  throw new Error(
    "Configure the Agrico production database and UI origin before starting PRD"
  );
}

export default env;
