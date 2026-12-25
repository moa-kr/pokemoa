/* =========================================================================
   포켓몬카드모아 — 서비스 워커 (2026-11-29, v2)
   목적은 두 가지뿐입니다.
     1) 안드로이드 크롬이 '앱 설치'를 제안할 수 있게 하는 최소 요건(fetch 처리)
     2) 인터넷이 끊겼을 때 흰 화면 대신 안내 페이지(offline.html) 보여 주기
   사이트 자산·데이터는 캐시에 담지 않습니다. site-config.json·pokemongo.json
   처럼 자주 바뀌는 파일이 낡은 값으로 보이지 않도록, 모든 요청은 그대로
   네트워크로 보내고(패스스루) 실패한 '페이지 열기'만 오프라인 안내로 받습니다.
   v2(2026-11-29) — 진행률·피규어 수정(v4.68)을 폰에서도 바로 받도록 캐시 이름을 올리고,
   설치 때 skipWaiting·활성화 때 clients.claim 으로 구버전이 남지 않게 합니다.
   v4(2026-12-04, 사이트 v4.96) — 자산은 캐시하지 않는 규칙 그대로. 사이트 버전 표기(v4.96)에
   맞춰 오프라인 캐시 이름만 올려, 열어 둔 탭이 옛 서비스 워커를 붙들지 않게 합니다.
   v5(2026-12-05, 사이트 v4.97) — 카드 퀴즈·주목 카드 TOP 5·내 찜을 더한 버전. 같은 이유로
   오프라인 캐시 이름만 한 단계 올립니다(자산은 종전처럼 캐시하지 않음).
   v6(2026-12-05, 사이트 v4.98) — 도감·퀴즈·TOP 5 에 실제 카드 이미지(assets/cards)를 붙인 버전.
   카드 이미지는 지도·데이터처럼 네트워크에서 그대로 받고, 오프라인 캐시 이름만 올립니다.
   v7(2026-12-05, 사이트 v4.99) — 세트 9종 박스 실제 이미지(assets/boxes)를 도감 세트 선택·
   세트 헤더·다른 박스 정가 구매처에 붙인 버전. 같은 이유로 오프라인 캐시 이름만 올립니다.
   v8(2026-12-05) — 모아 패밀리 아이콘(노란 배경 + 흰 2×2 그리드 + 번개)으로 교체.
   아이콘은 캐시하지 않으므로(네트워크 그대로) 오프라인 캐시 이름만 한 단계 올립니다.
   v9(2026-12-05) — 헤더·푸터 로고도 같은 마크(골드 배경 + 흰 2×2 그리드 + 번개)로 교체.
   화면(HTML)은 네트워크 우선이라 인라인 로고는 바로 반영되고, 오프라인 사본 이름만 한 단계 올립니다.
   v10(2026-12-05) — 새로고침 때 꺼 둔 섹션·바로가기 칩이 한 프레임 보이던 문제 수정(첫 페인트 전 숨김).
   같은 이유로 오프라인 캐시 이름만 한 단계 올립니다(자산은 종전처럼 캐시하지 않음).
   v11(2026-12-06, 사이트 v4.100) — 포켓몬 GO 일정 달력 C안(오늘·이번 주 핵심 카드 +
   글자 칩 달력 + 장기 일정 접이식). 같은 이유로 오프라인 캐시 이름만 한 단계 올립니다.
   v14(2026-12-08) — 정가 구매처 #channels 딥링크, 지난 일정 배지, JSON 중복 요청·토스트 정리.
   자산은 종전처럼 캐시하지 않고, 열어 둔 탭이 옛 서비스 워커를 붙들지 않게 이름만 올립니다.
   v16(2026-12-13, 뮤즈 2차 디자인 보완) — 설치는 그대로, 캐시 이름만 한 단계 올립니다.
   v17(2026-12-16, 사이트 v4.110) — 오프라인 판매처 줄 접기/펼치기(기본 접힘·1곳 이상 자동 펼침)와
   폰 폭 네 탭 상단 여백 통일. 자산은 종전처럼 캐시하지 않고, 열어 둔 탭이 옛 서비스 워커를
   붙들지 않게 이름만 올립니다.
   v18(2026-12-16, 사이트 v4.111) — 폰 폭 「정가 구매처」(#panel-home) 위 여백을 다른 4개 탭과
   맞춤(.hero margin-top 10px · 첫 노출 섹션 padding-top 11px). 자산은 종전처럼 캐시하지 않고,
   열어 둔 탭이 옛 서비스 워커를 붙들지 않게 이름만 올립니다.
   v19(2026-12-17) — GS25 재고 0곳·일시 차단(CloudFront 403)일 때 진행률 행에 「로그인 연동 전」
   대신 「조회 완료 · 0곳 확인」을 적도록 수정(app.js?v=199). 자산은 캐시하지 않고 이름만 올립니다.
   v20(2026-12-21, 사이트 v4.113) — 카카오 애드핏(AdFit) 투트랙 대비: ads-config.js·ads-slot.js(?v=3)에
   애드핏 설정·로더 자리를 추가(기본 OFF). 자산은 종전처럼 캐시하지 않고 이름만 올립니다.
   v25(2026-12-25, 사이트 v4.117) — 쿠팡 파트너스 3열 세로 iframe 위젯을 한 줄 카드형으로 바꾸고
   「동네에서 찾기」는 지도·매장 목록 바로 아래, 「정가 구매처」는 30th 정가 채널 목록 바로 아래로 옮김
   (style.css?v=211 · index.html). 폭 보정: 카드 가로 배치는 900px 이상, 359px 이하(≈320px)는
   여백·글자를 더 줄여 가로 넘침 0. 자산은 종전처럼 캐시하지 않고 이름만 올립니다.
   v27(2026-12-25, 사이트 v4.119) — 쿠팡 파트너스 카드를 「썸네일만」 으로 바꿈(카드 안 글자 제거,
   공식 상품 썸네일 3장 + 깨짐 대체 상품명 · style.css?v=213 · index.html).
   자산은 종전처럼 캐시하지 않고 이름만 올립니다.
   v26(2026-12-25, 사이트 v4.118) — 「동네에서 찾기」 쿠팡 파트너스 스트립을 오프라인 판매처 줄
   바로 아래로 옮기고, 모바일(≤899px) 글씨·여백을 한 단계 더 줄임(style.css?v=212 · index.html).
   자산은 종전처럼 캐시하지 않고 이름만 올립니다.
   v23(2026-12-23, 사이트 v4.115) — 홈 탭 패널(.tab-panel)들의 기본 hidden 해제 + hero 기본
   숨김 해제 + <html data-home-hidden> 단일 토글(app.js?v=202). JS 없는 크롤러가 홈 본문을 그대로
   읽도록 하고, 브라우저에서는 첫 페인트 전 탭 패널 style 로 한 탭만 표시합니다. 자산은 종전처럼
   캐시하지 않고 이름만 올립니다.
   v22(2026-12-23, 사이트 v4.115) — 홈 탭 패널 기본 hidden 해제 1차(app.js?v=201).
   v21(2026-12-23, 사이트 v4.114) — 주변 매장·재고 조회·새로고침 버튼 연타 방지 2.5초 쿨타임
   (app.js?v=200 · map.js?v=172 · style.css?v=209). 자산은 종전처럼 캐시하지 않고 이름만 올립니다.
   v15(2026-12-09, 사이트 v4.105) — 재고 신선도 표시(마지막 갱신 시각·지연·중계 끊김).
   같은 이유로 오프라인 캐시 이름만 한 단계 올립니다(자산은 종전처럼 캐시하지 않음).
   ========================================================================= */

const CACHE = 'pokemoa-offline-v27';
const OFFLINE_URL = new URL('offline.html', self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE);
        await cache.add(new Request(OFFLINE_URL, { cache: 'reload' }));
      } catch (err) {
        /* 오프라인 안내를 못 담아도 설치는 계속합니다. */
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('pokemoa-offline-') && key !== CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  /* GET 이 아니거나(제보·문의 POST), 다른 출처(중계 서버·카카오맵·애드센스)면
     손대지 않고 브라우저 기본 동작에 맡깁니다. */
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  /* 페이지 열기만 오프라인 안내로 받아 줍니다. */
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch (err) {
          const cache = await caches.open(CACHE);
          const cached = await cache.match(OFFLINE_URL);
          if (cached) return cached;
          return new Response(
            '<!doctype html><meta charset="utf-8"><title>오프라인</title>' +
              '<p style="font:16px/1.6 system-ui;padding:24px">인터넷에 연결되어 있지 않습니다. 연결을 확인한 뒤 다시 열어 주세요.</p>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
      })()
    );
  }

  /* 그 밖의 정적 자산·데이터(css·js·json·png)는 캐시 없이 네트워크 그대로. */
});
