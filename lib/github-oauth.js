const repository = 'Hye-Park-1166465/education-agency-website';
const stateCookie = '__Host-joy_cms_state';
const cookieAttributes = 'Path=/; HttpOnly; Secure; SameSite=Lax';
const stateFormat = /^[a-f0-9]{64}$/;
const handshake = 'authorizing:github';

export function settings(request, env) {
  try {
    const origin = new URL(env.CMS_ORIGIN);
    const allowedIds = String(env.CMS_GITHUB_USER_IDS ?? '').trim().split(/\s*,\s*/);
    if (origin.protocol === 'https:' && origin.origin === env.CMS_ORIGIN &&
        new URL(request.url).origin === origin.origin &&
        env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET &&
        allowedIds.every((id) => /^[1-9][0-9]*$/.test(id))) {
      return {
        origin: origin.origin,
        callback: origin.origin + '/api/cms/callback',
        allowedIds,
        clientId: env.GITHUB_CLIENT_ID,
        clientSecret: env.GITHUB_CLIENT_SECRET,
      };
    }
  } catch {
    // Missing or invalid deployment settings disable OAuth.
  }
  return null;
}

function headers(extra = {}) {
  return {
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  };
}

export function unavailable() {
  return new Response('이 주소에는 관리자 로그인이 설정되어 있지 않습니다.', {
    status: 503, headers: headers({ 'Content-Type': 'text/plain; charset=utf-8' }),
  });
}

function nonce() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),
    (value) => value.toString(16).padStart(2, '0')).join('');
}

export function begin(request, config) {
  if (new URL(request.url).searchParams.get('provider') !== 'github') {
    return new Response('Invalid OAuth provider', { status: 400, headers: headers() });
  }
  const state = nonce();
  const target = new URL('https://github.com/login/oauth/authorize');
  target.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.callback,
    scope: 'public_repo',
    state,
  });
  return new Response(null, {
    status: 302,
    headers: headers({
      Location: target.href,
      'Set-Cookie': `${stateCookie}=${state}; Max-Age=600; ${cookieAttributes}`,
    }),
  });
}

function popup(origin, result, payload) {
  const scriptNonce = nonce();
  const message = `authorization:github:${result}:${JSON.stringify(payload)}`;
  const js = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
  return new Response(`<!doctype html>
<html lang="ko"><meta charset="utf-8"><title>관리자 로그인</title>
<p>${result === 'success' ? '로그인을 마쳤습니다.' : '로그인에 실패했습니다. 관리자 페이지에서 다시 시도해 주세요.'}</p>
<script nonce="${scriptNonce}">
  const origin = ${js(origin)};
  const opener = window.opener;
  if (opener) {
    window.addEventListener('message', function receive(event) {
      if (event.origin !== origin || event.source !== opener || event.data !== ${js(handshake)}) return;
      window.removeEventListener('message', receive);
      opener.postMessage(${js(message)}, origin);
    });
    opener.postMessage(${js(handshake)}, origin);
  }
</script></html>`, {
    headers: headers({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${scriptNonce}'; frame-ancestors 'none'; base-uri 'none'`,
      'Set-Cookie': `${stateCookie}=; Max-Age=0; ${cookieAttributes}`,
    }),
  });
}

async function githubApi(path, token) {
  const response = await fetch('https://api.github.com' + path, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Joy-And-Caring-CMS',
    },
    redirect: 'manual',
  });
  if (!response.ok && response.status !== 403 && response.status !== 404) {
    throw new Error(`GitHub API HTTP ${response.status}`);
  }
  return response.ok ? response.json() : null;
}

export async function complete(request, config) {
  const params = new URL(request.url).searchParams;
  const state = params.get('state') ?? '';
  const saved = (request.headers.get('Cookie') ?? '').split(';')
    .map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(stateCookie + '='))
    ?.slice(stateCookie.length + 1);
  if (!stateFormat.test(state) || !saved || state !== saved) {
    return new Response('Invalid or expired OAuth state', { status: 400, headers: headers() });
  }

  const reject = (message) => popup(config.origin, 'error', { message });
  const code = params.get('code');
  if (!code || params.has('error')) return reject('GitHub 인증이 취소되었거나 만료되었습니다.');

  let stage = 'token';
  try {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.callback,
        code,
      }).toString(),
      redirect: 'manual',
    });
    if (!response.ok) return reject(`GitHub 토큰 교환에 실패했습니다 (HTTP ${response.status}).`);
    const auth = await response.json();
    if (auth.error === 'incorrect_client_credentials') {
      return reject('GitHub 앱의 Client ID 또는 Client Secret이 일치하지 않습니다.');
    }
    if (auth.error === 'bad_verification_code') {
      return reject('GitHub 인증 코드가 만료됐습니다. 로그인 버튼을 다시 눌러 주세요.');
    }
    if (typeof auth.access_token !== 'string' || !auth.access_token ||
        !String(auth.scope ?? '').split(',').map((scope) => scope.trim()).includes('public_repo')) {
      return reject('GitHub 공개 저장소 접근이 승인되지 않았습니다.');
    }
    stage = 'account';
    const user = await githubApi('/user', auth.access_token);
    if (!user || !config.allowedIds.includes(String(user.id))) {
      return reject('이 GitHub 계정은 CMS 관리자 목록에 없습니다.');
    }
    stage = 'repository';
    const repo = await githubApi('/repos/' + repository, auth.access_token);
    if (!repo || repo.private !== false || repo.permissions?.push !== true) {
      return reject('이 계정에 공개 저장소 쓰기 권한이 없습니다.');
    }
    stage = 'popup';
    return popup(config.origin, 'success', { token: auth.access_token, provider: 'github' });
  } catch {
    return reject(`GitHub 인증 처리에 실패했습니다 (단계: ${stage}).`);
  }
}
