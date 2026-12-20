import { z } from 'zod';
import { locale } from './common.js';

export const googleLoginSchema = z.object({
  idToken: z.string().min(10, 'Google token missing'),
  locale: locale.optional(),
});

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    locale: locale.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

const email = z.string().trim().toLowerCase().email('Enter a valid email address');

// Long enough to be worth hashing, short enough that bcrypt's 72-byte limit
// never silently truncates it.
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters');

export const registerSchema = z.object({
  email,
  password,
  name: z.string().trim().min(1, 'Enter your name').max(80),
  locale: locale.optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(72),
  locale: locale.optional(),
});

export const setPasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72).optional(),
  newPassword: password,
});
