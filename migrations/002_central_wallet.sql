-- Phase 1: central shared wallet, auditable ledger and payment-method registry.
-- No card PAN, CVV, PIN, banking credentials or API secrets are stored here.
-- Balances are derived from the append-only ledger; never edited directly.

CREATE TABLE IF NOT EXISTS wallet_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  currency char(3) NOT NULL,
  label text NOT NULL DEFAULT 'Portefeuille central',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (currency)
);

CREATE TABLE IF NOT EXISTS wallet_payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  method_type text NOT NULL CHECK (method_type IN ('bank_transfer','bank_card','mobile_money','payment_provider','cash','other')),
  provider text NOT NULL,
  display_name text NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','pending_verification','active','suspended','retired')),
  external_reference text,
  supported_currencies char(3)[] NOT NULL DEFAULT '{}',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_account_id uuid NOT NULL REFERENCES wallet_accounts(id),
  transaction_type text NOT NULL CHECK (transaction_type IN ('deposit','payment','expense','refund','adjustment')),
  direction text NOT NULL CHECK (direction IN ('credit','debit')),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  description text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','posted','voided')),
  payment_method_id uuid REFERENCES wallet_payment_methods(id),
  external_reference text,
  idempotency_key text UNIQUE,
  related_request_id uuid,
  recorded_by text NOT NULL,
  approved_by text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wallet_funding_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by text NOT NULL,
  request_type text NOT NULL CHECK (request_type IN ('deposit','expense','payment','refund')),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL,
  reason text NOT NULL,
  beneficiary text,
  payment_method_id uuid REFERENCES wallet_payment_methods(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','executed','cancelled')),
  reviewed_by text,
  review_note text,
  reviewed_at timestamptz,
  transaction_id uuid REFERENCES wallet_transactions(id),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE wallet_transactions
  DROP CONSTRAINT IF EXISTS wallet_transactions_related_request_id_fkey;
ALTER TABLE wallet_transactions
  ADD CONSTRAINT wallet_transactions_related_request_id_fkey
  FOREIGN KEY (related_request_id) REFERENCES wallet_funding_requests(id);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_account_time
  ON wallet_transactions(wallet_account_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_status
  ON wallet_transactions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_requests_status
  ON wallet_funding_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_methods_status
  ON wallet_payment_methods(status, method_type);

CREATE OR REPLACE VIEW wallet_balances AS
SELECT
  a.id AS wallet_account_id,
  a.currency,
  a.label,
  a.status,
  COALESCE(SUM(
    CASE WHEN t.status = 'posted' AND t.direction = 'credit' THEN t.amount
         WHEN t.status = 'posted' AND t.direction = 'debit' THEN -t.amount
         ELSE 0 END
  ), 0)::numeric(18,2) AS balance
FROM wallet_accounts a
LEFT JOIN wallet_transactions t ON t.wallet_account_id = a.id
GROUP BY a.id, a.currency, a.label, a.status;

INSERT INTO wallet_accounts(currency, label)
VALUES ('EUR', 'Portefeuille central — EUR'), ('USD', 'Portefeuille central — USD'), ('XOF', 'Portefeuille central — XOF')
ON CONFLICT (currency) DO NOTHING;

INSERT INTO system_settings(key, value)
VALUES
  ('wallet_mode', '"internal_ledger_only"'::jsonb),
  ('wallet_external_payments_enabled', 'false'::jsonb),
  ('wallet_card_issuance_enabled', 'false'::jsonb),
  ('wallet_presidential_approval_required', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;
