// axiosAPI resolves failed HTTP requests with { error } instead of rejecting them.
export function readAgricoResponse(response, fallback) {
  if (response?.error) {
    const body = response.error.response?.data;
    const message = body?.message ?? body?.error;
    throw new Error(typeof message === "string" && message.trim() ? message : fallback);
  }
  if (!response?.data || typeof response.data !== "object") throw new Error(fallback);
  return response.data;
}
