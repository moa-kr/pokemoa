#!/usr/bin/env node
/**
 * test-cooldown.js — v4.114 프론트 연타 방지 쿨타임(2.5초) 회귀 검사.
 *
 *   ① app.js 연타 방지 도우미 — 처음 누름에만 통과, 2.5초 동안은 중복 클릭 무시,
 *      그 사이 버튼 disabled·is-cool, 끝나면 스스로 풀린다
 *   ② 조회·새로고침 버튼 배선 — 선택 지역 찾기·내 위치로 찾기·이 지역 재검색·
 *      실시간 다시 조회·반경 1/3km·필터 초기화가 모두 쿨타임을 거친다
 *   ③ 429 대기 안내 회귀 — 429 응답 → rateLimited → RATE_NOTICE 표시·90초 뒤 재시도 유지
 *   ④ 정상 조회 회귀 — applyRelay 반영·429 안내 숨김·수동 토스트 유지
 *
 * 브라우저 없이 app.js·map.js 의 해당 함수만 떼어 vm 에서 돌린다.
 *   node relay/tests/test-cooldown.js
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');
const APP = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'app.js'), 'utf8');
const MAP = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'map.js'), 'utf8');
const CSS = fs.readFileSync(path.join(ROOT, 'assets', 'css', 'style.css'), 'utf8');

let failures = 0;
function check(name, cond, detail) {
  if (!cond) failures += 1;
  console.log((cond ? '  ✅ ' : '  ❌ ') + name + (detail ? ' — ' + detail : ''));
}

function grab(src, name) {
  const start = src.indexOf('  function ' + name + '(');
  if (start < 0) throw new Error('함수 없음: ' + name);
  const end = src.indexOf('\n  }\n', start);
  if (end < 0) throw new Error('끝 없음: ' + name);
  return src.slice(start, end + 4);
}

/* ─────────────────────────────── ① 쿨타임 도우미 동작 */
console.log('\n① 연타 방지 도우미');
const msMatch = APP.match(/var CLICK_COOLDOWN_MS = (\d+);/);
const COOL_MS = msMatch ? Number(msMatch[1]) : NaN;
check('쿨타임 상수는 2~3초(2000~3000ms) 안이다', COOL_MS >= 2000 && COOL_MS <= 3000, COOL_MS + 'ms');
check('app.js 쿨타임 상수 선언', /var CLICK_COOLDOWN_MS = 2500;/.test(APP));

let now = 1000;
const timers = [];
const sandbox = {
  Date: { now: function () { return now; } },
  setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
  clearTimeout: function () {},
  console: console
};
vm.createContext(sandbox);
vm.runInContext([
  'var CLICK_COOLDOWN_MS = ' + COOL_MS + ';',
  grab(APP, 'clickCooldownActive'),
  grab(APP, 'clickCooldownStart'),
  grab(APP, 'clickCooldownPass')
].join('\n'), sandbox);

function fakeBtn() {
  const classes = new Set();
  return {
    disabled: false,
    __classes: classes,
    classList: {
      add: function (c) { classes.add(c); },
      remove: function (c) { classes.delete(c); },
      contains: function (c) { return classes.has(c); }
    }
  };
}

const btn = fakeBtn();
check('처음 누르면 통과한다', sandbox.clickCooldownPass(btn) === true);
check('누른 직후 버튼이 disabled 가 된다', btn.disabled === true);
check('누른 직후 is-cool 표시가 붙는다', btn.__classes.has('is-cool'));
check('쿨타임 타이머가 2500ms 로 걸린다', timers.length === 1 && timers[0].ms === 2500, JSON.stringify(timers.map(function (t) { return t.ms; })));
check('0.5초 뒤 다시 누르면 막힌다', (now = 1500, sandbox.clickCooldownPass(btn) === false));
check('막힌 클릭은 새 타이머를 만들지 않는다', timers.length === 1);
check('2.49초 시점까지는 아직 막힌다', (now = 3499, sandbox.clickCooldownActive(btn) === true));
check('2.5초가 지나면 풀린다', (now = 3500, sandbox.clickCooldownActive(btn) === false));
timers[0].fn();
check('타이머가 끝나면 disabled 가 풀린다', btn.disabled === false);
check('타이머가 끝나면 is-cool 표시가 빠진다', !btn.__classes.has('is-cool'));
check('끝난 뒤 다시 누르면 또 통과한다', (now = 3600, sandbox.clickCooldownPass(btn) === true && btn.disabled === true));
check('disabled 가 없는 가짜 객체도 터지지 않는다', (function () {
  const bare = { classList: { add: function () {}, remove: function () {} } };
  now = 10000;
  sandbox.clickCooldownStart(bare, 100);
  return bare.__moaCoolUntil === 10100;
})());

/* ─────────────────────────────── ② 버튼 배선 */
console.log('\n② 조회·새로고침 버튼 배선');
function block(marker, len) {
  const start = APP.indexOf(marker);
  if (start < 0) return '';
  return APP.slice(start, start + (len || 1400));
}
const retryBlock = block('if (mapRetry) {\n    mapRetry.addEventListener("click"', 500);
check('실시간 다시 조회 — 쿨타임 통과 뒤에만 retry·relayReconnect 를 부른다',
  /if \(!clickCooldownPass\(mapRetry\)\) return;[\s\S]*window\.PokeMoaMap\.retry\(\);[\s\S]*relayReconnect\(\);/.test(retryBlock));
