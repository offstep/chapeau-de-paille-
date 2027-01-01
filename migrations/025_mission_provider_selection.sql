-- 025: persist mission provider selection and settle usage by the selected provider.
BEGIN;

ALTER TABLE public.missions
  ADD COLUMN IF NOT EXISTS ai_provider_connection_id uuid REFERENCES public.integration_connections(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS ai_provider_id text,
  ADD COLUMN IF NOT EXISTS ai_model text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.missions'::regclass
      AND conname='missions_ai_provider_selection_complete'
  ) THEN
    ALTER TABLE public.missions
      ADD CONSTRAINT missions_ai_provider_selection_complete
      CHECK (
        (ai_provider_connection_id IS NULL AND ai_provider_id IS NULL AND ai_model IS NULL)
        OR
        (ai_provider_connection_id IS NOT NULL AND ai_provider_id IS NOT NULL AND length(trim(ai_provider_id)) BETWEEN 1 AND 100
          AND ai_model IS NOT NULL AND length(trim(ai_model)) BETWEEN 1 AND 160)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_missions_ai_provider_connection
  ON public.missions(ai_provider_connection_id)
  WHERE ai_provider_connection_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.reserve_ai_usage_for_provider(
  p_agent_id uuid, p_provider text, p_model text, p_estimated_cost_micro_usd bigint, p_mission_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql AS $function$
DECLARE
  g public.ai_usage_global_budget%ROWTYPE;
  a public.ai_usage_agent_budgets%ROWTYPE;
  rid uuid;
  current_period date := date_trunc('month', current_date)::date;
  mission_budget numeric(14,2);
  mission_usage_micro_usd bigint;
  allowed_key text := p_provider || ':' || p_model;
BEGIN
  IF p_estimated_cost_micro_usd < 0 OR p_provider IS NULL OR length(trim(p_provider)) NOT BETWEEN 1 AND 100 OR
     p_model IS NULL OR length(trim(p_model)) = 0 THEN
    RAISE EXCEPTION 'Invalid provider AI usage reservation';
  END IF;
  SELECT * INTO g FROM public.ai_usage_global_budget WHERE singleton=true FOR UPDATE;
  IF NOT FOUND OR NOT g.enabled THEN RAISE EXCEPTION 'Global AI usage budget is disabled'; END IF;
  PERFORM 1 FROM public.agents WHERE id=p_agent_id AND status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agent is not active'; END IF;
  PERFORM 1 FROM public.agent_runtime_identities WHERE agent_id=p_agent_id AND status='active' FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM 1 FROM public.agent_service_credentials
    WHERE agent_id=p_agent_id AND revoked_at IS NULL AND expires_at>now()
    ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Agent runtime identity is not active'; END IF;
  END IF;
  SELECT * INTO a FROM public.ai_usage_agent_budgets WHERE agent_id=p_agent_id FOR UPDATE;
  IF NOT FOUND OR NOT a.enabled THEN RAISE EXCEPTION 'AI usage is disabled for this agent'; END IF;
  IF NOT (allowed_key=ANY(a.allowed_models)) AND NOT (p_provider='openai' AND p_model=ANY(a.allowed_models)) THEN
    RAISE EXCEPTION 'Model is not allowed for this agent';
  END IF;

  IF g.period_start <> current_period THEN
    UPDATE public.ai_usage_global_budget SET monthly_spent_micro_usd=0,period_start=current_period,updated_at=now() WHERE singleton=true;
    g.monthly_spent_micro_usd := 0;
    g.period_start := current_period;
  END IF;
  IF a.period_start <> current_period THEN
    UPDATE public.ai_usage_agent_budgets SET monthly_spent_micro_usd=0,period_start=current_period,updated_at=now() WHERE agent_id=p_agent_id;
    a.monthly_spent_micro_usd := 0;
    a.period_start := current_period;
  END IF;

  IF p_mission_id IS NOT NULL THEN
    SELECT budget_limit INTO mission_budget FROM public.missions WHERE id=p_mission_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Mission not found'; END IF;
    IF mission_budget IS NOT NULL AND mission_budget > 0 THEN
      SELECT COALESCE(SUM(COALESCE(actual_cost_micro_usd,estimated_cost_micro_usd)),0)
        INTO mission_usage_micro_usd
        FROM public.ai_usage_reservations
        WHERE mission_id=p_mission_id AND status IN ('reserved','settled');
      IF mission_usage_micro_usd + p_estimated_cost_micro_usd > ROUND(mission_budget*1000000)::bigint THEN
        RAISE EXCEPTION 'Mission AI usage budget exceeded';
      END IF;
    END IF;
  END IF;

  IF a.monthly_spent_micro_usd + a.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > a.monthly_limit_micro_usd THEN
    RAISE EXCEPTION 'Agent AI usage budget exceeded';
  END IF;
  UPDATE public.ai_usage_global_budget SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd,updated_at=now() WHERE singleton=true;
  UPDATE public.ai_usage_agent_budgets SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd,updated_at=now() WHERE agent_id=p_agent_id;
  INSERT INTO public.ai_usage_reservations(agent_id,mission_id,model,estimated_cost_micro_usd)
    VALUES(p_agent_id,p_mission_id,p_model,p_estimated_cost_micro_usd) RETURNING id INTO rid;
  RETURN rid;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.reserve_ai_usage_for_provider(uuid,text,text,bigint,uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.settle_ai_usage_reservation_for_provider(
  p_reservation_id uuid, p_provider text, p_input_tokens bigint, p_output_tokens bigint,
  p_input_cost_micro_usd bigint, p_output_cost_micro_usd bigint, p_provider_request_id text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  r public.ai_usage_reservations%ROWTYPE;
  total_cost bigint;
  request_ref text;
  current_period date := date_trunc('month', current_date)::date;
BEGIN
  IF p_provider IS NULL OR length(trim(p_provider)) NOT BETWEEN 1 AND 100 OR
     LEAST(p_input_tokens,p_output_tokens,p_input_cost_micro_usd,p_output_cost_micro_usd) < 0 THEN
    RAISE EXCEPTION 'Invalid provider AI usage values';
  END IF;
  SELECT * INTO r FROM public.ai_usage_reservations WHERE id=p_reservation_id FOR UPDATE;
  IF NOT FOUND OR r.status <> 'reserved' THEN RAISE EXCEPTION 'AI usage reservation is not open'; END IF;
  total_cost := p_input_cost_micro_usd + p_output_cost_micro_usd;
  request_ref := COALESCE(NULLIF(p_provider_request_id,''), r.id::text);

  UPDATE public.ai_usage_global_budget
    SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
        monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
        period_start=current_period, updated_at=now()
    WHERE singleton=true;
  UPDATE public.ai_usage_agent_budgets
    SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
        monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
        period_start=current_period, updated_at=now()
    WHERE agent_id=r.agent_id;

  INSERT INTO public.ai_usage_events(provider,model,agent_id,mission_id,input_tokens,output_tokens,cost_amount,currency,request_reference,metadata)
    VALUES(p_provider,r.model,r.agent_id::text,r.mission_id::text,p_input_tokens,p_output_tokens,
      total_cost::numeric/1000000,'USD',request_ref,jsonb_build_object('reservation_id',r.id,'cost_unit','micro_usd'));
  UPDATE public.ai_usage_reservations SET actual_cost_micro_usd=total_cost,status='settled',
    provider_request_id=p_provider_request_id,settled_at=now() WHERE id=p_reservation_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.settle_ai_usage_reservation_for_provider(uuid,text,bigint,bigint,bigint,bigint,text) FROM PUBLIC;

COMMIT;
