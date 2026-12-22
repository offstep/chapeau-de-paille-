-- Mission-category routing policies. Policies are disabled until the President enables them.
CREATE TABLE IF NOT EXISTS ai_routing_policies (
  mission_category text PRIMARY KEY CHECK (length(trim(mission_category)) BETWEEN 1 AND 120),
  strategy text NOT NULL DEFAULT 'fixed' CHECK (strategy IN ('fixed','lowest_cost','best_quality','best_value','balanced')),
  primary_provider text,
  primary_model text,
  fallback_provider text,
  fallback_model text,
  failover_enabled boolean NOT NULL DEFAULT false,
  min_evaluation_samples integer NOT NULL DEFAULT 5 CHECK (min_evaluation_samples BETWEEN 1 AND 10000),
  enabled boolean NOT NULL DEFAULT false,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(primary_provider,primary_model) REFERENCES ai_model_catalog(provider,model),
  FOREIGN KEY(fallback_provider,fallback_model) REFERENCES ai_model_catalog(provider,model),
  CHECK ((primary_provider IS NULL AND primary_model IS NULL) OR (primary_provider IS NOT NULL AND primary_model IS NOT NULL)),
  CHECK ((fallback_provider IS NULL AND fallback_model IS NULL) OR (fallback_provider IS NOT NULL AND fallback_model IS NOT NULL)),
  CHECK (strategy <> 'fixed' OR (primary_provider IS NOT NULL AND primary_model IS NOT NULL)),
  CHECK (NOT failover_enabled OR (fallback_provider IS NOT NULL AND fallback_model IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_ai_routing_policies_enabled
  ON ai_routing_policies(enabled,mission_category);
