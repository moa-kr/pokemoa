#!/usr/bin/env node
/**
 * test-skus.js — mock 업체 + 실제 relay/server.js 를 띄워 /api/nearby 결과를 검사한다.
 *
 *   node relay/tests/test-skus.js
 *
 * 확인 항목
 *   ① GS25 면목겸재점(VHH22) = 닌자스피너 21 + 니힐제로 42 + 스톰에메랄다 42 + 인페르노X 42 = 147팩
 *   ② 이마트24 R대치역점 = 30주년 '수량 비공개'(qty null) + 스톰에메랄다 1, 낱팩 합계 1
 *   ③ 이마트24 고덕디엠스퀘어점 = 30주년 비공개 + 스톰에메랄다 60, 낱팩 합계 60
 *   ④ 9,999 를 팩 수로 더한 점포가 하나도 없다
 *   ⑤ 시간/오류로 못 물은 상품이 있으면 그 점포는 partial=true (없음으로 단정하지 않음)
 *   ⑥ /api/skus 가 60종(GS25 41 · CU 34 · 이마트24 60)을 돌려준다
 */
'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');

const RELAY_DIR = path.resolve(__dirname, '..');
const ROOT = path.resolve(__dirname, '..', '..');
const MOCK_PORT = 3999;
const RELAY_PORT = 3988;
const BASE = 'http://127.0.0.1:' + MOCK_PORT;

let failures = 0;
function check(name, cond, detail) {
  const ok = !!cond;
  if (!ok) failures += 1;
  console.log((ok ? '  ✅ ' : '  ❌ ') + name + (detail ? ' — ' + detail : ''));
}

function rel(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch (e) {
      /* 아직 안 떴다 */
    }
    await rel(250);
  }
  return false;
}

function fakeJwt(expSec) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({ exp: expSec }) + '.sig';
}

