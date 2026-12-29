import { Router } from "express";
import * as controller from "../controllers/AGSM001Controller";
import authentication from "../middlewares/authenticationMiddleware";
import agricoPlanAccess from "../middlewares/agricoPlanAccess";

const AGSM001Route = Router();

AGSM001Route.post("/defaults", authentication.bearer, agricoPlanAccess("AGSM001"), controller.defaults);
AGSM001Route.post("/rawMaterials", authentication.bearer, agricoPlanAccess("AGSM001"), controller.rawMaterials);
AGSM001Route.post("/save", authentication.bearer, agricoPlanAccess("AGSM001", true), controller.save);

export default AGSM001Route;
