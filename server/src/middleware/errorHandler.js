export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Consistent error envelope: { error: string } with 400/401/403/404/409/
// 413/429 from HttpError and body-parser failures; 500s stay generic.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ error: 'A record with this unique value already exists.' });
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  return res.status(status).json({
    error: status >= 500 ? 'Something went wrong.' : err.message || 'Something went wrong.',
  });
}
