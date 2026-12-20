import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

export const notFound = (req, _res, next) =>
  next(ApiError.notFound(`No route for ${req.method} ${req.originalUrl}`));

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, _next) => {
  let e = err;

  if (e?.name === 'ValidationError' && e?.errors) {
    e = ApiError.badRequest('Check the highlighted fields', {
      issues: Object.entries(e.errors).map(([path, v]) => ({ path, message: v.message })),
    });
  } else if (e?.name === 'CastError') {
    e = ApiError.badRequest(`Invalid ${e.path}`);
  } else if (e?.type === 'entity.too.large') {
    // body-parser rejected the body before any route saw it
    e = ApiError.tooLarge(
      `That file is larger than ${Math.round((e.limit || env.maxImageBytes) / 1024)} KB`
    );
  } else if (e?.type === 'entity.parse.failed') {
    e = ApiError.badRequest('That request body is not valid JSON');
  } else if (e?.type === 'encoding.unsupported') {
    e = ApiError.badRequest('Unsupported content encoding');
  } else if (e?.code === 11000) {
    e = ApiError.conflict('That already exists', { keys: Object.keys(e.keyPattern || {}) });
  } else if (!(e instanceof ApiError)) {
    e = Object.assign(ApiError.internal(e?.message || 'Something went wrong'), { cause: err });
  }

  if (e.status >= 500) {
    console.error('[error]', req.method, req.originalUrl, err);
  }

  res.status(e.status).json({
    error: {
      code: e.code,
      message: e.message,
      ...(e.details ? { details: e.details } : {}),
      ...(env.isProd || e.status < 500 ? {} : { stack: err?.stack }),
    },
  });
};
