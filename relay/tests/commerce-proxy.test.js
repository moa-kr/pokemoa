'use strict';
/*
 * relay/server.js v2.9 — /api/commerce-proxy 검증 (무의존 · node:test)
 * 실행: node --test relay/tests/commerce-proxy.test.js
 *
 * 실제 네이버 커머스 API 로는 나가지 않습니다. globalThis.fetch 를 잠시 바꿔
 * 업스트림(api.commerce.naver.com) 응답을 흉내 냅니다. 어드민 토큰 확인도
 * RELAY_ADMIN_TOKEN 공유 키로 끝나게 해 외부(복지모아) 호출을 하지 않습니다.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.RELAY_ADMIN_TOKEN = 'test-admin-token-' + Date.now();
const ADMIN_TOKEN = process.env.RELAY_ADMIN_TOKEN;

const relay = require('../server.js');
const { server, COMMERCE_ORIGIN, parseCommerceTarget } = relay;

const realFetch = globalThis.fetch;
let upstreamCalls = [];
let upstreamResponder = null;
let verifyCalls = 0;

/* 업스트림·토큰확인 호출을 가로챈다. */
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : String(input && input.url);
  if (url === COMMERCE_ORIGIN || url.startsWith(COMMERCE_ORIGIN + '/')) {
    const headers = {};
    for (const [k, v] of Object.entries((init && init.headers) || {})) headers[k.toLowerCase()] = String(v);
    let body = null;
    if (init && init.body !== undefined && init.body !== null) {
      body = Buffer.isBuffer(init.body) ? Buffer.from(init.body) : Buffer.from(String(init.body));
    }
    upstreamCalls.push({ url, method: (init && init.method) || 'GET', headers, body });
    if (upstreamResponder) return upstreamResponder(url, init);
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (url === relay.UPDATER.verifyUrl) {
    verifyCalls += 1;
    const auth = String((init && init.headers && (init.headers.authorization || init.headers.Authorization)) || '');
    const ok = auth === 'Bearer valid-bokjimoa-token';
    return new Response(JSON.stringify(ok ? { ok: true } : { ok: false }), {
      status: ok ? 200 : 403,
      headers: { 'content-type': 'application/json' }
    });
  }
  throw new Error('unexpected fetch: ' + url);
};

let baseUrl = '';

test.before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = 'http://127.0.0.1:' + server.address().port;
});

test.after(async () => {
  globalThis.fetch = realFetch;
  try { server.closeAllConnections && server.closeAllConnections(); } catch (err) { /* 무시 */ }
  await new Promise((resolve) => server.close(() => resolve()));
});

test.beforeEach(() => {
  upstreamCalls = [];
  verifyCalls = 0;
  upstreamResponder = null;
});

function request(method, pathAndQuery, headers, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(baseUrl + pathAndQuery);
    const req = http.request(
      { hostname: u.hostname, port: u.port, path: u.pathname + u.search, method, headers: headers || {} },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      }
    );
    req.on('error', reject);
    if (body !== undefined && body !== null) req.write(body);
    req.end();
  });
}

function proxyPath(targetPath) {
  return '/api/commerce-proxy?path=' + encodeURIComponent(targetPath);
}

function jsonOf(res) {
  return JSON.parse(res.body.toString('utf8'));
}

test('인증: X-Admin-Token 없으면 401, 업스트림에 닿지 않는다', async () => {
  const res = await request('GET', proxyPath('/external/v2/products/origin-products/13904131137'));
  assert.equal(res.status, 401);
  assert.equal(jsonOf(res).code, 'admin_token_required');
  assert.equal(upstreamCalls.length, 0);
  assert.equal(verifyCalls, 0);
});