const geoBlock = block('if (geoBtn) {\n    geoBtn.addEventListener("click"', 400);
check('내 위치로 찾기 — 쿨타임 통과 뒤에만 locate 를 부른다',
  /if \(!clickCooldownPass\(geoBtn\)\) return;[\s\S]*window\.PokeMoaMap\.locate\(\);/.test(geoBlock));
const regionBlock = block('if (regionBtn) {\n    regionBtn.addEventListener("click"', 2200);
check('선택 지역 찾기 — 쿨타임 안의 클릭은 맨 먼저 무시한다', /function \(\) \{\s*if \(clickCooldownActive\(regionBtn\)\) return;/.test(regionBlock));
check('선택 지역 찾기 — 대상 확인 뒤 쿨타임을 시작한다',
  regionBlock.indexOf('if (!target)') >= 0 &&
  regionBlock.indexOf('clickCooldownStart(regionBtn);') > regionBlock.indexOf('if (!target)') &&
  regionBlock.indexOf('clickCooldownStart(regionBtn);') < regionBlock.indexOf('selectPlace('));
const radiusBlock = block('$$(".radius-btn").forEach(function (btn) {\n    btn.addEventListener("click", function () {\n      if (!clickCooldownPass(btn))', 500);
check('반경 1km/3km — 쿨타임 통과 뒤에만 반경을 바꾼다',
  /if \(!clickCooldownPass\(btn\)\) return;[\s\S]*classList\.add\("is-active"\)/.test(radiusBlock));
const resetBlock = block('var resetBtn = $("#filterReset");', 400);
check('필터 초기화 — 쿨타임 통과 뒤에만 재조회를 부른다',
  /if \(!clickCooldownPass\(resetBtn\)\) return;[\s\S]*filterState\.brand = "all";/.test(resetBlock));

const mapMs = MAP.match(/var RESEARCH_CLICK_COOLDOWN_MS = (\d+);/);
check('map.js 이 지역 재검색 쿨타임도 2~3초다', mapMs && Number(mapMs[1]) >= 2000 && Number(mapMs[1]) <= 3000, mapMs && mapMs[1]);
const researchBlock = grab(MAP, 'onResearchClick');
check('이 지역 재검색 — 2.5초 안의 다시 누름은 무시한다', /__moaCoolUntil && b\.__moaCoolUntil > Date\.now\(\)/.test(researchBlock) && /b\.__moaCoolUntil = Date\.now\(\) \+ RESEARCH_CLICK_COOLDOWN_MS/.test(researchBlock));
check('이 지역 재검색 — 쿨타임 시작이 조회 이벤트(research-here)보다 앞선다',
  researchBlock.indexOf('__moaCoolUntil = Date.now() +') < researchBlock.indexOf('emit("pokemoa:research-here"'));

check('쿨타임 동안 버튼을 흐리게 하는 CSS 가 있다',
  /\.ms-retry:disabled, \.map-research:disabled, \.geo-btn:disabled,\s*\.radius-btn:disabled, #filterReset:disabled \{ opacity: 0\.55; pointer-events: none; cursor: default; \}/.test(CSS));

/* ─────────────────────────────── ③ 429 대기 안내 회귀 */
console.log('\n③ 429 대기 안내 회귀');
const rateNotice = APP.match(/var RATE_NOTICE = "([^"]+)";/);
check('429 안내 문구가 그대로 있다', rateNotice && /지금 이용자가 많아 잠시 후/.test(rateNotice[1]), rateNotice && rateNotice[1].slice(0, 30));
const refreshBlock = APP.slice(APP.indexOf('  function relayRefresh(manual, force) {'), APP.indexOf('  function relayScheduleRefresh()'));
check('429 응답을 rate_limited 로 읽는다', /if \(res\.status === 429\) \{[\s\S]*limited\.rateLimited = true;[\s\S]*body\.retryAfterSec/.test(refreshBlock));
check('429 면 안내를 띄우고 90초 뒤 다시 시도한다',
  /if \(err && err\.rateLimited\) \{[\s\S]*showMapNotice\(RATE_NOTICE\);[\s\S]*relay\.timer = setTimeout\(function \(\) \{ relayRefresh\(false\); \}, 90000\);/.test(refreshBlock));
check('429 때 받아 둔 재고(relay.state online)는 지우지 않는다', /err\.rateLimited\) \{[\s\S]{0,160}relay\.state = "online";/.test(refreshBlock));
check('정상 응답이면 applyRelay 로 반영하고 안내를 닫는다', /window\.PokeMoaMap\.applyRelay\(payload\);[\s\S]*hideMapNotice\(\);/.test(refreshBlock));
check('수동 새로고침이면 실제 재고 반영 토스트를 띄운다', /if \(manual && n\) toast\("실제 재고 " \+ n \+ "곳을 지도에 반영했습니다\."\);/.test(refreshBlock));

console.log('\n결과: ' + (failures ? failures + '개 실패' : '모두 통과'));
process.exit(failures ? 1 : 0);
