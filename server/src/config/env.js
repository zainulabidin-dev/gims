import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 4001),
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5174')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  mongoUri: process.env.MONGODB_URI || '',
};

// On Vercel the client is served from the same deployment; allow its
// production and preview origins for API calls.
for (const host of [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL]) {
  if (host) config.clientOrigins.push(`https://${host}`);
}
