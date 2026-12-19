async function ask(content) {
  const endpoint = process.env.EXPO_PUBLIC_RANKFIT_ASSISTANT_URL;
  if (!endpoint) {
    throw new Error('Fitness assistant is unavailable until a secure service endpoint is configured.');
  }
  let url;
  try {
    url = new URL(endpoint.trim());
  } catch {
    throw new Error('Fitness assistant service endpoint must be a valid HTTPS URL.');
  }
  if (
    url.protocol !== 'https:'
    || !url.hostname
    || url.username
    || url.password
    || url.search
    || url.hash
  ) {
    throw new Error('Fitness assistant service endpoint must be a valid HTTPS URL.');
  }

  const response = await fetch(url.toString(), {
    method: 'POST',
    headers: {'content-type': 'application/json', accept: 'application/json'},
    body: JSON.stringify({content}),
  });
  if (!response.ok) {
    throw new Error(`Fitness assistant service request failed (HTTP ${response.status}).`);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Fitness assistant service returned invalid JSON.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Fitness assistant service returned an invalid response.');
  }
  return data;
}

module.exports = ask;
