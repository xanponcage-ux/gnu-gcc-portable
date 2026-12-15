import { Router } from "express";
import * as controller from "../controllers/AGSM002Controller";
import authentication from "../middlewares/authenticationMiddleware";
import agricoPlanAccess from "../middlewares/agricoPlanAccess";

const AGSM002Route = Router();

AGSM002Route.post("/pending", authentication.bearer, agricoPlanAccess("AGSM002"), controller.pending);
AGSM002Route.post("/save", authentication.bearer, agricoPlanAccess("AGSM002", true), controller.save);
AGSM002Route.post("/reject", authentication.bearer, agricoPlanAccess("AGSM002", true), controller.reject);

export default AGSM002Route;
