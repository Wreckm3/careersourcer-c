import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { classifyStkInitiation } from "../_shared/mpesa/initiation.ts";
import { isMpesaTier, MPESA_PRICES, normalizeMpesaPhone } from "../_shared/mpesa/payments.ts";
import { paymentCollectionEnabled } from "../_shared/payments/collection.ts";

type PaidTier = keyof typeof MPESA_PRICES;
type PaymentStatus = "pending" | "success" | "failed" | "cancelled" | "timeout" | "unknown";
type DatabaseJson = string | number | boolean | null | { [key: string]: DatabaseJson | undefined } | DatabaseJson[];
type MpesaPaymentRow = {
  id: string;
  user_id: string;
  tier: PaidTier;
  amount_kes: number;
  phone_number: string;
  status: PaymentStatus;
  merchant_request_id: string | null;
  checkout_request_id: string | null;
  mpesa_receipt_number: string | null;
  result_code: number | null;
  result_description: string | null;
  callback_payload: DatabaseJson | null;
  created_at: string;
  completed_at: string | null;
  initiation_response: DatabaseJson | null;
  initiation_response_code: string | null;
  initiation_response_description: string | null;
  customer_message: string | null;
  transaction_date: string | null;
  callback_phone_number: string | null;
  callback_amount_kes: number | null;
};
type MpesaDatabase = {
  public: {
    Tables: {
      mpesa_payments: {
        Row: MpesaPaymentRow;
        Insert: Pick<MpesaPaymentRow, "user_id" | "tier" | "amount_kes" | "phone_number"> &
          Partial<Omit<MpesaPaymentRow, "user_id" | "tier" | "amount_kes" | "phone_number">>;
        Update: Partial<MpesaPaymentRow>;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: { reserve_mpesa_checkout: { Args: { _user_id: string; _tier: PaidTier; _phone: string; _attempt_id: string }; Returns: string | null } };
    Enums: { subscription_tier: "free" | PaidTier };
    CompositeTypes: Record<never, never>;
  };
};
type MpesaClient = ReturnType<typeof createClient<MpesaDatabase>>;
const reply = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: corsHeaders });

function darajaBase() {
  return Deno.env.get("MPESA_ENV") === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke";
}

function timestamp() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).reduce<Record<string, string>>((out, part) => { if (part.type !== "literal") out[part.type] = part.value; return out; }, {});
  return `${parts.year}${parts.month}${parts.day}${parts.hour}${parts.minute}${parts.second}`;
}

async function accessToken(key: string, secret: string) {
  const result = await fetch(`${darajaBase()}/oauth/v1/generate?grant_type=client_credentials`, { signal: AbortSignal.timeout(10000), headers: { Authorization: `Basic ${btoa(`${key}:${secret}`)}` } });
  const data = await result.json().catch(() => null);
  if (!result.ok || typeof data?.access_token !== "string") throw new Error("Daraja authentication failed");
  return data.access_token as string;
}

