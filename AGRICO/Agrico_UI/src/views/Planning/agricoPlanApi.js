import jwt from "jsonwebtoken";
import axiosAPI from "../../axiosAPI";
import serverDetails from "../../variables/serverDetails";
import { GetAuthorization } from "../../utils";
import { readAgricoResponse } from "./agricoApiResponse";

export async function planRequest(screen, action, body = {}) {
  const { accessToken, refreshToken } = await GetAuthorization();
  const { payload } = jwt.verify(refreshToken, serverDetails.REFRESH_KEY);
  serverDetails.PersonalNo = payload.id;
  serverDetails.Plant = payload.plant;
  serverDetails.Company = payload.company;

  const response = await axiosAPI.post(`api/${screen}/${action}`, body, {
    headers: { Authorization: "Bearer " + accessToken },
  });
  return readAgricoResponse(response, "Unable to complete the Agrico plan request.");
}
