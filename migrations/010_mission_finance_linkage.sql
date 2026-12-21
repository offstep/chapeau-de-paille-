-- Link recorded wallet expenses to missions so model profitability can be audited.
ALTER TABLE wallet_funding_requests
  ADD COLUMN IF NOT EXISTS mission_id uuid REFERENCES missions(id);
ALTER TABLE wallet_transactions
  ADD COLUMN IF NOT EXISTS mission_id uuid REFERENCES missions(id);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_mission_time
  ON wallet_transactions(mission_id,occurred_at DESC)
  WHERE mission_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wallet_requests_mission
  ON wallet_funding_requests(mission_id)
  WHERE mission_id IS NOT NULL;
