export class ApiError extends Error {
  constructor(statusCode, message, { errors = [], code } = {}) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.code = code;
  }

  static badRequest(message = 'Bad request', errors = []) {
    return new ApiError(400, message, { errors });
  }
  static unauthorized(message = 'Authentication required', code) {
    return new ApiError(401, message, { code });
  }
  static forbidden(message = 'You do not have permission to perform this action', code) {
    return new ApiError(403, message, { code });
  }
  static notFound(message = 'Resource not found') {
    return new ApiError(404, message);
  }
  static conflict(message = 'Conflict') {
    return new ApiError(409, message);
  }
  static unavailable(message = 'Service unavailable') {
    return new ApiError(503, message);
  }
}
