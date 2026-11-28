-- Apply through a CLI-generated migration after local CI validation.
-- These limits are conservative pilot defaults, not provider guarantees.
CREATE INDEX IF NOT EXISTS mpesa_payments_created_at_idx ON public.mpesa_payments(created_at);
CREATE INDEX IF NOT EXISTS mpesa_payments_user_created_idx ON public.mpesa_payments(user_id, created_at);
CREATE INDEX IF NOT EXISTS mpesa_payments_phone_created_idx ON public.mpesa_payments(phone_number, created_at);

-- Service-only RPC. The edge authenticates the account and normalizes the phone.
-- Lock and insert in one short database transaction; no provider request in the lock.
CREATE OR REPLACE FUNCTION public.reserve_mpesa_checkout(_user_id uuid, _tier public.subscription_tier, _phone text, _attempt_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE
  v_now timestamptz;
  v_amount integer := public.mpesa_plan_amount(_tier);
  v_id uuid;
BEGIN
  IF _user_id IS NULL OR _attempt_id IS NULL OR v_amount IS NULL OR _phone IS NULL OR _phone !~ '^254[17][0-9]{8}$' THEN
    RAISE EXCEPTION 'Invalid checkout reservation' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mpesa-checkout-admission:v1', 0));
  v_now := pg_catalog.clock_timestamp();
  -- Do not initiate a payment that the existing settlement guard would reject.
  IF EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id = _user_id
     AND s.provider = 'stripe' AND s.status IN ('active','trialing')
     AND (s.current_period_end IS NULL OR s.current_period_end > v_now)) THEN
    RETURN NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM public.mpesa_payments p WHERE p.created_at > v_now - interval '2 minutes'
       AND (p.user_id = _user_id OR p.phone_number = _phone))
     OR EXISTS (SELECT 1 FROM public.mpesa_payments p WHERE p.user_id = _user_id
       AND p.status IN ('pending','unknown'))
     OR EXISTS (SELECT 1 FROM public.mpesa_payments p WHERE p.phone_number = _phone
       AND p.status IN ('pending','unknown') AND p.created_at > v_now - interval '10 minutes')
     OR (SELECT count(*) FROM public.mpesa_payments p WHERE p.user_id = _user_id AND p.created_at > v_now - interval '1 hour') >= 3
     OR (SELECT count(*) FROM public.mpesa_payments p WHERE p.phone_number = _phone AND p.created_at > v_now - interval '1 hour') >= 3
     OR (SELECT count(*) FROM public.mpesa_payments p WHERE p.created_at > v_now - interval '1 minute') >= 30 THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.mpesa_payments(id,user_id,tier,amount_kes,phone_number,created_at)
    VALUES (_attempt_id,_user_id,_tier,v_amount,_phone,v_now)
    ON CONFLICT (id) DO NOTHING RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.reserve_mpesa_checkout(uuid,public.subscription_tier,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_mpesa_checkout(uuid,public.subscription_tier,text,uuid) TO service_role;

-- Return only the requesting account's payment state, not provider IDs or metadata.
CREATE OR REPLACE FUNCTION public.get_mpesa_checkout_status(_payment_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT CASE
    WHEN p.status = 'success' AND p.verified_at IS NOT NULL AND p.payment_period_key IS NOT NULL
      AND p.reconciliation_status = 'success' AND NULLIF(p.mpesa_receipt_number,'') IS NOT NULL
      AND p.provider_transaction_id = p.mpesa_receipt_number THEN 'success'
    WHEN p.status IN ('success','unknown') OR p.reconciliation_status = 'reversed' THEN 'unknown'
    ELSE p.status END
  FROM public.mpesa_payments p WHERE p.id = _payment_id AND p.user_id = auth.uid()
    AND coalesce(auth.jwt()->>'is_anonymous','false') = 'false';
$$;
REVOKE ALL ON FUNCTION public.get_mpesa_checkout_status(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_mpesa_checkout_status(uuid) TO authenticated;
