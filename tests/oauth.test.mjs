import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequestGet as authenticate } from '../functions/api/cms/auth.js';
import { onRequestGet as callback } from '../functions/api/cms/callback.js';

const origin = 'https://example.pages.dev';
const env = {
  CMS_ORIGIN: origin,
  CMS_GITHUB_USER_IDS: '123, 456',
  GITHUB_CLIENT_ID: 'mock-client',
  GITHUB_CLIENT_SECRET: 'mock-secret',
};

function start() {
  return authenticate({ request: new Request(origin + '/api/cms/auth?provider=github'), env });
}

function finish(redirect, state, cookie = redirect.headers.get('set-cookie').split(';')[0]) {
  return callback({
    request: new Request(origin + '/api/cms/callback?code=mock-code&state=' + state,
      { headers: { Cookie: cookie } }),
    env,
  });
}

test('OAuth fails closed without bindings or on a different origin', () => {
  const request = new Request(origin + '/api/cms/auth?provider=github');
  assert.equal(authenticate({ request, env: {} }).status, 503);
  assert.equal(authenticate({ request, env: { ...env, CMS_ORIGIN: 'https://other.pages.dev' } }).status, 503);
  assert.equal(authenticate({ request, env: { ...env, CMS_GITHUB_USER_IDS: '' } }).status, 503);
});

test('OAuth login issues a short-lived state cookie and rejects mismatched state', async () => {
  const redirect = start();
  assert.equal(redirect.status, 302);
  const target = new URL(redirect.headers.get('location'));
  assert.equal(target.origin, 'https://github.com');
  assert.equal(target.searchParams.get('scope'), 'public_repo');
  assert.equal(target.searchParams.get('redirect_uri'), origin + '/api/cms/callback');
  const state = target.searchParams.get('state');
  assert.match(state, /^[a-f0-9]{64}$/);
  assert.notEqual(state, new URL(start().headers.get('location')).searchParams.get('state'));
  assert.match(redirect.headers.get('set-cookie'), /Max-Age=600; Path=\/; HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await finish(redirect, '0'.repeat(64))).status, 400);
  assert.equal((await finish(redirect, state, '')).status, 400);
});

test('OAuth callback only releases a token to an allowed GitHub user with repository write access', async (t) => {
  const redirect = start();
  const state = new URL(redirect.headers.get('location')).searchParams.get('state');
  let userId = 999;
  let push = false;
  let scope = 'public_repo';
  let tokenError;
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://github.com/login/oauth/access_token') {
      assert.equal(new URLSearchParams(options.body).get('client_secret'), env.GITHUB_CLIENT_SECRET);
      assert.equal(options.headers['Content-Type'], 'application/x-www-form-urlencoded');
      return Response.json(tokenError ? { error: tokenError } : { access_token: 'mock-token', scope });
    }
    assert.equal(options.headers.Authorization, 'Bearer mock-token');
    if (url.endsWith('/user')) return Response.json({ id: userId });
    assert.equal(url, 'https://api.github.com/repos/Hye-Park-1166465/education-agency-website');
    return Response.json({ private: false, permissions: { push } });
  });
  let response = await finish(redirect, state);
  assert.match(await response.text(), /authorization:github:error/);
  assert.equal(fetch.mock.callCount(), 2);
  userId = 123;
  response = await finish(redirect, state);
  assert.doesNotMatch(await response.text(), /mock-token/);
  push = true;
  response = await finish(redirect, state);
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
  const html = await response.text();
  assert.match(html, /authorization:github:success/);
  assert.match(html, /mock-token/);
  assert.match(html, /event.origin !== origin \|\| event.source !== opener/);
  scope = 'read:user';
  response = await finish(redirect, state);
  assert.doesNotMatch(await response.text(), /mock-token/);
  tokenError = 'incorrect_client_credentials';
  response = await finish(redirect, state);
  assert.match(await response.text(), /Client Secret이 일치하지 않습니다/);
});
