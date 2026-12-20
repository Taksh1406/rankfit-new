import {auth} from './firebase';

/**
 * Wrapper around fetch for protected /api/ai/* endpoints.
 * Automatically attaches the signed-in user's Firebase ID token as a Bearer header.
 */
export async function aiFetch(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to use AI features.');
  }
  const token = await user.getIdToken();
  return fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    signal,
  });
}
