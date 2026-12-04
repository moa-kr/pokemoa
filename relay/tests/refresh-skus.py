#!/usr/bin/env python3
"""SKU 레지스트리 새로 고침 — 새 세트가 나오면 이 스크립트 한 번.

    python3 relay/tests/refresh-skus.py            # 수집 → relay/pokemon-skus.json + server.js 내장 사본 갱신
    python3 relay/tests/refresh-skus.py --dry-run  # 수집·계산만 하고 파일은 쓰지 않음

하는 일
  ① GS25 상품 검색(인증 없음)을 여러 키워드로 훑어 '포켓몬카드…' 카드 상품을 모은다.
  ② CU 재고 검색(인증 없음)을 '포켓몬카드'·'포켓몬' 으로 페이지 끝까지 읽어 분류가 '카드완구' 인 상품을 모은다.
  ③ 판정 규칙(map.js·relay 와 같은 isCardAccessory/looksLikeCard)으로 카드만 남기고,
     이름으로 unit(pack|box) 을 나눈 뒤 OVERRIDES(사람이 확인한 예외)를 덮어쓴다.
     · pack = 1팩 상품(하이클래스 1팩 포함 — 가격이 비싸도 1팩이다)
     · box  = 상자형 상품(20~30팩 통박스·스타터 세트·구축 덱)
  ④ relay/pokemon-skus.json 을 쓰고, server.js 안의 SKU_REGISTRY_BUILTIN 도 같은 내용으로 바꾼다.
  ⑤ relay/tests/test-registry.js 로 드리프트가 없는지 확인한다.

이마트24 매장 전용 SKU(30주년셀레브레이션·크림슨헤이즈·나이트원더러)는 어느 공개 검색에도
나오지 않으므로 MANUAL 에 손으로 적습니다(바코드는 GS25·CU 와 같은 EAN).
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
RELAY = os.path.abspath(os.path.join(HERE, '..'))
SERVER = os.path.join(RELAY, 'server.js')
JSON_FILE = os.path.join(RELAY, 'pokemon-skus.json')
CACHE = os.path.join(HERE, '.cache')

GS25_UA = ('Mozilla/5.0 (Linux; Android 15; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) '
           'Version/4.0 Chrome/124.0 Mobile Safari/537.36')
CU_UA = ('Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 (KHTML, like Gecko) '
         'Version/4.0 Chrome/138.0.0.0 Mobile Safari/537.36;BGFCU')

GS25_KEYWORDS = ['포켓몬카드', '포켓몬 카드', '30주년', '확장팩', '부스터', '크림', '나이트원더러',
                 '어비스아이', '메가', '스타터', '하이클래스', '스페셜세트']
CU_KEYWORDS = ['포켓몬카드', '포켓몬']

# 서버(map.js·relay)와 같은 카드/용품 판정 규칙
CARD_PRODUCT_WORDS = re.compile(r'(부스터|확장팩|스타터|구축\s*덱|프리미엄\s*덱|하이클래스|스페셜\s*세트|미니\s*틴|컬렉션\s*박스|덱\s*세트|부스터\s*박스)')
CARD_ACCESSORY_WORDS = re.compile(r'(케이스|슬리브|프로텍터|보호\s*필름|바인더|파일|플레이\s*매트|매트|토큰|주사위|다이스|데미지\s*카운터|보관|앨범|스탠드|홀더|디바이더|카드\s*실드|실드\s*\d)')

# 사람이 확인한 예외 — (단위, 우선순위, 체인별 이름)
OVERRIDES = {
    '8800286275732': {'unit': 'pack', 'priority': 1, 'names': {
        'gs25': '포켓몬카드)30주년메가확장팩',
        'cu': '포켓몬)30주년기념카드',
        'emart24': '포켓몬카드)30주년셀레브레이션'}},
    '8800286279693': {'unit': 'box', 'priority': 2},
    '8800286279532': {'unit': 'box', 'priority': 2},
    '8800286279549': {'unit': 'pack', 'priority': 1},
    '8800286278801': {'unit': 'box', 'priority': 2},
    '8809286671049': {'unit': 'box', 'priority': 3},
    '8800286278689': {'unit': 'pack', 'priority': 1},
    '8800286279273': {'unit': 'pack', 'priority': 1},
    '8809945338399': {'unit': 'pack', 'priority': 1},
    '8800286279891': {'unit': 'box', 'priority': 2},
    '8800286279877': {'unit': 'box', 'priority': 2},
    '8800286279914': {'unit': 'box', 'priority': 2},
    '8809945337583': {'priority': 1},
    '8809945338085': {'priority': 1},
}

# 이마트24 매장 전용(검색에 안 나오는) SKU — 필요하면 여기에 추가
MANUAL = [
    ('8800286275732', '포켓몬카드)30주년셀레브레이션', 3500),
    ('8809945337583', '포켓몬카드)크림슨헤이즈', 1000),
    ('8809945338085', '포켓몬카드)나이트원더러', 1000),
]

HOT = re.compile(r'(30\s*주년|celebration|닌자스피너|인페르노|스톰에메랄|니힐제로|초전브레이커|메가브레이브|메가심포니아|크림슨헤이즈|나이트원더러|어비스아이)')

# v2.7 — 2단위 판정. 예전에는 `가격 >= 4,500원` 을 box 로 묶어 하이클래스 1팩
# (메가드림EX·메가엘레이드EX·테라스탈페스타EX)이 통박스로 잘못 분류됐다.
# 이제 box 는 이름이 상자형(박스·스타터·구축 덱·게임3000·스타터 세트)일 때만이다.
BOX_NAME = re.compile(r'(박스|box|스타트|스타터|구축\s*덱|프리미엄\s*덱|덱\s*세트|게임\s*3000|나오하마스카나|이브이ex|조로아조로아크)', re.I)


def unit_of(name: str) -> str:
    return 'box' if BOX_NAME.search(name or '') else 'pack'


def is_card_accessory(name: str) -> bool:
    if not name:
        return False
    if CARD_PRODUCT_WORDS.search(name):
        return False
    return bool(CARD_ACCESSORY_WORDS.search(name))


def looks_like_card(name: str) -> bool:
    s = name or ''
    if re.search(r'빼빼로|과자|음료|우유|아이스크림|젤리|초콜릿', s):
        return False
    if is_card_accessory(s):
        return False
    return bool(re.search(r'카드|card|tcg|확장팩|부스터|celebration|스타터|덱|이브이|피카츄|리자몽|파트너즈', s, re.I))


def http_json(url, payload=None, headers=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, method='POST' if data else 'GET', headers=headers or {})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode())


def harvest_gs25():
    rows = {}
    headers = {'accept': 'application/json, text/plain, */*', 'content-type': 'application/json',
               'accept-language': 'ko-KR,ko;q=0.9', 'origin': 'https://woodongs.com',
               'referer': 'https://woodongs.com/', 'user-agent': GS25_UA}
    for kw in GS25_KEYWORDS:
        try:
            d = http_json('https://b2c-apigw.woodongs.com/search/v3/totalSearch', {'query': kw}, headers)
        except Exception as e:
            print('  · GS25 "%s" 실패: %s' % (kw, e))
            continue
        for col in (d.get('SearchQueryResult', {}).get('Collection') or []):
            for doc in ((col.get('Documentset') or {}).get('Document') or []):
                f = doc.get('field') or {}
                code = str(f.get('itemCode') or '')
                if code and code not in rows:
                    rows[code] = {'code': code, 'name': str(f.get('itemName') or ''), 'price': f.get('sellPrice')}
    return list(rows.values())


def harvest_cu():
    rows = {}
    headers = {'content-type': 'application/json', 'accept': 'application/json, text/javascript, */*; q=0.01',
               'x-requested-with': 'XMLHttpRequest', 'AJAX': 'true', 'user-agent': CU_UA,
               'origin': 'https://www.pocketcu.co.kr', 'referer': 'https://www.pocketcu.co.kr/search/stock/main'}
    for kw in CU_KEYWORDS:
        off = 0
        while off < 600:
            try:
                d = http_json('https://www.pocketcu.co.kr/api/search/rest/stock/main',
                              {'searchWord': kw, 'prevSearchWord': '', 'spellModifyUseYn': 'Y',
                               'offset': off, 'limit': 40, 'searchSort': 'recom'}, headers)
            except Exception as e:
                print('  · CU "%s" 실패: %s' % (kw, e))
                break
            res = d.get('data', {}).get('stockResult', {}).get('result', {}) or {}
            got = res.get('rows') or []
            for row in got:
                f = row.get('fields') or {}
                code = str(f.get('item_cd') or '')
                if code and code not in rows:
                    rows[code] = {'code': code, 'name': str(f.get('item_nm') or ''),
                                  'price': f.get('hyun_maega'),
                                  'lclass': f.get('lclass_nm') or '', 'dclass': f.get('dclass_nm') or ''}
            off += 40
            if not got or off >= (res.get('total_count') or 0):
                break
    return list(rows.values())


def build(gs_rows, cu_rows):
    skus = {}

    def put(code, name, price, brand, extra=()):
        code = str(code).strip()
        if not re.fullmatch(r'\d{8,14}', code) or not name:
            return
        name = re.sub(r'^\[[^\]]+\]', '', name).strip()
        row = skus.get(code)
        if not row:
            unit = unit_of(name)
            row = skus[code] = {'code': code, 'name': name, 'unit': unit,
                                'priority': 1 if HOT.search(name) else 2,
                                'brands': set(), 'names': {}, 'price': None}
        row['brands'].add(brand)
        for b in extra:
            row['brands'].add(b)
        if row['names'].get(brand) != name:
            row['names'].setdefault(brand, name)
        if row['price'] is None and price not in (None, ''):
            try:
                row['price'] = int(float(price))
            except (TypeError, ValueError):
                pass

    for r in gs_rows:
        nm = str(r.get('name') or '')
        if nm.startswith('포켓몬카드') and looks_like_card(nm):
            put(r['code'], nm, r.get('price'), 'gs25', extra=('emart24',))

    for r in cu_rows:
        nm = str(r.get('name') or '')
        code = str(r.get('code') or '')
        if re.search(r'이즐|교통카드|캐시비', nm) or is_card_accessory(nm):
            continue
        if code.startswith('22020') and code != '2202000150121':
            continue
        if '카드완구' in ('%s/%s' % (r.get('lclass'), r.get('dclass'))) or code == '2202000150121':
            put(code, nm, r.get('price'), 'cu', extra=('emart24',))

    for code, name, price in MANUAL:
        put(code, name, price, 'emart24')

    out = []
    for code, row in skus.items():
        ov = OVERRIDES.get(code, {})
        names = dict(row['names'])
        names.update(ov.get('names', {}))
        out.append({
            'code': code,
            'name': row['name'],
            'names': {k: names[k] for k in sorted(names) if names[k] != row['name']},
            'unit': ov.get('unit', row['unit']),
            'priority': ov.get('priority', row['priority']),
            'brands': sorted(row['brands']),
            'price': row['price'],
        })
    out.sort(key=lambda r: (r['priority'], r['unit'] != 'pack', r['name']))
    return out


def embedded_block(items):
    lines = []
    for it in items:
        row = {'code': it['code'], 'name': it['name']}
        if it.get('names'):
            row['names'] = it['names']
        row['unit'] = it['unit']
        row['priority'] = it['priority']
        row['brands'] = it['brands']
        lines.append('  ' + json.dumps(row, ensure_ascii=False, separators=(',', ':')))
    return 'const SKU_REGISTRY_BUILTIN = [\n' + ',\n'.join(lines) + '\n];'


def main():
    dry = '--dry-run' in sys.argv
    os.makedirs(CACHE, exist_ok=True)
    print('① GS25 수집…')
    gs_rows = harvest_gs25()
    print('   상품 %d종' % len(gs_rows))
    print('② CU 수집…')
    cu_rows = harvest_cu()
    print('   상품 %d종' % len(cu_rows))
    items = build(gs_rows, cu_rows)
    by = {}
    for it in items:
        for b in it['brands']:
            by[b] = by.get(b, 0) + 1
    print('③ 레지스트리 %d종 (팩 %d · 박스 %d) · 체인별 %s' % (
        len(items), sum(1 for i in items if i['unit'] == 'pack'),
        sum(1 for i in items if i['unit'] == 'box'), by))
    if dry:
        print('(--dry-run: 파일을 쓰지 않았습니다)')
        return 0

    payload = {
        'generatedAt': __import__('datetime').date.today().isoformat(),
        'source': 'GS25 상품검색 + CU 카드완구 분류 + 이마트24 매장 전용 수동 목록',
        'note': 'unit=pack 은 1팩(하이클래스 1팩 포함), box 는 상자형 상품(20~30팩 통박스·스타터 세트·구축 덱). 박스는 낱팩 합계에 더하지 않는다.',
        'items': items,
    }
    with open(JSON_FILE, 'w', encoding='utf-8') as f:
        f.write(json.dumps(payload, ensure_ascii=False, indent=1) + '\n')
    print('④ wrote', JSON_FILE)

    src = open(SERVER, encoding='utf-8').read()
    start = src.find('const SKU_REGISTRY_BUILTIN = [')
    end = src.find('\n];', start)
    if start < 0 or end < 0:
        print('❌ server.js 의 SKU_REGISTRY_BUILTIN 을 찾지 못했습니다 — 내장 사본은 손으로 맞춰 주세요')
        return 1
    src = src[:start] + embedded_block(items) + src[end + 3:]
    open(SERVER, 'w', encoding='utf-8').write(src)
    print('⑤ server.js 내장 사본 갱신')
    print('⑥ 확인: node relay/tests/test-registry.js')
    return 0


if __name__ == '__main__':
    sys.exit(main())
