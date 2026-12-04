#!/usr/bin/env node
/**
 * test-registry.js — SKU 레지스트리 드리프트 검사.
 *
 * 태블릿은 server.js 한 파일만 내려받아 자가 업데이트하므로, 레지스트리는
 *   ① relay/pokemon-skus.json (사람이 고치는 원본)
 *   ② server.js 안의 SKU_REGISTRY_BUILTIN (파일이 없을 때 쓰는 사본)
 * 두 곳에 있습니다. 이 검사는 둘이 어긋나면 실패합니다.
 *
 *   node relay/tests/test-registry.js
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const HERE = __dirname;
const SERVER = path.resolve(HERE, '..', 'server.js');
const JSON_FILE = path.resolve(HERE, '..', 'pokemon-skus.json');

const src = fs.readFileSync(SERVER, 'utf8');
const start = src.indexOf('const SKU_REGISTRY_BUILTIN = [');
if (start < 0) {
  console.error('❌ server.js 에 SKU_REGISTRY_BUILTIN 이 없습니다');
  process.exit(1);
}
const end = src.indexOf('\n];', start);
const literal = src.slice(src.indexOf('[', start), end + 2);
let builtin;
try {
  builtin = JSON.parse(literal);
} catch (err) {
  console.error('❌ SKU_REGISTRY_BUILTIN 파싱 실패:', err.message);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(JSON_FILE, 'utf8'));
const fileItems = Array.isArray(data) ? data : data.items;

let failures = 0;
const check = (name, cond, detail) => {
  if (!cond) failures += 1;
  console.log((cond ? '  ✅ ' : '  ❌ ') + name + (detail ? ' — ' + detail : ''));
};

const norm = (r) => ({
  code: String(r.code),
  name: r.name,
  unit: r.unit || 'pack',
  priority: Number(r.priority || 2),
  brands: (r.brands || []).slice().sort().join(','),
  names: JSON.stringify(r.names || {})
});

const a = builtin.map(norm).sort((x, y) => (x.code < y.code ? -1 : 1));
const b = fileItems.map(norm).sort((x, y) => (x.code < y.code ? -1 : 1));

check('내장 사본과 JSON 파일의 종수가 같다', a.length === b.length, a.length + ' vs ' + b.length);
const onlyBuiltin = a.filter((r) => !b.some((x) => x.code === r.code)).map((r) => r.code);
const onlyFile = b.filter((r) => !a.some((x) => x.code === r.code)).map((r) => r.code);
check('내장에만 있는 SKU 가 없다', onlyBuiltin.length === 0, onlyBuiltin.join(','));
check('JSON 에만 있는 SKU 가 없다', onlyFile.length === 0, onlyFile.join(','));
const mismatch = a.filter((r) => {
  const o = b.find((x) => x.code === r.code);
  return o && JSON.stringify(o) !== JSON.stringify(r);
});
check('같은 바코드의 내용이 같다', mismatch.length === 0, mismatch.map((r) => r.code).join(','));

/* 체인별 종수 — brief 기준(GS25 41종 이상) */
const byBrand = (list, brand) => list.filter((r) => r.brands.split(',').includes(brand)).length;
check('GS25 41종', byBrand(b, 'gs25') === 41, String(byBrand(b, 'gs25')));
check('CU 30종 이상', byBrand(b, 'cu') >= 30, String(byBrand(b, 'cu')));
check('이마트24 47종 이상', byBrand(b, 'emart24') >= 47, String(byBrand(b, 'emart24')));

/* 30주년(체인별 이름)과 크림슨헤이즈가 들어 있는지 */
const anniversary = b.find((r) => r.code === '8800286275732');
check('30주년 셀레브레이션(8800286275732) 포함', !!anniversary);
check('30주년은 pack', anniversary && anniversary.unit === 'pack');
check('30주년 이마트24 이름이 셀레브레이션', anniversary && /셀레브레이션/.test(anniversary.names));
check('크림슨헤이즈(8809945337583) 포함', b.some((r) => r.code === '8809945337583'));

/* 단위 구분(v4.96 — 팩·박스 2단위) — 박스가 낱팩으로 새지 않는지,
   하이클래스 1팩이 박스로 잘못 묶이지 않는지 */
const boxes = b.filter((r) => r.unit === 'box');
check('박스 SKU 가 따로 표시된다', boxes.length > 0, boxes.length + '종');
check('단위는 pack|box 둘뿐(세트 단위 없음)', b.every((r) => r.unit === 'pack' || r.unit === 'box'),
  b.filter((r) => r.unit !== 'pack' && r.unit !== 'box').map((r) => r.code).join(','));
check('스톰에메랄다(박스)는 box', (b.find((r) => r.code === '8800286279693') || {}).unit === 'box');
check('어비스아이(박스)는 box', (b.find((r) => r.code === '8800286279532') || {}).unit === 'box');
/* 하이클래스 1팩 3종은 pack (예전에는 가격 4,500원 이상이라 box 로 묶였다) */
for (const [code, label] of [['8800286278689', '메가드림EX'], ['8800286279273', '메가엘레이드EX'], ['8809945338399', '테라스탈페스타EX']]) {
  check('하이클래스 1팩 ' + label + ' 는 pack', (b.find((r) => r.code === code) || {}).unit === 'pack');
}
/* 상자형 단품(스타터 세트·구축 덱)은 box */
for (const [code, label] of [['8800286279891', '나오하마스카나ex'], ['8800286279877', '이브이ex'], ['8800286279914', '조로아조로아크ex'], ['8800286278801', '스타트덱배틀컬렉션'], ['8809286671049', '포켓몬카드게임3000']]) {
  check('상자형 ' + label + ' 은 box', (b.find((r) => r.code === code) || {}).unit === 'box');
}

console.log('\n결과: ' + (failures ? failures + '개 실패' : '모두 통과'));
process.exit(failures ? 1 : 0);
