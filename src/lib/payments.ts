import { supabase } from "@/integrations/supabase/client";
import type { Tier } from "@/lib/tiers";

export type PaidTier = Exclude<Tier, "free">;

export async function startStripeCheckout(tier: PaidTier) {
  const { data, error } = await supabase.functions.invoke("create-checkout-session", { body: { tier } });
  if (error) throw error;
  if (!data?.url || typeof data.url !== "string") throw new Error("Checkout could not be started. Please try again.");
  window.location.assign(data.url);
}

/** M-Pesa activation is deliberately server-confirmed; an STK prompt is not a subscription. */
export async function startMpesaCheckout(tier: PaidTier, phoneNumber: string, attemptId: string) {
  const { data, error } = await supabase.functions.invoke("mpesa-stk-push", { body: { tier, phoneNumber, attemptId } });
  if (error) {
    const response: unknown = error.context;
    if (response instanceof Response) {
      const problem = await response.json().catch(() => null);
      if (problem?.status === "not_started" && typeof problem.error === "string") {
        return { paymentId: null, status: "failed" as const, message: problem.error };
      }
    }
    throw error;
  }
  if (!data || data.paymentId !== attemptId || !["pending", "failed"].includes(data.status)) {
    throw new Error("Payment outcome is unconfirmed. Check before retrying.");
  }
  return data as { paymentId: string; status: "pending" | "failed"; message: string };
}

export async function getMpesaCheckoutStatus(paymentId: string): Promise<"pending" | "success" | "failed" | "cancelled" | "timeout" | "unknown" | null> {
  // New migration RPC; regenerate Supabase types after deployment.
  const { data, error } = await supabase.rpc("get_mpesa_checkout_status" as never, { _payment_id: paymentId } as never);
  if (error) throw error;
  const status: unknown = data;
  if (status === "pending" || status === "success" || status === "failed" || status === "cancelled" || status === "timeout" || status === "unknown") return status;
  return null;
}
