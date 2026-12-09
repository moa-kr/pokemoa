#!/usr/bin/env node
/**
 * test-display.js — map.js 의 목록·말풍선 표시 로직만 떼어 relay v2.6 응답으로 검사한다.
 * (브라우저 없이도 '147팩'·'수량 비공개'·'일부 미조회'가 어떻게 계산되는지 확인)
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const MAP = path.resolve(__dirname, '..', '..', 'assets', 'js', 'map.js');
const src = fs.readFileSync(MAP, 'utf8');

function grab(name) {
  const start = src.indexOf('  function ' + name + '(');
  if (start < 0) throw new Error('함수 없음: ' + name);
  const end = src.indexOf('\n  }\n', start);
  if (end < 0) throw new Error('끝 없음: ' + name);
  return src.slice(start, end + 4);
}

const parts = [
  grab('isCardAccessory'),
  grab('relayUnitOf'),
  grab('relayProducts'),
  grab('relayTimeLabel'),
  grab('agoLabel'),
  grab('clockStamp'),
  grab('freshnessOf'),
  grab('toRelayStore'),
  grab('stockedProducts'),
  grab('relayStackTail'),
  grab('productTagsHtml')
].join('\n');
const freshConsts = src.match(/  var FRESH_STALE_MS = [^\n]+\n  var FRESH_OFFLINE_MS = [^\n]+\n/)[0];
const consts = src.match(/  var CARD_PRODUCT_WORDS = [^\n]+\n  var CARD_ACCESSORY_WORDS = [^\n]+\n/)[0];
const relayConsts = src.match(/  var RELAY_ORDER = [^\n]+\n  var RELAY_LABEL = [^\n]+\n/)[0];
/* v4.96 — 팩·박스 2단위 보정 표(하이클래스 1팩을 바코드로 pack 으로 되돌린다) */
const unitConsts = src.match(/  var UNIT_BY_CODE = \{[\s\S]*?\n  var UNIT_PACK_NAME = [^\n]+\n/)[0];

const sandbox = {
  D: {
    brandMeta: {
      gs25: { label: 'GS25', short: 'GS25', color: '#00a5e5' },
      cu: { label: 'CU', short: 'CU', color: '#5fbf5f' },
      emart24: { label: '이마트24', short: '이마트24', color: '#ffb300' }
    }
  },
  document: { createElement: () => ({}) },
  console
};
vm.createContext(sandbox);
vm.runInContext(freshConsts + consts + relayConsts + unitConsts + parts, sandbox);

let failures = 0;
function check(name, cond, detail) {
  if (!cond) failures += 1;
  console.log((cond ? '  ✅ ' : '  ❌ ') + name + (detail ? ' — ' + detail : ''));
}

/* ① GS25 면목겸재 — 147팩 */
const gs = sandbox.toRelayStore({
  id: 'VHH22', brand: 'gs25', name: '면목겸재점', lat: 37.5722, lng: 127.0815,
  checked: true, partial: false, skuCount: 41, updatedAt: new Date().toISOString(),
  items: [
    { name: '포켓몬카드)닌자스피너', code: '8800286279372', unit: 'pack', state: 'in', qty: 21 },
    { name: '포켓몬카드)니힐제로', code: '8800286279143', unit: 'pack', state: 'in', qty: 42 },
    { name: '포켓몬카드)스톰에메랄다', code: '8800286279709', unit: 'pack', state: 'in', qty: 42 },
    { name: '포켓몬카드)인페르노X', code: '8800286278535', unit: 'pack', state: 'in', qty: 42 }
  ]
});
check('면목겸재점 relayQty = 147', gs.relayQty === 147, 'qty=' + gs.relayQty);
check('면목겸재점 status = in', gs.status === 'in');
check('면목겸재점 partial 아님', !gs.relayPartial);

/* ② 이마트24 대치 — 9999 비공개 + 스톰에메랄다 1 */
const em = sandbox.toRelayStore({
  id: '28792', brand: 'emart24', name: 'R대치역점', lat: 37.4966, lng: 127.063,
  checked: true, partial: false, skuCount: 60,
  items: [
    { name: '포켓몬카드)30주년셀레브레이션', code: '8800286275732', unit: 'pack', state: 'undisclosed', qty: null, qtyHidden: true, label: '재고 있음 (수량 비공개)' },
    { name: '포켓몬카드)스톰에메랄다', code: '8800286279709', unit: 'pack', state: 'in', qty: 1 }
  ]
});
check('비공개 상점 relayQty = 1 (9999 아님)', em.relayQty === 1, 'qty=' + em.relayQty);
check('비공개 상점 relayHidden = 1', em.relayHidden === 1);
check('비공개 상점 status = in', em.status === 'in');
const hiddenProd = em.products.find((p) => p.state === 'undisclosed');
check('비공개 상품 stateLabel = 수량 비공개', hiddenProd && hiddenProd.stateLabel === '수량 비공개', JSON.stringify(hiddenProd));
check('비공개 상품 qty 는 null', hiddenProd && hiddenProd.qty === null);

/* ③ 박스는 낱팩 합계에 더하지 않는다 */
const box = sandbox.toRelayStore({
  id: 'X', brand: 'gs25', name: '박스점', lat: 37.5, lng: 127,
  checked: true, items: [
    { name: '포켓몬카드)스톰에메랄다(박스)', code: '8800286279693', unit: 'box', state: 'in', qty: 2 },
    { name: '포켓몬카드)닌자스피너', code: '8800286279372', unit: 'pack', state: 'in', qty: 3 }
  ]
});
check('박스 2 + 낱팩 3 → relayQty 3', box.relayQty === 3, 'qty=' + box.relayQty);
check('박스는 relayBoxQty 2', box.relayBoxQty === 2);

/* ④ 일부 미조회 — 상태를 '없음'으로 단정하지 않는다 */
const partial = sandbox.toRelayStore({
  id: 'P1', brand: 'cu', name: '일부점', lat: 37.5, lng: 127,
  checked: true, partial: true, uncheckedSkus: 3, skuCount: 34,
  items: [{ name: '포켓몬)흑염의지배자', code: '8809581507906', unit: 'pack', state: 'unknown', qty: null }]
});
check('일부 미조회 점포 status = check', partial.status === 'check', 'status=' + partial.status);
check('일부 미조회 표시(relayPartial)', partial.relayPartial === true);

/* ⑤ 상품 태그 HTML 에 '수량 비공개'가 그려진다 */
const tags = sandbox.productTagsHtml(em, 'pm-card-products', true);
check('카드 태그에 수량 비공개', /수량 비공개/.test(tags), tags.slice(0, 160));
check('카드 태그에 1팩', /1팩/.test(tags));

/* ⑥ 말풍선 꼬리표 — 일반 팩이 있으면 'N팩'만, 비공개 종수는 붙이지 않는다 */
check('혼합(팩 1 + 비공개 1) 말풍선은 " · 1팩"만',
  sandbox.relayStackTail(em) === ' · 1팩', JSON.stringify(sandbox.relayStackTail(em)));
check('혼합 매장 말풍선에 "비공개" 없음',
  !/비공개/.test(sandbox.relayStackTail(em)), sandbox.relayStackTail(em));

const hiddenOnly = sandbox.toRelayStore({
  id: 'H1', brand: 'emart24', name: '비공개만점', lat: 37.5, lng: 127,
  checked: true, items: [
    { name: '포켓몬카드)30주년셀레브레이션', code: '8800286275732', unit: 'pack', state: 'undisclosed', qty: null, qtyHidden: true, label: '재고 있음 (수량 비공개)' }
  ]
});
check('비공개만 있는 매장 말풍선은 " · 수량 비공개"',
  sandbox.relayStackTail(hiddenOnly) === ' · 수량 비공개', JSON.stringify(sandbox.relayStackTail(hiddenOnly)));
check('박스 2 + 낱팩 3 말풍선은 " · 3팩"',
  sandbox.relayStackTail(box) === ' · 3팩', JSON.stringify(sandbox.relayStackTail(box)));

const boxOnly = sandbox.toRelayStore({
  id: 'B2', brand: 'gs25', name: '박스만점', lat: 37.5, lng: 127,
  checked: true, items: [
    { name: '포켓몬카드)스톰에메랄다(박스)', code: '8800286279693', unit: 'box', state: 'in', qty: 2 },
    { name: '포켓몬카드)30주년셀레브레이션', code: '8800286275732', unit: 'pack', state: 'undisclosed', qty: null, qtyHidden: true, label: '재고 있음 (수량 비공개)' }
  ]
});
check('박스만 + 비공개 말풍선은 " · 2박스"',
  sandbox.relayStackTail(boxOnly) === ' · 2박스', JSON.stringify(sandbox.relayStackTail(boxOnly)));
check('재고 있는 상품이 없으면 꼬리표 없음',
  sandbox.relayStackTail({}) === '', JSON.stringify(sandbox.relayStackTail({})));

/* ⑦ 하이클래스 1팩 — 중계 v2.6 은 box 로 보내지만 웹이 바코드로 pack 으로 되돌린다 */
const hc = sandbox.toRelayStore({
  id: 'HC', brand: 'gs25', name: '하이클래스점', lat: 37.5, lng: 127,
  checked: true, items: [
    { name: '포켓몬카드)메가드림EX', code: '8800286278689', unit: 'box', state: 'in', qty: 2 },
    { name: '포켓몬카드)메가엘레이드EX', code: '8800286279273', unit: 'box', state: 'in', qty: 1 }
  ]
});
check('하이클래스 1팩(박스로 온 응답)은 낱팩으로 센다 → relayQty 3', hc.relayQty === 3, 'qty=' + hc.relayQty);
check('하이클래스는 박스 합계에 안 들어간다 → relayBoxQty 0', hc.relayBoxQty === 0, 'box=' + hc.relayBoxQty);
check('하이클래스 상품 태그는 「2팩」', /2팩/.test(sandbox.productTagsHtml(hc, 'pm-card-products', true)));
check('하이클래스 말풍선은 " · 3팩"', sandbox.relayStackTail(hc) === ' · 3팩', sandbox.relayStackTail(hc));

/* ⑧ 상자형 상품(스타터 세트·스타트덱·게임3000)은 박스, 태그는 「N박스」 */
const sets = sandbox.toRelayStore({
  id: 'ST', brand: 'cu', name: '세트점', lat: 37.5, lng: 127,
  checked: true, items: [
    { name: '포켓몬)조로아조로아크ex', code: '8800286279914', unit: 'box', state: 'in', qty: 1 },
    { name: '포켓몬카드)스타트덱배틀컬렉션', code: '8800286278801', unit: 'box', state: 'in', qty: 2 },
    { name: '포켓몬카드게임3000', code: '8809286671049', unit: 'box', state: 'in', qty: 1 }
  ]
});
check('스타터 세트 4개는 relayBoxQty 4', sets.relayBoxQty === 4, 'box=' + sets.relayBoxQty);
check('스타터 세트는 낱팩 합계에 안 들어간다(relayQty 0)', sets.relayQty === 0, 'qty=' + sets.relayQty);
check('스타터 세트 태그는 「1박스」', /1박스/.test(sandbox.productTagsHtml(sets, 'pm-card-products', true)));
check('스타터 세트 말풍선은 " · 4박스"', sandbox.relayStackTail(sets) === ' · 4박스', sandbox.relayStackTail(sets));

/* ⑨ v4.105 재고 신선도 — 마지막 갱신 시각·경과·지연/중계 끊김 경계
   근거: 중계는 같은 좌표를 5분 캐시(relay/server.js RELAY_CACHE_MS)하고 화면은 6분마다
   새로 조회한다 → 정상 최대 11분. 15분 넘으면 지연, 1시간 넘으면 중계 끊김. */
const NOW = Date.parse('2026-12-09T15:30:00+09:00');
const ago = (min) => NOW - min * 60000;

check('경과 3분 → fresh', sandbox.freshnessOf(ago(3), NOW).state === 'fresh');
check('경과 12분(5분 캐시+6분 주기 여유) → fresh', sandbox.freshnessOf(ago(12), NOW).state === 'fresh');
check('경과 20분 → stale · 배지 「지연」',
  sandbox.freshnessOf(ago(20), NOW).state === 'stale' && sandbox.freshnessOf(ago(20), NOW).badge === '지연');
check('경과 59분 → stale(아직 수량 표시)', sandbox.freshnessOf(ago(59), NOW).state === 'stale');
check('경과 61분 → offline · 배지 「중계 끊김」',
  sandbox.freshnessOf(ago(61), NOW).state === 'offline' && sandbox.freshnessOf(ago(61), NOW).badge === '중계 끊김');
check('경과 문구 — 3분 전', sandbox.agoLabel(3 * 60000) === '3분 전', sandbox.agoLabel(3 * 60000));
check('경과 문구 — 1시간 30분 전', sandbox.agoLabel(90 * 60000) === '1시간 30분 전', sandbox.agoLabel(90 * 60000));
check('경과 문구 — 방금', sandbox.agoLabel(20000) === '방금', sandbox.agoLabel(20000));

/* 정확한 시각 — 오늘이면 HH:MM, 어제면 「어제 HH:MM」, 그 전이면 「MM-DD HH:MM」.
   날짜가 빠지면 어제 받은 값이 오늘 값처럼 읽힌다. */
check('오늘 시각은 HH:MM', sandbox.clockStamp(Date.parse('2026-12-09T09:05:00+09:00'), NOW) === '09:05',
  sandbox.clockStamp(Date.parse('2026-12-09T09:05:00+09:00'), NOW));
check('어제 시각은 「어제 HH:MM」', sandbox.clockStamp(Date.parse('2026-12-08T21:40:00+09:00'), NOW) === '어제 21:40',
  sandbox.clockStamp(Date.parse('2026-12-08T21:40:00+09:00'), NOW));
check('그 전은 「MM-DD HH:MM」', sandbox.clockStamp(Date.parse('2026-12-06T08:00:00+09:00'), NOW) === '12-06 08:00',
  sandbox.clockStamp(Date.parse('2026-12-06T08:00:00+09:00'), NOW));
check('시각 없는 값은 빈 문자열', sandbox.clockStamp('', NOW) === '');

/* 점포에는 원본 갱신 시각(relayAt)이 남아 카드·목록이 경과를 다시 계산할 수 있어야 한다 */
const stamped = sandbox.toRelayStore({
  id: 'F1', brand: 'gs25', name: '시각점', lat: 37.5, lng: 127,
  checked: true, updatedAt: '2026-12-09T06:30:00.000Z',
  items: [{ name: '포켓몬카드)스톰에메랄다', code: '8800286279709', unit: 'pack', state: 'in', qty: 1 }]
});
check('toRelayStore 가 relayAt(원본 ISO)을 남긴다', stamped.relayAt === '2026-12-09T06:30:00.000Z', stamped.relayAt);
check('toRelayStore observed 는 시:분', /^\d{2}:\d{2}$/.test(stamped.observed), stamped.observed);

console.log('\n결과: ' + (failures ? failures + '개 실패' : '모두 통과'));
process.exit(failures ? 1 : 0);
