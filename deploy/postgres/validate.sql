\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL DateStyle = 'ISO, YMD';
SELECT current_setting('server_version_num')::int / 10000 AS major;
SELECT extname, extversion FROM pg_extension ORDER BY 1;
SELECT format('SELECT %L AS relation, count(*) AS rows FROM %I.%I;', schemaname||'.'||tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname NOT IN ('information_schema','pg_catalog') AND schemaname !~ '^pg_' ORDER BY schemaname,tablename
\gexec
SELECT disputed,count(*),sum(amount) FROM wallet_credits GROUP BY 1 ORDER BY 1;
SELECT status,count(*),sum(amount),count(bank_details),count(transfer_reference)
FROM wallet_withdrawals GROUP BY 1 ORDER BY 1;
SELECT * FROM wallet_sync;
SELECT schemaname,sequencename,last_value FROM pg_sequences WHERE schemaname='public' ORDER BY 2;
SELECT count(*) AS invalid_indexes FROM pg_index WHERE NOT indisvalid;
COMMIT;
