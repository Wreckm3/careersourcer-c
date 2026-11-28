/** Provider acceptance is not payment settlement. Unclear responses are never proof of rejection. */
export function classifyStkInitiation(httpOk: boolean, response: unknown) {
  const data = response && typeof response === "object" ? response as Record<string, unknown> : {};
  const checkoutRequestId = typeof data.CheckoutRequestID === "string" && data.CheckoutRequestID.trim() ? data.CheckoutRequestID : null;
  const merchantRequestId = typeof data.MerchantRequestID === "string" && data.MerchantRequestID.trim() ? data.MerchantRequestID : null;
  const code = data.ResponseCode;
  const outcome = httpOk && code === "0" && checkoutRequestId && merchantRequestId ? "accepted"
    : httpOk && typeof code === "string" && /^[1-9][0-9]*$/.test(code) && !checkoutRequestId && !merchantRequestId ? "rejected"
    : "uncertain";
  return { outcome, checkoutRequestId, merchantRequestId } as const;
}
