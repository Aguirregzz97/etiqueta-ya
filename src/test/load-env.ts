// DB tests read DATABASE_URL from .env.local (never printed).
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: the DB tests skip themselves.
}