export async function handleMpesaStkPush(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ status: "not_started", error: "Method not allowed." }, 405);
  if (!paymentCollectionEnabled) {
    return reply({ status: "not_started", code: "PAYMENT_COLLECTION_DISABLED", error: "Payment collection is not available in this release." }, 503);
  }
  let service: MpesaClient | null = null;
  let paymentId: string | null = null;
  let dispatchAttempted = false;
  try {
    const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !serviceKey) return reply({ status: "not_started", error: "M-Pesa checkout is not configured." }, 503);
    const auth = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false } });
    const { data: { user } } = await auth.auth.getUser();
    if (!user || user.is_anonymous) return reply({ status: "not_started", error: "Sign in before starting M-Pesa checkout." }, 401);
    // Public checkout is opt-in and cannot be enabled against the sandbox.
    if (Deno.env.get("MPESA_CHECKOUT_ENABLED") !== "true" || Deno.env.get("MPESA_ENV") !== "production") {
      return reply({ status: "not_started", error: "Paid subscriptions are not available during the beta." }, 503);
    }
    const body = await req.json().catch(() => null);
    const attemptId = body?.attemptId;
    if (typeof attemptId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attemptId)) return reply({ status: "not_started", error: "Invalid payment reference." }, 400);
    const tier = body?.tier;
    const phone = normalizeMpesaPhone(body?.phoneNumber);
    if (!isMpesaTier(tier)) return reply({ status: "not_started", error: "Invalid paid plan." }, 400);
    if (!phone) return reply({ status: "not_started", error: "Enter a valid Kenyan M-Pesa number." }, 400);
    const key = Deno.env.get("MPESA_CONSUMER_KEY"), secret = Deno.env.get("MPESA_CONSUMER_SECRET"), shortcode = Deno.env.get("MPESA_SHORTCODE"), passkey = Deno.env.get("MPESA_PASSKEY"), callbackUrl = Deno.env.get("MPESA_CALLBACK_URL"), callbackSecret = Deno.env.get("MPESA_CALLBACK_SECRET");
    if (!key || !secret || !shortcode || !passkey || !callbackUrl || !callbackSecret) return reply({ status: "not_started", error: "M-Pesa checkout is not configured." }, 503);
    service = createClient<MpesaDatabase>(url, serviceKey, { auth: { persistSession: false } });
    const amount = MPESA_PRICES[tier];
    const { data: reservedId, error: reservationError } = await service.rpc("reserve_mpesa_checkout", { _user_id: user.id, _tier: tier, _phone: phone, _attempt_id: attemptId });
    if (reservationError) return reply({ paymentId: attemptId, status: "pending", message: "Checkout reservation is unconfirmed. Check the status before trying again." }, 202);
    if (!reservedId) return reply({ status: "not_started", error: "Checkout is not available right now. Check any previous payment before trying again." }, 429);
    paymentId = reservedId;
    const time = timestamp(), callback = new URL(callbackUrl); callback.searchParams.set("token", callbackSecret);
    const access = await accessToken(key, secret);
    dispatchAttempted = true;
    const stk = await fetch(`${darajaBase()}/mpesa/stkpush/v1/processrequest`, { method: "POST", signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" }, body: JSON.stringify({ BusinessShortCode: shortcode, Password: btoa(`${shortcode}${passkey}${time}`), Timestamp: time, TransactionType: "CustomerPayBillOnline", Amount: amount, PartyA: phone, PartyB: shortcode, PhoneNumber: phone, CallBackURL: callback.toString(), AccountReference: `CS-${paymentId}`, TransactionDesc: `CareerSourcer ${tier} plan` }) });
    const data = await stk.json().catch(() => null);
    const { outcome, checkoutRequestId, merchantRequestId } = classifyStkInitiation(stk.ok, data);
    // A timeout, malformed reply, provider error, or failed persistence is not proof of non-payment.
    const rejected = outcome === "rejected";
    const { error: persistError } = await service.from("mpesa_payments").update({ merchant_request_id: merchantRequestId, checkout_request_id: checkoutRequestId, initiation_response: data, initiation_response_code: typeof data?.ResponseCode === "string" ? data.ResponseCode : null, initiation_response_description: typeof data?.ResponseDescription === "string" ? data.ResponseDescription : null, customer_message: typeof data?.CustomerMessage === "string" ? data.CustomerMessage : null, ...(rejected ? { status: "failed", result_description: "STK Push was rejected", completed_at: new Date().toISOString() } : {}) }).eq("id", paymentId).eq("status", "pending");
    if (persistError || outcome === "uncertain") return reply({ paymentId, status: "pending", message: "Payment outcome is not confirmed. Do not pay again until it is resolved." }, 202);
    if (rejected) return reply({ paymentId, status: "failed", message: "M-Pesa rejected the request. Check the number and wait before retrying." }, 200);
    return reply({ paymentId, status: "pending", message: "STK Push sent. Complete the prompt on your phone." }, 202);
  } catch (error) {
    if (service && paymentId && !dispatchAttempted) {
      const { error: markError } = await service.from("mpesa_payments").update({ status: "failed", result_description: "STK not dispatched", completed_at: new Date().toISOString() }).eq("id", paymentId).eq("status", "pending");
      if (!markError) return reply({ paymentId, status: "failed", message: "M-Pesa could not start the request." });
    }
    if (paymentId) return reply({ paymentId, status: "pending", message: "Payment outcome is not confirmed. Do not pay again until it is resolved." }, 202);
    console.error("M-Pesa STK Push failed", error instanceof Error ? error.name : "unknown");
    return reply({ status: "not_started", error: "M-Pesa checkout could not be started." }, 502);
  }
}

if (import.meta.main) Deno.serve(handleMpesaStkPush);
