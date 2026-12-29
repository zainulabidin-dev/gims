// Dependency-free API security: headers + write rate guard.
// Rate counts are per-process (reset on serverless cold start); a scaled
// production deployment should also enforce limits at the platform edge.
export function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  next();
}

// Stricter guard for the credential endpoint: 10 attempts per 15 minutes
// per IP, so passwords cannot be guessed at speed.
export function authRateLimit() {
  const hits = new Map();
  const windowMs = 15 * 60 * 1000;
  const max = 10;
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || "unknown";
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      return res.status(429).json({ error: "Too many sign-in attempts. Please wait 15 minutes and try again." });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

export function writeRateLimit({ windowMs = 10 * 60 * 1000, max = 300 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || "unknown";
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      return res.status(429).json({ error: "Too many requests. Please wait a few minutes and try again." });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
