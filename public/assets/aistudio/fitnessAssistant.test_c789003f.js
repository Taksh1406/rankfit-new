const assert = require('node:assert/strict');
const test = require('node:test');
const ask = require('./fitnessAssistant');

const originalEndpoint = process.env.EXPO_PUBLIC_RANKFIT_ASSISTANT_URL;
const originalFetch = global.fetch;

test.afterEach(() => {
  global.fetch = originalFetch;
  if (originalEndpoint === undefined) {
    delete process.env.EXPO_PUBLIC_RANKFIT_ASSISTANT_URL;
  } else {
    process.env.EXPO_PUBLIC_RANKFIT_ASSISTANT_URL = originalEndpoint;
  }
});

test('does not send assistant input when no secure endpoint is configured', async () => {
  delete process.env.EXPO_PUBLIC_RANKFIT_ASSISTANT_URL;
  global.fetch = () => assert.fail('fetch should not be called');

  await assert.rejects(
    ask('private command'),
    /secure service endpoint is configured/,
  );
});

test('rejects non-HTTPS assistant endpoints without sending data', async () => {
  process.env.EXPO_PUBLIC_RANKFIT_ASSISTANT_URL = 'http://assistant.example/api';
  global.fetch = () => assert.fail('fetch should not be called');

  await assert.rejects(ask('private command'), /valid HTTPS URL/);
});

test('rejects malformed or credential-bearing assistant endpoints', async () => {
  global.fetch = () => assert.fail('fetch should not be called');
  for (const endpoint of [
    'https://:443/api',
    'https://user:pass@assistant.example/api',
    'https://assistant.example/api?key=secret',
  ]) {
    process.env.EXPO_PUBLIC_RANKFIT_ASSISTANT_URL = endpoint;
    await assert.rejects(ask('private command'), /valid HTTPS URL/);
  }
});

test('posts assistant input to the configured service and returns its JSON response', async () => {
  process.env.EXPO_PUBLIC_RANKFIT_ASSISTANT_URL = 'https://assistant.example/api';
  let request;
  global.fetch = async (url, options) => {
    request = {url, options};
    return {ok: true, status: 200, json: async () => ({action: 'unknown'})};
  };

  assert.deepEqual(await ask('log bench 60 kg'), {action: 'unknown'});
  assert.equal(request.url, 'https://assistant.example/api');
  assert.deepEqual(JSON.parse(request.options.body), {content: 'log bench 60 kg'});
  assert.equal(request.options.headers['x-api-key'], undefined);
});

test('does not expose service response details for failed requests', async () => {
  process.env.EXPO_PUBLIC_RANKFIT_ASSISTANT_URL = 'https://assistant.example/api';
  global.fetch = async () => ({
    ok: false,
    status: 503,
    json: async () => ({message: 'private upstream detail'}),
  });

  await assert.rejects(ask('private command'), error => {
    assert.match(error.message, /HTTP 503/);
    assert.doesNotMatch(error.message, /private upstream detail/);
    return true;
  });
});
