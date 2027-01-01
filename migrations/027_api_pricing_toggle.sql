-- 027: API pricing is opt-in; missions remain usable when disabled.
BEGIN;
CREATE TABLE IF NOT EXISTS public.api_pricing_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.api_pricing_settings(singleton,enabled)
VALUES(true,false) ON CONFLICT(singleton) DO NOTHING;
REVOKE ALL ON public.api_pricing_settings FROM PUBLIC;
COMMIT;