test('인증: 틀린 토큰은 403, 업스트림에 닿지 않는다', async () => {
  const res = await request(
    'GET',
    proxyPath('/external/v2/products/origin-products/13904131137'),
    { 'x-admin-token': 'wrong-token', authorization: 'Bearer should-not-reach' }
  );
  assert.equal(res.status, 403);
  assert.equal(jsonOf(res).code, 'admin_auth_failed');
  assert.equal(upstreamCalls.length, 0);
  assert.ok(verifyCalls >= 1, '복지모아 세션 확인을 거쳐야 한다');
});

test('인증: 복지모아 세션 토큰(공유 키 아님)도 통과한다', async () => {
  const res = await request(
    'GET',
    proxyPath('/external/v2/products/origin-products/13904131137'),
    { 'x-admin-token': 'valid-bokjimoa-token' }
  );
  assert.equal(res.status, 200);
  assert.equal(verifyCalls, 1);
  assert.equal(upstreamCalls.length, 1);
});

test('경로 검증: /external/ 이 아니거나 ..·프로토콜·호스트 조작은 400', async () => {
  const bad = [
    '/internal/v1/secret',
    '/external/../admin',
    '/external/../../etc/passwd',
    '/external/%2e%2e/admin',
    '/external//evil.example.com/x',
    '/external/..%2fadmin',
    'https://evil.example.com/external/v1/x',
    '//evil.example.com/external/v1/x',
    '/external/v1/x#frag',
    '/external/v1/x y',
    '/external/v1/x\\..\\y',
    ''
  ];
  for (const p of bad) {
    const res = await request('GET', proxyPath(p), { 'x-admin-token': ADMIN_TOKEN });
    assert.equal(res.status, 400, 'reject ' + JSON.stringify(p));
    assert.equal(jsonOf(res).code, 'commerce_path_rejected');
  }
  // ?path 자체가 없는 요청, ?url= 같은 다른 파라미터로 호스트를 바꾸려는 시도
  const noPath = await request('GET', '/api/commerce-proxy', { 'x-admin-token': ADMIN_TOKEN });
  assert.equal(noPath.status, 400);
  const urlParam = await request('GET', '/api/commerce-proxy?url=' + encodeURIComponent('https://evil.example.com/external/v1/x'), { 'x-admin-token': ADMIN_TOKEN });
  assert.equal(urlParam.status, 400);
  assert.equal(upstreamCalls.length, 0, '거절된 요청은 업스트림으로 나가지 않는다');
});

test('parseCommerceTarget: 허용 경로와 쿼리는 api.commerce.naver.com 으로만 조립된다', () => {
  const ok = parseCommerceTarget('/external/v2/products/origin-products?page=1&size=10&q=%EA%B2%80%EC%83%89');
  assert.equal(ok.ok, true);
  assert.equal(ok.url.origin, 'https://api.commerce.naver.com');
  assert.equal(ok.url.pathname, '/external/v2/products/origin-products');
  assert.equal(ok.url.search, '?page=1&size=10&q=%EA%B2%80%EC%83%89');
  const bad = parseCommerceTarget('/external/v1/x?u=https://evil.example.com');
  assert.equal(bad.ok, true, '쿼리 값은 호스트를 바꾸지 못한다');
  assert.equal(bad.url.origin, 'https://api.commerce.naver.com');
});

