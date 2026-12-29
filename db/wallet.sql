BEGIN;

CREATE TABLE IF NOT EXISTS wallet_sync (
  singleton boolean PRIMARY KEY CHECK (singleton),
  checked_at bigint NOT NULL DEFAULT 0
);
INSERT INTO wallet_sync (singleton) VALUES (true) ON CONFLICT DO NOTHING;
ALTER TABLE wallet_sync ADD COLUMN IF NOT EXISTS frozen boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS wallet_credits (
  order_id text PRIMARY KEY,
  customer_id text NOT NULL,
  sale_date date NOT NULL,
  amount bigint NOT NULL CHECK (amount >= 0),
  disputed boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS wallet_credits_customer_idx ON wallet_credits (customer_id);

CREATE TABLE IF NOT EXISTS wallet_withdrawals (
  id uuid PRIMARY KEY,
  customer_id text NOT NULL,
  request_key uuid NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  bank_last4 text NOT NULL CHECK (bank_last4 ~ '^[0-9]{4}$'),
  bank_details text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'rejected')),
  transfer_reference text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (customer_id, request_key),
  CHECK ((status = 'pending') = (bank_details IS NOT NULL)),
  CHECK ((status = 'paid') = (transfer_reference IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS wallet_withdrawals_customer_idx ON wallet_withdrawals (customer_id, created_at DESC);
ALTER TABLE wallet_withdrawals ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE wallet_withdrawals ADD COLUMN IF NOT EXISTS approved_by text;
ALTER TABLE wallet_withdrawals ADD COLUMN IF NOT EXISTS resolved_by text;
ALTER TABLE wallet_withdrawals ADD COLUMN IF NOT EXISTS customer_name text;
CREATE INDEX IF NOT EXISTS wallet_withdrawals_queue_idx ON wallet_withdrawals (status, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS wallet_accounts (
  id text PRIMARY KEY,
  name text,
  email text NOT NULL,
  last_login timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_codes (
  customer_id text PRIMARY KEY,
  code text NOT NULL UNIQUE CHECK (code ~ '^MHT[0-9A-F]{12}$')
);

CREATE TABLE IF NOT EXISTS shopee_links (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id text NOT NULL,
  product_url text NOT NULL,
  sub_id text NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS shopee_links_customer_idx ON shopee_links (customer_id, created_at DESC, id DESC);

COMMIT;
