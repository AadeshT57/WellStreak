export function sendSuccess(res, { status = 200, message = 'Request completed successfully', data = null, meta } = {}) {
  const body = { success: true, message, data };
  if (meta) body.meta = meta;
  return res.status(status).json(body);
}

export function sendError(res, { status = 500, message = 'An error occurred', errors = [], code } = {}) {
  const body = { success: false, message, errors };
  if (code) body.code = code;
  return res.status(status).json(body);
}
