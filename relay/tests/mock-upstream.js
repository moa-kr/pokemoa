#!/usr/bin/env node
/**
 * mock-upstream.js — 세 체인 업체 API 를 흉내 내는 초소형 서버 (테스트 전용)
 *
 * relay/server.js 를 EMART24_BASE·GS25_BFF_BASE·CU_BASE 로 이 서버에 붙여,
 * 실제 업체에 묻지 않고도 집계·9999(비공개)·전종 조회·부분 조회 로직을 확인한다.
 *
 * 시나리오(2026-12-02 보고서의 실측값을 그대로 옮김)
 *   · GS25 면목겸재점(VHH22): 닌자스피너 21 + 니힐제로 42 + 스톰에메랄다 42 + 인페르노X 42 = 147팩
 *   · 이마트24 R대치역점(28792): 30주년셀레브레이션 BIZQTY 9999(비공개) + 스톰에메랄다 1
 *   · 이마트24 고덕디엠스퀘어점(26955): 30주년 9999(비공개) + 스톰에메랄다 60
 *   · 이마트24 수원송죽점(25196): 나이트원더러 26 + 30주년 9999
 *   · CU 대치역점: 닌자스피너 0 · 어비스아이 1
 *   · FAIL_SKU 환경변수(기본 8809581507906=흑염의지배자)는 503 을 돌려 '미조회' 경로를 만든다.
 */
'use strict';

const http = require('node:http');

const PORT = Number(process.env.MOCK_PORT || 3999);
const FAIL_SKU = process.env.FAIL_SKU == null ? '8809581507906' : String(process.env.FAIL_SKU);

const GS25 = [
  { storeCode: 'VHH22', storeName: '면목겸재점', storeAddress: '서울 중랑구 면목로 1', storeXCoordination: '127.0815', storeYCoordination: '37.5722' },
  { storeCode: 'V7H37', storeName: '면목중앙점', storeAddress: '서울 중랑구 면목로 2', storeXCoordination: '127.0832', storeYCoordination: '37.5724' },
  { storeCode: 'VXX01', storeName: '먼외곽점', storeAddress: '서울 중랑구 용마산로 9', storeXCoordination: '127.1000', storeYCoordination: '37.5900' }
];
const GS25_QTY = { '8800286279372': { VHH22: 21 }, '8800286279143': { VHH22: 42 }, '8800286279709': { VHH22: 42 }, '8800286278535': { VHH22: 42 } };

const EMART = [
  { CODE: '28792', TITLE: 'R대치역점', LATITUDE: '37.4966', LONGITUDE: '127.0630', ADDRESS: '서울 강남구 대치동', PHONE: '02-1' },
  { CODE: '26955', TITLE: '고덕디엠스퀘어점', LATITUDE: '37.4973', LONGITUDE: '127.0645', ADDRESS: '서울 강남구 대치동2', PHONE: '02-2' },
  { CODE: '25196', TITLE: '수원송죽점', LATITUDE: '37.4960', LONGITUDE: '127.0610', ADDRESS: '경기 수원시', PHONE: '031-1' }
];
/* 이마트24 점포별 취급 상품 — 행이 없는 상품은 '취급하지 않음(0)'
   30주년 8800286275732 은 BIZQTY 9999 = '재고 있음(수량 비공개)' */
const EMART_QTY = {
  '8800286275732': { '28792': 9999, '26955': 9999, '25196': 9999 },
  '8800286279709': { '28792': 1, '26955': 60 },
  '8809945338085': { '25196': 26 }
};

const CU = [
  { storeCd: '40627', storeNm: '면목장평교점', latVal: 37.571846, longVal: 127.080744, doroStoreAddr1: '서울 중랑구 면목로 3' },
  { storeCd: '40628', storeNm: '대치역점', latVal: 37.4967, longVal: 127.0632, doroStoreAddr1: '서울 강남구 대치동' }
];
const CU_QTY = { '8800286279372': { '40627': 0, '40628': 0 }, '8800286279549': { '40628': 1 } };

function json(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function nearStores(list, lat, lng, radiusM, latKey, lngKey) {
  const R = 6371008.8;
  return list.filter((s) => {
    const aLat = Number(s[latKey]);
    const aLng = Number(s[lngKey]);
    const dLat = ((aLat - lat) * Math.PI) / 180;
    const dLng = ((aLng - lng) * Math.PI) / 180;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos((lat * Math.PI) / 180) * Math.cos((aLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))) <= radiusM;
  });
}