async function main() {
  const mock = spawn(process.execPath, [path.join(__dirname, 'mock-upstream.js')], {
    env: Object.assign({}, process.env, { MOCK_PORT: String(MOCK_PORT) }),
    stdio: ['ignore', 'inherit', 'inherit']
  });

  const env = Object.assign({}, process.env, {
    PORT: String(RELAY_PORT),
    HOST: '127.0.0.1',
    EMART24_BASE: BASE,
    EMART24_OPEN_BASE: BASE,
    GS25_BFF_BASE: BASE,
    GS25_APIGW_BASE: BASE,
    CU_BASE: BASE,
    GS25_ACCESS_TOKEN: fakeJwt(Math.floor(Date.now() / 1000) + 3600),
    GS25_REFRESH_TOKEN: fakeJwt(Math.floor(Date.now() / 1000) + 7200),
    GS25_SESSION_FILE: '',
    GEO_PROVIDER: 'off',
    RELAY_CACHE_MS: '0',
    RELAY_RATE_LIMIT_PER_MIN: '1000',
    RELAY_NEARBY_DEADLINE_MS: '20000',
    RELAY_CHAIN_SOFT_DEADLINE_MS: '17000',
    RELAY_DEBUG_HTTP: ''
  });

  const relay = spawn(process.execPath, [path.join(RELAY_DIR, 'server.js')], {
    env,
    stdio: ['ignore', 'inherit', 'inherit']
  });

  const stop = () => {
    try { relay.kill('SIGKILL'); } catch (e) {}
    try { mock.kill('SIGKILL'); } catch (e) {}
  };

  try {
    const up = await waitFor('http://127.0.0.1:' + RELAY_PORT + '/health');
    if (!up) throw new Error('relay 가 뜨지 않았습니다');

    const health = await (await fetch('http://127.0.0.1:' + RELAY_PORT + '/health')).json();
    console.log('\n[health]', JSON.stringify(health.skus));
    check('/health skus.total = 60', health.skus && health.skus.total === 60, JSON.stringify(health.skus));

    const skus = await (await fetch('http://127.0.0.1:' + RELAY_PORT + '/api/skus')).json();
    check('/api/skus 60종', skus.counts && skus.counts.total === 60, JSON.stringify(skus.counts));
    check('/api/skus 체인별 41/34/60', skus.counts.gs25 === 41 && skus.counts.cu === 34 && skus.counts.emart24 === 60);

    /* 면목(중랑구) 좌표 — GS25 147팩 시나리오 */
    const myeon = await (await fetch(
      'http://127.0.0.1:' + RELAY_PORT + '/api/nearby?lat=37.5726&lng=127.0820&keyword=' + encodeURIComponent('포켓몬카드') + '&radius=3000'
    )).json();
    console.log('\n[면목] sources', JSON.stringify(myeon.sources));
    const vhh22 = (myeon.stores || []).find((s) => s.brand === 'gs25' && /면목겸재/.test(s.name));
    check('GS25 면목겸재점이 결과에 있음', !!vhh22);
    if (vhh22) {
      const by = {};
      for (const it of vhh22.items) by[it.code] = it;
      check('닌자스피너 21', by['8800286279372'] && by['8800286279372'].qty === 21, JSON.stringify(by['8800286279372']));
      check('니힐제로 42', by['8800286279143'] && by['8800286279143'].qty === 42);
      check('스톰에메랄다 42', by['8800286279709'] && by['8800286279709'].qty === 42);
      check('인페르노X 42', by['8800286278535'] && by['8800286278535'].qty === 42);
      const packs = vhh22.items.filter((i) => i.unit === 'pack' && i.state === 'in').reduce((a, i) => a + Number(i.qty), 0);
      check('면목겸재점 낱팩 합계 = 147', packs === 147, 'packs=' + packs);
      check('면목겸재점이 41종을 모두 확인(partial=false)', vhh22.partial === false, 'partial=' + vhh22.partial + ' unchecked=' + vhh22.uncheckedSkus);
    }

    /* 대치(강남) — 이마트24 9999 시나리오 + 일부 미조회 */
    const daechi = await (await fetch(
      'http://127.0.0.1:' + RELAY_PORT + '/api/nearby?lat=37.4966&lng=127.0630&keyword=' + encodeURIComponent('포켓몬카드') + '&radius=3000'
    )).json();
    console.log('\n[대치] sources', JSON.stringify(daechi.sources));
    const r = (daechi.stores || []).find((s) => s.brand === 'emart24' && /R대치역/.test(s.name));
    check('이마트24 R대치역점이 결과에 있음', !!r);
    if (r) {
      const thirty = r.items.find((i) => i.code === '8800286275732');
      check('30주년이 수량 비공개(undisclosed · qty null)', thirty && thirty.state === 'undisclosed' && thirty.qty === null, JSON.stringify(thirty));
      const storm = r.items.find((i) => i.code === '8800286279709');
      check('스톰에메랄다 1', storm && storm.qty === 1, JSON.stringify(storm));
      const packs = r.items.filter((i) => i.unit === 'pack' && i.state === 'in').reduce((a, i) => a + Number(i.qty), 0);
      check('R대치역점 낱팩 합계 = 1 (9999 미포함)', packs === 1, 'packs=' + packs);
      check('R대치역점 status=in_stock', r.status === 'in_stock');
    }
    const g = (daechi.stores || []).find((s) => s.brand === 'emart24' && /고덕디엠스퀘어/.test(s.name));
    if (g) {
      const packs = g.items.filter((i) => i.unit === 'pack' && i.state === 'in').reduce((a, i) => a + Number(i.qty), 0);
      check('고덕디엠스퀘어점 낱팩 합계 = 60', packs === 60, 'packs=' + packs);
      check('고덕디엠스퀘어점 30주년 비공개', (g.items.find((i) => i.code === '8800286275732') || {}).state === 'undisclosed');
    } else {
      check('고덕디엠스퀘어점이 결과에 있음', false);
    }
    const bad = (daechi.stores || []).find((s) => (s.packs || 0) >= 9999 || (s.items || []).some((i) => Number(i.qty) >= 9999));
    check('9,999 를 수량으로 더한 점포가 없음', !bad, bad ? bad.name : '');
    const partialStores = (daechi.stores || []).filter((s) => s.partial);
    check('일부 미조회 점포가 partial 로 표시됨(mock 503 상품)', partialStores.length > 0, 'partial ' + partialStores.length + '곳');
    if (partialStores.length) {
      check('partial 점포는 uncheckedSkus > 0', partialStores.every((s) => s.uncheckedSkus > 0));
      check('partial 점포도 status 를 없음으로 단정하지 않음(unknown 상품 보유)', partialStores[0].items.some((i) => i.state === 'unknown'));
    }

    console.log('\n결과: ' + (failures ? failures + '개 실패' : '모두 통과'));
  } finally {
    stop();
    await rel(300);
  }
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error('테스트 오류', err);
  process.exit(2);
});
