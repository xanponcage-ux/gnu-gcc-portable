// Support the original error envelope as well as HTTP 200 application failures.
export function readAgricoResponse(response, fallback) {
  if (response?.error) {
    const body = response.error.response?.data;
    const message = body?.message ?? body?.error;
    throw new Error(typeof message === "string" && message.trim() ? message : fallback);
  }
  if (!response?.data || typeof response.data !== "object") throw new Error(fallback);
  if (response.data.Err || response.data.status === false) {
    throw new Error(response.data.Err || response.data.message || fallback);
  }
  return response.data;
}
