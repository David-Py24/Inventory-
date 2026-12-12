-- Hardening: RLS does not apply to TRUNCATE, and the API roles never need these privileges.
REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
