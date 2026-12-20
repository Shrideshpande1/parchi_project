import { ApiError } from '../utils/ApiError.js';

/**
 * validate({ body, query, params }) -- each value is a zod schema.
 * Parsed output replaces req.valid.<part>, so controllers never touch raw input.
 */
export const validate = (shapes) => (req, _res, next) => {
  req.valid = req.valid || {};
  for (const part of ['params', 'query', 'body']) {
    const schema = shapes[part];
    if (!schema) continue;
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      return next(
        ApiError.badRequest('Check the highlighted fields', {
          part,
          issues: result.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        })
      );
    }
    req.valid[part] = result.data;
  }
  return next();
};
