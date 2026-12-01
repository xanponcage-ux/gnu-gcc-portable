import { Router } from "express";
import * as controller from "../controllers/LD01S012Controller";
import authenticationMiddleware from "../middlewares/authenticationMiddleware";

const LD01S012Route = Router();

LD01S012Route.route("/getList").post(
  authenticationMiddleware.bearer,
  controller.getList
);
LD01S012Route.route("/getMatNoList").post(
  authenticationMiddleware.bearer,
  controller.getMatNoList
);
LD01S012Route.route("/getWipOrders").post(
  authenticationMiddleware.bearer,
  controller.getWipOrders
);
export default LD01S012Route;

