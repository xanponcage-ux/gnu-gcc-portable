import env, { GetIp } from "./env";
import { App } from "./app";

let app = new App();

console.log("Detected IP:", GetIp());
console.log("Deploy Flag:", env.deploy);
console.log("App Port:", env.appport);

if (env.deploy == "N") {
  console.log("Starting HTTP server");
  app.localhost_listen();
} else {
  console.log("Starting HTTPS server");
  app.listen();
}
