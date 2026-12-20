import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const client = new OAuth2Client(env.googleClientId);

/** Verifies a Google Identity Services ID token and returns the profile. */
export async function verifyGoogleIdToken(idToken) {
  if (!env.googleClientId) {
    throw ApiError.internal('GOOGLE_CLIENT_ID is not configured on the server');
  }
  let ticket;
  try {
    ticket = await client.verifyIdToken({ idToken, audience: env.googleClientId });
  } catch {
    throw ApiError.unauthorized('Google sign-in failed, try again');
  }
  const p = ticket.getPayload();
  if (!p?.email) throw ApiError.unauthorized('Google did not share an email');
  if (!p.email_verified) throw ApiError.forbidden('Verify your Google email first');

  return {
    googleId: p.sub,
    email: String(p.email).toLowerCase(),
    name: p.name || p.given_name || p.email.split('@')[0],
    avatar: p.picture || '',
  };
}
