#!/usr/bin/env node
/**
 * test-filters.js — v4.92 화면 필터·지역 선택 변경의 회귀 검사.
 *
 *   ① 「매장별 보유 카드」 리스트가 수량 비공개 카드를 카드명 · '수량 비공개'로 나열한다
 *      (말풍선·팝업과 같은 톤, 기본값 OFF = 노출)
 *   ② 「수량 비공개 숨기기」가 켜지면 비공개 카드가 태그에서 빠진다 (지도·리스트 공통)
 *   ③ 비공개만 확인된 매장 판별(hiddenOnlyStore) — 중계 편의점·이마트 모두
 *   ④ 지역 드롭다운 변경은 조회를 실행하지 않고, [선택 지역 찾기](selectRegion)에서만
 *      지도 조회(setRegion)가 시작된다
 *
 * 브라우저 없이 app.js·map.js 의 해당 함수만 떼어 vm 에서 돌린다.
 *   node relay/tests/test-filters.js
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');
const APP = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'app.js'), 'utf8');
const MAP = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'map.js'), 'utf8');

function grab(src, name) {
  const start = src.indexOf('  function ' + name + '(');
  if (start < 0) throw new Error('함수 없음: ' + name);
  const end = src.indexOf('\n  }\n', start);
  if (end < 0) throw new Error('끝 없음: ' + name);
  return src.slice(start, end + 4);
}

let failures = 0;
function check(name, cond, detail) {
  if (!cond) failures += 1;
  console.log((cond ? '  ✅ ' : '  ❌ ') + name + (detail ? ' — ' + detail : ''));
}

/* 이마트24 청계천점(첨부 사진)과 같은 응답 — 비공개 4종 + 공개 1종 */
const EMART24_ITEMS = [
  { name: '포켓몬카드)30주년셀레브레이션', code: '8800286275732', unit: 'pack', state: 'undisclosed', qty: null, qtyHidden: true },
  { name: '포켓몬카드)와일드블레이즈', code: '8800286279914', unit: 'pack', state: 'undisclosed', qty: null, qtyHidden: true },
  { name: '포켓몬카드)냉혹한반역자', code: '8800286279921', unit: 'pack', state: 'undisclosed', qty: null, qtyHidden: true },
  { name: '포켓몬카드)밴디트링', code: '8800286279938', unit: 'pack', state: 'undisclosed', qty: null, qtyHidden: true },
  { name: '포켓몬카드)스톰에메랄다', code: '8800286279709', unit: 'pack', state: 'in', qty: 3 }
];

/* ─────────────────────────────────────────── ①~③ map.js (지도 말풍선·팝업·표시 판별) */
(function mapSide() {
  const parts = [
    grab(MAP, 'stockedProducts'),
    grab(MAP, 'qtyUnpublished'),
    grab(MAP, 'hiddenOnlyStore'),
    grab(MAP, 'productTagsHtml')
  ].join('\n');

  const sandbox = { console };
  vm.createContext(sandbox);
  vm.runInContext(parts, sandbox);

  /* map.js relayProducts 와 같은 모양으로 상품 배열을 만든다 */
  function relayProducts(items) {
    return items.map(function (it) {
      const hidden = !!(it.qtyHidden || it.state === 'undisclosed');
      return {
        id: it.code, name: it.name, short: it.name, unit: 'pack',
        qty: hidden ? null : it.qty, qtyHidden: hidden,
        state: hidden ? 'undisclosed' : 'in',
        stateLabel: hidden ? '수량 비공개' : it.qty + '개'
      };
    });
  }
  const mixedStore = { relay: true, relayQty: 3, relayHidden: 4, products: relayProducts(EMART24_ITEMS) };
  const hiddenOnly = { relay: true, relayQty: 0, relayHidden: 4,
    products: relayProducts(EMART24_ITEMS.slice(0, 4)) };
  const emartHiddenOnly = { emart: true, emartState: 'undisclosed', products: [] };
  const emartMixed = { emart: true, emartState: 'in', products: [] };

  /* 기본(st 없음 = 숨기기 OFF) — 비공개 카드명이 그대로 태그에 나온다 */
  const off = sandbox.productTagsHtml(mixedStore, 'pm-card-products', true);
  check('리스트/팝업 태그에 비공개 카드명(30주년셀레브레이션)이 나온다', /포켓몬카드\)30주년셀레브레이션/.test(off), off.slice(0, 120));
  check('비공개 카드는 "카드명 · 수량 비공개" 톤', /포켓몬카드\)30주년셀레브레이션 <i>· 수량 비공개<\/i>/.test(off));
  check('같은 매장의 공개 카드(3개)도 함께 나온다', /스톰에메랄다/.test(off) && /3개/.test(off));

  /* 숨기기 ON */
  sandbox.st = { hideUndisclosed: true };
  const on = sandbox.productTagsHtml(mixedStore, 'pm-card-products', true);
  check('숨기기 ON — 비공개 카드명이 태그에서 빠진다', !/30주년셀레브레이션/.test(on), on.slice(0, 120));
  check('숨기기 ON — 공개 카드(3개)는 남는다', /스톰에메랄다/.test(on) && /3개/.test(on));

  /* 비공개만 있는 매장 판별 */
  sandbox.st = { hideUndisclosed: false };
  check('중계 비공개만 매장 = hiddenOnlyStore', sandbox.hiddenOnlyStore(hiddenOnly) === true);
  check('중계 혼합 매장(공개 3팩) = 숨김 대상 아님', sandbox.hiddenOnlyStore(mixedStore) === false);
  check('이마트 비공개만 매장 = hiddenOnlyStore', sandbox.hiddenOnlyStore(emartHiddenOnly) === true);
  check('이마트 재고+비공개 혼합 = 숨김 대상 아님', sandbox.hiddenOnlyStore(emartMixed) === false);
  check('일반 오프라인 매장은 숨김 대상 아님', sandbox.hiddenOnlyStore({ brand: 'mart', offline: true }) === false);
})();

