import { Check } from "lucide-react";
import { PLANS, type Tier } from "@/lib/tiers";
import { useSubscription } from "@/hooks/useSubscription";
import { paymentCollectionEnabled } from "@/config/payments";

export default function Pricing() {
  const { tier: currentTier } = useSubscription();

  return (
    <main className="mx-auto max-w-6xl px-6 py-16 text-foreground">
      <header className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Atlas Freemium</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">A steadier way to explore your next skill.</h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">Explorer includes 100 Atlas credits each UTC month once public free access is formally opened. Until then, Atlas remains protected by the existing pilot, entitlement, age, and spending safeguards.</p>
        <p className="mt-3 text-sm font-medium text-muted-foreground">No payment or contribution is being collected in this release. Existing paid and Founder entitlements remain unchanged.</p>
      </header>

      <section className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-4" aria-label="CareerSourcer plan overview">
        {(Object.keys(PLANS) as Tier[]).map((id) => {
          const plan = PLANS[id];
          const isCurrent = currentTier === id;
          const isFree = id === "free";
          return (
            <article key={id} className={`relative flex min-h-full flex-col rounded-2xl border p-6 ${plan.highlight ? "border-primary/60 bg-primary/[0.03] shadow-sm" : "border-border bg-card"}`}>
              {plan.highlight && <span className="absolute right-4 top-4 rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary">Plan overview</span>}
              <h2 className="text-xl font-semibold">{plan.name}</h2>
              <p className="mt-2 text-2xl font-bold">{plan.priceDisplay}</p>
              <p className="mt-3 min-h-12 text-sm leading-6 text-muted-foreground">{plan.tagline}</p>
              <ul className="mt-5 space-y-3 text-sm leading-5 text-muted-foreground">
                {plan.features.map((feature) => <li key={feature} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{feature}</li>)}
              </ul>
              <p className="mt-6 border-t border-border pt-4 text-sm font-medium text-foreground">
                {isCurrent ? "Current plan" : isFree ? "Access opens only through the verified Atlas release gate" : "New paid purchases are paused"}
              </p>
            </article>
          );
        })}
      </section>

      {!paymentCollectionEnabled && (
        <section className="mt-10 max-w-3xl rounded-2xl border border-border bg-muted/30 p-6" aria-labelledby="support-careersourcer-title">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">Community</p>
          <h2 id="support-careersourcer-title" className="mt-2 text-xl font-semibold">Support CareerSourcer — contributions coming soon</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">This is an informational note only. There is no contribution button, payment form, collection detail, or checkout action while financial and release safeguards are being verified.</p>
        </section>
      )}
    </main>
  );
}
