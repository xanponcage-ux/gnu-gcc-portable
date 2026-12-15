import jwt from "jsonwebtoken";
import axiosAPI from "../../axiosAPI";
import serverDetails from "../../variables/serverDetails";
import { GetAuthorization } from "../../utils";

export async function planRequest(screen, action, body = {}) {
  const { accessToken, refreshToken } = await GetAuthorization();
  const { payload } = jwt.verify(refreshToken, serverDetails.REFRESH_KEY);
  serverDetails.PersonalNo = payload.id;
  serverDetails.Plant = payload.plant;
  serverDetails.Company = payload.company;

  const response = await axiosAPI.post(`api/${screen}/${action}`, body, {
    headers: { Authorization: "Bearer " + accessToken },
  });
  if (response.error) {
    const error = response.error;
    throw new Error(error.response?.data?.message || "Unable to complete the Agrico plan request.");
  }
  return response.data;
}
