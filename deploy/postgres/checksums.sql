-- Per-table content checks, no raw rows or password hashes returned.
\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL DateStyle = 'ISO, YMD';
SET LOCAL search_path = pg_catalog;
-- Bound aggregate memory by hashing ordered batches of 1024 rows.
SELECT format($query$
  WITH rows AS (
    SELECT (row_number() OVER (ORDER BY %I::text COLLATE "C") - 1) / 1024 AS batch,
           encode(sha256(convert_to(to_jsonb(t)::text, 'UTF8')), 'hex') AS digest
    FROM public.%I t
  ), batches AS (
    SELECT batch, count(*) AS n,
           encode(sha256(convert_to(string_agg(digest, '' ORDER BY digest COLLATE "C"), 'UTF8')), 'hex') AS digest
    FROM rows GROUP BY batch
  )
  SELECT %L, coalesce(sum(n), 0),
         encode(sha256(convert_to(coalesce(string_agg(digest, '' ORDER BY batch), ''), 'UTF8')), 'hex')
  FROM batches;
$query$, pk, relation, relation)
FROM (VALUES
  ('wallet_sync','singleton'), ('wallet_credits','order_id'),
  ('wallet_withdrawals','id'), ('wallet_accounts','id'),
  ('customer_codes','customer_id'), ('shopee_links','id'),
  ('vivui_members','_id')
) AS expected(relation,pk) ORDER BY relation COLLATE "C"
\gexec
COMMIT;