/* ─────────────────────────────────────────── ① app.js (매장별 보유 카드 리스트 태그) */
(function appList() {
  const parts = [
    grab(APP, 'stockedProducts'),
    grab(APP, 'productTagsHtml')
  ].join('\n');

  const sandbox = {
    filterState: { hideUndisclosed: false },
    console
  };
  vm.createContext(sandbox);
  vm.runInContext(parts, sandbox);

  const products = EMART24_ITEMS.map(function (it) {
    const hidden = !!(it.qtyHidden || it.state === 'undisclosed');
    return {
      id: it.code, name: it.name, short: it.name,
      qty: hidden ? null : it.qty, qtyHidden: hidden,
      state: hidden ? 'undisclosed' : 'in',
      stateLabel: hidden ? '수량 비공개' : it.qty + '개'
    };
  });
  const store = { relay: true, products: products };

  const off = sandbox.productTagsHtml(store);
  check('리스트(기본 OFF)에 비공개 4종 카드명이 나열된다',
    ['30주년셀레브레이션', '와일드블레이즈', '냉혹한반역자', '밴디트링'].every(function (n) { return off.indexOf(n) >= 0; }),
    off.slice(0, 160));
  check('리스트(기본 OFF)에 비공개 태그 4개', (off.match(/p-tag is-undisclosed/g) || []).length === 4, String((off.match(/p-tag is-undisclosed/g) || []).length));

  sandbox.filterState.hideUndisclosed = true;
  const on = sandbox.productTagsHtml(store);
  check('리스트(숨기기 ON)에서 비공개 카드가 빠진다',
    ['30주년셀레브레이션', '와일드블레이즈', '냉혹한반역자', '밴디트링'].every(function (n) { return on.indexOf(n) < 0; }), on);
  check('리스트(숨기기 ON)에 공개 카드는 남는다', /스톰에메랄다/.test(on) && /3개/.test(on));
})();

