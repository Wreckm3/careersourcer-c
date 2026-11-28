import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PLANS, type Tier } from "@/lib/tiers";
import { getMpesaCheckoutStatus, startMpesaCheckout, type PaidTier } from "@/lib/payments";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";

// Payments stay unavailable until the operator explicitly enables verified checkout.
const checkoutEnabled = import.meta.env.VITE_MPESA_CHECKOUT_ENABLED === "true";

export default function Pricing() {
  const { user } = useAuth();
  return <PricingAccount key={user?.id ?? "signed-out"} />;
}

function PricingAccount() {
  const { user } = useAuth();
  const { tier: currentTier, refresh } = useSubscription();
  const [selected, setSelected] = useState<PaidTier>("professional");
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<"idle" | "pending" | "success" | "failed">("idle");
  const [message, setMessage] = useState("");
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkCycle, setCheckCycle] = useState(0);
  const submitting = useRef(false);
  const locked = state === "pending";

  useEffect(() => {
    if (state !== "pending" || !paymentId) return;
    let cancelled = false;
    let busy = false;
    let attempts = 0;
    const check = async () => {
      if (busy || cancelled || attempts >= 24) return;
      attempts++;
      busy = true;
      setChecking(true);
      let terminal = false;
      try {
        const status = await getMpesaCheckoutStatus(paymentId);
        if (cancelled) return;
        if (status === "success") {
          terminal = true;
          setState("success");
          setMessage("This payment is verified. Refreshing your subscription.");
          void refresh();
        } else if (status === "failed" || status === "cancelled" || status === "timeout") {
          terminal = true;
          setState("failed");
          setMessage(`Payment ${status}. Check your M-Pesa records before trying again.`);
        } else if (status === "unknown" || status === null) {
          setMessage("Payment is not confirmed. Do not pay again until support resolves it.");
        }
      } catch {
        if (!cancelled) setMessage("Payment status is unavailable. Do not pay again until it is confirmed.");
      } finally {
        busy = false;
        if (!cancelled) {
          setChecking(false);
          if (attempts >= 24 && !terminal) setMessage("Automatic status checks ended. Use Check payment status; do not pay again until confirmed.");
        }
      }
    };
    void check();
    const timer = window.setInterval(() => { void check(); }, 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [state, paymentId, checkCycle, refresh]);

  async function checkout() {
    if (!checkoutEnabled || locked || submitting.current) return;
    if (!user) { setState("failed"); setMessage("Please sign in before starting checkout."); return; }
    const attemptId = crypto.randomUUID();
    submitting.current = true;
    setPaymentId(null);
    setState("pending"); setMessage("Sending STK Push… approve the prompt on your phone.");
    try {
      const result = await startMpesaCheckout(selected, phone, attemptId);
      setPaymentId(result.paymentId);
      setState(result.status);
      setMessage(result.message || "Check your payment status before retrying.");
    } catch {
      setPaymentId(attemptId);
      setMessage("Checkout outcome is not confirmed. Check the payment status and your M-Pesa records before retrying.");
    } finally {
      submitting.current = false;
    }
  }

  return <main className="mx-auto max-w-6xl px-6 py-16 text-foreground">
    <h1 className="text-4xl font-bold">Choose your CareerSourcer plan</h1>
    <p className="mt-3 text-muted-foreground">{checkoutEnabled ? "Secure monthly billing with M-Pesa Express." : "Paid plans are not available during the beta. No payment is required to explore the free plan."}</p>
    <div className="mt-10 grid gap-6 md:grid-cols-4">
      {(Object.keys(PLANS) as Tier[]).map((id) => {
        const plan = PLANS[id]; const paid = id !== "free";
        return <button key={id} type="button" disabled={locked} onClick={() => paid && setSelected(id as PaidTier)} className={`rounded-xl border p-6 text-left ${selected === id ? "border-primary ring-2 ring-primary/30" : "border-border"}`}>
          <h2 className="text-xl font-semibold">{plan.name}</h2><p className="mt-2 text-2xl font-bold">{plan.priceDisplay}</p><p className="mt-2 text-sm text-muted-foreground">{plan.tagline}</p>
          <p className="mt-4 text-sm">{currentTier === id ? "Current plan" : paid ? checkoutEnabled ? plan.ctaLabel : "Coming soon" : "Included"}</p>
        </button>;
      })}
    </div>
    {checkoutEnabled && selected && <section className="mt-10 max-w-md rounded-xl border border-border p-6"><h2 className="text-xl font-semibold">Pay with M-Pesa</h2><label className="mt-4 block text-sm">Kenyan M-Pesa number<input disabled={locked} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XXXXXXXX" className="mt-2 w-full rounded-md border bg-background px-3 py-2" inputMode="tel" /></label><button type="button" onClick={() => void checkout()} disabled={locked} className="mt-4 w-full rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-60">{state === "pending" ? "Waiting for payment…" : `Pay KSh ${PLANS[selected].priceKes}`}</button>{locked && paymentId && <button type="button" disabled={checking} onClick={() => setCheckCycle(value => value + 1)} className="mt-2 text-sm underline">Check payment status</button>}{paymentId && <p className="mt-2 break-all text-xs text-muted-foreground">Payment reference: {paymentId}</p>}{message && <p className={`mt-3 text-sm ${state === "failed" ? "text-destructive" : "text-muted-foreground"}`}>{message}</p>}{!user && <p className="mt-3 text-sm"> <Link className="underline" to="/auth">Sign in</Link> to continue.</p>}</section>}
  </main>;
}
