# GIMS security

- Passwords are bcrypt-hashed; the session is a signed JWT in an httpOnly
  cookie (`SameSite=Lax`, `Secure` in production, 12h). The session is
  resolved against the live user store on every request, so deactivation or
  a role change takes effect immediately.
- No public registration. Admins create accounts; the first admin is seeded
  from `ADMIN_EMAIL` + `ADMIN_INITIAL_PASSWORD` (env only, never in code).
  Demo accounts exist only when `SEED_DEMO_ACCOUNTS` is enabled and are
  labelled demo everywhere.
- Authorisation and record scoping are enforced in the service layer on
  every method, not just in routes or UI: teachers cannot read fees or
  unassigned records; students can only read their own records and published
  results; self-promotion/demotion/deactivation is denied.
- Login is rate-limited (10/15min/IP), writes are rate-limited, request
  bodies are capped (256kb, 413), and cookie-authenticated writes pass a
  CSRF origin check. Security headers are set on API responses and
  `x-powered-by` is disabled.
- Secrets come from environment variables only (`MONGODB_URI`,
  `JWT_SECRET`, admin/demo credentials). `JWT_SECRET` is required in
  production; without it an ephemeral per-process secret is used and logins
  die on restart — the server logs a loud warning.
- CSV exports guard against spreadsheet formula injection. Audit logs record
  who changed what. Demo/sample data is labelled in the UI, PDFs and CSVs;
  fee payments are offline receipt records, never a payment-gateway claim.