test('정상 GET: 업스트림 주소·메서드·헤더가 올바르고 응답을 그대로 돌려준다', async () => {
  upstreamResponder = () => new Response(JSON.stringify({ originProduct: { id: 13904131137, statusType: 'OUTOFSTOCK' } }), {
    status: 200,
    headers: { 'content-type': 'application/json;charset=UTF-8' }
  });
  const res = await request(
    'GET',
    proxyPath('/external/v2/products/origin-products/13904131137'),
    {
      'x-admin-token': ADMIN_TOKEN,
      authorization: 'Bearer naver-access-token-XYZ',
      accept: 'application/json',
      cookie: 'should-not-forward=1',
      'x-forwarded-for': '1.2.3.4'
    }
  );
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /^application\/json/);
  assert.deepEqual(jsonOf(res), { originProduct: { id: 13904131137, statusType: 'OUTOFSTOCK' } });

  assert.equal(upstreamCalls.length, 1);
  const call = upstreamCalls[0];
  assert.equal(call.url, 'https://api.commerce.naver.com/external/v2/products/origin-products/13904131137');
  assert.equal(call.method, 'GET');
  assert.equal(call.headers.authorization, 'Bearer naver-access-token-XYZ');
  assert.equal(call.headers.accept, 'application/json');
  assert.equal(call.headers['x-admin-token'], undefined, '어드민 토큰은 업스트림으로 넘기지 않는다');
  assert.equal(call.headers.cookie, undefined, '쿠키는 넘기지 않는다');
  assert.equal(call.headers['x-forwarded-for'], undefined);
  assert.equal(call.body, null, 'GET 은 본문이 없다');
});

test('정상 POST + 업스트림 오류 상태(403)도 그대로 돌려준다', async () => {
  upstreamResponder = () => new Response(JSON.stringify({ code: 'GW.IP_NOT_ALLOWED', message: 'IP not allowed' }), {
    status: 403,
    headers: { 'content-type': 'application/json' }
  });
  const form = 'client_id=abc&timestamp=1&grant_type=client_credentials&type=SELF';
  const res = await request(
    'POST',
    proxyPath('/external/v1/oauth2/token'),
    {
      'x-admin-token': ADMIN_TOKEN,
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json'
    },
    form
  );
  assert.equal(res.status, 403);
  assert.deepEqual(jsonOf(res), { code: 'GW.IP_NOT_ALLOWED', message: 'IP not allowed' });
  const call = upstreamCalls[0];
  assert.equal(call.url, 'https://api.commerce.naver.com/external/v1/oauth2/token');
  assert.equal(call.method, 'POST');
  assert.equal(call.headers['content-type'], 'application/x-www-form-urlencoded');
  assert.equal(call.body.toString('utf8'), form);
});

