export function notFoundHandler(req, res, next) {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ status: 'error', message: `Endpoint not found: ${req.method} ${req.path}` });
  }
  return next();
}

export function errorHandler(err, req, res, next) {
  console.error('[HP API Error]', err);
  if (err.name === 'ValidationError') {
    const msg = Object.values(err.errors)
      .map((e) => e.message)
      .join(' ');
    return res.status(400).json({ status: 'error', message: msg || 'Validation failed.' });
  }
  if (err.code === 11000) {
    return res.status(409).json({ status: 'error', message: 'Duplicate entry already exists.' });
  }
  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    status: 'error',
    message: err.message || 'Internal server error.',
  });
}