let calls = 0;
const server = http.createServer((req, res) => {
  calls += 1;
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const p = url.pathname;

  /* ── GS25 상품 검색 ── */
  if (p === '/search/v3/totalSearch') {
    return json(res, 200, {
      SearchQueryResult: {
        Collection: [
          {
            CollectionId: 'offlineItem',
            Documentset: {
              Document: Object.keys(GS25_QTY).map((code) => ({ field: { itemCode: code, itemName: '목업 ' + code, sellPrice: '1000' } }))
            }
          }
        ]
      }
    });
  }

  /* ── GS25 매장별 수량 ── */
  if (p === '/api/bff/v2/store/stock') {
    const code = String(url.searchParams.get('itemCode') || '');
    const lat = Number(url.searchParams.get('centerPositionYCoordination'));
    const lng = Number(url.searchParams.get('centerPositionXCoordination'));
    const radius = Number(url.searchParams.get('radiusCondition') || 1000);
    if (FAIL_SKU && code === FAIL_SKU) return json(res, 503, { error: 'mock failure' });
    const qty = GS25_QTY[code] || {};
    const stores = nearStores(GS25, lat, lng, radius, 'storeYCoordination', 'storeXCoordination').map((s) =>
      Object.assign({}, s, { realStockQuantity: qty[s.storeCode] == null ? 0 : qty[s.storeCode] })
    );
    return json(res, 200, { stores });
  }

  /* ── 이마트24 공개 매장 ── */
  if (p === '/api1/store') {
    return json(res, 200, { count: EMART.length, data: EMART });
  }

  /* ── 이마트24 점포별 수량 ── */
  if (p === '/api/stock/v3/stock-search/store' || p === '/api/stock/v2/stock-search/store') {
    const plu = String(url.searchParams.get('searchPluCode') || '');
    if (FAIL_SKU && plu === FAIL_SKU) return json(res, 503, { error: 'mock failure' });
    const biz = String(url.searchParams.get('bizNoArr') || '').split(',').filter(Boolean);
    const hits = EMART_QTY[plu] || {};
    const rows = [];
    for (const b of biz) if (hits[b] != null) rows.push({ BIZNO: b, PLU_CD: plu, BIZQTY: hits[b] });
    return json(res, 200, { storeGoodsQty: rows });
  }

  /* ── 이마트24 준비 호출 ── */
  if (p.startsWith('/api/stock/v1/')) return json(res, 200, { ok: true });
  if (p === '/stock/goods/search') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end('<html><body>ok</body></html>');
  }

  /* ── CU 점포별 수량 ── */
  if (p === '/api/store') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      let payload = {};
      try {
        payload = JSON.parse(body || '{}');
      } catch (e) {
        payload = {};
      }
      const code = String(payload.itemCd || payload.jipCd || '');
      const lat = Number(payload.latVal);
      const lng = Number(payload.longVal);
      if (FAIL_SKU && code === FAIL_SKU) return json(res, 503, { error: 'mock failure' });
      const qty = CU_QTY[code] || {};
      const list = nearStores(CU, lat, lng, 1500, 'latVal', 'longVal').map((s) =>
        Object.assign({}, s, { stock: qty[s.storeCd] == null ? '0' : String(qty[s.storeCd]) })
      );
      return json(res, 200, { totalCnt: list.length, storeList: list });
    });
    return;
  }

  /* ── CU 상품 검색(폴백용) ── */
  if (p === '/api/search/rest/stock/main') {
    return json(res, 200, {
      data: { stockResult: { result: { total_count: 2, rows: [
        { fields: { item_cd: '8800286279372', item_nm: '포켓몬)닌자스피너카드', on_item_no: 'A' } },
        { fields: { item_cd: '8800286279549', item_nm: '포켓몬)어비스아이카드', on_item_no: 'B' } }
      ] } } }
    });
  }

  json(res, 404, { error: 'mock 404 ' + p });
});

server.listen(PORT, '127.0.0.1', () => console.log('[mock] listening ' + PORT));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
module.exports = { server, calls: () => calls };
