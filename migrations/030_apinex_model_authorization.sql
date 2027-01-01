-- 030: explicit President-controlled authorization for paid APInex models.
-- This setting is distinct from api_pricing_settings.enabled, which only
-- controls whether server-configured model prices are required for accounting.
BEGIN;

CREATE TABLE IF NOT EXISTS public.apinex_model_authorization (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  paid_models_enabled boolean NOT NULL DEFAULT false,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.apinex_model_authorization(singleton, paid_models_enabled)
VALUES (true, false)
ON CONFLICT (singleton) DO NOTHING;

REVOKE ALL ON public.apinex_model_authorization FROM PUBLIC;

COMMIT;