test('정상 PUT + JSON 본문(한글 포함)과 쿼리 문자열이 그대로 전달된다', async () => {
  upstreamResponder = () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
  const payload = JSON.stringify({ originProduct: { name: '포근한 하루 맞춤 육아달력' } });
  const res = await request(
    'PUT',
    proxyPath('/external/v2/products/origin-products/13904131137?a=1&b=%ED%8F%AC%ED%8F%AC'),
    { 'x-admin-token': ADMIN_TOKEN, 'content-type': 'application/json; charset=utf-8', authorization: 'Bearer t' },
    Buffer.from(payload, 'utf8')
  );
  assert.equal(res.status, 200);
  const call = upstreamCalls[0];
  assert.equal(call.url, 'https://api.commerce.naver.com/external/v2/products/origin-products/13904131137?a=1&b=%ED%8F%AC%ED%8F%AC');
  assert.equal(call.method, 'PUT');
  assert.equal(call.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(call.body.toString('utf8'), payload);
});

test('multipart 이미지 업로드: boundary 포함 Content-Type 과 바이너리 본문이 그대로 간다', async () => {
  const boundary = '----testboundary123';
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe, 0x7f]);
  const multipart = Buffer.concat([
    Buffer.from('--' + boundary + '\r\nContent-Disposition: form-data; name="imageFiles"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n'),
    png,
    Buffer.from('\r\n--' + boundary + '--\r\n')
  ]);
  upstreamResponder = () => new Response(JSON.stringify({ images: [{ url: 'https://shop-phinf.pstatic.net/x.png' }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  });
  const res = await request(
    'POST',
    proxyPath('/external/v1/product-images/upload'),
    { 'x-admin-token': ADMIN_TOKEN, 'content-type': 'multipart/form-data; boundary=' + boundary, authorization: 'Bearer t' },
    multipart
  );
  assert.equal(res.status, 200);
  assert.equal(jsonOf(res).images[0].url, 'https://shop-phinf.pstatic.net/x.png');
  const call = upstreamCalls[0];
  assert.equal(call.headers['content-type'], 'multipart/form-data; boundary=' + boundary);
  assert.equal(Buffer.compare(call.body, multipart), 0, '본문 바이트가 1바이트도 바뀌지 않아야 한다');
});

test('업스트림 시간 초과 → 504, 연결 실패 → 502', async () => {
  upstreamResponder = () => { const e = new Error('The operation was aborted due to timeout'); e.name = 'TimeoutError'; throw e; };
  let res = await request('GET', proxyPath('/external/v2/products/origin-products/1'), { 'x-admin-token': ADMIN_TOKEN });
  assert.equal(res.status, 504);
  assert.equal(jsonOf(res).code, 'commerce_upstream_timeout');

  upstreamResponder = () => { throw new Error('fetch failed'); };
  res = await request('GET', proxyPath('/external/v2/products/origin-products/1'), { 'x-admin-token': ADMIN_TOKEN });
  assert.equal(res.status, 502);
  assert.equal(jsonOf(res).code, 'commerce_upstream_error');
});

test('허용되지 않는 메서드(TRACE 등)는 405', async () => {
  const res = await request('TRACE', proxyPath('/external/v2/products/origin-products/1'), { 'x-admin-token': ADMIN_TOKEN });
  assert.equal(res.status, 405);
  assert.equal(upstreamCalls.length, 0);
});

test('로그에 토큰·Authorization·본문·비밀값을 남기지 않는다', async () => {
  const captured = [];
  const origLog = console.log;
  const origErr = console.error;
  console.log = (...args) => captured.push(args.join(' '));
  console.error = (...args) => captured.push(args.join(' '));
  try {
    const secretBody = JSON.stringify({ secret: 'TOP-SECRET-BODY-VALUE' });
    await request(
      'POST',
      proxyPath('/external/v2/products/origin-products/1'),
      { 'x-admin-token': ADMIN_TOKEN, authorization: 'Bearer TOP-SECRET-AUTH-TOKEN', 'content-type': 'application/json' },
      secretBody
    );
    await request('GET', proxyPath('/external/v2/products/origin-products/1'), { 'x-admin-token': 'wrong-secret-token' });
  } finally {
    console.log = origLog;
    console.error = origErr;
  }
  const all = captured.join('\n');
  assert.ok(captured.length >= 2, '요청 로그가 있어야 한다');
  assert.equal(all.includes(ADMIN_TOKEN), false, '어드민 토큰이 로그에 남으면 안 된다');
  assert.equal(all.includes('TOP-SECRET-AUTH-TOKEN'), false, 'Authorization 값이 로그에 남으면 안 된다');
  assert.equal(all.includes('TOP-SECRET-BODY-VALUE'), false, '요청 본문이 로그에 남으면 안 된다');
  assert.equal(all.includes('wrong-secret-token'), false, '틀린 토큰 값이 로그에 남으면 안 된다');
  assert.equal(/authorization/i.test(all), false);
});

test('/health 에 version 2.9 와 commerce 상태가 보인다', async () => {
  const res = await request('GET', '/health');
  assert.equal(res.status, 200);
  const data = jsonOf(res);
  assert.equal(data.service, 'pokemoa-relay');
  assert.equal(data.version, '2.9');
  assert.equal(data.commerce.upstream, 'https://api.commerce.naver.com');
  assert.equal(data.commerce.timeoutMs, 25000);
  assert.equal(data.commerce.perIpPerMin, 120);
  assert.ok(data.commerce.calls >= 1);
});

test('기존 경로(/api/nearby 좌표 없음 등)는 그대로다', async () => {
  const res = await request('GET', '/api/nearby');
  assert.equal(res.status, 400);
  assert.equal(jsonOf(res).code, 'lat_lng_required');
});
