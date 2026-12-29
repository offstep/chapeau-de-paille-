-- 020: Durable Pinterest Pin scheduling queue.
CREATE TABLE IF NOT EXISTS pinterest_scheduled_pins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id text NOT NULL,
  account_id uuid NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
  board_id text NOT NULL CHECK (board_id ~ '^[0-9]+$'),
  title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 100),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 800),
  image_url text NOT NULL CHECK (image_url ~ '^https://'),
  link text CHECK (link IS NULL OR link ~ '^https://'),
  alt_text text CHECK (alt_text IS NULL OR char_length(alt_text) <= 500),
  scheduled_for timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','publishing','published','failed','cancelled')),
  pin_id text,
  error_code text,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_pinterest_scheduled_due
  ON pinterest_scheduled_pins(status, scheduled_for)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_pinterest_scheduled_actor
  ON pinterest_scheduled_pins(actor_id, account_id, scheduled_for DESC);
