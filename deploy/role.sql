-- Runs once, after the PostGIS image initializes the database.
\getenv app_password OUTRN_DB_PASSWORD
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE ROLE outrn LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
GRANT CONNECT ON DATABASE outrn TO outrn;
GRANT USAGE, CREATE ON SCHEMA public TO outrn;
