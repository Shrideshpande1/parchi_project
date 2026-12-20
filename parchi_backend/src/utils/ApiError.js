export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
  static badRequest(msg = 'Bad request', details) { return new ApiError(400, 'bad_request', msg, details); }
  static unauthorized(msg = 'Not signed in') { return new ApiError(401, 'unauthorized', msg); }
  static forbidden(msg = 'Not allowed') { return new ApiError(403, 'forbidden', msg); }
  static notFound(msg = 'Not found') { return new ApiError(404, 'not_found', msg); }
  static conflict(msg = 'Conflict', details) { return new ApiError(409, 'conflict', msg, details); }
  static tooLarge(msg = 'That file is too large') { return new ApiError(413, 'payload_too_large', msg); }
  static tooMany(msg = 'Too many requests') { return new ApiError(429, 'too_many_requests', msg); }
  static internal(msg = 'Something went wrong') { return new ApiError(500, 'internal_error', msg); }
}
