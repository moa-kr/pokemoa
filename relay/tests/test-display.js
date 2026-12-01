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
  grab('relayProducts'),
  grab('relayTimeLabel'),
  grab('toRelayStore'),
  grab('stockedProducts'),
  grab('relayStackTail'),
  grab('productTagsHtml')
].join('\n');
const consts = src.match(/  var CARD_PRODUCT_WORDS = [^\n]+\n  var CARD_ACCESSORY_WORDS = [^\n]+\n/)[0];
const relayConsts = src.match(/  var RELAY_ORDER = [^\n]+\n  var RELAY_LABEL = [^\n]+\n/)[0];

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
vm.runInContext(consts + relayConsts + parts, sandbox);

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
check('카드 태그에 1개', /1개/.test(tags));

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
check('박스만 + 비공개 말풍선은 " · 박스 2개"',
  sandbox.relayStackTail(boxOnly) === ' · 박스 2개', JSON.stringify(sandbox.relayStackTail(boxOnly)));
check('재고 있는 상품이 없으면 꼬리표 없음',
  sandbox.relayStackTail({}) === '', JSON.stringify(sandbox.relayStackTail({})));

console.log('\n결과: ' + (failures ? failures + '개 실패' : '모두 통과'));
process.exit(failures ? 1 : 0);
