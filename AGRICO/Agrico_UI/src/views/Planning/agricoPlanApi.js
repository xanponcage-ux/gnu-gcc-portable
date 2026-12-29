import axiosAPI from "agricoApi";
import { readAgricoResponse } from "./agricoApiResponse";

export async function planRequest(screen, action, body = {}) {
  const response = await axiosAPI.post(`api/${screen}/${action}`, body);
  try {
    return readAgricoResponse(response, "Unable to complete the Agrico plan request.");
  } catch (error) {
    error.status = response?.error?.response?.status;
    throw error;
  }
}