/* ─────────────────────────────────────────── ④ 지역 선택 — 드롭다운은 조회하지 않는다 */
(function regionStaging() {
  function makeSelect() {
    const sel = {
      value: '',
      options: [],
      firstChild: null,
      appendChild(o) { sel.options.push(o); if (!sel.firstChild) sel.firstChild = o; },
      insertBefore(o) { sel.options.unshift(o); sel.firstChild = o; },
      querySelector() { return null; }
    };
    Object.defineProperty(sel, 'innerHTML', {
      get() { return ''; },
      set() { sel.options = []; sel.firstChild = null; }
    });
    return sel;
  }
  const calls = { setRegion: [], toasts: [], tracks: [] };
  const sandbox = {
    D: {
      regions: [
        { id: 'a', province: '서울', name: '서울 · 광화문', district: '광화문', label: '광화문', short: '광화문', lat: 37.57, lng: 126.97 },
        { id: 'b', province: '부산', name: '부산 · 해운대', district: '해운대', label: '해운대', short: '해운대', lat: 35.16, lng: 129.16 },
        { id: 'c', province: '부산', name: '부산 · 서면', district: '서면', label: '서면', short: '서면', lat: 35.15, lng: 129.05 }
      ]
    },
    provinceSelect: makeSelect(),
    districtSelect: makeSelect(),
    regionSearch: { value: '' },
    filterState: { region: 'a', radius: 3000 },
    gotFirstData: true,
    storeSkeleton: { hidden: true },
    storeListEl: { hidden: true },
    mapReady: true,
    window: { PokeMoaMap: { setRegion: function (id) { calls.setRegion.push(id); } } },
    resetStoreList: function () {},
    closeSuggest: function () {},
    toast: function (m) { calls.toasts.push(m); },
    trackEvent: function (n) { calls.tracks.push(n); },
    document: { createElement: function () { return { value: '', textContent: '', selected: false, setAttribute: function () {} }; } },
    console
  };
  vm.createContext(sandbox);
  vm.runInContext([
    grab(APP, 'regionById'),
    grab(APP, 'optionLabel'),
    grab(APP, 'fillDistricts'),
    grab(APP, 'applyRegion'),
    grab(APP, 'selectRegion'),
    grab(APP, 'stageRegion')
  ].join('\n'), sandbox);

  /* 드롭다운에서 부산 · 해운대를 골랐을 때 — 선택값만 바뀌고 조회는 없다 */
  sandbox.stageRegion('b');
  check('드롭다운 선택은 지도 조회(setRegion)를 실행하지 않는다', calls.setRegion.length === 0, JSON.stringify(calls.setRegion));
  check('드롭다운 선택은 시·도를 맞춘다', sandbox.provinceSelect.value === '부산', sandbox.provinceSelect.value);
  check('드롭다운 선택은 시·군·구를 맞춘다', sandbox.districtSelect.value === 'b', sandbox.districtSelect.value);
  check('드롭다운 선택 안내에 [선택 지역 찾기]가 나온다', /선택 지역 찾기/.test(calls.toasts.join('|')), calls.toasts.join('|'));

  /* [선택 지역 찾기] — 이때만 조회 */
  sandbox.selectRegion('b');
  check('[선택 지역 찾기]에서만 지도 조회가 시작된다', calls.setRegion.length === 1 && calls.setRegion[0] === 'b', JSON.stringify(calls.setRegion));
})();

/* ─────────────────────────────────────────── ④-2 배선 검사 — change 핸들러가 applyRegion 을 부르지 않는다 */
(function wiring() {
  function handlerBlock(marker) {
    const start = APP.indexOf(marker);
    if (start < 0) return '';
    const end = APP.indexOf('\n  }\n', start);
    return APP.slice(start, end);
  }
  const prov = handlerBlock('if (provinceSelect) {\n    provinceSelect.addEventListener("change"');
  const dist = handlerBlock('if (districtSelect) {\n    districtSelect.addEventListener("change"');
  check('시·도 change 핸들러가 stageRegion 을 쓴다', /stageRegion\(/.test(prov), prov.slice(0, 80));
  check('시·도 change 핸들러가 applyRegion 을 부르지 않는다', !/applyRegion\(/.test(prov));
  check('시·군·구 change 핸들러가 stageRegion 을 쓴다', /stageRegion\(/.test(dist), dist.slice(0, 80));
  check('시·군·구 change 핸들러가 applyRegion 을 부르지 않는다', !/applyRegion\(/.test(dist));
  check('「수량 비공개 숨기기」 기본값은 OFF(체크 해제)',
    /hideUndisclosed: flagStored\(HIDE_HIDDEN_KEY, false\)/.test(APP));
  check('「필터 초기화」가 숨기기를 OFF 로 되돌린다',
    /filterState\.hideUndisclosed = false;/.test(APP));
})();

console.log('\n결과: ' + (failures ? failures + '개 실패' : '모두 통과'));
process.exit(failures ? 1 : 0);
