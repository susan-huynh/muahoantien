#!/bin/bash
(
set -eu
psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
\getenv password APP_DB_PASSWORD
CREATE ROLE mht LOGIN PASSWORD :'password';
SQL
)
