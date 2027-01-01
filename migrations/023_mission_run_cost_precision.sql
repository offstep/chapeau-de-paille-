-- 023: preserve micro-USD precision for orchestration run cost reporting.
-- 1 USD = 1,000,000 micro-USD; six decimal places avoid rounding small AI calls to zero.
ALTER TABLE public.orchestration_runs
  ALTER COLUMN cost_amount TYPE numeric(18,6)
  USING cost_amount::numeric(18,6);
