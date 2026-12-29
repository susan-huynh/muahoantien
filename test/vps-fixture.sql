-- Synthetic records for a disposable GitHub Actions database only.
\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE vivui_members (
  _id text PRIMARY KEY, code text UNIQUE NOT NULL, "invitedBy" text,
  username text UNIQUE, email text UNIQUE, "passwordHash" text
);
INSERT INTO vivui_members (_id, code, username) VALUES ('ci', 'MHT0123456789AB', 'fixture');
INSERT INTO wallet_accounts VALUES ('ci', 'Thử nghiệm', 'ci@example.invalid', now());
INSERT INTO customer_codes VALUES ('ci','MHT0123456789AB');
INSERT INTO shopee_links (customer_id, product_url, sub_id, created_at)
  VALUES ('ci','https://example.invalid/item','MHT0123456789AB',now());
INSERT INTO wallet_credits (order_id,customer_id,sale_date,amount)
  VALUES ('test-1','ci',current_date,40000);
INSERT INTO wallet_withdrawals (id,customer_id,request_key,amount,bank_last4,bank_details)
  VALUES (gen_random_uuid(),'ci',gen_random_uuid(),10000,'0000','synthetic');
COMMIT;
