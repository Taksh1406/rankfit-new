/**
 * RankFit AI Client for Expo / React Native
 * Calls your hosted RankFit Express backend so NO Gemini API key ever ships inside the mobile bundle.
 *
 * Usage:
 *   const parsed = await parseWorkoutCommand('https://YOUR-RANKFIT-URL', 'bench 70x8, 72.5x6 and ate a banana', recentExercises);
 *   const meal = await analyzeMealPhoto('https://YOUR-RANKFIT-URL', base64String, 'image/jpeg', 'half bowl');
 */

function buildHeaders(idToken) {
  const headers = {'Content-Type': 'application/json'};
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  return headers;
}

export async function parseWorkoutCommand(apiBaseUrl, command, recentExercises = [], idToken = '') {
  const url = `${String(apiBaseUrl).replace(/\/$/, '')}/api/ai/parse-command`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(idToken),
    body: JSON.stringify({command, recentExercises}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Command parse failed (${res.status}).`);
  }
  return data;
}

export async function analyzeMealPhoto(apiBaseUrl, imageBase64, mimeType = 'image/jpeg', note = '', idToken = '') {
  const url = `${String(apiBaseUrl).replace(/\/$/, '')}/api/ai/analyze-meal-photo`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(idToken),
    body: JSON.stringify({imageBase64, mimeType, note}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Meal photo analysis failed (${res.status}).`);
  }
  return data;
}

