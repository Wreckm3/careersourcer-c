import { handleCreateCheckoutSession } from "../supabase/functions/create-checkout-session/index.ts";
import { handleMpesaStkPush } from "../supabase/functions/mpesa-stk-push/index.ts";

async function assertDisabled(
  handler: (request: Request) => Promise<Response>,
  request: Request,
) {
  const response = await handler(request);
  if (response.status !== 503) throw new Error(`Expected 503, received ${response.status}`);
  const body = await response.json() as { code?: unknown };
  if (body.code !== "PAYMENT_COLLECTION_DISABLED") {
    throw new Error("Payment entry point did not return the hard-disabled code");
  }
}

Deno.test("Stripe checkout initiation is hard-disabled before authentication or provider setup", async () => {
  await assertDisabled(handleCreateCheckoutSession, new Request("https://example.test/checkout", {
    method: "POST",
    body: JSON.stringify({ tier: "professional" }),
  }));
});

Deno.test("M-Pesa checkout initiation is hard-disabled before authentication or provider setup", async () => {
  await assertDisabled(handleMpesaStkPush, new Request("https://example.test/mpesa", {
    method: "POST",
    body: JSON.stringify({ tier: "professional", phoneNumber: "0712345678" }),
  }));
});
