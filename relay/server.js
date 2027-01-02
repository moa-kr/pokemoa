#!/usr/bin/env node
/**
 * 포켓몬카드모아(PokemonCardMoa) — 집 태블릿 실재고 조회 서버
 * ---------------------------------------------------------------
 * 태블릿(Termux)에서 `node server.js` 한 줄로 실행하는 무의존 단일 파일 서버입니다.
 * 외부 npm 패키지 없이 Node 18+ 내장 모듈(http, crypto, fetch)만 씁니다.
 *
 *   GET  /health    → { ok, service: "pokemoa-relay", version, time }
 *   GET  /api/nearby?lat=36.07&lng=129.39&keyword=포켓몬카드&radius=3000
 *                   → 이마트24 · CU · 세븐일레븐의 점포별 실재고를 모아 돌려줍니다.
 *   GET  /api/diag  → 체인별로 어디까지 됐는지(응답 코드·차단 여부)만 모아 보여 줍니다.
 *   GET  /api/seven?lat=&lng=&q= → 세븐일레븐만 따로(검색어 후보·점포·재고) 확인합니다.
 *   GET  /api/gs25-grid?lat=&lng=&radius=3000&items=바코드,바코드
 *                   → (v2.2) GS25 상품 지정 3km 격자 조회 — 카드가 아닌 피규어 같은 상품도
 *                     점포별 실재고를 17지점 격자로 합쳐 돌려줍니다.
 *   GET  /api/kream-movers → (준비 중 · 501) KREAM 시세를 사이트 「시세·팝수」 탭에 공급하는 자리
 *   GET  /api/pop?q=      → (준비 중 · 501) PSA·BRG 팝수를 공급하는 자리
 *   POST /admin/update    → (어드민 전용 · v2.0) 이 파일을 GitHub main 의 최신 판으로 교체·재시작
 *   ANY  /api/commerce-proxy?path=<인코딩한 /external/… 경로>
 *                   → (어드민 전용 · v2.9) 네이버 커머스 API(api.commerce.naver.com) 중계.
 *                     GET·POST·PUT·PATCH·DELETE · JSON·폼·multipart 본문 그대로 전달
 *
 * 실행 예:
 *   node server.js                       # 127.0.0.1:3100
 *   PORT=3100 HOST=0.0.0.0 node server.js # 같은 와이파이의 다른 기기에서도 접속
 *   cloudflared tunnel --url http://127.0.0.1:3100   # 밖에서 쓸 주소 만들기
 *
 * 환경 변수(선택)
 *   PORT / HOST              리슨 포트·주소 (기본 3100 / 127.0.0.1)
 *   RELAY_TIMEOUT_MS         체인별 조회 제한 (기본 8000)
 *   RELAY_CACHE_MS           같은 좌표 응답 캐시 (기본 60000, 0이면 끔)
 *   EMART24_BASE / CU_BASE / SEVEN_BASE   업체 주소가 바뀌었을 때 덮어쓰기
 *   EMART24_COOKIE           이마트24 웹뷰 세션 쿠키(있으면 그대로 사용)
 *   CU_COOKIE                포켓CU 쿠키(지금은 없어도 매장별 수량이 내려옵니다 — 예전 호환용)
 *   GS25_ACCESS_TOKEN        우리동네GS 로그인 access 토큰(재고 조회에 필요)
 *   GS25_REFRESH_TOKEN       우리동네GS refresh 토큰(있으면 만료 시 자동 갱신)
 *   GS25_SESSION_FILE        위 두 토큰·deviceId 를 담은 세션 파일 경로(0600) — 있으면 이 파일을 씁니다
 *   GS25_DEVICE_ID           세션을 만들 때 쓴 기기 ID(파일에 없을 때만)
 *   GS25_RADIUS              GS25 재고 조회 반경(m, 기본 1000 · 앱 기본값과 같게)
 *   SEVEN_AREA               세븐일레븐 점포 검색에 쓸 지역명(예: "포항" — 시/군 이름 하나가 잘 걸립니다)
 *   SEVEN_ITEM_CDS           세븐일레븐에 물어볼 상품 바코드(쉼표 구분, 없으면 자동)
 *   EMART24_AREA             이마트24 공개 매장 API 에 넣을 지역명(비우면 좌표를 주소로 바꿔 자동)
 *   GEO_PROVIDER             주소 찾기 우선순위 (기본 nominatim → bigdatacloud, "off"면 끔)
 *   RELAY_COMMERCE_TIMEOUT_MS        커머스 중계 업스트림 제한 (기본 25000)
 *   RELAY_COMMERCE_MAX_BODY_MB       커머스 중계 요청 본문 상한 MB (기본 40)
 *   RELAY_COMMERCE_RATE_LIMIT_PER_MIN  커머스 중계 IP당 분당 횟수 (기본 120)
 *   RELAY_COMMERCE_MAX_CONCURRENT    커머스 중계 전체 동시 건수 (기본 5)
 *   SEVEN_SM_CD / SEVEN_RSA_KEY_B64   예전 방식(암호화 경로) 수동 지정 — 지금은 쓰지 않음
 *
 * 2026-11-18 개정(v1.1)에서 바뀐 점
 *   · 이마트24: 점포 조회 전에 재고 페이지를 한 번 열어 세션 쿠키를 받아 두고,
 *     실패하면 v2/v3 재고 경로를 차례로 시도합니다. 차단(403/500)이면 그 사실을
 *     sources에 그대로 적어 「재고 0」과 구분합니다.
 *   · CU: 검색어가 '포켓몬'이면 과자(빼빼로)만 잡혀 카드가 0건이었습니다.
 *     '포켓몬카드'로 먼저 찾고 카드 상품만 골라 씁니다(상품 확인은 실제로 됨).
 *     매장별 수량(stock)은 로그인 세션에서만 내려오므로, 없으면 0으로 속이지 않고
 *     note로 알립니다(CU_COOKIE를 주면 수량까지 시도).
 *   · 세븐일레븐: 앱 전용 암호화 경로 대신 공개 경로를 씁니다.
 *     상품 메타 `GET /api/v1/open/product/search/stock?itemCd=바코드`
 *     → 매장별 실재고 `POST /api/v1/open/real-stock/multi/01/stocks`(점포 1곳씩).
 *     상품 코드와 지역명은 실행할 때 자동으로 찾습니다.
 *
 * 2026-11-18 개정(v1.2)에서 바뀐 점 — 세븐일레븐 점포 검색
 *   · 점포 검색 응답이 `SearchQueryResult.Collection[0].Documentset.Document[].field`
 *     안에 들어 있는데 예전 파서가 껍데기(row.storeCd)를 읽어 늘 0건으로 봤습니다.
 *     신세븐일레븐 웹뷰 JS 번들에서 확인한 실제 모양으로 고쳤습니다.
 *   · 지역명을 "포항시 북구"처럼 두 토큰으로 넣으면 0건이 나옵니다. 주소에서 뽑은
 *     후보(포항 → 포항시 → 포항북구 → 북구 → 동 이름)를 차례로 시도하고, 반경 안에
 *     점포가 잡히면 거기서 멈춥니다.
 *   · 재고는 앱이 쓰는 `multi/02/stocks`(점포 1곳 + 상품 여러 개)로 한 번에 받고,
 *     막히면 예전 `multi/01/stocks`(점포×상품)로 돌아갑니다.
 *   · `/api/seven` 으로 세븐일레븐만 따로 확인할 수 있게 했습니다.
 *
 * 2026-11-19 개정(v1.5) — 이마트24 점포 조회 500 제거·지역명 자동 확보
 *   · 이마트24 `POST /store/getNearStoreList` 는 이제 500(또는 차단 403)을 돌려줍니다.
 *     재고조회 화면(mapUtil.js)도 점포 목록을 이 API 가 아니라 앱 브리지에서 받아 옵니다.
 *     즉 이 경로는 사실상 폐기됐습니다. 그래서 점포는 공개 매장 API
 *     `GET https://emart24.co.kr/api1/store?page=N&search=지역명` 을 첫 순서로 씁니다.
 *     예전 폴백은 지역명이 비면 전국 5,690곳을 1~2페이지만 훑어 늘 0곳이었고,
 *     그 지역명을 CU 점포 주소에서만 얻어 CU 응답이 비면(청림동) 500이 그대로 올라갔습니다.
 *     이제 좌표를 역지오코딩(Nominatim→BigDataCloud)해 동/구/시 이름을 만들고,
 *     동→시+구→구→시 순으로 좁게 훑으며, 페이지도 count 에 맞춰 끝까지 읽습니다.
 *   · 재고는 그대로 `GET /api/stock/v3/stock-search/store` 를 씁니다(무로그인, 실측 확인).
 *     수량 행이 하나도 없을 때는 '생수'로 대조 조회를 한 번 해 보고, 그때도 0이면
 *     점포만 알려 주고 0으로 단정하지 않습니다(차단과 품절을 구분).
 *   · 세븐일레븐 지역명도 같은 역지오코딩 결과를 먼저 씁니다(CU 점포 목록이 비어도 동작).
 *   · `GET /api/emart24`, `GET /api/geo` 진단 경로 추가.
 *
 * 2026-11-19 개정(v1.6) — GS25 연동 + CU 매장별 수량 개통
 *   · CU: 앱 점포 조회 `POST /api/store` 에 `jipCd`(상품코드)·`recommendId:"stock"` 을 넣어야
 *     `storeList[].stock` 에 매장별 수량이 실려 옵니다(태블릿 밖에서 실측 확인: 같은 조건에서
 *     이 두 값이 없으면 stock=null, 넣으면 '0'·'12' 같은 실제 수량). 로그인 쿠키는 필요 없습니다.
 *     그래서 이제 CU도 상품별로 점포 수량을 모두 물어 「없음/미조회」를 구분합니다.
 *   · GS25: 상품은 공개 검색 `POST https://b2c-apigw.woodongs.com/search/v3/totalSearch`
 *     (본문 {"query":"…"}, 인증 없음)로 찾고, 매장별 수량은 우리동네GS 앱이 쓰는
 *     `GET https://b2c-bff.woodongs.com/api/bff/v2/store/stock?…&itemCode=바코드&…` 에
 *     정상 네이버 로그인으로 받은 `Authorization: Bearer <GS 토큰>` + `appinfo_*` 헤더를
 *     붙여 받습니다. 토큰이 없으면 401 `인증키가 제공되지 않음` 이므로, 세션이 없을 때는
 *     오류 대신 sources.gs25 = { ok:true, count:0, note:"GS25 로그인 세션(GS25_ACCESS_TOKEN) 필요" }
 *     로 조용히 알립니다.
 *   · 토큰 만료 1분 전이거나 재고가 401/403이면 `POST /api/bff/v4/auth/tokenReissue`
 *     (헤더 `Refresh: <refresh 토큰>`, 본문 없음)로 한 번 갱신하고 재시도합니다.
 *     `GS25_SESSION_FILE` 을 주면 회전된 두 토큰을 같은 파일에 0600으로 되씁니다.
 *   · 새 진단 경로 `GET /api/gs25?...` — 상품 검색·세션 상태·매장별 수량을 한 번에 보여 줍니다.
 *
 * 2026-11-18 개정(v1.3) — 세븐일레븐 재고 경로
 *   · 점포 검색은 v1.2에서 정상 동작(태블릿 실측: 포항 84건·반경 3km 17곳)하지만
 *     재고 경로가 403 `Access Denied: Invalid Access Token or Agent Information` 로 막힙니다.
 *     앱 웹뷰가 UA에 `app:k7app` 표식을 달고 요청하는 점(앱 코드도 이 값으로 앱 안을 판별)을 근거로
 *     재고 호출만 UA 후보 3종을 차례로 시도하고, 통한 UA를 기억합니다.
 *   · UA가 모두 막히면 점포마다 같은 요청을 되풀이하지 않고 한 번에 멈추고 사유를 note 에 남깁니다.
 *
 * 2026-11-19 개정(v1.7) — 3km 안 네 체인을 최대한 빠짐없이
 *   · 응답 점포 상한 MAX_STORES 40 → 200 (지도 마커 상한 180과 맞춤).
 *   · 이마트24: 공개 매장 API 를 페이지 끝까지 읽습니다(예전엔 3페이지·전국 검색어 1페이지에서 끊겨
 *     도심에서 뒤쪽 점포가 통째로 빠졌습니다). 반경 안 후보가 충분히 모이면 다음 검색어는 건너뜁니다.
 *   · CU: 한 번의 `POST /api/store` 가 가까운 순 10곳 안팎만 주므로, 반경 1.5km 이상이면
 *     중심 + 8방위(반경 2km 이상) 격자로 병렬 조회해 매장코드로 합칩니다.
 *     (환호동 3km 실측: 중심 9곳 → 9점 격자 39곳)
 *   · GS25: `radiusCondition` 은 1500 이 상한(2000 부터 엣지가 403)이라 중심 + 8방위 1500m 격자로
 *     조회해 합칩니다. (환호동 3km 실측: 중심 10곳 → 9점 격자 40곳)
 *   · 세븐일레븐: 점포 검색 `POST /api/v1/open/search/store` 가 2026-11-19 저녁부터
 *     `403 Access Denied: Invalid Access Token or Agent Information` 만 돌려줍니다(상품 메타 GET 은 정상).
 *     그래서 앱 웹뷰가 실제로 쓰는 경로 `POST /api/v1/stock/search/stores` 를 씁니다 —
 *     위경도를 앱 공개키(RSA-OAEP SHA-256)로 암호화해 보내면 점포와 실재고가 함께 옵니다.
 *     이 경로도 막히면 예전 점포 검색 경로를 세션 쿠키를 먼저 받아 두고(cookie prime) 재시도하고,
 *     그래도 안 되면 왜 막혔는지 `/api/seven` 의 `strategies` 에 그대로 남깁니다.
 *
 * 2026-11-19 개정(v1.8) — "로딩이 더 걸려도 더 많이" 요청에 맞춘 시간 예산 확대
 *   · 사이트가 응답을 32초까지 기다리므로, 체인별 소프트 마감 23초 · 전체 마감 27초로 늘렸습니다
 *     (예전 18초 안에 맞추려고 6~8초에서 끊던 것을 풀었습니다). 마감 직전에는 새 요청을 시작하지 않고,
 *     이미 나간 요청도 남은 시간만큼만 기다리므로 최악의 경우에도 30초를 넘지 않습니다.
 *   · CU·GS25 격자를 9점(중심 + 8방위 1.5km)에서 **17점(중심 + 내링 8방위 + 외링 8방위)** 로 늘렸습니다.
 *     3km 는 내링 1.1km · 외링 2.2km 라 3km 모서리까지 덮습니다. 동시 요청은 4로 유지해 403/429 를 피합니다.
 *   · 응답 점포 상한 200 → 470(거리순 정렬 후 상한). 지도도 같은 상한을 받습니다.
 *   · 이마트24 페이지 예산 18 → 36회(검색어당 최대 12페이지)로 늘려 도심에서도 끝까지 읽습니다.
 *   · 세븐일레븐은 CU 결과(바코드)를 기다려 시작하므로 남은 시간 안에서만 돌고, 늦으면 부분 결과를 냅니다.
 *
 * 2026-11-20 개정(v1.9) — CU 수량 복구(요청 조절)
 *   · 증상: v1.8 에서 CU 만 "점포는 찾았지만 매장별 수량이 비어 있습니다"(sources.cu.count 0).
 *   · 원인(실측 2026-11-20): CU `POST /api/store` 는 서버 응답 시작(TTFB)이 6.3~6.6초, 완료 6.7~7.1초입니다
 *     (단건·순차·동시 4 모두 같음 = 회선이 아니라 CU 서버 처리 시간). 그런데 v1.8 은 요청마다
 *     `sliceTms(stopAt, 4500)` 으로 4.5초에서 잘라, 37회 전부 AbortError → 빈 배열이 되어
 *     점포도 수량도 통째로 비었습니다. 같은 시각 1km 경로(5회)도 같은 이유로 0곳이었습니다.
 *     요청 본문·헤더·상품 선택은 v1.6 과 같아 되돌릴 payload 회귀는 없습니다.
 *   · 고친 것: ① 요청 타임아웃을 CU_TIMEOUT_MS(기본 12초, 실측 6.5초의 약 1.8배)까지 주되
 *     전체 27초 마감 안에서만 자릅니다.
 *     ② 격자는 17지점 37회 → 최대 5지점(중심 + 동서남북 1.5km) × 중심 상품 2종·격자 1종 = 6회.
 *     ③ 시작 간격 CU_PACE_MS(기본 400ms), 동시성은 1(직렬)로 시작하고, 잰 지연으로 27초 안에 못 끝날
 *        때만 필요한 만큼 올립니다(최대 3). 지연이 낮은 회선에서는 지정대로 직렬로만 돕니다.
 *     실측(같은 좌표): 중심 1지점 9곳 → 5지점 28곳, 5지점 직렬 34.1초(그래서 동시성 보정이 필요합니다).
 *   · GS25(17지점)·이마트24(전체 페이지)·27초 전체 마감은 v1.8 그대로입니다.
 *
 * 2026-11-20 개정(v2.0)에서 바뀐 점 — 어드민 원클릭 자가 업데이트
 *   · 어드민(모아 어드민 웹)이 `POST /admin/update` + `X-Admin-Token` 으로 로그인 토큰을
 *     보내면, 복지모아 서버(`bokjimoa.com/api/admin/session`)에 그 토큰이 아직
 *     유효한지 물어 통과한 요청만 실행합니다. RELAY_ADMIN_TOKEN 을 지정해 두면 그 키
 *     하나로도 됩니다(복지모아 서버가 잠들었을 때의 대비).
 *   · 내려받는 곳은 아래 UPDATER.sourceUrl **한 곳으로 고정**했습니다. 요청 본문·쿼리로
 *     주소나 셸 명령을 받지 않으므로, 이 서버로 임의 코드를 실행할 길은 없습니다.
 *   · 순서: server.next.js 로 저장 → "pokemoa-relay" 표식 확인 → `node --check` →
 *     server.js 를 server.js.bak 으로 백업 → 교체 → JSON 응답(res.end) → 300ms 뒤
 *     새 프로세스(출력은 server.log) → 기존 프로세스 종료. gs25-session.json 은 건드리지
 *     않습니다(같은 폴더의 파일만 읽습니다).
 *   · 포트가 아직 물려 있으면(EADDRINUSE) 새 프로세스가 250ms 부터 조금씩 늘려 가며
 *     다시 listen 합니다(최대 20회). 기존 프로세스도 server.close() 로 연결을 정리한
 *     뒤에 새 프로세스를 띄우므로 두 프로세스가 포트를 다투지 않습니다.
 *   · v1.9 의 CU 타임아웃 12초·5지점 격자, GS25 gs25-session.json 자동 로드/갱신,
 *     이마트24·세븐일레븐 조회는 그대로입니다(코드 변경 없음).
 *
 * 2026-11-20 개정(v2.1) — 오픈 전 마무리
 *   · 동네 결과 캐시: 좌표 소수점 3자리(~100m)·반경·검색어가 같으면 300초 동안 메모리 값을
 *     그대로 돌려줍니다(cached:true). 같은 동네를 여러 명이 열어도 업체 서버에는 한 번만 묻습니다.
 *   · 과다 요청 방어: 캐시에 없는 요청만 IP당 분당 15회 · 전체 동시 5건으로 제한하고,
 *     넘으면 HTTP 429 + { code: "rate_limited", retryAfterSec: 90 } 로 돌려보냅니다.
 *   · 기본 좌표 제거: lat·lng 를 주지 않으면 400(lat_lng_required). 예전 기본값은 운영자
 *     자택 근처 좌표였습니다. GS25 세션 만료시각 같은 개인 정보도 응답에서 뺐습니다.
 *   · CORS: `*` 대신 https://pokemoa.co.kr · https://moa-kr.github.io · http(s)://localhost · 127.0.0.1 만 허용합니다.
 *   · /health: rateLimitedCount · lastRateLimitedAt · errorCount · lastErrorAt · cacheSize 추가
 *     (긴급 감시 스케줄이 이 값을 읽습니다).
 *
 * 2026-11-21 개정(v2.2) — GS25 상품 지정 3km 격자 조회(피규어)
 *   · 새 경로 `GET /api/gs25-grid?lat=&lng=&radius=&items=바코드,바코드`.
 *     v2.1 의 카드 조회(/api/nearby)는 GS25 상품을 카드 상품만 골라 내므로(looksLikeCard),
 *     GS25 팜사이즈 원더 피규어(바코드 6970834313420·6970834313864·6971680453339) 같은
 *     상품은 조회되지 않았습니다. 상품을 바코드로 직접 지정해 받는 경로입니다.
 *   · 좌표 생성은 v1.8 의 3km 격자 로직(ringPlan·ringPoints — 중심 + 내링·외링 8방위 17지점)을
 *     그대로 재사용하고, 격자 지점마다 `radiusCondition` 을 1500(엣지 상한)까지 넓혀
 *     1km 조회보다 빈틈이 적습니다. 점포는 매장코드로 합치고 중심에서 radius 밖은 뺍니다.
 *   · items 를 주지 않으면 피규어 1·2·3탄 바코드를 씁니다. 상품은 최대 6종(GS25_GRID_MAX_ITEMS).
 *   · v2.1 과 같은 캐시(좌표 3자리·반경·바코드 목록, 300초)·레이트리밋(IP 분당 15회·동시 5건)을
 *     적용합니다. 캐시 적중은 세지 않습니다.
 *   · v2.1 의 기존 경로·동작은 바꾸지 않았습니다(gs25StockForItem 은 조회 반경 인자만 선택적으로
 *     받게 했고, 주지 않으면 예전과 똑같이 GS25_RADIUS 를 씁니다).
 *
 * 2026-11-26 개정(v2.3) — 롯데마트·토이저러스 점포별 실시간 재고
 *   · 새 경로 `GET /api/lottemart/stores?area=서울` — 롯데마트 모바일 도와센터
 *     (company.lottemart.com/mobiledowa)가 돌려주는 지역별 매장 목록(코드·이름). 6시간 캐시.
 *   · 새 경로 `GET /api/lottemart/stock?area=서울&market=2302&q=포켓몬&page=1` —
 *     그 점포의 상품명·가격·재고 수량/품절(`11 개` / `품절`). 3분 캐시.
 *   · 왜 중계가 필요한가: 도와센터는 로그인·토큰은 없지만 해외 IP 를 막고(미국 리전 서버에서
 *     연결 타임아웃), 브라우저에서 직접 부르면 CORS 로 막힙니다. 한국 IP 인 이 태블릿이
 *     대신 읽어 사이트에 넘깁니다.
 *   · 이 경로만 따로 분당 90회 제한(RELAY_LOTTE_RATE_LIMIT_PER_MIN). 기존 편의점 조회
 *     제한(분당 15회)과 섞지 않습니다. 캐시 적중은 세지 않습니다.
 *
 * 2026-11-30 개정(v2.4) — 롯데마트 502 원인 점검에서 나온 네 가지
 *   · 일시 오류 한 번은 스스로 회복합니다. 업스트림이 5xx·429 이거나 연결이 끊기면
 *     (경험상 '한동안 쉬었다 첫 요청'에서 반쯤 닫힌 keep-alive 연결이 끊기는 일이 잦음)
 *     전체 4초(RETRY_BUDGET) 안이면 0.5초 쉬고 한 번만 다시 읽습니다. 타임아웃은 다시 읽지 않습니다
 *     (이미 9초를 기다려 브라우저 12초 예산이 남지 않음).
 *   · 마지막 정상 매장 목록을 기억해 두었다가 업스트림이 실패하면 그 목록을 `stale:true` 로 계속 줍니다.
 *     태블릿이 재부팅돼도 남도록 `relay/.lotte-stores.json` 에도 적어 둡니다(7일 지난 목록은 버림).
 *   · 업스트림이 200 으로 점검 페이지를 주면(매장 0개) 정상으로 캐시하지 않고 `parse_failed` 로 알립니다.
 *     예전에는 빈 목록을 6시간 캐시해서 그 시·도의 롯데마트가 통째로 사라진 것처럼 보였습니다.
 *   · 없는(닫힌) 매장 코드는 업스트림까지 가지 않고 `404 market_unknown` 으로 답합니다. 예전에는
 *     업스트림 500 → `502 upstream_unreachable` 이 되어 고객 화면에 '중계 오류'로 보였습니다.
 *   · /health 의 `lotte` 에 업스트림 오류·재시도·stale·없는 매장 수를 남겨 다음 점검 때 원인을 바로 봅니다.
 *
 * 2026-12-01 개정(v2.5) — 롯데마트 상품 '2페이지 이후' 누락
 *   · 도와센터 점포 검색은 한 페이지에 상품 20건씩만 주고, 21건째부터는 `더보기 (2/6)` 처럼
 *     별도 페이지(`/inc/asp/search_product_list.asp?…&page=2`)로 넘깁니다. 예전 중계는 page=1 만
 *     읽어 상품이 20건을 넘는 점포(대형 매장)에서 카드·부스터가 통째로 빠졌습니다.
 *   · 이제 `page` 없이(또는 `page=1` 로) 부르면 첫 페이지가 알려 준 전체 페이지 수만큼
 *     `page=2, 3, …` 를 이어 읽어 **한 응답으로 합쳐** 줍니다. 안전 상한은 10페이지
 *     (`LOTTE_MAX_PAGES`), 전체 수집 예산은 6초(`LOTTE_PAGES_BUDGET_MS`)입니다.
 *   · 상한·예산에 걸리거나 뒷페이지가 실패하면 이미 받은 상품을 그대로 주고 `partial:true`
 *     (`pageError` 에 이유)로 알립니다 — 첫 페이지가 읽혔다면 502 로 통째로 버리지 않습니다.
 *   · `&page=2` 처럼 2 이상을 명시하면 그 페이지 한 장만 돌려줍니다(예전 클라이언트 호환).
 *   · 응답에 `pages`(업스트림이 알린 전체 페이지) · `pagesFetched`(실제로 읽은 페이지) · `partial` 추가.
 *
 * 2026-12-02 개정(v2.6) — 3사 카드 전종 조회 · 9999 수량 비공개 · 미조회 구분
 *   · 공용 SKU 레지스트리를 도입했습니다(relay/pokemon-skus.json + server.js 안에 같은 내용 내장).
 *     GS25 41종 · CU 34종 · 이마트24 60종(바코드 공유분 + 매장 전용 30주년·크림슨헤이즈·나이트원더러)을
 *     unit(pack|box)으로 나눠 담았고, 박스는 낱팩 합계에 더하지 않습니다.
 *   · 이마트24: 본점 카탈로그 검색(POST /stock/stock/search, MAX_PRODUCTS=5) 대신 레지스트리 바코드로
 *     `bizNoArr` 일괄 조회를 전 상품에 겁니다. 이제 30주년셀레브레이션처럼 본점 카탈로그에 없는
 *     매장 전용 상품도 잡히고, BIZQTY>=9999 는 수량이 아니라 '재고 있음(수량 비공개)' 표식으로 다룹니다
 *     (qty:null · state:"undisclosed" — 낱팩 합계에서 빠짐).
 *   · GS25: GS25_MAX_ITEMS(3종) 제한을 없애고 카드 전종을 격자 조회합니다. 요청 폭증은
 *     (좌표 100m · 상품) 단위 8분 캐시 + 마감 기반 동시성(기본 6 → 최대 12)으로 막습니다.
 *   · CU: 5종 제한을 없애고 카드 전종을 조회합니다. `distanceLimitYn:"Y"` 가 같은 결과를 5배 빠르게
 *     주는 것을 실측(2026-12-02)해 그 값을 쓰고, 동시성을 8→14 로 조절합니다.
 *   · 시간 안에 다 못 물은 상품은 「없음」으로 단정하지 않고 점포에 partial·uncheckedSkus 를 붙여
 *     사이트가 「일부 미조회」로 구분 표시하게 했습니다. sources.*.coverage 에 진행률을 남깁니다.
 *   · 새 진단 경로 `GET /api/skus` — 레지스트리 내용과 체인별 종수를 그대로 보여 줍니다.
 *
 * 2026-12-04 개정(v2.7) — 상품 단위를 팩 · 박스 2단위로 바로잡음 (하이클래스 1팩 교정)
 *   · 사용자 결정: **1팩 상품은 pack, 상자형 상품은 box.** 상자형에는 30팩 통박스(`스톰에메랄다(박스)`·
 *     `어비스아이(박스)`)와 스타터 세트·구축 덱(`나오하마스카나ex`·`이브이ex`·`조로아조로아크ex`·
 *     `스타트덱배틀컬렉션`·`포켓몬카드게임3000`)이 모두 들어갑니다.
 *   · v2.6 은 가격 4,500원 이상을 box 로 묶어 **하이클래스 1팩**
 *     (`메가드림EX`·`메가엘레이드EX`·`테라스탈페스타EX`)을 통박스처럼 box 로 잘못 분류했습니다.
 *     이제 이 세 상품은 pack 입니다(1팩 판매 단위). 박스 1개 ≠ 1팩 이므로 둘은 서로 더하지 않고,
 *     응답 점포에 `packs`·`boxes` 를 따로 적습니다.
 *   · 태블릿이 v2.6 인 채로도 사이트가 바로 보이도록, 웹(`assets/js/map.js`)이 바코드·상품명으로
 *     같은 보정을 한 번 더 합니다(중계 응답 unit 을 쓰되 하이클래스 바코드는 pack 으로 되돌림).
 *
 * 2026-12-25 개정(v2.8) — 429 과다 요청 제한 한도 상향(사용자 승인)
 *   · 429(`rate_limited`)가 잦다는 지적에 따라 사용자가 승인한 값으로 올렸습니다.
 *     IP당 분당 횟수 기본값 15 → **60회**(RELAY_RATE_LIMIT_PER_MIN), 전체 동시 조회 기본값
 *     5 → **15건**(RELAY_MAX_CONCURRENT). 환경변수를 주면 종전처럼 그 값이 우선합니다.
 *   · 캐시 적중은 세지 않는다는 규칙, 초과 시 HTTP 429 + retryAfterSec 90 응답,
 *     롯데마트 경로의 별도 분당 90회 제한은 그대로입니다.
 *
 * 2027-01-02 개정(v2.9) — 네이버 커머스 API 중계(/api/commerce-proxy) 추가
 *   · 왜: 네이버 커머스 API 센터의 호출 IP 허용 목록에 클라우드 컨테이너의 아웃바운드 IP 가
 *     매번 바뀌어(34.209.135.153 → 44.248.57.110) 그때마다 허용 IP 를 고쳐야 했습니다.
 *     집 태블릿(한국 고정 회선)이 대신 호출하게 하면 커머스 API 가 보는 호출 IP 가 하나로 고정됩니다.
 *   · 새 경로 `/api/commerce-proxy?path=<URL 인코딩한 /external/… 경로>` — GET·POST·PUT·PATCH·DELETE.
 *     요청의 메서드·본문(JSON·x-www-form-urlencoded·multipart 원본 바이트)·Authorization·Content-Type·Accept 를
 *     업스트림으로 넘기고, 업스트림의 상태 코드·Content-Type·응답 본문을 그대로 돌려줍니다(제한 25초).
 *   · 업스트림 주소는 `https://api.commerce.naver.com` 한 곳으로 고정합니다. 요청에서 호스트·전체 URL 을
 *     받지 않습니다. 경로는 `/external/` 로 시작해야 하고 `..`·`\`·`//`·`%`(경로 부분)·`#`·공백/제어문자가 있으면 400.
 *   · 인증은 /admin/update 와 같은 어드민 토큰(X-Admin-Token · 복지모아 어드민 세션 확인 또는 RELAY_ADMIN_TOKEN)
 *     하나뿐이며, 인증 전에는 업스트림에 닿지 않습니다. 토큰이 없으면 401, 틀리면 403.
 *     같은 IP 에서 토큰이 8번 틀리면 10분 동안 429 로 잠급니다.
 *   · 이 경로만 따로 IP당 분당 120회·전체 동시 5건 제한(RELAY_COMMERCE_*).
 *     기존 편의점 조회(분당 60회)·롯데마트(분당 90회) 제한·통계와 섞지 않습니다.
 *   · 로그에는 메서드·경로(쿼리 제외)·업스트림 상태·크기·걸린 시간만 남깁니다.
 *     Authorization 헤더·요청 본문·토큰·응답 본문은 절대 로그에 남기지 않습니다.
 *   · 보안 헤더 정리: 홉바이홉·기타 헤더(Cookie·X-Forwarded-For 등)는 넘기지 않고
 *     Authorization·Content-Type·Accept 세 개만 전달합니다.
 *
 * 주의: 편의점·롯데마트 경로는 조회만 합니다. 쓰기 요청은 자기 파일을 바꾸는 /admin/update 와
 *       어드민 토큰이 필요한 /api/commerce-proxy(네이버 커머스 API 로의 전달만) 둘뿐입니다.
 */

'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const VERSION = '2.9';
const SERVICE = 'pokemoa-relay';

const PORT = Number(process.env.PORT || 3100);
const HOST = process.env.HOST || '127.0.0.1';
const TIMEOUT_MS = Number(process.env.RELAY_TIMEOUT_MS || 8000);

/* ── v2.1 동네 결과 캐시 ──
   좌표 소수점 3자리(≈100m)·반경·검색어가 같은 요청은 5분 동안 메모리 값을 그대로 돌려줍니다.
   같은 동네를 여러 사람이 동시에 열어도 업체 서버에는 한 번만 묻습니다(cached:true). */
const CACHE_MS = Number(process.env.RELAY_CACHE_MS || 300000);
const CACHE_MAX = Math.max(20, Number(process.env.RELAY_CACHE_MAX || 200));

/* ── v2.1 과다 요청 방어 (v2.8 에서 한도 상향: 분당 15회·동시 5건 → 분당 60회·동시 15건) ──
   캐시에 없는 요청만 셉니다. IP당 분당 60회, 전체 동시 15건을 넘으면 429 로 돌려보내고
   사이트는 「잠시 후 다시 조회」 안내를 띄웁니다. */
const RATE_LIMIT_PER_MIN = Math.max(1, Number(process.env.RELAY_RATE_LIMIT_PER_MIN || 60));
const RATE_WINDOW_MS = 60000;
const MAX_CONCURRENT = Math.max(1, Number(process.env.RELAY_MAX_CONCURRENT || 15));
const RATE_LIMITED_MESSAGE = '현재 이용자가 많아 잠시 대기 중입니다. 약 1~2분 뒤에 다시 조회해 주세요.';

/* ── 자가 업데이트(v2.0) — 어드민 「최신 버전 업데이트」 버튼이 부르는 경로 ──
   내려받는 주소는 이 상수 하나뿐입니다. 요청이 보낸 URL·명령은 절대 쓰지 않습니다. */
const UPDATER = {
  sourceUrl: process.env.RELAY_UPDATE_URL || 'https://raw.githubusercontent.com/moa-kr/pokemoa/main/relay/server.js',
  verifyUrl: process.env.RELAY_ADMIN_VERIFY_URL || 'https://bokjimoa.com/api/admin/session',
  sharedKey: String(process.env.RELAY_ADMIN_TOKEN || '').trim(),
  marker: 'pokemoa-relay',
  fetchMs: Math.max(3000, Number(process.env.RELAY_UPDATE_FETCH_MS || 20000)),
  verifyMs: Math.max(2000, Number(process.env.RELAY_UPDATE_VERIFY_MS || 12000)),
  minIntervalMs: Math.max(0, Number(process.env.RELAY_UPDATE_MIN_INTERVAL_MS || 60000)),
  restartDelayMs: 300,
  restartDrainMs: 5000
};
const updateGuard = { running: false, lastAt: 0, lastResult: null, fails: 0, failWindowAt: 0 };

/* ── 네이버 커머스 API 중계(v2.9) — /api/commerce-proxy ──
   업스트림 호스트는 아래 한 곳으로 고정합니다. 요청이 보낸 URL·호스트는 절대 쓰지 않습니다. */
const COMMERCE_ORIGIN = 'https://api.commerce.naver.com';
const COMMERCE_TIMEOUT_MS = (() => {
  const n = Number(process.env.RELAY_COMMERCE_TIMEOUT_MS || 25000);
  return Number.isFinite(n) ? Math.min(60000, Math.max(1000, Math.trunc(n))) : 25000;
})();
const COMMERCE_MAX_BODY_BYTES = (() => {
  const n = Number(process.env.RELAY_COMMERCE_MAX_BODY_MB || 40);
  const mb = Number.isFinite(n) && n > 0 ? Math.min(100, Math.max(1, n)) : 40;
  return Math.round(mb * 1024 * 1024);
})();
const COMMERCE_RATE_PER_MIN = Math.max(1, Number(process.env.RELAY_COMMERCE_RATE_LIMIT_PER_MIN || 120));
const COMMERCE_MAX_CONCURRENT = Math.max(1, Number(process.env.RELAY_COMMERCE_MAX_CONCURRENT || 5));
const COMMERCE_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const COMMERCE_AUTH_MAX_FAILS = 8;
const COMMERCE_AUTH_WINDOW_MS = 10 * 60 * 1000;
const commerceGuard = {
  perIp: new Map(),      /* ip → [요청 시각…] */
  authFails: new Map(),  /* ip → { count, since } — 토큰 대입 시도 */
  inflight: 0,
  limitedCount: 0,
  lastLimitedAt: '',
  calls: 0,
  upstreamErrors: 0,
  timeouts: 0,
  rejected: 0,
  lastStatus: 0,
  lastCallAt: ''
};

const BASE = {
  emart24: process.env.EMART24_BASE || 'https://everse.emart24.co.kr',
  emart24Open: process.env.EMART24_OPEN_BASE || 'https://emart24.co.kr',
  cu: process.env.CU_BASE || 'https://www.pocketcu.co.kr',
  seven: process.env.SEVEN_BASE || 'https://new.7-elevenapp.co.kr',
  gs25Bff: (process.env.GS25_BFF_BASE || 'https://b2c-bff.woodongs.com').replace(/\/+$/, ''),
  gs25Apigw: (process.env.GS25_APIGW_BASE || 'https://b2c-apigw.woodongs.com').replace(/\/+$/, '')
};

/* v2.1 — 기본 좌표를 두지 않습니다. lat·lng 를 주지 않은 요청은 400 으로 돌려보냅니다
   (예전 기본값은 운영자 자택 근처 좌표라 공개 서버에 남길 값이 아니었습니다). */
const DEFAULT_KEYWORD = '포켓몬카드';
const DEFAULT_RADIUS = 3000;   // m — 사이트가 ?radius= 로 덮어쓸 수 있다
const SEVEN_RSA_PUBLIC_KEY =
  process.env.SEVEN_RSA_PUBLIC_KEY ||
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA7n9T9y2rflLzbudMjm+PslBSQTGGCPaySE5ayghbr6lRZ4QDA+WTf2SDxjBWh91J7C2NkTQ6FSHHxdFemvHBIKZtACNOBgsQaO7Q0Sh5nrl34XSVrq53hMIHC7OmP98Wqjqdz6c6BQFicyefGZffOtyG4eBjWtu0oAd0/wW902X0sVnzn/g30V6r1IvvE3ov8Nq49W2F7g1goh1IMPtay2lSvc1259vviV1ONOsqyzmrDY+q9kkEW6bXckZH53Soihhgf+bUA36qagV7EbQKorNwNHYyICHZRRxiFem7Y/vlYWIOamJNSdlPHRdl4epAPMHDVvRxGpteNWkVbr3ybQIDAQAB';

const MAX_PRODUCTS = 5;        // 체인당 재고를 물어볼 상품 수 (요청 예산 보호)
const GS25_MAX_ITEMS = (() => {
  const n = Number(process.env.GS25_MAX_ITEMS || 3);      // GS25는 상품 1개당 요청 1번
  return Number.isFinite(n) ? Math.min(6, Math.max(1, Math.trunc(n))) : 3;
})();
const GS25_RADIUS = Number(process.env.GS25_RADIUS || 1000);       // m — 우리동네GS 앱 기본 반경
const GEO_TTL_MS = 6 * 3600e3; // 좌표→주소 캐시 (같은 동네를 다시 물을 때 외부 호출을 아낀다)
const MAX_STORES = Number(process.env.RELAY_MAX_STORES || 470);    // 응답에 담는 점포 수(4사 합산, 거리순 상한)
const SEVEN_STORE_LIMIT = 40;  // 세븐일레븐 점포 상한(점포 1곳당 요청 1번인 폴백에서만 의미)
const SEVEN_MAX_ITEMS = 4;     // 세븐일레븐에서 점포마다 물어볼 상품 수(02 경로는 한 번에)

/* 격자 조회 설정 — 사이트가 32초까지 기다리므로 GS25 는 요청 수를 넉넉히 두되, 동시 요청은 4로 묶어
   편의점 API 가 단시간 과다 요청으로 403/429 를 걸지 않게 한다. */
/* v1.9 — CU 는 요청 수를 줄이고 시작 간격을 둔다(위 개정 주석 참조).
   CU /api/store 는 서버 처리만 약 6.5초라, 요청 하나의 시간 제한이 그보다 짧으면 수량이 통째로 빈다. */
const CU_CENTER_ITEMS = envClamp('CU_CENTER_ITEMS', 2, 1, 5);        // 중심 지점에서 물어볼 상품 수
const CU_RING_ITEMS = envClamp('CU_RING_ITEMS', 1, 1, 3);            // 격자 지점에서 물어볼 상품 수
const CU_RING_RADIUS_M = envClamp('CU_RING_RADIUS_M', 1500, 1400, 2500); // 격자 지점 거리(1.4km 이상)
const CU_PACE_MS = (() => {
  const n = Number(process.env.CU_PACE_MS);
  return Number.isFinite(n) && n >= 0 ? Math.min(3000, Math.trunc(n)) : 400; // 요청 시작 간격
})();
const CU_MAX_CONCURRENCY = envClamp('CU_MAX_CONCURRENCY', 3, 1, 5);  // 지연이 클 때만 올리는 동시성 상한
const CU_TIMEOUT_MS = envClamp('CU_TIMEOUT_MS', Math.max(TIMEOUT_MS, 12000), 3000, 20000);
const GS25_RING_CONCURRENCY = envClamp('GS25_RING_CONCURRENCY', 4, 1, 8);
/* v2.2 — 피규어 3km 격자. 격자 지점마다 묻는 반경은 1500(엣지 상한)까지 넓혀 빈틈을 줄인다. */
const GS25_GRID_QUERY_RADIUS = envClamp('GS25_GRID_QUERY_RADIUS', 1500, 300, 1500);
const GS25_GRID_MAX_ITEMS = envClamp('GS25_GRID_MAX_ITEMS', 3, 1, 6);
/* items 없이 부를 때 쓰는 기본 상품 — GS25 포켓몬스터 팜사이즈 원더 피규어 1·2·3탄(2026-11-20 출시).
   이름은 우리동네GS 상품 검색이 돌려주는 표기 그대로다(2026-11-21 확인). */
const FIGURE_ITEMS = [
  { code: '6970834313420', name: '퍼니즘)포켓몬스터팜사이즈원더1' },
  { code: '6970834313864', name: '퍼니즘)포켓몬스터팜사이즈원더2' },
  { code: '6971680453339', name: '퍼니즘)포켓몬스터팜사이즈원더3' }
];
const EMART24_MAX_PAGES = Number(process.env.EMART24_MAX_PAGES || 12); // 검색어당 최대 페이지
const EMART24_QUERY_BUDGET = Number(process.env.EMART24_QUERY_BUDGET || 36); // 이마트24 점포 요청 총량

/* ── v2.6 — SKU 레지스트리 · 전종 조회 설정 ──
   9999 이상은 수량이 아니라 '재고 있음(수량 비공개)' 표식입니다(이마트24 실측). */
const UNDISCLOSED_QTY = (() => {
  const n = Number(process.env.RELAY_UNDISCLOSED_QTY || 9999);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 9999;
})();
const SKU_REGISTRY_FILE = path.join(__dirname, 'pokemon-skus.json');
const EMART24_STOCK_CONCURRENCY = envClamp('EMART24_STOCK_CONCURRENCY', 4, 1, 8);
const EMART24_SKU_LIMIT = envClamp('EMART24_SKU_LIMIT', 90, 1, 200);
const GS25_SKU_CONCURRENCY = envClamp('GS25_SKU_CONCURRENCY', 6, 1, 8);
const GS25_SKU_MAX_CONCURRENCY = envClamp('GS25_SKU_MAX_CONCURRENCY', 12, 1, 20);
const GS25_SKU_CACHE_MS = envClamp('GS25_SKU_CACHE_MS', 480000, 30000, 3600000);
const GS25_SKU_CACHE_MAX = envClamp('GS25_SKU_CACHE_MAX', 1200, 60, 20000);
const CU_SKU_CONCURRENCY = envClamp('CU_SKU_CONCURRENCY', 12, 1, 20);
const CU_SKU_MAX_CONCURRENCY = envClamp('CU_SKU_MAX_CONCURRENCY', 20, 1, 24);
const CU_SKU_CACHE_MS = envClamp('CU_SKU_CACHE_MS', 480000, 30000, 3600000);
const CU_SKU_CACHE_MAX = envClamp('CU_SKU_CACHE_MAX', 1000, 60, 20000);
/* CU `/api/store` 는 distanceLimitYn:"Y" 일 때 같은 점포·수량을 1.4초 만에 줍니다(7초 → 1.4초).
   2026-12-02 시청·홍대·서면·포항·강남 6종 대조에서 값이 완전히 같았습니다. */
const CU_DISTANCE_LIMIT = String(process.env.CU_DISTANCE_LIMIT || 'Y').toUpperCase() !== 'N';


/* v1.8 — 응답 시간 예산. 전체 마감(27초) 안에서 체인은 23초까지만 새 요청을 시작하고,
   마감 1.2초 전부터는 정리에 들어간다. 프론트엔드 요청 타임아웃은 32초다. */
function envClamp(name, fallback, min, max) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, Math.trunc(n))) : fallback;
}
const NEARBY_DEADLINE_MS = envClamp('RELAY_NEARBY_DEADLINE_MS', 27000, 8000, 45000);
const CHAIN_SOFT_DEADLINE_MS = envClamp('RELAY_CHAIN_SOFT_DEADLINE_MS', 23000, 4000, 40000);
const RESPONSE_RESERVE_MS = 1200;   // 마감 직전 정리·직렬화 시간
const MIN_SLICE_MS = 1200;          // 요청 하나에 최소한 주는 시간

/* ------------------------------------------------------------ 공통 도구 */

const UA_ANDROID =
  'Mozilla/5.0 (Linux; Android 12; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

function num(v, fallback) {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

/* ------------------------------------------------- v2.1 요청 보호 · 감시 값 */
/* 좌표는 반드시 요청이 보내야 합니다(기본값 없음). */
function readPoint(url, res) {
  const latRaw = String(url.searchParams.get('lat') ?? '').trim();
  const lngRaw = String(url.searchParams.get('lng') ?? '').trim();
  const lat = Number.parseFloat(latRaw);
  const lng = Number.parseFloat(lngRaw);
  if (!latRaw || !lngRaw || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    sendJson(res, 400, {
      ok: false,
      code: 'lat_lng_required',
      error: 'lat·lng 좌표가 필요합니다. 예) /api/nearby?lat=37.5665&lng=126.9780&radius=3000'
    });
    return null;
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    sendJson(res, 400, { ok: false, code: 'lat_lng_range', error: 'lat/lng 범위를 확인해 주세요' });
    return null;
  }
  return { lat, lng };
}

const guard = {
  perIp: new Map(),          /* ip → [요청 시각…] */
  inflight: 0,               /* 지금 돌고 있는 실시간 조회 수 */
  rateLimitedCount: 0,
  lastRateLimitedAt: '',
  errorCount: 0,
  lastErrorAt: ''
};

function clientIp(req) {
  const h = (req && req.headers) || {};
  const cf = String(h['cf-connecting-ip'] || '').trim();
  if (cf) return cf;
  const fwd = String(h['x-forwarded-for'] || '').split(',')[0].trim();
  if (fwd) return fwd;
  return String((req && req.socket && req.socket.remoteAddress) || 'unknown');
}

/* IP 한 곳의 1분 창을 정리하고, 이번 요청을 셀 수 있는지 본다. */
function countRate(ip) {
  const now = Date.now();
  const list = (guard.perIp.get(ip) || []).filter((at) => now - at < RATE_WINDOW_MS);
  if (list.length >= RATE_LIMIT_PER_MIN) {
    guard.perIp.set(ip, list);
    return false;
  }
  list.push(now);
  guard.perIp.set(ip, list);
  if (guard.perIp.size > 5000) {
    /* 오래된 IP 기록이 쌓이지 않게 가끔 청소한다 */
    for (const [key, times] of guard.perIp) {
      if (!times.length || now - times[times.length - 1] > RATE_WINDOW_MS) guard.perIp.delete(key);
      if (guard.perIp.size <= 2000) break;
    }
  }
  return true;
}

function markRateLimited() {
  guard.rateLimitedCount += 1;
  guard.lastRateLimitedAt = new Date().toISOString();
}

function sendRateLimited(res) {
  markRateLimited();
  res.setHeader('retry-after', '90');
  sendJson(res, 429, {
    ok: false,
    code: 'rate_limited',
    retryAfterSec: 90,
    message: RATE_LIMITED_MESSAGE
  });
}

/** 문자열 키를 소문자·기호 제거 형태로 비교하기 위한 도우미 */
function normKey(k) {
  return String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** 객체에서 후보 키 이름들로 첫 값을 꺼낸다 (응답 스키마가 조금 바뀌어도 견디도록) */
function pick(obj, names) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const name of names) {
    if (obj[name] !== undefined && obj[name] !== null && obj[name] !== '') return obj[name];
  }
  const lower = {};
  for (const k of Object.keys(obj)) lower[normKey(k)] = obj[k];
  for (const name of names) {
    const v = lower[normKey(name)];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
}

/** 깊이 중첩된 응답에서도 후보 키의 첫 값을 찾는다 (세븐일레븐 open API 대비) */
function pickDeep(obj, names, depth) {
  if (!obj || typeof obj !== 'object' || (depth || 0) > 6) return undefined;
  if (Array.isArray(obj)) {
    for (const row of obj) {
      const v = pickDeep(row, names, (depth || 0) + 1);
      if (v !== undefined) return v;
    }
    return undefined;
  }
  const own = pick(obj, names);
  if (own !== undefined) return own;
  for (const key of Object.keys(obj)) {
    const v = pickDeep(obj[key], names, (depth || 0) + 1);
    if (v !== undefined) return v;
  }
  return undefined;
}

/** 응답 JSON 안에서 "점포처럼 생긴" 배열을 찾는다 */
function findArrayWith(obj, predicate, depth) {
  if (!obj || typeof obj !== 'object' || (depth || 0) > 5) return null;
  if (Array.isArray(obj)) {
    const hitCount = obj.filter((row) => row && typeof row === 'object' && predicate(row)).length;
    if (hitCount && hitCount * 2 >= obj.length) return obj;
    for (const row of obj) {
      const hit = findArrayWith(row, predicate, (depth || 0) + 1);
      if (hit) return hit;
    }
    return null;
  }
  for (const key of Object.keys(obj)) {
    const hit = findArrayWith(obj[key], predicate, (depth || 0) + 1);
    if (hit) return hit;
  }
  return null;
}

function isStoreLike(row) {
  const f = docField(row) || {};
  const lat = pick(f, ['lat', 'latitude', 'wgs84Lat', 'y', 'latVal', 'LATITUDE', 'storeLat']);
  const lng = pick(f, ['lon', 'lng', 'longitude', 'wgs84Lon', 'x', 'longVal', 'LONGITUDE', 'storeLon']);
  const name = pick(f, ['storeNm', 'storeName', 'store_nm', 'TITLE', 'name', 'nm']);
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && !!name;
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} 시간 초과(${ms}ms)`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** 쿠키 병 — 업체가 페이지를 한 번 열어야 세션을 주는 경우가 있어 아주 단순하게만 흉내 낸다 */
function newJar() {
  return { map: new Map() };
}

function jarCookie(jar) {
  if (!jar || !jar.map.size) return null;
  return Array.from(jar.map, ([k, v]) => `${k}=${v}`).join('; ');
}

function jarRemember(jar, res) {
  if (!jar) return;
  try {
    const lines = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const line of lines) {
      const pair = String(line).split(';')[0];
      const at = pair.indexOf('=');
      if (at > 0) jar.map.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
    }
  } catch (err) {
    /* 쿠키를 못 읽어도 조회는 계속한다 */
  }
}

/** HTML 오류 페이지를 사람이 읽을 한 줄로 줄인다 (style·script 내용은 버린다) */
function plainBrief(text) {
  return String(text || '')
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
}

/** 응답 본문에 섞여 오는 토큰(JWT·Bearer·Refresh 값)을 로그·진단에서 가린다.
    GS25 갱신 실패 응답은 `reqParams.Refresh` 에 refresh 토큰 일부를 되돌려 준다. */
function redactSecrets(text) {
  return String(text || '')
    .replace(/eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*/g, 'eyJ…<가림>')
    .replace(
      /("(?:Refresh|refresh|refreshToken|accessToken|token|authorization|Authorization)"\s*:\s*")[^"]*(")/g,
      '$1<가림>$2'
    )
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1<가림>');
}

/** 오류 메시지용 한 줄본문 — 토큰을 먼저 가린 뒤 줄인다(가림 전에 잘리면 값이 남는다). */
function briefOf(text) {
  const flat = String(text || '')
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return redactSecrets(flat).slice(0, 90);
}

/**
 * 업체 응답은 HTML 오류 페이지(403 등)일 수 있으므로 본문을 먼저 확인한다.
 * diag를 넘기면 마지막 응답 상태·본문 머리를 그 object에 남긴다.
 */
async function request(url, init, label, jar, diag) {
  const headers = Object.assign({}, (init && init.headers) || {});
  const cookie = jarCookie(jar);
  if (cookie) headers.cookie = cookie;

  const tms = (init && init.tms) || TIMEOUT_MS;
  const opts = Object.assign({}, init, { headers });
  delete opts.tms;
  const res = await fetch(url, Object.assign({ signal: AbortSignal.timeout(tms) }, opts));
  if (process.env.RELAY_DEBUG_HTTP) {
    console.log('[http]', label, res.status, url.slice(0, 150), '| server=' + (res.headers.get('server') || ''), '| cf=' + (res.headers.get('x-amz-cf-id') || ''));
    if (!res.ok && process.env.RELAY_DEBUG_HTTP === '2') console.log('[http-headers]', JSON.stringify([...res.headers]));
  }
  jarRemember(jar, res);
  const text = await res.text();
  if (diag) {
    diag.push({
      label,
      url: url.replace(/\?.*$/, ''),
      status: res.status,
      bytes: text.length,
      head: redactSecrets(text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 120)
    });
  }
  if (!res.ok) {
    const brief = briefOf(text);
    const err = new Error(`${label} HTTP ${res.status}${brief ? ' · ' + brief : ''}`);
    err.upstreamStatus = res.status;
    throw err;
  }
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch (err) {
    const brief = briefOf(text);
    const e = new Error(`${label} JSON 아님${brief ? ' · ' + brief : ''}`);
    e.upstreamStatus = res.status;
    throw e;
  }
}

const FORM_HEADERS = {
  'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
  'x-requested-with': 'XMLHttpRequest',
  accept: 'application/json, text/javascript, */*; q=0.01',
  'accept-language': 'ko-KR,ko;q=0.9'
};

function formBody(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) sp.set(k, String(v));
  return sp.toString();
}

function distanceM(aLat, aLng, bLat, bLng) {
  const R = 6371008.8;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

/* 격자 조회 지점 — 업체 API 가 한 번에 가까운 몇 곳만 주므로, 중심과 주변 지점을 함께 물어 합친다.
   방향은 위도 기준 각도(북=0, 동=90, 남=180, 서=270)이다.
   v1.8 — 링을 둘로 늘려(내링 + 외링, 각 8방위) 3km 모서리 매장까지 덮는다. */
const DIR_STEPS_8 = [0, 45, 90, 135, 180, 225, 270, 315];
const DIR_STEPS_4 = [0, 90, 180, 270];

function ringPoints(lat, lng, rings) {
  const points = [{ lat, lng, tag: 'center' }];
  for (const ring of rings || []) {
    const offsetM = Number(ring && ring.offsetM);
    if (!(offsetM > 0)) continue;
    const dirs = ring && ring.dirs >= 8 ? 8 : ring && ring.dirs >= 4 ? 4 : 0;
    if (!dirs) continue;
    const dLat = offsetM / 111320;
    const dLng = offsetM / (111320 * Math.cos((lat * Math.PI) / 180));
    const steps = dirs === 8 ? DIR_STEPS_8 : DIR_STEPS_4;
    for (const deg of steps) {
      const rad = (deg * Math.PI) / 180;
      points.push({
        lat: lat + dLat * Math.cos(rad),
        lng: lng + dLng * Math.sin(rad),
        tag: 'ring' + Math.round(offsetM) + ':' + deg
      });
    }
  }
  return points;
}

/** 반경에 맞는 격자 크기 — 3km 이상은 내링·외링 17점.
    3km: 내링 1.1km · 외링 2.2km(요청 반경 1.5km 와 겹쳐 빈틈 없음)
    5km·20km: 내링 1.1km · 외링 2.6km — 기존 9점보다 촘촘하되 요청 수는 17점으로 묶는다. */
function ringPlan(radius, perQueryCoverM) {
  const r = Number(radius) || DEFAULT_RADIUS;
  const cover = Math.max(500, Number(perQueryCoverM) || 1500);
  if (r < 1400) return { rings: [], points: 1 };
  if (r < 2200) return { rings: [{ offsetM: Math.round(Math.min(cover, r * 0.55)), dirs: 8 }], points: 9 };
  const inner = Math.round(Math.min(cover * 0.75, r * 0.37));
  const outer =
    r >= 4200 ? Math.round(Math.min(2600, cover * 1.7)) : Math.round(Math.min(cover * 1.45, r * 0.72));
  return { rings: [{ offsetM: inner, dirs: 8 }, { offsetM: outer, dirs: 8 }], points: 17 };
}

/* v1.8 — 시간 예산 도우미.
   stopAtFor: 체인이 "새 요청을 시작해도 되는" 마지막 시각(체인 소프트 마감과 전체 마감 중 이른 쪽).
   sliceTms:  요청 하나에 줄 시간 — 남은 시간을 넘지 않게 잘라 마감을 넘기는 요청을 만들지 않는다. */
function stopAtFor(deadlineAt, softMs) {
  const hard = Number.isFinite(deadlineAt) ? deadlineAt : Date.now() + NEARBY_DEADLINE_MS;
  const soft = Number(softMs) > 0 ? Number(softMs) : CHAIN_SOFT_DEADLINE_MS;
  return Math.max(Date.now(), Math.min(Date.now() + soft, hard - RESPONSE_RESERVE_MS));
}

function sliceTms(stopAt, cap) {
  const left = stopAt - Date.now();
  const limit = Number(cap) > 0 ? Number(cap) : TIMEOUT_MS;
  return Math.max(MIN_SLICE_MS, Math.min(limit, left));
}

/** 상품명이 포켓몬카드(TCG) 상품인지 — 과자·문구 콜라보·카드 용품과 구분한다 */
/* 카드 용품 낱말 — 2026-11-29 사용자 확정 규칙을 사이트(map.js `isCardAccessory`)와
   똑같이 중계에도 둡니다. 예전에는 `/카드/` 만 봐서 `포켓몬)카드케이스` 같은 용품도 카드로
   통과해, 재고 요청을 쓰고 그 점포를 '카드 보유'로 세웠습니다.
     · 용품 낱말이 있어도 실제 카드 상품 낱말(부스터·확장팩·하이클래스…)이 함께 있으면 카드로 남긴다
     · `실드` 는 `카드 실드 64매`처럼 수량이 붙은 형태만 용품으로 본다(소드&실드 시리즈 보호)
     · `덱` 은 카드 낱말로 쓰지 않는다(덱케이스 를 되살리지 않기 위해) */
const CARD_PRODUCT_WORDS = /(부스터|확장팩|스타터|구축\s*덱|프리미엄\s*덱|하이클래스|스페셜\s*세트|미니\s*틴|컬렉션\s*박스|덱\s*세트|부스터\s*박스)/i;
const CARD_ACCESSORY_WORDS = /(케이스|슬리브|프로텍터|보호\s*필름|바인더|파일|플레이\s*매트|매트|토큰|주사위|다이스|데미지\s*카운터|보관|앨범|스탠드|홀더|디바이더|카드\s*실드|실드\s*\d)/;

function isCardAccessory(name) {
  const s = String(name == null ? '' : name);
  if (!s) return false;
  if (CARD_PRODUCT_WORDS.test(s)) return false;   /* 실제 카드 상품이면 용품 낱말이 섞여도 카드 */
  return CARD_ACCESSORY_WORDS.test(s);
}

function looksLikeCard(name) {
  const s = String(name || '');
  if (/빼빼로|과자|음료|우유|아이스크림|젤리|초콜릿/.test(s)) return false;
  if (isCardAccessory(s)) return false;           /* 카드케이스·슬리브·바인더 같은 용품은 카드가 아니다 */
  return /카드|card|tcg|확장팩|부스터|celebration|스타터|덱|이브이|피카츄|리자몽|파트너즈/i.test(s);
}

/* --------------------------------------------------- 공용 SKU 레지스트리 (v2.6)
   브랜드별로 '무엇을 물어볼지'의 단일 출처입니다. relay/pokemon-skus.json 이 있으면 그것을,
   없으면 server.js 안에 내장한 같은 내용(SKU_REGISTRY_BUILTIN)을 씁니다.
   태블릿의 자가 업데이트(/admin/update)는 server.js 한 파일만 바꾸므로, JSON 없이도
   전종 조회가 그대로 동작해야 합니다. */
const SKU_REGISTRY_BUILTIN = [
  {"code":"8800286279549","name":"포켓몬)어비스아이카드","unit":"pack","priority":1,"brands":["cu","emart24"]},
  {"code":"8809945337583","name":"포켓몬)크림슨헤이즈카드","names":{"emart24":"포켓몬카드)크림슨헤이즈"},"unit":"pack","priority":1,"brands":["cu","emart24"]},
  {"code":"8800286275732","name":"포켓몬카드)30주년메가확장팩","names":{"cu":"포켓몬)30주년기념카드","emart24":"포켓몬카드)30주년셀레브레이션"},"unit":"pack","priority":1,"brands":["cu","emart24","gs25"]},
  {"code":"8809945338085","name":"포켓몬카드)나이트원더러","names":{"cu":"포켓몬)나이트원더러카드"},"unit":"pack","priority":1,"brands":["cu","emart24","gs25"]},
  {"code":"8800286279143","name":"포켓몬카드)니힐제로","names":{"cu":"포켓몬)니힐제로카드"},"unit":"pack","priority":1,"brands":["cu","emart24","gs25"]},
  {"code":"8800286279372","name":"포켓몬카드)닌자스피너","names":{"cu":"포켓몬)닌자스피너카드"},"unit":"pack","priority":1,"brands":["cu","emart24","gs25"]},
  {"code":"8800286278689","name":"포켓몬카드)메가드림EX","names":{"cu":"포켓몬)MEGA드림ex카드"},"unit":"pack","priority":1,"brands":["cu","emart24","gs25"]},
  {"code":"8800286278085","name":"포켓몬카드)메가브레이브","names":{"cu":"포켓몬)메가브레이브"},"unit":"pack","priority":1,"brands":["cu","emart24","gs25"]},
  {"code":"8800286278115","name":"포켓몬카드)메가심포니아","names":{"cu":"포켓몬)메가심포니아"},"unit":"pack","priority":1,"brands":["cu","emart24","gs25"]},
  {"code":"8800286279273","name":"포켓몬카드)메가엘레이드EX","unit":"pack","priority":1,"brands":["emart24","gs25"]},
  {"code":"8800286279709","name":"포켓몬카드)스톰에메랄다","names":{"cu":"포켓몬)스톰에메랄다카드"},"unit":"pack","priority":1,"brands":["cu","emart24","gs25"]},
  {"code":"8800286278535","name":"포켓몬카드)인페르노X","names":{"cu":"포켓몬)인페르노X카드"},"unit":"pack","priority":1,"brands":["cu","emart24","gs25"]},
  {"code":"8809945338207","name":"포켓몬카드)초전브레이커","unit":"pack","priority":1,"brands":["emart24","gs25"]},
  {"code":"8809945338399","name":"포켓몬카드)테라스탈페스타EX","names":{"cu":"포켓몬)테라스탈카드"},"unit":"pack","priority":1,"brands":["cu","emart24","gs25"]},
  {"code":"2202000150121","name":"앤소울)포켓몬카드151","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809581507876","name":"포켓몬)강화확장팩151카드","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809581509528","name":"포켓몬)로스트어비스카드","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8800286277743","name":"포켓몬)로켓단의영광","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809945339815","name":"포켓몬)배틀파트너즈카드","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809945337750","name":"포켓몬)변환의가면카드","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809581507838","name":"포켓몬)스노해저드카드","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809581509054","name":"포켓몬)스페이스저글러","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809945337507","name":"포켓몬)와일드포스카드","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809581507852","name":"포켓몬)클레이버스트카드","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809581509030","name":"포켓몬)타임게이저카드","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809581507739","name":"포켓몬)트리플렛비트","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809581509603","name":"포켓몬)패러다임트리거","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809581507906","name":"포켓몬)흑염의지배자","unit":"pack","priority":2,"brands":["cu","emart24"]},
  {"code":"8809286670301","name":"포켓몬카드(와일드블레이즈)","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670639","name":"포켓몬카드)각성의용사","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809945338184","name":"포켓몬카드)낙원드래고나(1팩)","names":{"cu":"포켓몬)낙원드래고나카드"},"unit":"pack","priority":2,"brands":["cu","emart24","gs25"]},
  {"code":"8809286670462","name":"포켓몬카드)냉혹한반역자","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670547","name":"포켓몬카드)문컬렉션","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670370","name":"포켓몬카드)밴디트링","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8800286278023","name":"포켓몬카드)블랙볼트","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809945337521","name":"포켓몬카드)사이버저지","names":{"cu":"포켓몬)사이버저지카드"},"unit":"pack","priority":2,"brands":["cu","emart24","gs25"]},
  {"code":"8809945338108","name":"포켓몬카드)스텔라미라클(1팩)","names":{"cu":"포켓몬)스텔라미라클카드"},"unit":"pack","priority":2,"brands":["cu","emart24","gs25"]},
  {"code":"8809286670530","name":"포켓몬카드)썬컬렉션","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670363","name":"포켓몬카드)에메랄드브레이크","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8800286277347","name":"포켓몬카드)열풍의아레나","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8800286277330","name":"포켓몬카드)열풍의아레나(1팩)","names":{"cu":"포켓몬)열풍의아레나"},"unit":"pack","priority":2,"brands":["cu","emart24","gs25"]},
  {"code":"8809581508453","name":"포켓몬카드)이브이히어로즈(1팩)","names":{"cu":"포켓몬)이브이히어로즈"},"unit":"pack","priority":2,"brands":["cu","emart24","gs25"]},
  {"code":"8809286670646","name":"포켓몬카드)초차원의침략자","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670455","name":"포켓몬카드)타오르는투사","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8800286278054","name":"포켓몬카드)화이트플레어","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670011","name":"포켓몬카드1탄","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670028","name":"포켓몬카드2탄","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670332","name":"포켓몬카드가이아볼케이노","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670608","name":"포켓몬카드빛을삼긴어둠","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670592","name":"포켓몬카드어둠을밝힌무지개","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670417","name":"포켓몬카드천공의분노","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670424","name":"포켓몬카드초능력의제왕","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286670349","name":"포켓몬카드타이달스톰","unit":"pack","priority":2,"brands":["emart24","gs25"]},
  {"code":"8800286279891","name":"포켓몬)나오하마스카나ex","unit":"box","priority":2,"brands":["cu","emart24"]},
  {"code":"8800286279877","name":"포켓몬)이브이ex","unit":"box","priority":2,"brands":["cu","emart24"]},
  {"code":"8800286279914","name":"포켓몬)조로아조로아크ex","unit":"box","priority":2,"brands":["cu","emart24"]},
  {"code":"8800286278801","name":"포켓몬카드)스타트덱배틀컬렉션","unit":"box","priority":2,"brands":["emart24","gs25"]},
  {"code":"8800286279693","name":"포켓몬카드)스톰에메랄다(박스)","unit":"box","priority":2,"brands":["emart24","gs25"]},
  {"code":"8800286279532","name":"포켓몬카드)어비스아이(박스)","unit":"box","priority":2,"brands":["emart24","gs25"]},
  {"code":"8809286671049","name":"포켓몬카드게임3000","unit":"box","priority":3,"brands":["emart24","gs25"]}
];

const SKU_STATE = {
  items: [],
  byCode: new Map(),
  byBrand: { gs25: [], cu: [], emart24: [] },
  source: '',
  file: '',
  error: '',
  generatedAt: ''
};

function normalizeSku(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const code = String(raw.code == null ? '' : raw.code).replace(/[^0-9]/g, '');
  if (!/^[0-9]{6,14}$/.test(code)) return null;
  const name = String(raw.name || '').trim();
  if (!name) return null;
  const unit = String(raw.unit || '').toLowerCase() === 'box' ? 'box' : 'pack';
  const priority = Number.isFinite(Number(raw.priority)) ? Number(raw.priority) : 2;
  const brands = uniqBy(
    (Array.isArray(raw.brands) ? raw.brands : ['gs25', 'cu', 'emart24'])
      .map((b) => String(b || '').toLowerCase().trim())
      .filter((b) => b === 'gs25' || b === 'cu' || b === 'emart24'),
    (b) => b
  );
  if (!brands.length) return null;
  const names = {};
  if (raw.names && typeof raw.names === 'object') {
    for (const b of ['gs25', 'cu', 'emart24']) {
      const v = String(raw.names[b] || '').trim();
      if (v) names[b] = v;
    }
  }
  return { code, name, names, unit, priority, brands };
}

function loadSkuRegistry() {
  if (SKU_STATE.items.length) return SKU_STATE;
  let rows = null;
  let source = 'builtin';
  try {
    if (fs.existsSync(SKU_REGISTRY_FILE)) {
      const data = JSON.parse(fs.readFileSync(SKU_REGISTRY_FILE, 'utf8'));
      const list = Array.isArray(data) ? data : data && data.items;
      if (Array.isArray(list) && list.length) {
        rows = list;
        source = 'file';
        SKU_STATE.generatedAt = String((data && data.generatedAt) || '');
      }
    }
  } catch (err) {
    SKU_STATE.error = (err && err.message) || String(err);
  }
  if (!rows) rows = SKU_REGISTRY_BUILTIN;
  const items = uniqBy(rows.map(normalizeSku).filter(Boolean), (r) => r.code);
  items.sort(
    (a, b) =>
      a.priority - b.priority ||
      (a.unit === b.unit ? 0 : a.unit === 'pack' ? -1 : 1) ||
      String(a.name).localeCompare(String(b.name))
  );
  SKU_STATE.items = items;
  SKU_STATE.source = source;
  SKU_STATE.file = SKU_REGISTRY_FILE;
  SKU_STATE.byCode = new Map(items.map((r) => [r.code, r]));
  for (const brand of Object.keys(SKU_STATE.byBrand)) {
    SKU_STATE.byBrand[brand] = items.filter((r) => r.brands.indexOf(brand) >= 0);
  }
  return SKU_STATE;
}

/** 그 체인에서 물어볼 카드 상품 목록 (낱팩 우선 · 새 세트 우선 순) */
function skuListFor(brand) {
  if (!SKU_STATE.items.length) loadSkuRegistry();
  return SKU_STATE.byBrand[brand] || [];
}

/** 체인마다 상품 이름이 다르다(같은 바코드) — 그 체인 이름이 있으면 그것을 쓴다 */
function skuNameFor(sku, brand) {
  return (sku && sku.names && sku.names[brand]) || (sku && sku.name) || '';
}

/* 수량 → 상태. 9999 이상은 수량이 아니라 '재고 있음(수량 비공개)' 표식이다.
   2026-12-02 실측: 이마트24 30주년셀레브레이션 BIZQTY=9999, 같은 매장의 스톰에메랄다는 60.
   9999를 팩 수로 더하면 매장 한 곳이 9,999팩이 되므로 절대 합계에 넣지 않는다. */
function qtyState(qty) {
  if (qty === null || qty === undefined || qty === '') return 'unknown';
  const n = Number(qty);
  if (!Number.isFinite(n)) return 'unknown';
  if (n >= UNDISCLOSED_QTY) return 'undisclosed';
  return n > 0 ? 'in' : 'out';
}

/** 레지스트리 항목 + 수량 → 응답 상품. 비공개는 qty:null + qtyHidden:true 로 보낸다. */
function stockItem(sku, brand, qty) {
  const state = qtyState(qty);
  const item = {
    name: skuNameFor(sku, brand),
    code: sku.code,
    unit: sku.unit,
    state,
    qty: state === 'in' ? Number(qty) : state === 'out' ? 0 : null
  };
  if (state === 'undisclosed') {
    item.qtyHidden = true;
    item.label = '재고 있음 (수량 비공개)';
  }
  return item;
}

/** 상품 목록의 합계 — 낱팩과 박스를 섞지 않고, 비공개·미확인은 어느 쪽에도 더하지 않는다 */
function tallyItems(items) {
  const out = { packs: 0, boxes: 0, undisclosed: 0, unknown: 0, kinds: 0 };
  for (const it of items || []) {
    if (!it) continue;
    if (it.state === 'undisclosed') {
      out.undisclosed += 1;
      out.kinds += 1;
      continue;
    }
    if (it.state === 'unknown') {
      out.unknown += 1;
      continue;
    }
    const q = Number(it.qty);
    if (!Number.isFinite(q) || q <= 0) continue;
    out.kinds += 1;
    if (it.unit === 'box') out.boxes += q;
    else out.packs += q;
  }
  return out;
}

/* ── (좌표·상품) 단위 수량 캐시 ──
   전종 조회는 요청 수가 많아(41~60종 × 격자 지점) 같은 자리를 다시 열 때 업체를 또 두드리면
   낭비입니다. 점포 이름·주소 같은 고정 정보는 따로(storeMeta) 기억하고, 여기에는
   [점포코드, 수량] 짝만 담아 메모리를 작게 유지합니다(기본 8분·1,200칸). */
const SKU_CACHE = new Map();
const STORE_META = new Map();

function skuCacheKey(brand, point, code) {
  return brand + '|' + Number(point.lat).toFixed(3) + '|' + Number(point.lng).toFixed(3) + '|' + code;
}

function skuCacheGet(key, ttl) {
  const hit = SKU_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at >= ttl) {
    SKU_CACHE.delete(key);
    return null;
  }
  return hit.rows;
}

function skuCacheSet(key, rows, max) {
  SKU_CACHE.set(key, { at: Date.now(), rows });
  while (SKU_CACHE.size > max) SKU_CACHE.delete(SKU_CACHE.keys().next().value);
}

function rememberStoreMeta(brand, store) {
  const id = String((store && store.id) || '');
  if (!id) return;
  const key = brand + '|' + id;
  if (STORE_META.size > 12000 && !STORE_META.has(key)) STORE_META.delete(STORE_META.keys().next().value);
  STORE_META.set(key, {
    id,
    name: String(store.name || ''),
    address: String(store.address || ''),
    lat: Number(store.lat),
    lng: Number(store.lng),
    tel: String(store.tel || '')
  });
}

function storeMeta(brand, id) {
  return STORE_META.get(brand + '|' + id) || null;
}

function pruneSkuCache() {
  const now = Date.now();
  const ttl = Math.max(GS25_SKU_CACHE_MS, CU_SKU_CACHE_MS);
  for (const [key, hit] of SKU_CACHE) {
    if (now - hit.at >= ttl) SKU_CACHE.delete(key);
  }
}
setInterval(pruneSkuCache, 120000).unref();

/* 격자 지점 — 한 번의 조회가 덮는 반경(1.5km)으로 3km 원을 채운다.
   중심 + 8방위 1.5km = 9지점(3km에서 가장자리 0.1km 남짓만 비고, 점포가 사실상 없다).
   반경이 3.6km보다 크면 바깥 링(8지점)을 더한다. */
function sweepPoints(lat, lng, radius) {
  const r = Number(radius) || DEFAULT_RADIUS;
  if (r <= 1600) return ringPoints(lat, lng, []);
  const cover = Math.min(1500, Math.max(900, Math.round(r * 0.5)));
  const points = ringPoints(lat, lng, [{ offsetM: cover, dirs: 8 }]);
  if (r > 3600) {
    const outer = Math.min(3000, Math.round(r * 0.75));
    const extra = ringPoints(lat, lng, [{ offsetM: outer, dirs: 8 }]).slice(1);
    for (const p of extra) points.push(Object.assign({}, p, { tag: 'outer' + Math.round(outer) + ':' + (p.tag || '') }));
  }
  return points;
}

/* CU 는 응답 지연이 커서(실측 1.4~2초 · 2026-12-02 distanceLimitYn=Y) 격자를 5지점으로 줄인다. */
function cuSweepPoints(lat, lng, radius) {
  const r = Number(radius) || DEFAULT_RADIUS;
  if (r < 1400) return [{ lat, lng, tag: 'center' }];
  const off = Math.min(1500, Math.max(1400, Math.round(r * 0.5)));
  return ringPoints(lat, lng, [{ offsetM: off, dirs: 4 }]);
}

/** 동시성 자동 조절 — 남은 요청을 마감 안에 끝내는 동시 실행 수.
    설정값(시작값)보다 낮추지 않는다: 낮추면 전종 조회가 마감 안에 끝나지 않는다. */
function adaptConcurrency(rest, leftMs, avgMs, start, max) {
  const s = Math.max(1, Math.trunc(start || 1));
  const m = Math.max(s, Math.trunc(max || s));
  const avg = Number.isFinite(avgMs) && avgMs > 0 ? avgMs : 800;
  const left = Number.isFinite(leftMs) ? leftMs : 0;
  if (!rest || left <= 0) return s;
  const need = Math.ceil((rest * avg) / left);
  return Math.max(s, Math.min(m, need));
}

/** 걸린 시간의 중앙값(평균보다 튄 값을 덜 반영) */
function medianOf(list) {
  if (!list || !list.length) return 0;
  const arr = list.slice().sort((a, b) => a - b);
  return arr[Math.floor(arr.length / 2)];
}

/* 모듈을 읽을 때 한 번 적재한다 — /health·/api/skus 가 첫 호출부터 같은 값을 보여 주도록. */
loadSkuRegistry();

/** 레지스트리 요약 — /health·응답 meta 용 */
function skuSummary() {
  loadSkuRegistry();
  return {
    source: SKU_STATE.source,
    total: SKU_STATE.items.length,
    gs25: SKU_STATE.byBrand.gs25.length,
    cu: SKU_STATE.byBrand.cu.length,
    emart24: SKU_STATE.byBrand.emart24.length
  };
}


/* --------------------------------------------------- 좌표 → 주소(지역명)
   이마트24 공개 매장 API 와 세븐일레븐 점포 검색은 둘 다 '지역명 글자'가 있어야 하고,
   지역명을 CU 점포 응답에서만 만들면 CU 가 그 상품을 취급하는 점포를 안 줄 때(청림동)
   두 체인이 통째로 빈다. 그래서 좌표를 직접 주소로 바꾸어 동/구/시 이름을 만든다.
   (Nominatim 은 UA 를 요구하고 1초 1회 수준을 지키며, 실패하면 BigDataCloud 로 넘어간다) */
const GEO_CACHE = new Map();

function geoQueries(g) {
  const out = [];
  const push = (raw) => {
    const q = String(raw || '').replace(/\s+/g, ' ').trim();
    if (q.length >= 2 && !out.includes(q)) out.push(q);
  };
  const city = String(g.city || '').trim();
  const district = String(g.district || '').trim();
  const dong = String(g.dong || '').trim();
  const cityBare = city.replace(/(특별시|광역시|특별자치시|특별자치도|도|시|군)$/, '');
  const dongTok = String(dong || '').split(/\s+/).pop() || '';
  const dongBare = dongTok.replace(/(동|읍|면)$/, '');
  /* 좁은 이름부터 — 넓은 이름만 쓰면 옆 동네까지 훑어야 한다 */
  push(dongBare);
  push(dongTok);
  if (cityBare && district) push(cityBare + ' ' + district);
  push(district);
  push(cityBare);
  push(city);
  return out.slice(0, 5);
}

async function reverseGeocode(lat, lng, diag) {
  const key = lat.toFixed(3) + ',' + lng.toFixed(3);
  const hit = GEO_CACHE.get(key);
  if (hit && Date.now() - hit.at < GEO_TTL_MS) return hit.value;

  const out = { source: '', city: '', district: '', dong: '', province: '', address: '', queries: [] };
  const provider = String(process.env.GEO_PROVIDER || 'nominatim').toLowerCase();

  if (provider !== 'off') {
    try {
      const body = await request(
        'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&accept-language=ko&lat=' +
          encodeURIComponent(lat) +
          '&lon=' +
          encodeURIComponent(lng),
        {
          method: 'GET',
          headers: {
            'user-agent': 'pokemoa-relay/' + VERSION + ' (home-tablet store lookup)',
            accept: 'application/json'
          },
          tms: 4500
        },
        '주소 찾기(Nominatim)',
        null,
        diag
      );
      const a = (body && body.address) || {};
      out.city = a.city || a.town || a.county || a.municipality || '';
      out.district = a.borough || a.city_district || a.county || '';
      out.dong = a.quarter || a.neighbourhood || a.suburb || a.village || a.hamlet || '';
      out.province = a.province || a.state || '';
      out.address = body && body.display_name ? String(body.display_name) : '';
      if (out.city) out.source = 'nominatim';
    } catch (err) {
      /* 아래 대체 제공자로 */
    }
  }

  if (!out.city) {
    try {
      const body = await request(
        'https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=ko&latitude=' +
          encodeURIComponent(lat) +
          '&longitude=' +
          encodeURIComponent(lng),
        { method: 'GET', headers: { accept: 'application/json' }, tms: 4000 },
        '주소 찾기(BigDataCloud)',
        null,
        diag
      );
      const admin = (body && body.localityInfo && body.localityInfo.administrative) || [];
      out.city = (body && (body.city || body.locality)) || '';
      out.district =
        admin
          .filter((row) => row && /district|borough|county/i.test(row.adminLevelName || ''))
          .map((row) => row.name)
          .pop() || '';
      out.dong = (body && body.locality) || '';
      out.province = (body && body.principalSubdivision) || '';
      if (out.city) out.source = 'bigdatacloud';
    } catch (err) {
      /* 지역명 없이 진행 — 호출부가 알아서 넘어간다 */
    }
  }

  out.queries = geoQueries(out);
  GEO_CACHE.set(key, { at: Date.now(), value: out });
  if (GEO_CACHE.size > 200) GEO_CACHE.delete(GEO_CACHE.keys().next().value);
  return out;
}

/** 동시 실행 수를 제한하며 매핑한다 (업체 서버를 두드리는 양 조절) */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(ms) || 0)));
}

async function mapLimit(list, limit, fn) {
  const out = new Array(list.length);
  let index = 0;
  const workers = new Array(Math.min(limit, list.length || 1)).fill(0).map(async () => {
    while (index < list.length) {
      const i = index++;
      out[i] = await fn(list[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

function uniqBy(list, keyOf) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = keyOf(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/* --------------------------------------------------------- 이마트24 */
/* 점포: POST /store/getNearStoreList (lat, lon, pageCnt, order_by=distance)
   상품: POST /stock/stock/search  → Content-Type에 charset=UTF-8 이 없으면 한글이 0건
   점포별 수량: GET /api/stock/v3/stock-search/store (searchPluCode, bizNoArr)
              → 응답 { storeGoodsQty:[{BIZNO, PLU_CD, BIZQTY}] } (취급 점포만 행이 온다) */

const emart24Jar = newJar();
let emart24Primed = false;

const EMART24_HEADERS = () =>
  Object.assign(
    {
      'user-agent': UA_ANDROID,
      origin: BASE.emart24,
      referer: BASE.emart24 + '/stock/goods/search',
      'accept-language': 'ko-KR,ko;q=0.9'
    },
    FORM_HEADERS
  );

/** 재고 페이지를 한 번 열어 세션 쿠키를 받아 둔다(차단 판정도 여기서 드러난다) */
async function emart24Prime(diag) {
  if (emart24Primed) return;
  emart24Primed = true;
  if (process.env.EMART24_COOKIE) {
    for (const pair of process.env.EMART24_COOKIE.split(';')) {
      const at = pair.indexOf('=');
      if (at > 0) emart24Jar.map.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
    }
  }
  try {
    await request(
      BASE.emart24 + '/stock/goods/search',
      { method: 'GET', headers: { 'user-agent': UA_ANDROID, 'accept-language': 'ko-KR,ko;q=0.9' } },
      '이마트24 세션',
      emart24Jar,
      diag
    );
  } catch (err) {
    /* 페이지가 막혀도 API가 열려 있는 경우가 있어 계속 진행한다 */
  }
}

async function emart24Stores(lat, lng, diag) {
  const body = await request(
    BASE.emart24 + '/store/getNearStoreList',
    {
      method: 'POST',
      headers: EMART24_HEADERS(),
      body: formBody({ lat, lon: lng, pageCnt: 50, order_by: 'distance' })
    },
    '이마트24 점포',
    emart24Jar,
    diag
  );
  const rows = findArrayWith(body, isStoreLike) || [];
  return uniqBy(
    rows
      .map((row) => {
        const code = String(pick(row, ['bizNo', 'bizno', 'BIZNO', 'storeCode', 'storeCd', 'CODE', 'smCd']) || '');
        const sLat = num(pick(row, ['lat', 'latitude', 'wgs84Lat', 'LATITUDE', 'y']), NaN);
        const sLng = num(pick(row, ['lon', 'lng', 'longitude', 'wgs84Lon', 'LONGITUDE', 'x']), NaN);
        if (!code || !Number.isFinite(sLat) || !Number.isFinite(sLng)) return null;
        return {
          id: code,
          name: String(pick(row, ['storeNm', 'storeName', 'store_nm', 'TITLE', 'name']) || ''),
          address: String(pick(row, ['storeAddr', 'roadAddr', 'addr', 'ADDRESS', 'address']) || ''),
          lat: sLat,
          lng: sLng,
          tel: String(pick(row, ['tel', 'phone', 'storeTel', 'PHONE']) || '')
        };
      })
      .filter(Boolean),
    (s) => s.id
  );
}

async function emart24Products(keyword, diag, tms) {
  const body = await request(
    BASE.emart24 + '/stock/stock/search',
    {
      method: 'POST',
      headers: EMART24_HEADERS(),
      body: formBody({
        currentPage: 1,
        pageCnt: 40,
        sortType: 'SALE',
        saleProductYn: 'N',
        searchWord: keyword
      }),
      tms: Number(tms) > 0 ? Number(tms) : undefined
    },
    '이마트24 상품',
    emart24Jar,
    diag
  );
  const list = (body && (body.productList || (body.data && body.data.productList))) || [];
  const rows = list
    .map((p) => ({
      code: String(pick(p, ['pluCd', 'PLU_CD', 'plu_cd']) || ''),
      name: String(pick(p, ['goodsNm', 'goodsName', 'GOODS_NM']) || '')
    }))
    .filter((p) => p.code && p.name);
  return rows;
}

/** 상품 1개를 재고 조회 화면에 올리는 준비 호출 — 실패해도 무시한다 */
async function emart24Prepare(plu, diag, tms) {
  try {
    await request(
      BASE.emart24 + '/api/stock/v1/search/keyword',
      {
        method: 'POST',
        headers: EMART24_HEADERS(),
        body: formBody({ pluCd: plu, searchPage: 'STOCK_SEARCH_SERVICE' }),
        tms: Number(tms) > 0 ? Number(tms) : undefined
      },
      '이마트24 준비',
      emart24Jar,
      diag
    );
  } catch (err) {
    /* 준비 호출은 실패해도 본 조회로 넘어간다 */
  }
}

async function emart24StockOne(plu, bizNos, diag, tms) {
  const query = 'searchPluCode=' + encodeURIComponent(plu) + '&bizNoArr=' + encodeURIComponent(bizNos.join(','));
  const headers = {
    'user-agent': UA_ANDROID,
    'x-requested-with': 'XMLHttpRequest',
    accept: 'application/json',
    referer: BASE.emart24 + '/stock/goods/search'
  };
  let body;
  try {
    body = await request(
      BASE.emart24 + '/api/stock/v3/stock-search/store?' + query,
      { method: 'GET', headers, tms: Number(tms) > 0 ? Number(tms) : undefined },
      '이마트24 재고',
      emart24Jar,
      diag
    );
  } catch (err) {
    /* v3가 막히거나 바뀌면 v2로 한 번 더 */
    body = await request(
      BASE.emart24 + '/api/stock/v2/stock-search/store?' + query,
      { method: 'GET', headers, tms: Number(tms) > 0 ? Number(tms) : undefined },
      '이마트24 재고(v2)',
      emart24Jar,
      diag
    );
  }
  /* v2는 본문이 문자열로 한 번 더 감싸져 오는 경우가 있다 */
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (err) {
      body = {};
    }
  }
  const rows = (body && (body.storeGoodsQty || (body.data && body.data.storeGoodsQty))) || [];
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const biz = String(pick(row, ['BIZNO', 'bizNo', 'bizno']) || '');
    const qty = num(pick(row, ['BIZQTY', 'bizQty', 'qty']), null);
    if (!biz || qty === null) continue;
    out.push({ biz, qty });
  }
  return out;
}

async function collectEmart24(lat, lng, keyword, diag, ctx) {
  /* ① 점포 — 앱 재고 화면 API 는 지금 500/차단이라 공개 매장 API 를 먼저 쓴다.
     (재고조회 화면도 점포 목록을 이 API 가 아니라 앱 브리지에서 받는다 — 사실상 폐기 경로) */
  let stores = [];
  let storeVia = '';
  stores = await emart24StoresPublic(lat, lng, ctx, diag).catch(() => []);
  if (stores.length) storeVia = 'public';
  if (!stores.length) {
    try {
      await emart24Prime(diag);
      stores = await emart24Stores(lat, lng, diag);
      if (stores.length) storeVia = 'everse';
    } catch (err) {
      /* 아래에서 점포 없음으로 정리한다 — 이 실패를 500으로 올리지 않는다 */
    }
  }
  if (!stores.length)
    return {
      stores: [],
      products: [],
      hints: [],
      note: '이마트24 점포를 찾지 못했습니다(공개 매장 API 포함)'
    };

  /* ② 상품 — v2.6: 본점 카탈로그 검색(POST /stock/stock/search)은 '이마트24본점 기준'이라
     30주년셀레브레이션·크림슨헤이즈 같은 매장 전용 SKU 가 아예 없습니다(2026-12-02 확인).
     그래서 공용 SKU 레지스트리의 바코드로 `bizNoArr` 일괄 조회를 전 상품에 겁니다.
     바코드는 GS25·CU·이마트24 가 같으므로 레지스트리 하나로 세 체인을 모두 물을 수 있습니다. */
  const skus = skuListFor('emart24').slice(0, EMART24_SKU_LIMIT);
  if (!skus.length)
    return { stores: [], products: [], hints: stores, note: 'SKU 레지스트리가 비어 있습니다(relay/pokemon-skus.json)' };
  const products = skus.map((s) => ({ code: s.code, name: skuNameFor(s, 'emart24') }));

  const bizNos = stores.map((s) => s.id);
  const qtyByBiz = new Map();      /* biz → Map(code → qty) */
  const failedCodes = new Set();   /* 조회하지 못한 상품 — 그 상품은 「미조회」로 남긴다 */
  let rowCount = 0;

  /* 점포 목록을 다 읽은 뒤 시작하므로 체인 소프트 마감보다 1.5초 일찍 끊어 부분 결과를 남긴다. */
  const stopAt = stopAtFor(ctx && ctx.deadlineAt, CHAIN_SOFT_DEADLINE_MS - 1500);
  /* 첫 상품만 준비 호출(재고 화면 세션)을 한 번 거쳐 둔다 — 실패해도 무시한다. */
  if (Date.now() < stopAt) await emart24Prepare(skus[0].code, diag, sliceTms(stopAt, 4000));

  await mapLimit(skus, EMART24_STOCK_CONCURRENCY, async (sku) => {
    if (Date.now() > stopAt) {
      failedCodes.add(sku.code);
      return;
    }
    let rows = [];
    try {
      rows = await emart24StockOne(sku.code, bizNos, diag, sliceTms(stopAt, 6000));
    } catch (err) {
      /* 400·404 는 '그 상품을 모른다'는 뜻이라 미조회로 세지 않는다(취급 안 함 = 0).
         그 밖의 오류(5xx·시간 초과·차단)만 미조회로 남겨 「없음」과 구분한다. */
      const status = err && err.upstreamStatus;
      if (status !== 400 && status !== 404) failedCodes.add(sku.code);
      return;
    }
    rowCount += rows.length;
    for (const row of rows) {
      if (!qtyByBiz.has(row.biz)) qtyByBiz.set(row.biz, new Map());
      qtyByBiz.get(row.biz).set(sku.code, row.qty);
    }
  });

  /* 수량 행이 하나도 없으면 '전 지점 품절'인지 'API 가 막힌 것'인지 구분해야 한다.
     상시 취급 품목(생수)으로 한 번 대조 조회를 해 보고, 그때도 0이면 점포만 알려 준다. */
  let verified = rowCount > 0;
  if (!verified) verified = await emart24StockControl(bizNos, diag, stopAt);
  if (!verified)
    return {
      stores: [],
      products,
      hints: stores,
      note: '이마트24 점포 ' + stores.length + '곳은 찾았지만 재고 API 가 수량을 주지 않았습니다(0으로 단정하지 않음)'
    };

  const out = [];
  for (const store of stores) {
    const rows = qtyByBiz.get(store.id);
    const items = [];
    let missing = 0;
    for (const sku of skus) {
      if (rows && rows.has(sku.code)) {
        items.push(stockItem(sku, 'emart24', rows.get(sku.code)));
      } else if (failedCodes.has(sku.code)) {
        items.push(stockItem(sku, 'emart24', null));   /* state:'unknown' */
        missing += 1;
      }
      /* 행이 없고 조회는 성공 = 그 점포는 그 상품을 취급하지 않음(0) → 상품 목록에서 뺀다 */
    }
    const meaningful = items.filter((i) => i.state !== 'out');
    const t = tallyItems(meaningful);
    /* 행이 하나도 없는 점포도 남긴다 — 전 상품을 물어 0으로 확인된 '없음'이다(미조회와 구분). */
    out.push(
      Object.assign({}, store, {
        brand: 'emart24',
        items: meaningful,
        checked: true,
        partial: missing > 0,
        uncheckedSkus: missing,
        skuCount: skus.length,
        packs: t.packs,
        boxes: t.boxes,
        undisclosed: t.undisclosed
      })
    );
  }

  const note =
    '점포 ' + out.length + '곳 · 카드 ' + skus.length + '종 전수 조회(' +
    (storeVia === 'public' ? '공개 매장 API' : '앱 매장 API') +
    (failedCodes.size ? ' · ' + failedCodes.size + '종 미조회' : '') +
    ' · 9999는 수량 비공개)' + (rowCount ? '' : ' [대조 조회로 API 확인]');
  return { stores: out, products, hints: stores, note, coverage: { skus: skus.length, unchecked: failedCodes.size, failed: Array.from(failedCodes) } };
}

/** 재고 API 가 살아 있는지 확인하는 대조 조회 — 상시 취급 품목으로 한 번만(막히면 한 후보 더) */
async function emart24StockControl(bizNos, diag, stopAt) {
  for (const keyword of ['생수', '우유']) {
    if (Number.isFinite(stopAt) && Date.now() > stopAt) return false;
    try {
      const list = await emart24Products(keyword, diag, Number.isFinite(stopAt) ? sliceTms(stopAt, 4000) : undefined);
      const pickOne = list.find((p) => /생수|샘물|삼다수|수\)/.test(p.name)) || list[0];
      if (!pickOne) continue;
      await emart24Prepare(pickOne.code, diag, Number.isFinite(stopAt) ? sliceTms(stopAt, 4000) : undefined);
      const rows = await emart24StockOne(pickOne.code, bizNos, diag, Number.isFinite(stopAt) ? sliceTms(stopAt, 5000) : undefined);
      if (rows.some((r) => Number(r.qty) > 0)) return true;
    } catch (err) {
      /* 다음 후보 — 둘 다 안 되면 '수량 미확인'으로 남긴다 */
    }
  }
  return false;
}

/** 공개 매장 API(emart24.co.kr/api1/store) — 앱 재고 화면(getNearStoreList)이 500/차단일 때 쓴다.
 *  지역명(search)이 없으면 전국 5,690곳을 앞쪽 페이지만 훑어 늘 0곳이 되므로,
 *  호출부에서 반드시 지역명 후보를 만들어 넘긴다.
 *  v1.7 — 예전에는 검색어당 3페이지·전국 검색어 1페이지에서 끊어 도심에서 뒤쪽 점포가 빠졌다.
 *  이제 count 에 맞춰 끝까지 읽되(EMART24_MAX_PAGES), 총 요청량은 EMART24_QUERY_BUDGET 으로 막고,
 *  반경 안 후보가 충분히 모이면 다음 검색어는 건너뛴다. */
async function emart24StoresPublic(lat, lng, ctx, diag) {
  const radius = (ctx && ctx.radius) || DEFAULT_RADIUS;
  const queries = emart24Queries(ctx);
  const byId = new Map();
  let nearCount = 0;
  let budget = Math.max(2, Math.trunc(EMART24_QUERY_BUDGET));
  const stopAt = stopAtFor(ctx && ctx.deadlineAt, CHAIN_SOFT_DEADLINE_MS - 3000);
  /* 상한(470)에 가까운 후보가 모이면 다음 검색어는 건너뛴다 — v1.7 의 60에서 크게 올렸다. */
  const enough = Math.min(200, Math.max(60, Math.round(MAX_STORES * 0.4)));
  const add = (row) => {
    const code = String(pick(row, ['CODE', 'code', 'BIZNO']) || '');
    if (!code || byId.has(code)) return;
    const sLat = num(pick(row, ['LATITUDE', 'latitude', 'lat']), NaN);
    const sLng = num(pick(row, ['LONGITUDE', 'longitude', 'lng']), NaN);
    byId.set(code, row);
    if (Number.isFinite(sLat) && Number.isFinite(sLng) && distanceM(lat, lng, sLat, sLng) <= radius) nearCount++;
  };
  for (const q of queries) {
    if (budget <= 0 || Date.now() > stopAt) break;
    if (nearCount >= enough) break; /* 이미 반경 안 후보가 충분하다 */
    let total = null;
    for (let page = 1; page <= Math.max(1, Math.trunc(EMART24_MAX_PAGES)); page++) {
      if (budget <= 0 || Date.now() > stopAt) break;
      budget--;
      const url =
        BASE.emart24Open + '/api1/store?page=' + page + '&search=' + encodeURIComponent(q);
      let body;
      try {
        body = await request(
          url,
          {
            method: 'GET',
            headers: { 'user-agent': UA_ANDROID, accept: 'application/json' },
            tms: sliceTms(stopAt, 6000)
          },
          '이마트24 공개 매장("' + q + '" ' + page + 'p)',
          null,
          diag
        );
      } catch (err) {
        break; /* 다음 후보 지역명으로 */
      }
      const pageRows = Array.isArray(body && body.data) ? body.data : [];
      if (total === null && body && Number.isFinite(Number(body.count))) total = Number(body.count);
      for (const row of pageRows) add(row);
      if (pageRows.length < 40) break;
      if (total !== null && page * 40 >= total) break;
    }
  }
  return emart24PublicNear(Array.from(byId.values()), lat, lng, radius);
}

/** 공개 매장 행 → 점포 객체 (반경 안·가까운 순) */
function emart24PublicNear(rows, lat, lng, radius) {
  return uniqBy(
    rows
      .map((row) => {
        const code = String(pick(row, ['CODE', 'code', 'BIZNO']) || '');
        const sLat = num(pick(row, ['LATITUDE', 'latitude', 'lat']), NaN);
        const sLng = num(pick(row, ['LONGITUDE', 'longitude', 'lng']), NaN);
        if (!code || !Number.isFinite(sLat) || !Number.isFinite(sLng)) return null;
        const d = distanceM(lat, lng, sLat, sLng);
        if (d > radius) return null;
        const addr = [pick(row, ['ADDRESS']), pick(row, ['ADDRESS_DE'])].filter(Boolean).join(' ').trim();
        return {
          id: code,
          name: String(pick(row, ['TITLE', 'title']) || ''),
          address: addr,
          lat: sLat,
          lng: sLng,
          tel: String(pick(row, ['PHONE', 'phone']) || ''),
          distance: d
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.distance - b.distance),
    (s) => s.id
  );
}

/** 이마트24 공개 매장 API 검색어 후보 — 좁은 이름(동)부터 넓은 이름(시) 순 */
function emart24Queries(ctx) {
  const out = [];
  const push = (raw) => {
    const q = String(raw || '').replace(/\s+/g, ' ').trim();
    if (q.length >= 2 && !out.includes(q)) out.push(q);
  };
  if (process.env.EMART24_AREA) push(process.env.EMART24_AREA);
  for (const q of (ctx && ctx.geoQueries) || []) push(q);
  const area = (ctx && ctx.area) || areaFromStores(ctx && ctx.addresses);
  if (area) {
    push(area);
    for (const token of String(area).split(/\s+/)) push(token.replace(/(시|군|구|동|읍|면)$/, ''));
  }
  return out.slice(0, 5);
}

/* --------------------------------------------------------------- CU */
/* 앱 웹뷰 API: 재고 검색 POST /api/search/rest/stock/main,
   좌표 기반 점포 POST /api/store. 앱 식별자(BGFCU) User-Agent가 있어야 응답한다.
   매장별 수량(storeList[].stock)은 `jipCd`(상품코드) + `recommendId:"stock"` 을 함께 넣어야
   내려온다. 이 두 값이 없으면 stock 은 null(미확인)이고, 넣으면 취급 점포마다 '0'·'12' 처럼
   실제 수량이 온다. 로그인 쿠키(CU_COOKIE)는 필요하지 않다 — 2026-11-19 실측. */

const CU_UA =
  'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.0.0 Mobile Safari/537.36;BGFCU';

function cuHeaders() {
  const h = {
    'content-type': 'application/json',
    accept: 'application/json, text/javascript, */*; q=0.01',
    'x-requested-with': 'XMLHttpRequest',
    AJAX: 'true',
    'user-agent': CU_UA,
    origin: BASE.cu,
    referer: BASE.cu + '/search/stock/main'
  };
  if (process.env.CU_COOKIE) h.cookie = process.env.CU_COOKIE;
  return h;
}

async function cuSearchOne(keyword, diag) {
  const body = await request(
    BASE.cu + '/api/search/rest/stock/main',
    {
      method: 'POST',
      headers: cuHeaders(),
      body: JSON.stringify({
        searchWord: keyword,
        prevSearchWord: '',
        spellModifyUseYn: 'Y',
        offset: 0,
        limit: 40,
        searchSort: 'recom'
      })
    },
    'CU 상품',
    null,
    diag
  );
  const rows = (body && body.data && body.data.stockResult && body.data.stockResult.result.rows) || [];
  return rows
    .map((row) => row && row.fields)
    .filter(Boolean)
    .map((f) => ({
      code: String(pick(f, ['item_cd', 'itemCd']) || ''),
      name: String(pick(f, ['item_nm', 'itemNm']) || ''),
      onItemNo: String(pick(f, ['on_item_no', 'onItemNo']) || '')
    }))
    .filter((p) => p.code && p.name);
}

async function cuSearch(keyword, diag) {
  const keywords = uniqBy([keyword, '포켓몬카드', '포켓몬'], (k) => k).slice(0, 3);
  let all = [];
  for (const kw of keywords) {
    let rows = [];
    try {
      rows = await cuSearchOne(kw, diag);
    } catch (err) {
      if (!all.length) throw err;
      break;
    }
    all = all.concat(rows);
    const cards = all.filter((p) => looksLikeCard(p.name));
    if (cards.length >= 3) return uniqBy(cards, (p) => p.code).slice(0, MAX_PRODUCTS);
  }
  const cards = all.filter((p) => looksLikeCard(p.name));
  return uniqBy(cards, (p) => p.code).slice(0, MAX_PRODUCTS);
}

async function cuStoresForItem(lat, lng, item, diag, tms) {
  const payload = {
    latVal: String(lat),
    longVal: String(lng),
    baseLatVal: String(lat),
    baseLongVal: String(lng),
    items: '',
    jipCd: item.code,
    voucher_cd: '',
    exPin: '',
    custId: '',
    isRecommend: 'Y',
    recommendId: 'stock',
    cateTyp: '',
    pageType: 'search_improve stock_sch_improve',
    item_cd: item.code,
    storeCd: '',
    isCoupon: '',
    target: '',
    firstRowNum: '',
    tabId: '2',
    filterSvcList: [],
    filterAdtList: [],
    stockCdcYn: 'N',
    alcProdYn: '',
    searchStock: false,
    pickupType: 'change',
    getRoute: 'IOS',
    areaTplNo: '0',
    itemCd: item.code,
    onItemNo: item.onItemNo || '',
    childMealPickUpYn: 'N',
    onlineType: '',
    searchWord: '',
    distanceLimitYn: CU_DISTANCE_LIMIT ? 'Y' : 'N',
    stockChkYn: '',
    isCurrentSearch: 'N'
  };
  const body = await request(
    BASE.cu + '/api/store',
    {
      method: 'POST',
      headers: Object.assign(cuHeaders(), { referer: BASE.cu + '/search/stock?isRecommend=Y&item_cd=' + item.code }),
      body: JSON.stringify(payload),
      tms: Math.max(2000, Math.min(CU_TIMEOUT_MS, Number(tms) || CU_TIMEOUT_MS))
    },
    'CU 점포',
    null,
    diag
  );
  const list = (body && body.storeList) || [];
  const out = [];
  for (const raw of list) {
    const sLat = num(pick(raw, ['latVal', 'lat', 'latitude']), NaN);
    const sLng = num(pick(raw, ['longVal', 'lng', 'longitude']), NaN);
    const code = String(pick(raw, ['storeCd', 'storeCode', 'store_cd']) || '');
    if (!code || !Number.isFinite(sLat) || !Number.isFinite(sLng)) continue;
    const road = [pick(raw, ['doroStoreAddr1']), pick(raw, ['doroStoreAddr2'])].filter(Boolean).join(' ').trim();
    const jibun = [pick(raw, ['addrFst']), pick(raw, ['addrDetail'])].filter(Boolean).join(' ').trim();
    const qty = num(pick(raw, ['stock', 'stockQty']), null);
    out.push({
      id: code,
      name: String(pick(raw, ['storeNm', 'storeName', 'store_nm']) || ''),
      address: road || jibun,
      lat: sLat,
      lng: sLng,
      tel: String(pick(raw, ['storeTelNo', 'tel']) || ''),
      item: { name: item.name, qty, code: item.code }
    });
  }
  return out;
}

/** CU 요청 하나에 줄 시간 — 전체 마감(27초)을 넘기지 않는 선에서 CU_TIMEOUT_MS 까지.
    v1.8 처럼 4.5초로 자르면 CU(실측 6.5초)가 모두 시간 초과로 버려진다. */
function cuTimeoutFor(hardAt) {
  const hard = Number.isFinite(hardAt) ? hardAt : Date.now() + NEARBY_DEADLINE_MS;
  return Math.max(3000, Math.min(CU_TIMEOUT_MS, hard - Date.now() - 600));
}

async function collectCu(lat, lng, keyword, diag, radius, deadlineAt) {
  /* v2.6 — CU 도 카드 전종(34종)을 묻습니다(예전 MAX_PRODUCTS=5).
     CU `/api/store` 는 서버 처리만 1.4~2초(2026-12-02 · distanceLimitYn:"Y" 실측)라
     지점 × 상품 = 5 × 34 = 170회를 동시성 8→14 로 조절해 23초 안에 최대한 채웁니다.
     다 못 물은 상품은 「없음」으로 단정하지 않고 점포를 partial 로 남깁니다. */
  let skus = skuListFor('cu');
  let products;
  if (skus.length) {
    products = skus.map((s) => ({ code: s.code, name: skuNameFor(s, 'cu'), onItemNo: '' }));
  } else {
    /* 레지스트리가 비었을 때만 예전 상품 검색으로 물러난다 */
    products = await cuSearch(keyword, diag);
    skus = products.map((p) => ({ code: p.code, name: p.name, unit: 'pack', priority: 2, brands: ['cu'], names: {} }));
  }
  if (!products.length) return { stores: [], products: [], note: '카드 상품 검색 0건' };

  const centers = cuSweepPoints(lat, lng, radius);
  const jobs = [];
  for (let pi = 0; pi < centers.length; pi++) {
    for (const sku of skus) jobs.push({ pi, point: centers[pi], sku, onItemNo: findOnItemNo(products, sku.code) });
  }

  /* CU 응답이 끝나야 세븐일레븐(바코드 공유)이 시작되므로 CU 는 체인 소프트 마감보다 조금 일찍 멈춘다. */
  const stopAt = stopAtFor(deadlineAt, CHAIN_SOFT_DEADLINE_MS - 1500);
  const hardAt = Number.isFinite(deadlineAt) ? deadlineAt : Date.now() + NEARBY_DEADLINE_MS;

  const qtyByStore = new Map();
  const storeRows = new Map();      /* 점포코드 → store 기본 정보(주소·좌표) — hints 로도 쓴다 */
  const seenPoints = new Map();
  const okByPoint = new Map();
  const failedPairs = [];
  const latencies = [];
  let skipped = 0;
  let cursor = 0;
  let conc = CU_SKU_CONCURRENCY;
  let usedConc = conc;
  let withQty = 0;
  let withoutQty = 0;

  while (cursor < jobs.length) {
    if (Date.now() >= stopAt) {
      skipped += jobs.length - cursor;
      break;
    }
    const batch = jobs.slice(cursor, cursor + conc);
    usedConc = Math.max(usedConc, batch.length);
    const wave = await Promise.all(
      batch.map(async (job) => {
        if (Date.now() >= hardAt - 3000) return { job, notSent: true, ms: 0 };
        const key = skuCacheKey('cu', job.point, job.sku.code);
        const cached = skuCacheGet(key, CU_SKU_CACHE_MS);
        if (cached) return { job, rows: cached, ms: 0 };
        const t0 = Date.now();
        try {
          const list = await cuStoresForItem(
            job.point.lat,
            job.point.lng,
            { code: job.sku.code, name: skuNameFor(job.sku, 'cu'), onItemNo: job.onItemNo },
            diag,
            cuTimeoutFor(hardAt)
          );
          const rows = [];
          for (const r of list) {
            rememberStoreMeta('cu', r);
            rows.push([r.id, r.item.qty]);
          }
          skuCacheSet(key, rows, CU_SKU_CACHE_MAX);
          return { job, rows, ms: Date.now() - t0 };
        } catch (err) {
          return { job, ms: Date.now() - t0, error: (err && err.message) || String(err) };
        }
      })
    );

    for (const row of wave) {
      if (row.notSent) {
        failedPairs.push({ pi: row.job.pi, code: row.job.sku.code });
        skipped += 1;
        continue;
      }
      if (row.ms > 0) latencies.push(row.ms);
      if (row.error) {
        failedPairs.push({ pi: row.job.pi, code: row.job.sku.code });
        continue;
      }
      okByPoint.set(row.job.pi, (okByPoint.get(row.job.pi) || 0) + 1);
      for (const pair of row.rows) {
        const id = pair[0];
        const qty = pair[1];
        if (qty === null || qty === undefined) {
          withoutQty += 1;
          continue;   /* 수량 미확인 → 0으로 속이지 않는다 */
        }
        withQty += 1;
        if (!qtyByStore.has(id)) qtyByStore.set(id, new Map());
        qtyByStore.get(id).set(row.job.sku.code, qty);
        if (!seenPoints.has(id)) seenPoints.set(id, new Set());
        seenPoints.get(id).add(row.job.pi);
      }
    }
    cursor += batch.length;
    conc = adaptConcurrency(
      jobs.length - cursor,
      stopAt - Date.now(),
      medianOf(latencies),
      CU_SKU_CONCURRENCY,
      CU_SKU_MAX_CONCURRENCY
    );
  }

  const maxM = Math.max(300, Number(radius) || DEFAULT_RADIUS);
  const out = [];
  const hints = [];
  for (const [id, codes] of qtyByStore) {
    const meta = storeMeta('cu', id);
    if (!meta) continue;
    const dist = distanceM(lat, lng, meta.lat, meta.lng);
    const base = {
      id: meta.id,
      name: meta.name,
      address: meta.address,
      lat: meta.lat,
      lng: meta.lng,
      tel: meta.tel,
      brand: 'cu'
    };
    hints.push(base);
    if (dist > maxM) continue;
    const pts = seenPoints.get(id) || new Set();
    let complete = false;
    for (const pi of pts) {
      if ((okByPoint.get(pi) || 0) >= skus.length) {
        complete = true;
        break;
      }
    }
    const items = [];
    let missing = 0;
    for (const sku of skus) {
      if (codes.has(sku.code)) items.push(stockItem(sku, 'cu', codes.get(sku.code)));
      else if (!complete) {
        items.push(stockItem(sku, 'cu', null));
        missing += 1;
      }
    }
    const meaningful = items.filter((i) => i.state !== 'out');
    const t = tallyItems(meaningful);
    out.push(
      Object.assign(base, {
        items: meaningful,
        checked: true,
        partial: !complete,
        uncheckedSkus: missing,
        skuCount: skus.length,
        packs: t.packs,
        boxes: t.boxes,
        undisclosed: t.undisclosed
      })
    );
  }
  const stores = out.map((s) => Object.assign({}, s, { brand: 'cu' }));

  const pointsComplete = centers.filter((p, i) => (okByPoint.get(i) || 0) >= skus.length).length;
  const avgSec = latencies.length
    ? (latencies.reduce((a, b) => a + b, 0) / latencies.length / 1000).toFixed(1) + '초 평균'
    : '';
  let note;
  if (stores.length) {
    note =
      '점포 ' + stores.length + '곳 · 카드 ' + skus.length + '종 ' + centers.length + '지점 조회(' +
      pointsComplete + '/' + centers.length + '지점 완료' +
      (failedPairs.length ? ' · ' + failedPairs.length + '회 미조회' : '') +
      (usedConc > CU_SKU_CONCURRENCY ? ' · 동시 ' + usedConc : '') +
      (skipped ? ' · 시간 마감으로 ' + skipped + '회 생략' : '') + ')';
  } else if (withoutQty) {
    note =
      'CU 점포 ' + hints.length + '곳이 응답했지만 매장별 수량이 비어 있습니다(수량 ' + jobs.length + '회 조회' +
      (skipped ? ' · 시간 마감으로 ' + skipped + '회 생략' : '') + '). 잠시 뒤 다시 조회하거나 매장에 확인해 주세요.';
  } else {
    note =
      'CU 점포 수량 조회 ' + jobs.length + '회 중 ' + failedPairs.length + '회가 응답하지 않았습니다' +
      (avgSec ? '(' + avgSec + ')' : '') +
      (skipped ? ' · 시간 마감으로 ' + skipped + '회 생략' : '') +
      ' — 잠시 뒤 다시 조회해 주세요.';
  }
  return {
    stores,
    products,
    hints,
    note,
    queries: centers.length,
    requests: jobs.length,
    concurrency: usedConc,
    coverage: {
      skus: skus.length,
      points: centers.length,
      pointsComplete,
      planned: jobs.length,
      unchecked: failedPairs.length,
      skipped
    }
  };
}

/** 상품 목록에서 그 바코드의 CU on_item_no 를 찾는다(없으면 빈 문자열) */
function findOnItemNo(products, code) {
  for (const p of products || []) if (p && p.code === code) return p.onItemNo || '';
  return '';
}

/* ------------------------------------------------------- 세븐일레븐 */
/* 앱 재고 화면도 웹뷰다. 예전 /api/v1/stock/search/stores 는 좌표를 RSA로 암호화해
   보내야 하지만, 같은 데이터를 주는 공개 경로가 열려 있다.
   (2026-11-18, 신세븐일레븐 웹뷰 JS 번들을 직접 내려받아 확인한 실제 요청·응답 모양)

     ① 상품 메타   GET  /api/v1/open/product/search/stock?itemCd=바코드
                    → { itemCd, itemOnm, smCd, stokMngCd, stokMngQty, stockApplicationRate }
     ② 점포 검색   POST /api/v1/open/search/store
                    body { collection:"store", query:"포항", sort:"Date/desc", listCount:1000 }
                    → { SearchQueryResult: { Collection: [ { Documentset: {
                          totalCount, Document: [ { field: { storeCd, storeNm, storeLat, storeLon,
                                                             realAddr1, realAddr2, … } } ] } } ] } }
                    ※ 점포 한 건은 field 안에 들어 있다(row.storeCd 가 아니다).
                      지역명을 "포항시 북구"처럼 넣으면 0건이 나온다 — 시/군 이름이나
                      동 이름 하나로 넣어야 걸린다. 그래서 아래에서 후보를 차례로 시도한다.
     ③ 점포 한 곳의 여러 상품 재고 POST /api/v1/open/real-stock/multi/02/stocks
                    body { itemList:[ { smCd, stockApplicationRate } ], storeCd, stockGbn:"02" }
                    → { code:200, data:{ itemList:[ { smCd, stock } ] } }
     ④ 점포 한 곳의 상품 하나   POST /api/v1/open/real-stock/multi/01/stocks
                    body { smCd, stokMngCd, stokMngQty, stockApplicationRate, storeList:[점포 1곳] }
                    → { code:200, data:{ storeList:[ { storeCd, stock } ] } }
   로그인·암호화 없이 평문으로 동작한다. */

/* 재고 경로는 게이트웨이가 "Invalid Access Token or Agent Information"(403)으로
   막는다. 앱 웹뷰는 User-Agent 에 app:k7app 표식을 달고 있어서(앱 코드도 이 값을 보고
   앱 안인지 판별한다) 그 표식을 붙인 UA부터 차례로 시도한다. 한 번 통한 UA는 기억한다. */
const SEVEN_UA_VARIANTS = [
  'Mozilla/5.0 (Linux; Android 13; SM-X710 Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 app:k7app',
  UA_ANDROID + ' app:k7app',
  /* 앱 패키지명 표식 — 페이지 런타임 설정의 androidPkg 값(확인 2026-11-19) */
  UA_ANDROID + ' app:kr.co.kork7app',
  UA_ANDROID
];
let sevenUaIndex = 0;

function sevenHeaders(extra, uaIndex) {
  return Object.assign(
    {
      accept: 'application/json',
      'user-agent': SEVEN_UA_VARIANTS[uaIndex == null ? sevenUaIndex : uaIndex] || UA_ANDROID,
      origin: BASE.seven,
      referer: BASE.seven + '/',
      'accept-language': 'ko-KR,ko;q=0.9'
    },
    extra || {}
  );
}

/** 검색엔진 응답의 한 건은 { field: { … } } 로 감싸여 온다 — 벗겨서 쓴다 */
function docField(row) {
  if (!row || typeof row !== 'object') return null;
  if (row.field && typeof row.field === 'object') return row.field;
  if (row.fields && typeof row.fields === 'object') return row.fields;
  return row;
}

/** 재고 경로 POST — UA 후보를 차례로 시도하고, 한 번 통한 UA를 기억한다 */
async function sevenStockPost(path, payload, label, diag) {
  let lastErr = null;
  for (let i = sevenUaIndex; i < SEVEN_UA_VARIANTS.length; i++) {
    try {
      const body = await request(
        BASE.seven + path,
        {
          method: 'POST',
          headers: sevenHeaders({ 'content-type': 'application/json; charset=UTF-8' }, i),
          body: JSON.stringify(payload)
        },
        label + (i ? ' UA' + (i + 1) : ' UA1'),
        null,
        diag
      );
      sevenUaIndex = i;
      return body;
    } catch (err) {
      lastErr = err;
      const msg = String((err && err.message) || '');
      /* UA 문제로 보이는 403만 다음 후보로 넘어간다(그 밖의 오류는 그대로 올린다) */
      const agentIssue = /Access Token|Agent Information/i.test(msg) || (err && err.upstreamStatus === 403);
      if (!agentIssue || i + 1 >= SEVEN_UA_VARIANTS.length) throw err;
    }
  }
  throw lastErr || new Error(label + ' 실패');
}

/* ---------- 앱 실제 경로: 위경도를 RSA-OAEP(SHA-256)로 암호화해 점포+실재고를 한 번에 받는다 ----------
   2026-11-19 저녁부터 공개 점포 검색(/api/v1/open/search/store)이
   `403 Access Denied: Invalid Access Token or Agent Information` 만 돌려줘(상품 메타 GET 은 200)
   점포 목록을 받을 길이 막혔다. 앱 웹뷰가 실제로 쓰는 경로는 접두사 없는
   `POST /api/v1/stock/search/stores` 이고, 본문의 myLat/myLng 만 앱 설정에 박혀 있는
   공개키(rsaPublicKey)로 암호화하면 점포별 실재고(realStock)가 함께 온다.
   공개키는 공개 값이고(페이지 런타임 설정), 좌표만 암호화하므로 로그인은 필요 없다. */
const sevenJar = newJar();
const sevenPrimeState = { at: 0, status: '', html: false };
const sevenRsaState = { blockedUntil: 0 };
const sevenGate = { blockedUntil: 0 };

function sevenPublicKeyPem() {
  const b64 = String(SEVEN_RSA_PUBLIC_KEY || '').replace(/[^A-Za-z0-9+/=]/g, '');
  if (b64.length < 200) return '';
  const lines = b64.match(/.{1,64}/g) || [];
  return '-----BEGIN PUBLIC KEY-----\n' + lines.join('\n') + '\n-----END PUBLIC KEY-----\n';
}

/** 좌표(문자열) 1개를 RSA-OAEP-SHA256 → base64 ( 앱 번들의 encryptRSA 와 같은 방식 ) */
function sevenRsaEncrypt(value) {
  const pem = sevenPublicKeyPem();
  if (!pem) return '';
  try {
    return crypto
      .publicEncrypt(
        { key: pem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
        Buffer.from(String(value), 'utf8')
      )
      .toString('base64');
  } catch (err) {
    return '';
  }
}

/** 앱 페이지를 한 번 열어 세션 쿠키(incap_ses·visid_incap·WMONID 등)를 받아 둔다(30분 캐시) */
async function sevenPrime(diag) {
  if (Date.now() - sevenPrimeState.at < 30 * 60e3) return sevenPrimeState;
  sevenPrimeState.at = Date.now();
  try {
    await request(
      BASE.seven + '/',
      {
        method: 'GET',
        headers: {
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'user-agent': SEVEN_UA_VARIANTS[0],
          'accept-language': 'ko-KR,ko;q=0.9'
        },
        tms: 5000
      },
      '세븐일레븐 세션',
      sevenJar,
      diag
    );
    sevenPrimeState.status = 'ok';
  } catch (err) {
    sevenPrimeState.status = 'fail · ' + briefOf((err && err.message) || '');
  }
  sevenPrimeState.html = sevenJar.map.size > 0;
  return sevenPrimeState;
}

/** 점포처럼 생긴 행을 평평하게 — 응답이 { store: {...}, realStock } 처럼 감싸 오는 경우가 있다 */
function sevenFlatRow(row) {
  if (!row || typeof row !== 'object') return {};
  const f = docField(row) || {};
  const inner = f.store || f.storeInfo || f.shop || f.strInfo;
  return inner && typeof inner === 'object' ? Object.assign({}, inner, f) : f;
}

/** 앱 경로 응답에서 점포·재고 행 배열을 찾는다(이름이 조금 달라도 견디게) */
function sevenRsaRows(body) {
  const looksStore = (row) => {
    const f = sevenFlatRow(row);
    const code = pick(f, ['storeCd', 'storeCode', 'store_cd', 'strCd', 'shopCd', 'storeNo']);
    return !!code;
  };
  const rows = findArrayWith(body, looksStore) || [];
  if (rows.length) return rows;
  /* findArrayWith 는 점포 비율이 절반 이상인 배열만 고른다 — 섞여 있으면 직접 훑는다 */
  const out = [];
  const walk = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 6) return;
    if (Array.isArray(node)) {
      for (const row of node) {
        if (looksStore(row)) out.push(row);
        else walk(row, depth + 1);
      }
      return;
    }
    for (const key of Object.keys(node)) walk(node[key], depth + 1);
  };
  walk(body, 0);
  return out;
}

/** 앱 경로 1회 — 상품 하나의 점포별 실재고 */
async function sevenStoresByRsa(lat, lng, metas, radius, diag, strategies, deadlineAt) {
  const encLat = sevenRsaEncrypt(lat);
  const encLng = sevenRsaEncrypt(lng);
  if (!encLat || !encLng) {
    strategies.push({ step: 'rsa', ok: false, note: '공개키 없음' });
    return { stores: [], note: 'RSA 공개키가 없습니다' };
  }
  /* 한 번 모두 거절당하면 10분간 다시 두드리지 않는다(같은 응답을 반복하는 것은 예의가 아니다). */
  if (Date.now() < sevenRsaState.blockedUntil) {
    strategies.push({ step: 'rsa', ok: false, note: '최근 거절 — 잠시 건너뜀' });
    return { stores: [], note: 'RSA 경로가 최근에 거절됐습니다' };
  }
  const results = await mapLimit(metas, 2, async (meta) => {
    try {
      const body = await request(
        BASE.seven + '/api/v1/stock/search/stores',
        {
          method: 'POST',
          headers: sevenHeaders({ 'content-type': 'application/json; charset=UTF-8' }),
          body: JSON.stringify({
            searchType: 'list',
            myLat: encLat,
            myLng: encLng,
            order: 'stock',
            smCd: meta.smCd,
            stockApplicationRate: meta.stockApplicationRate,
            stokMngCd: meta.stokMngCd,
            stokMngQty: meta.stokMngQty,
            ignoreRateYn: 'Y'
          }),
          tms: Number.isFinite(deadlineAt) ? sliceTms(deadlineAt, 4500) : 4500
        },
        '세븐일레븐 앱 재고(RSA)',
        sevenJar,
        diag
      );
      const rows = sevenRsaRows(body);
      strategies.push({ step: 'rsa', ok: true, smCd: meta.smCd, rows: rows.length });
      return { meta, rows };
    } catch (err) {
      strategies.push({ step: 'rsa', ok: false, smCd: meta.smCd, note: String((err && err.message) || '').slice(0, 120) });
      return { meta, rows: [] };
    }
  });

  const byStore = new Map();
  let noCoord = 0;
  for (const { meta, rows } of results) {
    for (const raw of rows) {
      const f = sevenFlatRow(raw);
      const code = String(pick(f, ['storeCd', 'storeCode', 'store_cd', 'strCd', 'shopCd', 'storeNo']) || '');
      if (!code) continue;
      const sLat = num(pick(f, ['storeLat', 'storeYCoordination', 'latitude', 'lat', 'yCoord', 'wgs84Lat', 'y']), NaN);
      const sLng = num(pick(f, ['storeLon', 'storeXCoordination', 'longitude', 'lng', 'xCoord', 'wgs84Lon', 'x']), NaN);
      if (!Number.isFinite(sLat) || !Number.isFinite(sLng)) {
        noCoord++;
        continue;
      }
      const distance = distanceM(lat, lng, sLat, sLng);
      if (Number.isFinite(radius) && distance > radius) continue;
      const qtyRaw = pick(f, ['realStock', 'realStockQty', 'stock', 'stockQty', 'goodsStock', 'stockCnt', 'qty']);
      const qty = qtyRaw === undefined || qtyRaw === null || qtyRaw === '' ? null : Number(qtyRaw);
      if (qty === null || !Number.isFinite(qty)) continue;
      const addr = [pick(f, ['realAddr1', 'storeAddr', 'addr1', 'roadAddr', 'storeAddress']), pick(f, ['realAddr2', 'addr2', 'addrDetail'])]
        .filter(Boolean)
        .join(' ')
        .trim();
      const cur =
        byStore.get(code) ||
        {
          id: code,
          brand: 'seven',
          name: String(pick(f, ['storeNm', 'storeName', 'store_nm', 'strNm', 'shopNm']) || ''),
          address: addr,
          lat: sLat,
          lng: sLng,
          distance,
          items: []
        };
      if (!cur.items.some((i) => i.code === meta.smCd)) {
        cur.items.push({ name: meta.name, code: meta.smCd, qty });
      }
      byStore.set(code, cur);
    }
  }
  const stores = Array.from(byStore.values()).sort((a, b) => a.distance - b.distance).slice(0, SEVEN_STORE_LIMIT);
  const attempts = strategies.filter((s) => s.step === 'rsa');
  if (attempts.length && attempts.every((s) => !s.ok)) sevenRsaState.blockedUntil = Date.now() + 10 * 60e3;
  const note = noCoord ? '좌표가 없는 행 ' + noCoord + '건은 지도에 올릴 수 없어 제외' : '';
  return { stores, note };
}

async function sevenItemMeta(itemCd, diag) {
  const body = await request(
    BASE.seven + '/api/v1/open/product/search/stock?itemCd=' + encodeURIComponent(itemCd),
    { method: 'GET', headers: sevenHeaders(), tms: 4000 },
    '세븐일레븐 상품 메타',
    null,
    diag
  );
  const smCd = pickDeep(body, ['smCd', 'sm_cd']);
  const stokMngCd = pickDeep(body, ['stokMngCd', 'stok_mng_cd', 'stockMngCd']);
  const stokMngQty = pickDeep(body, ['stokMngQty', 'stok_mng_qty', 'stockMngQty']);
  const rate = pickDeep(body, ['stockApplicationRate', 'stock_application_rate']);
  if (!smCd) return null;
  return {
    itemCd,
    smCd: String(smCd),
    stokMngCd: String(stokMngCd || smCd),
    stokMngQty: Number(stokMngQty || 1) || 1,
    stockApplicationRate: String(rate || '100'),
    name: String(pickDeep(body, ['goodsNm', 'goodsNmKor', 'productNm', 'itemNm', 'smNm', 'itemOnm']) || itemCd)
  };
}

/** 점포 검색 한 번 — 응답에서 점포 문서 배열과 전체 건수를 꺼낸다 */
async function sevenStoreSearch(query, diag) {
  /* UA 후보를 차례로 — 게이트가 "Agent Information" 을 문제 삼을 때 표식을 하나씩 바꿔 본다.
     한 번 통한 UA 는 기억하고(sevenUaIndex), 모두 막히면 err.gate 로 알린다. */
  let lastErr = null;
  let body = null;
  for (let i = sevenUaIndex; i < SEVEN_UA_VARIANTS.length; i++) {
    try {
      body = await request(
        BASE.seven + '/api/v1/open/search/store',
        {
          method: 'POST',
          headers: sevenHeaders(
            {
              'content-type': 'application/json; charset=UTF-8',
              'sec-fetch-site': 'same-origin',
              'sec-fetch-mode': 'cors'
            },
            i
          ),
          body: JSON.stringify({ collection: 'store', query, sort: 'Date/desc', listCount: 1000 }),
          tms: 4500
        },
        '세븐일레븐 점포 UA' + (i + 1),
        sevenJar,
        diag
      );
      sevenUaIndex = i;
      break;
    } catch (err) {
      lastErr = err;
      const msg = String((err && err.message) || '');
      const agentIssue = /Access Token|Agent Information/i.test(msg) || (err && err.upstreamStatus === 403);
      if (!agentIssue || i + 1 >= SEVEN_UA_VARIANTS.length) {
        if (/Access Token|Agent Information/i.test(msg)) err.gate = true;
        throw err;
      }
    }
  }
  if (!body) throw lastErr || new Error('세븐일레븐 점포 실패');

  const docs = [];
  const sq = pickDeep(body, ['SearchQueryResult']);
  const collections = sq && sq.Collection ? [].concat(sq.Collection) : [];
  for (const col of collections) {
    const ds = col && (col.Documentset || col.DocumentSet);
    if (!ds) continue;
    const rows = ds.Document || ds.Documents || [];
    if (Array.isArray(rows)) docs.push(...rows);
  }
  const total = num(pickDeep(body, ['totalCount']), docs.length);

  const stores = uniqBy(
    (docs.length ? docs : findArrayWith(body, isStoreLike) || [])
      .map((row) => {
        const f = docField(row);
        if (!f) return null;
        const code = String(pick(f, ['storeCd', 'storeCode', 'store_cd', 'storeNo']) || '');
        const sLat = num(pick(f, ['storeLat', 'lat', 'latitude', 'wgs84Lat', 'y', 'latVal']), NaN);
        const sLng = num(pick(f, ['storeLon', 'lon', 'lng', 'longitude', 'wgs84Lon', 'x', 'longVal']), NaN);
        if (!code) return null;
        const addr = [pick(f, ['realAddr1', 'addr', 'address', 'storeAddr', 'roadAddr']), pick(f, ['realAddr2', 'addrDetail'])]
          .filter(Boolean)
          .join(' ')
          .trim();
        return {
          id: code,
          name: String(pick(f, ['storeNm', 'storeName', 'store_nm', 'name']) || ''),
          address: addr,
          lat: sLat,
          lng: sLng
        };
      })
      .filter(Boolean),
    (s) => s.id
  );

  return { stores, docs: (docs.length ? docs : []).length, total };
}

/** 점포 검색어 후보 — 역지오코딩 결과(동·구·시)를 먼저, 그다음 주소 문자열에서 뽑는다 */
function sevenAreaQueries(ctx) {
  const sources = []
    .concat((ctx && ctx.geoQueries) || [], ctx && ctx.addresses ? ctx.addresses : [], (ctx && ctx.area) || '')
    .filter(Boolean);
  const out = [];
  const push = (raw) => {
    const q = String(raw || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (q.length >= 2 && q.replace(/\s/g, '').length >= 2 && !out.includes(q)) out.push(q);
  };
  for (const src of sources) {
    const t = String(src).split(/\s+/).filter(Boolean);
    const PROVINCE_RE = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)/;
    const province =
      t.find((x) => /(특별시|광역시|특별자치시|특별자치도|도)$/.test(x)) ||
      (t[0] && PROVINCE_RE.test(t[0]) ? t[0].slice(0, 2) : '');
    const city = t.find((x) => x !== province && /(시|군)$/.test(x)) || '';
    const district = t.find((x) => x !== city && x !== province && /(구|군)$/.test(x)) || '';
    const dong = t.find((x) => /(동|읍|면)$/.test(x)) || '';
    const cityBare = city.replace(/(시|군)$/, '');
    const dongBare = dong.replace(/(동|읍|면)$/, '');
    const provinceBare = province.replace(/(특별시|광역시|특별자치시|특별자치도|도)$/, '');
    const before = out.length;
    /* 좁은 이름부터 — 반경 안에 점포가 잡히면 거기서 멈춘다(호출부) */
    push(dongBare);
    push(dong);
    push(cityBare);
    push(city);
    push(cityBare + district);
    push(district);
    push(provinceBare);
    push(province);
    /* "포항"·"강남"처럼 시/군/구/동 꼬리표가 없는 이름은 그대로 쓴다 */
    if (out.length === before) {
      push(src);
      for (const token of t) push(token);
    }
  }
  return out.slice(0, 5);
}

/** 점포 한 곳의 여러 상품 재고 (앱이 쓰는 02 경로) — 실패하면 null */
async function sevenRealStocksByStore(storeCd, metas, diag) {
  const body = await sevenStockPost(
    '/api/v1/open/real-stock/multi/02/stocks',
    {
      itemList: metas.map((m) => ({ smCd: m.smCd, stockApplicationRate: m.stockApplicationRate })),
      storeCd,
      stockGbn: '02'
    },
    '세븐일레븐 재고(02)',
    diag
  );
  const rows = pickDeep(body, ['itemList']);
  if (!Array.isArray(rows)) return null;
  const out = new Map();
  for (const row of rows) {
    const f = docField(row);
    const smCd = String(pick(f, ['smCd', 'sm_cd']) || '');
    const qty = num(pick(f, ['stock', 'realStock', 'stokMngQty', 'stockQty', 'qty']), null);
    if (smCd && qty !== null) out.set(smCd, qty);
  }
  /* 200 OK + itemList: [] 는 "그 상품 재고가 없다"는 정상 응답이다.
     빈 Map 을 그대로 돌려 주어 점포를 0(없음)으로 표시할 수 있게 한다. */
  return out;
}

/** 점포 한 곳의 상품 하나 재고 (01 경로) — 02가 막혔을 때 쓴다 */
async function sevenRealStock(storeCd, meta, diag) {
  const body = await sevenStockPost(
    '/api/v1/open/real-stock/multi/01/stocks',
    {
      smCd: meta.smCd,
      stokMngCd: meta.stokMngCd,
      stokMngQty: meta.stokMngQty,
      stockApplicationRate: meta.stockApplicationRate,
      storeList: [storeCd]
    },
    '세븐일레븐 재고(01)',
    diag
  );
  const qty = pickDeep(body, ['stock', 'realStock', 'stokMngQty', 'stockQty', 'qty', 'realStockQty']);
  return qty === undefined ? null : num(qty, null);
}

async function collectSeven(lat, lng, ctx, diag) {
  const strategies = [];
  const queries = sevenAreaQueries(ctx);
  /* v1.8 — 세븐일레븐은 CU 결과(바코드) 뒤에 시작해 늦을 수 있다. 남은 전체 시간 안에서만 돌고,
     시간이 없으면 부분 결과를 낸다. */
  const stopAt = stopAtFor(ctx && ctx.deadlineAt, CHAIN_SOFT_DEADLINE_MS);

  /* 상품 바코드는 CU 검색 결과(공용 바코드)를 먼저 쓰고, 없으면 환경변수 */
  let itemCodes = String(process.env.SEVEN_ITEM_CDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!itemCodes.length) itemCodes = (ctx.barcodes || []).slice(0, MAX_PRODUCTS);
  if (!itemCodes.length) return { stores: [], products: [], queries: [], strategies, note: '상품 바코드를 찾지 못했습니다' };

  const found = await mapLimit(itemCodes.slice(0, SEVEN_MAX_ITEMS), 3, async (code) => {
    try {
      return await sevenItemMeta(code, diag);
    } catch (err) {
      return null; /* 상품 하나가 실패해도 나머지를 계속 본다 */
    }
  });
  const metas = found.filter(Boolean);
  if (!metas.length)
    return {
      stores: [],
      products: [],
      queries: queries.map((q) => ({ query: q, ok: null, note: '상품 메타를 받지 못해 시도하지 않음' })),
      strategies,
      note: '상품 메타(smCd)를 받지 못했습니다 (앱 상품이 아니거나 차단)'
    };

  /* ① 앱이 실제로 쓰는 경로 — 좌표를 RSA 로 암호화해 점포와 실재고를 한 번에 받는다.
     공개 점포 검색이 403 게이트에 막혀도 이 길은 열려 있을 수 있다. */
  const rsa = await sevenStoresByRsa(lat, lng, metas, ctx.radius, diag, strategies, stopAt);
  if (rsa.stores.length) {
    return {
      stores: rsa.stores,
      products: metas,
      queries: [{ query: '(앱 경로 · RSA 좌표)', ok: true, stores: rsa.stores.length }],
      strategies,
      note: '점포 ' + rsa.stores.length + '곳 재고 확인(앱 재고 경로)' + (rsa.note ? ' · ' + rsa.note : '')
    };
  }

  /* ② 공개 점포 검색 + 점포별 재고 — 세션 쿠키를 먼저 받아 두고 시도한다 */
  if (!queries.length)
    return {
      stores: [],
      products: metas,
      queries: [],
      strategies,
      note:
        (rsa.note ? rsa.note + ' · ' : '') +
        '지역명을 찾지 못해 세븐일레븐 점포 검색을 건너뜁니다(SEVEN_AREA로 지정 가능)'
    };
  const primed = await sevenPrime(diag);
  strategies.push({ step: 'prime', ok: primed.status === 'ok', cookies: sevenJar.map.size, note: primed.status });
  if (Date.now() < sevenGate.blockedUntil) {
    strategies.push({ step: 'store-search', ok: false, note: '최근 게이트 거절 — 10분간 건너뜀' });
    return {
      stores: [],
      products: metas,
      queries: [],
      strategies,
      note:
        '세븐일레븐 점포 검색이 앱 토큰을 요구해 막혔습니다(403) — 잠시 뒤 다시 시도합니다' +
        (rsa.note ? ' · ' + rsa.note : '')
    };
  }

  /* 검색어 후보를 차례로 — 반경 안에 점포가 잡히면 거기서 멈춘다 */
  const report = [];
  let candidates = [];
  const searchDeadline = Math.min(Date.now() + 6000, stopAt);
  for (const query of queries) {
    if (Date.now() > searchDeadline) {
      report.push({ query, ok: false, error: '시간 안에 시도하지 못함' });
      break;
    }
    let res;
    try {
      res = await sevenStoreSearch(query, diag);
    } catch (err) {
      report.push({ query, ok: false, error: (err && err.message || '').slice(0, 120) });
      if (err && err.gate) {
        sevenGate.blockedUntil = Date.now() + 10 * 60e3;
        break;
      }
      continue;
    }
    const near = res.stores
      .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng))
      .map((s) => Object.assign({}, s, { distanceM: distanceM(lat, lng, s.lat, s.lng) }))
      .filter((s) => s.distanceM <= ctx.radius);
    report.push({ query, ok: true, total: res.total, stores: res.stores.length, inRadius: near.length });
    candidates = candidates.concat(near);
    if (near.length) break;
  }
  strategies.push({
    step: 'store-search',
    ok: report.some((r) => r.ok && r.inRadius),
    tried: report.map((r) => r.query).join(','),
    note: report.map((r) => (r.ok ? r.total + '건' : (r.error || '실패').slice(0, 60))).join(' · ').slice(0, 200)
  });

  candidates = uniqBy(
    candidates.sort((a, b) => a.distanceM - b.distanceM),
    (s) => s.id
  ).slice(0, SEVEN_STORE_LIMIT);

  if (!candidates.length) {
    const tried = report.map((r) => '"' + r.query + '" ' + (r.ok ? r.total + '건' : '실패')).join(' · ');
    return {
      stores: [],
      products: metas,
      queries: report,
      strategies,
      note: '세븐일레븐 점포 검색 0곳 (' + tried + ')' + (rsa.note ? ' · ' + rsa.note : '')
    };
  }

  const nameByCode = {};
  for (const m of metas) nameByCode[m.smCd] = m.name;

  /* 02가 한 번 막히면 이후 점포는 01로. UA 후보까지 모두 막히면(게이트웨이 403)
     점포마다 같은 요청을 되풀이하지 않고 한 번에 멈춘다(요청 예산·응답 시간 보호). */
  const mode = { batch: true, blocked: false, lastError: '' };
  const storeStockDeadline = Math.min(Date.now() + 8000, stopAt);
  const built = await mapLimit(candidates, 3, async (store) => {
    if (mode.blocked || Date.now() > storeStockDeadline) return null;
    const items = [];
    let byStore = null;
    if (mode.batch) {
      try {
        byStore = await sevenRealStocksByStore(store.id, metas, diag);
      } catch (err) {
        mode.batch = false;
        const msg = String((err && err.message) || '');
        if (/Access Token|Agent Information/i.test(msg)) {
          mode.blocked = true;
          mode.lastError = msg.slice(0, 120);
          return null;
        }
      }
    }
    if (byStore) {
      /* 응답이 왔으면 목록에 없는 상품은 0으로 본다 — 점포를 「없음」으로 남기기 위해서다. */
      for (const meta of metas) {
        const qty = byStore.has(meta.smCd) ? byStore.get(meta.smCd) : 0;
        if (qty === null) continue;
        items.push({ name: nameByCode[meta.smCd] || meta.smCd, qty, code: meta.smCd });
      }
    } else {
      for (const meta of metas) {
        let qty = null;
        try {
          qty = await sevenRealStock(store.id, meta, diag);
        } catch (err) {
          /* 점포 하나·상품 하나 실패는 건너뛴다 */
        }
        if (qty === null) continue;
        items.push({ name: nameByCode[meta.smCd] || meta.smCd, qty, code: meta.smCd });
      }
    }
    if (!items.length) return null;
    return {
      id: store.id,
      brand: 'seven',
      name: store.name,
      address: store.address,
      lat: store.lat,
      lng: store.lng,
      items
    };
  });
  const out = built.filter(Boolean);
  let note = '';
  if (!out.length) {
    note = '점포 ' + candidates.length + '곳은 찾았지만 재고 응답을 받지 못했습니다';
    if (mode.lastError) note += ' (' + mode.lastError + ')';
  } else {
    note = '점포 ' + out.length + '곳 재고 확인(응답에 없는 상품은 0)';
  }
  return { stores: out, products: metas, queries: report, strategies, note };
}

/* ------------------------------------------------------------- GS25 */
/* 우리동네GS 앱이 재고를 볼 때 쓰는 두 경로.

   ① 상품 찾기(인증 없음)  POST https://b2c-apigw.woodongs.com/search/v3/totalSearch
                            본문 {"query":"포켓몬카드"}
        → SearchQueryResult.Collection[] 중 `offlineItem` 에 편의점 판매 상품이 옵니다
          (field.itemCode=바코드, itemName="포켓몬카드)닌자스피너", sellPrice).
   ② 매장별 수량(로그인 필요) GET https://b2c-bff.woodongs.com/api/bff/v2/store/stock
        serviceCode=01, realTimeStockYn=Y, itemCode=바코드,
        myPosition/centerPosition X·Y 좌표, radiusCondition(앱 기본 1000m), pickupStoreYn=N …
        헤더 Authorization: Bearer <GS access 토큰> + appinfo_* + request_id
        → { stores:[ { storeCode, storeName, storeAddress, storeX/YCoordination,
                       realStockQuantity, searchItemName, searchItemSellPrice, … } ] }
        토큰이 없거나 만료면 401 { "인증키가 제공되지 않음" }.
   ③ 토큰 갱신           POST https://b2c-bff.woodongs.com/api/bff/v4/auth/tokenReissue
        헤더 `Refresh: <refresh 토큰>` + 같은 appinfo_*, 본문 없음
        → { resultCode:"0000", data:{ access, refresh } } (두 토큰이 함께 교체된다)

   토큰은 정상 네이버 로그인으로 받은 GS 토큰입니다(네이버 토큰을 그대로 쓰는 것이 아님).
   발급 절차는 relay/GS25-로그인-안내.md 에 적어 두었습니다. */

const GS25_APP = {
  version: process.env.GS25_APP_VERSION || '5.3.61',
  build: process.env.GS25_APP_BUILD || '2132',
  model: process.env.GS25_APP_MODEL || 'sdk_gphone64_arm64',
  os: process.env.GS25_APP_OS || '14'
};

const gs25Session = {
  loaded: false,
  access: '',
  refresh: '',
  deviceId: '',
  accessExp: 0,
  refreshExp: 0,
  source: '',           // 'file' | 'env' | ''
  revoked: false,
  lastError: '',
  refreshing: null,
  refreshedAt: 0
};

/** JWT의 exp(ms). 형식이 아니면 0 — 서명 검증은 하지 않는다(GS 응답이 최종 판정). */
function jwtExpMs(token) {
  try {
    const part = String(token || '').split('.')[1];
    if (!part) return 0;
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const exp = Number(JSON.parse(json).exp);
    return Number.isFinite(exp) && exp > 0 ? exp * 1000 : 0;
  } catch (err) {
    return 0;
  }
}

function gs25ApplySession(access, refresh, deviceId, source) {
  gs25Session.access = String(access || '').replace(/^Bearer\s+/i, '').trim();
  gs25Session.refresh = String(refresh || '').replace(/^Bearer\s+/i, '').trim();
  gs25Session.deviceId = String(deviceId || '').trim() || gs25Session.deviceId || crypto.randomUUID();
  gs25Session.accessExp = jwtExpMs(gs25Session.access);
  gs25Session.refreshExp = jwtExpMs(gs25Session.refresh);
  gs25Session.source = source;
  gs25Session.revoked = false;
}

/** 세션 파일 길잡이 — 환경 변수가 없으면 server.js 옆의 gs25-session.json 을 찾는다. */
function gs25SessionPath() {
  const env = String(process.env.GS25_SESSION_FILE || '').trim();
  if (env) return env;
  try {
    const guess = path.join(__dirname, 'gs25-session.json');
    if (fs.existsSync(guess)) return guess;
  } catch (err) {
    /* 무시 */
  }
  return '';
}

function gs25Load() {
  if (gs25Session.loaded) return gs25Session;
  gs25Session.loaded = true;
  const file = gs25SessionPath();
  if (file) {
    try {
      const raw = fs.readFileSync(file, 'utf8');
      const data = JSON.parse(raw);
      if (data && (data.accessToken || data.access) && (data.refreshToken || data.refresh)) {
        gs25ApplySession(
          data.accessToken || data.access,
          data.refreshToken || data.refresh,
          data.deviceId,
          'file'
        );
        return gs25Session;
      }
    } catch (err) {
      /* 파일이 없거나 깨졌으면 환경 변수로 넘어간다 */
    }
  }
  if (process.env.GS25_ACCESS_TOKEN) {
    gs25ApplySession(
      process.env.GS25_ACCESS_TOKEN,
      process.env.GS25_REFRESH_TOKEN || '',
      process.env.GS25_DEVICE_ID || '',
      'env'
    );
  }
  return gs25Session;
}

/** 회전된 토큰을 세션 파일에 다시 쓴다(같은 폴더 임시 파일 → rename, 0600). */
function gs25SaveSession() {
  const file = gs25SessionPath();
  if (!file || gs25Session.source !== 'file') return;
  const body = JSON.stringify({
    accessToken: gs25Session.access,
    refreshToken: gs25Session.refresh,
    deviceId: gs25Session.deviceId
  });
  const tmp = file + '.' + process.pid + '.tmp';
  try {
    fs.writeFileSync(tmp, body, { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch (err) {
    try {
      fs.unlinkSync(tmp);
    } catch (e2) {
      /* 무시 */
    }
    console.error('[gs25] 세션 파일 저장 실패:', (err && err.message) || err);
  }
}

function gs25Headers(extra) {
  const s = gs25Session;
  return Object.assign(
    {
      accept: 'application/json',
      'content-type': 'application/json',
      'user-agent': `woodongs-app/${GS25_APP.version} (Android; ${GS25_APP.os}; ${GS25_APP.model})`,
      'accept-language': 'ko-KR,ko;q=0.9',
      request_id: crypto.randomUUID(),
      appinfo_device_id: s.deviceId || crypto.randomUUID(),
      appinfo_model_name: GS25_APP.model,
      appinfo_os_version: GS25_APP.os,
      appinfo_app_version: GS25_APP.version,
      appinfo_app_build_number: GS25_APP.build,
      appinfo_os_type: 'android'
    },
    extra || {}
  );
}

/** access가 만료(1분 여유)됐거나 force면 refresh로 한 번 갱신한다. 동시 갱신은 하나로 합친다. */
async function gs25Ready(force, diag) {
  gs25Load();
  if (!gs25Session.access) {
    throw new Error('GS25 로그인 세션(GS25_ACCESS_TOKEN) 필요');
  }
  const fresh = gs25Session.accessExp && gs25Session.accessExp - Date.now() > 60000;
  if (!force && fresh) return gs25Session;
  if (gs25Session.revoked) throw new Error('GS25 토큰이 거절됐습니다 — 다시 로그인해 주세요');
  if (!gs25Session.refresh) {
    if (fresh) return gs25Session;
    throw new Error('GS25 access 토큰이 만료됐고 refresh 토큰이 없습니다 — 다시 로그인해 주세요');
  }
  if (gs25Session.refreshing) return gs25Session.refreshing;

  gs25Session.refreshing = (async () => {
    let body;
    try {
      body = await request(
        BASE.gs25Bff + '/api/bff/v4/auth/tokenReissue',
        { method: 'POST', headers: gs25Headers({ Refresh: gs25Session.refresh }) },
        'GS25 토큰 갱신',
        null,
        diag
      );
    } catch (err) {
      if (err && (err.upstreamStatus === 401 || err.upstreamStatus === 403)) {
        gs25Session.revoked = true;
        gs25Session.lastError = 'refresh 토큰이 거절됐습니다';
        throw new Error('GS25 로그인 세션이 만료됐습니다 — 다시 로그인해 세션을 발급해 주세요');
      }
      throw err;
    }
    const data = (body && body.data) || {};
    if (!body || body.resultCode !== '0000' || !data.access || !data.refresh) {
      gs25Session.revoked = true;
      gs25Session.lastError = 'resultCode=' + ((body && body.resultCode) || '?');
      throw new Error('GS25 토큰 갱신 응답이 올바르지 않습니다');
    }
    gs25ApplySession(data.access, data.refresh, gs25Session.deviceId, gs25Session.source);
    gs25Session.refreshedAt = Date.now();
    gs25SaveSession();
    return gs25Session;
  })()
    .catch((err) => {
      gs25Session.lastError = ((err && err.message) || String(err)).slice(0, 160);
      throw err;
    })
    .finally(() => {
      gs25Session.refreshing = null;
    });
  return gs25Session.refreshing;
}

/** ① 상품 검색 — 인증 없이 열려 있다. 편의점 판매 카드 상품만 추린다. */
async function gs25Search(keyword, diag) {
  const body = await request(
    BASE.gs25Apigw + '/search/v3/totalSearch',
    {
      method: 'POST',
      headers: {
        accept: 'application/json, text/plain, */*',
        'content-type': 'application/json',
        'accept-language': 'ko-KR,ko;q=0.9',
        origin: 'https://woodongs.com',
        referer: 'https://woodongs.com/',
        'user-agent':
          'Mozilla/5.0 (Linux; Android 15; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36'
      },
      body: JSON.stringify({ query: keyword })
    },
    'GS25 상품 검색',
    null,
    diag
  );

  const collections = (body && body.SearchQueryResult && body.SearchQueryResult.Collection) || [];
  const rows = [];
  for (const col of collections) {
    const docs = (col && col.Documentset && col.Documentset.Document) || [];
    for (const doc of docs) {
      const f = doc && doc.field;
      if (!f || !f.itemCode) continue;
      const name = String(f.itemName || f.itemNameSp || f.indItemNm || '').trim();
      if (!name) continue;
      rows.push({
        code: String(f.itemCode),
        name,
        price: num(f.sellPrice, null),
        collection: String(col.CollectionId || ''),
        stockCheck: String(f.stockCheckYn || '').toUpperCase() === 'Y'
      });
    }
  }

  /* 편의점에서 파는 포켓몬 카드만 — 교통카드(이즐·캐시비)·문구 콜라보·카드 용품은 뺀다. */
  const cards = rows.filter(
    (r) =>
      !/이즐|교통카드|캐시비|빼빼로|과자|음료|우유|아이스크림|젤리|초콜릿/.test(r.name) &&
      !isCardAccessory(r.name) &&
      (/포켓몬\s*카드|포켓몬.*카드/i.test(r.name) || looksLikeCard(r.name))
  );

  /* 30주년 상품 → 포켓몬카드) 라인 → 나머지 순으로 앞세운다(앞의 것부터 재고를 묻는다). */
  const rank = (r) => (/(30\s*주년|celebration)/i.test(r.name) ? 0 : /^포켓몬\s*카드/.test(r.name) ? 1 : 2);
  return uniqBy(
    cards.sort((a, b) => rank(a) - rank(b)),
    (r) => r.code
  );
}

/** CloudFront 가 "Request blocked" 로 끊은 응답 — 토큰 문제가 아니라 일시 차단이다. */
function gs25Blocked(err) {
  const m = String((err && err.message) || '');
  return /Request could not be satisfied|Request blocked|cloudfront/i.test(m);
}

/** ② 매장별 수량 — 401/403이면 토큰을 한 번 갱신해 다시 시도한다. */
async function gs25StockOnce(url, diag, tms) {
  const session = await gs25Ready(false, diag);
  const t = Math.max(2000, Math.min(TIMEOUT_MS, Number(tms) || TIMEOUT_MS));
  const call = (token, label) =>
    request(
      url,
      { method: 'GET', headers: gs25Headers({ authorization: 'Bearer ' + token }), tms: t },
      label,
      null,
      diag
    );

  let first;
  try {
    first = await call(session.access, 'GS25 재고');
  } catch (err) {
    if (gs25Blocked(err)) {
      /* 아주 짧게 쉬었다 한 번만 더 — 반복하면 차단이 길어진다. */
      await new Promise((r) => setTimeout(r, 800));
      try {
        return await call(session.access, 'GS25 재고(차단 후 재시도)');
      } catch (err2) {
        if (gs25Blocked(err2)) {
          throw new Error('GS25 재고 요청이 잠시 차단됐습니다(CloudFront) — 조금 뒤 다시 시도해 주세요');
        }
        throw err2;
      }
    }
    const status = err && err.upstreamStatus;
    if (status !== 401 && status !== 403) throw err;
    const next = await gs25Ready(true, diag);
    try {
      return await call(next.access, 'GS25 재고(재시도)');
    } catch (err2) {
      if (gs25Blocked(err2)) {
        throw new Error('GS25 재고 요청이 잠시 차단됐습니다(CloudFront) — 조금 뒤 다시 시도해 주세요');
      }
      if (err2 && (err2.upstreamStatus === 401 || err2.upstreamStatus === 403)) {
        gs25Session.revoked = true;
        gs25Session.lastError = 'GS25 재고 401/403 — 로그인 세션을 다시 발급해 주세요';
      }
      throw err2;
    }
  }
  return first;
}

async function gs25StockForItem(lat, lng, item, radius, diag, tms, queryRadiusM) {
  /* 엣지가 radiusCondition 2000 이상인 요청을 403으로 끊는다(500·1000·1500은 통과, 2000부터 차단 — 2026-11-19 실측).
     앱 기본값도 1000이라 그 값을 쓴다. 지도 반경(radius)은 결과를 거르는 데만 쓴다.
     v2.2 — 격자 조회는 queryRadiusM 으로 1500까지 넓혀 빈틈을 줄인다(주지 않으면 예전과 같다). */
  const baseR = Number.isFinite(Number(queryRadiusM)) && Number(queryRadiusM) > 0 ? Number(queryRadiusM) : GS25_RADIUS;
  const r = Math.max(300, Math.min(1500, baseR || 1000));
  const params = new URLSearchParams({
    serviceCode: '01',
    realTimeStockYn: 'Y',
    itemCode: item.code,
    myPositionYCoordination: String(lat),
    centerPositionYCoordination: String(lat),
    myPositionXCoordination: String(lng),
    centerPositionXCoordination: String(lng),
    radiusCondition: String(r),
    pickupStoreYn: 'N',
    isSuperDlvyStoreSelected: 'N',
    isGs25DlvyStoreSelected: 'N'
  });
  const body = await gs25StockOnce(BASE.gs25Bff + '/api/bff/v2/store/stock?' + params.toString(), diag, tms);
  const rows = (body && body.stores) || [];
  const out = [];
  for (const raw of rows) {
    if (!raw) continue;
    const sLat = num(pick(raw, ['storeYCoordination', 'latitude', 'y']), NaN);
    const sLng = num(pick(raw, ['storeXCoordination', 'longitude', 'x']), NaN);
    const code = String(pick(raw, ['storeCode', 'shopCode']) || '');
    if (!code || !Number.isFinite(sLat) || !Number.isFinite(sLng)) continue;
    const qtyRaw = pick(raw, ['realStockQuantity', 'realStockQty']);
    const qty = qtyRaw === undefined || qtyRaw === null || qtyRaw === '' ? null : Number(qtyRaw);
    /* 수량이 비어 있으면 「미확인」 — 0으로 속이지 않고 점포도 넣지 않는다 */
    if (qty === null || !Number.isFinite(qty)) continue;
    out.push({
      id: code,
      name: String(pick(raw, ['storeName', 'shopName']) || ''),
      address: String(pick(raw, ['storeAddress', 'address']) || ''),
      lat: sLat,
      lng: sLng,
      tel: String(pick(raw, ['storeTelephoneNumber', 'tel']) || ''),
      item: { name: item.name, qty, code: item.code }
    });
  }
  return out;
}

async function collectGs25(lat, lng, keyword, radius, diag, deadlineAt) {
  gs25Load();
  if (!gs25Session.access) {
    /* 세션이 아직 없으면 오류가 아니라 「아직 연동 전」으로 조용히 알린다(사이트 UI 유지). */
    return {
      stores: [],
      products: [],
      note: 'GS25 로그인 세션(GS25_ACCESS_TOKEN) 필요',
      sessionNeeded: true
    };
  }

  /* v2.6 — GS25_MAX_ITEMS(3종) 제한을 없애고 레지스트리의 카드 전종(41종)을 격자로 묻습니다.
     요청 수는 41종 × 9지점 = 369회이므로, (좌표·상품) 8분 캐시 + 마감 안에서 동시성을
     자동으로 올려(기본 6 → 최대 12) 23초 안에 최대한 채웁니다. 다 못 물은 상품은
     「없음」으로 단정하지 않고 그 점포를 partial 로 표시합니다. */
  const skus = skuListFor('gs25');
  if (!skus.length) return { stores: [], products: [], note: 'SKU 레지스트리가 비어 있습니다(relay/pokemon-skus.json)' };
  const products = skus.map((s) => ({ code: s.code, name: skuNameFor(s, 'gs25') }));

  const points = sweepPoints(lat, lng, radius);
  const stopAt = stopAtFor(deadlineAt, CHAIN_SOFT_DEADLINE_MS);
  const jobs = [];
  for (let pi = 0; pi < points.length; pi++) {
    for (const sku of skus) jobs.push({ pi, point: points[pi], sku });
  }

  const qtyByStore = new Map();      /* 점포코드 → Map(상품코드 → 수량) */
  const seenPoints = new Map();      /* 점포코드 → Set(지점 번호) */
  const okByPoint = new Map();       /* 지점 번호 → 성공한 상품 수 */
  const failedPairs = [];            /* {pi, code} — 시간·오류로 못 물은 (지점,상품) */
  const latencies = [];
  let skipped = 0;
  let fatal = null;
  let cursor = 0;
  let conc = GS25_SKU_CONCURRENCY;
  let usedConc = conc;

  while (cursor < jobs.length) {
    if (Date.now() >= stopAt) {
      skipped += jobs.length - cursor;
      break;
    }
    const batch = jobs.slice(cursor, cursor + conc);
    usedConc = Math.max(usedConc, batch.length);
    const wave = await Promise.all(
      batch.map(async (job) => {
        const key = skuCacheKey('gs25', job.point, job.sku.code);
        const cached = skuCacheGet(key, GS25_SKU_CACHE_MS);
        if (cached) return { job, rows: cached, ms: 0 };
        const t0 = Date.now();
        try {
          const list = await gs25StockForItem(
            job.point.lat,
            job.point.lng,
            { code: job.sku.code, name: skuNameFor(job.sku, 'gs25') },
            radius,
            diag,
            sliceTms(stopAt, 4000),
            GS25_GRID_QUERY_RADIUS
          );
          const rows = [];
          for (const r of list) {
            rememberStoreMeta('gs25', r);
            rows.push([r.id, r.item.qty]);
          }
          skuCacheSet(key, rows, GS25_SKU_CACHE_MAX);
          return { job, rows, ms: Date.now() - t0 };
        } catch (err) {
          return {
            job,
            ms: Date.now() - t0,
            error: (err && err.message) || String(err),
            status: err && err.upstreamStatus
          };
        }
      })
    );

    for (const row of wave) {
      if (row.ms > 0) latencies.push(row.ms);
      if (row.error) {
        failedPairs.push({ pi: row.job.pi, code: row.job.sku.code });
        if (row.status === 401 || row.status === 403) fatal = new Error(row.error);
        continue;
      }
      okByPoint.set(row.job.pi, (okByPoint.get(row.job.pi) || 0) + 1);
      for (const pair of row.rows) {
        const id = pair[0];
        if (!qtyByStore.has(id)) qtyByStore.set(id, new Map());
        qtyByStore.get(id).set(row.job.sku.code, pair[1]);
        if (!seenPoints.has(id)) seenPoints.set(id, new Set());
        seenPoints.get(id).add(row.job.pi);
      }
    }
    cursor += batch.length;
    if (fatal) break;
    conc = adaptConcurrency(
      jobs.length - cursor,
      stopAt - Date.now(),
      medianOf(latencies),
      GS25_SKU_CONCURRENCY,
      GS25_SKU_MAX_CONCURRENCY
    );
  }

  if (fatal && !qtyByStore.size) {
    return {
      stores: [],
      products,
      note: 'GS25 재고를 받지 못했습니다 — ' + String(fatal.message || '').slice(0, 120)
    };
  }

  const maxM = Math.max(300, Number(radius) || DEFAULT_RADIUS);
  const out = [];
  for (const [id, codes] of qtyByStore) {
    const meta = storeMeta('gs25', id);
    if (!meta) continue;
    const dist = distanceM(lat, lng, meta.lat, meta.lng);
    if (dist > maxM) continue;
    const pts = seenPoints.get(id) || new Set();
    let complete = false;
    for (const pi of pts) {
      if ((okByPoint.get(pi) || 0) >= skus.length) {
        complete = true;
        break;
      }
    }
    const items = [];
    let missing = 0;
    for (const sku of skus) {
      if (codes.has(sku.code)) items.push(stockItem(sku, 'gs25', codes.get(sku.code)));
      else if (!complete) {
        items.push(stockItem(sku, 'gs25', null));
        missing += 1;
      }
    }
    const meaningful = items.filter((i) => i.state !== 'out');
    const t = tallyItems(meaningful);
    out.push({
      id: meta.id,
      name: meta.name,
      address: meta.address,
      lat: meta.lat,
      lng: meta.lng,
      tel: meta.tel,
      brand: 'gs25',
      items: meaningful,
      checked: true,
      partial: !complete,
      uncheckedSkus: missing,
      skuCount: skus.length,
      packs: t.packs,
      boxes: t.boxes,
      undisclosed: t.undisclosed
    });
  }

  const pointsComplete = points.filter((p, i) => (okByPoint.get(i) || 0) >= skus.length).length;
  const note = out.length
    ? '점포 ' + out.length + '곳 · 카드 ' + skus.length + '종 ' + points.length + '지점 조회(' +
      pointsComplete + '/' + points.length + '지점 완료' +
      (failedPairs.length ? ' · ' + failedPairs.length + '회 미조회' : '') +
      (skipped ? ' · 시간 마감으로 ' + skipped + '회 생략' : '') + ')'
    : 'GS25 점포 재고 응답이 비었습니다(상품 ' + skus.length + '종 · ' + points.length +
      '지점 조회). 반경 안에 재고가 잡힌 점포가 없을 수 있습니다.';
  return {
    stores: out,
    products,
    note,
    queries: points.length,
    coverage: {
      skus: skus.length,
      points: points.length,
      pointsComplete,
      checked: okByPoint.size ? Array.from(okByPoint.values()).reduce((a, b) => a + b, 0) : 0,
      planned: jobs.length,
      unchecked: failedPairs.length,
      skipped,
      concurrency: usedConc,
      cache: SKU_CACHE.size
    }
  };
}

/* ── v2.2 GS25 상품 지정 3km 격자 ──
   카드 상품 검색(looksLikeCard)을 거치지 않고, 요청이 준 바코드를 그대로 물어봅니다.
   좌표는 collectGs25 와 같은 ringPlan·ringPoints(3km = 내링 1.1km · 외링 2.2km 17지점)를 씁니다. */
function parseGridItems(raw) {
  const known = new Map(FIGURE_ITEMS.map((it) => [it.code, it.name]));
  const codes = String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[0-9]{6,14}$/.test(s));
  const list = codes.length ? codes : FIGURE_ITEMS.map((it) => it.code);
  return uniqBy(list, (c) => c)
    .slice(0, GS25_GRID_MAX_ITEMS)
    .map((code) => ({ code, name: known.get(code) || '상품 ' + code }));
}

async function collectGs25Grid(lat, lng, items, radius, diag, deadlineAt) {
  gs25Load();
  if (!gs25Session.access) {
    return {
      stores: [],
      items,
      summary: [],
      points: 0,
      queries: 0,
      note: 'GS25 로그인 세션(GS25_ACCESS_TOKEN) 필요',
      sessionNeeded: true
    };
  }

  const plan = ringPlan(radius || DEFAULT_RADIUS, GS25_GRID_QUERY_RADIUS);
  const centers = ringPoints(lat, lng, plan.rings);
  const jobs = [];
  for (const center of centers) for (const item of items) jobs.push({ center, item });
  const stopAt = stopAtFor(deadlineAt, CHAIN_SOFT_DEADLINE_MS);
  let skipped = 0;
  let lists;
  try {
    lists = await mapLimit(jobs, Math.max(1, Math.trunc(GS25_RING_CONCURRENCY)), async (job) => {
      if (Date.now() > stopAt) {
        skipped++;
        return [];
      }
      try {
        return await gs25StockForItem(
          job.center.lat,
          job.center.lng,
          job.item,
          radius,
          diag,
          sliceTms(stopAt, 4000),
          GS25_GRID_QUERY_RADIUS
        );
      } catch (err) {
        if (err && (err.upstreamStatus === 401 || err.upstreamStatus === 403)) throw err;
        if (gs25Session.revoked) throw err;   // 세션 만료 사유를 note 로 올리기 위해
        return [];
      }
    });
  } catch (err) {
    return {
      stores: [],
      items,
      summary: [],
      points: centers.length,
      queries: jobs.length,
      note: 'GS25 재고를 받지 못했습니다 — ' + ((err && err.message) || String(err)).slice(0, 120),
      failed: true
    };
  }

  const byStore = new Map();
  for (const list of lists) {
    for (const row of list) {
      const cur = byStore.get(row.id) || Object.assign({}, row, { items: [], brand: 'gs25' });
      const idx = cur.items.findIndex((i) => i.code === row.item.code);
      if (idx >= 0) cur.items[idx] = row.item;
      else cur.items.push(row.item);
      byStore.set(row.id, cur);
    }
  }

  /* 격자 지점끼리 겹쳐 잡힌 점포가 반경 밖일 수 있으므로 중심에서 radius 로 한 번 더 거른다 */
  const maxM = Math.max(300, Number(radius) || DEFAULT_RADIUS);
  const stores = Array.from(byStore.values())
    .filter((s) => distanceM(lat, lng, s.lat, s.lng) <= maxM)
    .sort((a, b) => distanceM(lat, lng, a.lat, a.lng) - distanceM(lat, lng, b.lat, b.lng));

  const summary = items.map((it) => {
    let storesWithStock = 0;
    let qty = 0;
    for (const s of stores) {
      const hit = (s.items || []).find((i) => i.code === it.code);
      if (!hit) continue;
      const n = Number(hit.qty);
      if (Number.isFinite(n) && n > 0) {
        storesWithStock += 1;
        qty += n;
      }
    }
    return { code: it.code, name: it.name, storesWithStock, qty };
  });

  const note = stores.length
    ? '점포 ' + stores.length + '곳 재고 확인(' + centers.length + '지점 격자 조회 · 상품 ' + items.length + '종' +
      (skipped ? ' · 시간 마감으로 ' + skipped + '회 생략' : '') + ')'
    : 'GS25 점포 재고 응답이 비었습니다(상품 ' + items.length + '종 · ' + centers.length + '지점 조회 · 반경 ' +
      Math.round(maxM) + 'm). 반경 안에 재고가 잡힌 점포가 없을 수 있습니다.';
  return { stores, items, summary, points: centers.length, queries: jobs.length, skipped, note };
}

/* --------------------------------------------------------- 결과 조립 */

function mergeStores(stores, lat, lng, nowIso) {
  const out = [];
  for (const s of stores) {
    const distance = distanceM(lat, lng, s.lat, s.lng);
    const twin = out.find(
      (o) => o.brand === s.brand && distanceM(o.lat, o.lng, s.lat, s.lng) < 60
    );
    if (twin) {
      for (const item of s.items || []) if (!twin.items.some((i) => i.code === item.code)) twin.items.push(item);
      twin.checked = twin.checked || !!s.checked;
      twin.partial = twin.partial || !!s.partial;
      twin.uncheckedSkus = Math.max(twin.uncheckedSkus || 0, Number(s.uncheckedSkus) || 0);
      continue;
    }
    /* v2.6 — 상태(state)를 기준으로 담는다.
       · 비공개(9999)·미확인(qty null)을 지우지 않는다(예전 Number.isFinite 필터가 비공개를 지웠다)
       · 수량 0으로 확인된 점포도 checked 표시가 있으면 남긴다('없음'과 '미조회'를 구분) */
    const items = (s.items || [])
      .map((i) => {
        if (!i) return null;
        const state = i.state || qtyState(i.qty);
        return Object.assign({}, i, { state });
      })
      .filter((i) => i && i.state !== 'out');
    if (!items.length && s.checked !== true) continue;
    const t = tallyItems(items);
    out.push({
      id: `${s.brand}-${s.id}`,
      brand: s.brand,
      name: s.name,
      address: s.address || '',
      lat: s.lat,
      lng: s.lng,
      distanceM: distance,
      status: t.packs > 0 || t.boxes > 0 || t.undisclosed > 0 ? 'in_stock' : 'out_of_stock',
      packs: t.packs,
      boxes: t.boxes,
      undisclosed: t.undisclosed,
      checked: s.checked === true,
      partial: !!s.partial,
      uncheckedSkus: Number(s.uncheckedSkus) || 0,
      skuCount: Number(s.skuCount) || 0,
      items: items.map((i) => {
        const row = {
          name: i.name,
          code: String(i.code || ''),
          unit: i.unit === 'box' ? 'box' : 'pack',
          state: i.state,
          qty: i.qty === null || i.qty === undefined ? null : Number(i.qty)
        };
        if (i.qtyHidden) row.qtyHidden = true;
        if (i.label) row.label = i.label;
        return row;
      }),
      updatedAt: nowIso
    });
  }
  out.sort((a, b) => a.distanceM - b.distanceM);
  return out.slice(0, MAX_STORES);
}

/** 점포 주소에서 세븐일레븐 점포검색에 쓸 지역명을 뽑는다 ("경북 포항시 북구 …" → "포항시 북구") */
function areaFromStores(stores) {
  for (const s of stores || []) {
    if (!s) continue;
    const addr = String(s.address || '').trim();
    if (!addr) continue;
    const tokens = addr.split(/\s+/).filter(Boolean);
    if (tokens.length >= 3) return tokens[1] + ' ' + tokens[2];
    if (tokens.length >= 2) return tokens[1];
  }
  return '';
}

const cache = new Map();

/* 좌표 소수점 3자리(≈100m) · 반경 · 검색어 — 같은 자리·같은 조건이면 같은 결과 */
function cacheKey(lat, lng, keyword, radius) {
  return `${Number(lat).toFixed(3)},${Number(lng).toFixed(3)},${radius},${keyword}`;
}

/* v2.2 — 피규어 격자용 키. 같은 키가 카드 조회 캐시와 섞이지 않게 앞에 grid| 를 붙인다. */
function gridCacheKey(lat, lng, items, radius) {
  return `grid|${Number(lat).toFixed(3)},${Number(lng).toFixed(3)},${radius},${items.map((i) => i.code).join(',')}`;
}

function cacheRead(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at >= CACHE_MS) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheWrite(key, value) {
  cache.set(key, { at: Date.now(), value });
  /* 오래된 것부터 버린다(키 삽입 순서 = 저장 순서) */
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
}

function cachePrune() {
  const now = Date.now();
  for (const [key, hit] of cache) {
    if (now - hit.at >= CACHE_MS) cache.delete(key);
  }
}
setInterval(cachePrune, 60000).unref();

async function runChain(name, task, diag, hardMs) {
  try {
    const budget = Number(hardMs) > 0 ? Number(hardMs) : TIMEOUT_MS + 6000;
    const value = await withTimeout(task(), budget, name);
    return { ok: true, value: value || { stores: [], products: [], note: '' } };
  } catch (err) {
    const msg = (err && err.message) || String(err);
    return {
      ok: false,
      error: msg.slice(0, 200),
      upstreamStatus: err && err.upstreamStatus ? err.upstreamStatus : undefined,
      value: { stores: [], products: [], note: '' }
    };
  }
}

async function nearby(lat, lng, keyword, radius) {
  const key = cacheKey(lat, lng, keyword, radius);
  const hit = cacheRead(key);
  if (hit) return Object.assign({}, hit, { cached: true });

  const nowIso = new Date().toISOString();
  const diag = { emart24: [], cu: [], seven: [], gs25: [], geo: [] };

  /* v1.8 — 전체 마감(기본 27초)을 먼저 정해 두고 모든 체인에 전달한다.
     좌표→주소는 이마트24·세븐일레븐에만 필요하므로 **기다리지 않고 동시에 출발**시켜,
     역지오코딩이 느린 날에도 CU·GS25 시간을 깎지 않는다. */
  const deadlineAt = Date.now() + NEARBY_DEADLINE_MS;
  /* 체인 하나에 걸어 둘 상한 — 전체 마감을 넘기지 않게 남은 시간으로만 잡는다(최소 1.2초). */
  const remaining = () => Math.max(MIN_SLICE_MS, deadlineAt - Date.now() + 500);

  const geoP = reverseGeocode(lat, lng, diag.geo).catch(() => ({
    queries: [],
    address: '',
    city: '',
    district: '',
    dong: ''
  }));
  const cuP = runChain('cu', () => collectCu(lat, lng, keyword, diag.cu, radius, deadlineAt), diag.cu, remaining());
  const gsP = runChain('gs25', () => collectGs25(lat, lng, keyword, radius, diag.gs25, deadlineAt), diag.gs25, remaining());

  /* ① 좌표→주소(이마트24·세븐일레븐 점포 검색의 지역명)를 기다린다.
     ② CU·이마트24·GS25 는 서로의 결과를 쓰지 않으므로 동시에 돈다.
     ③ 세븐일레븐만 CU 상품 바코드를 쓰므로 마지막에 시작한다. */
  const geo = await geoP;
  const geoArea = (geo.queries && geo.queries[0]) || '';
  const baseAddresses = [geo.address || ''].filter(Boolean);
  const baseCtx = { radius, area: geoArea, addresses: baseAddresses, geoQueries: geo.queries || [], barcodes: [], deadlineAt };
  const emP = runChain('emart24', () => collectEmart24(lat, lng, keyword, diag.emart24, baseCtx), diag.emart24, remaining());

  const started = await Promise.all([cuP, emP, gsP]);
  const cu = started[0];
  let em = started[1];
  const gs = started[2];
  /* 좌표→주소가 실패해 지역명이 비었으면 이마트24 점포 검색이 빈다 — 그때만 CU 점포 주소로 보충해
     한 번 더 시도한다(지역명은 점포 주소에서만 만들 수 있다). */
  if (!baseCtx.geoQueries.length && !em.value.stores.length) {
    const retryCtx = Object.assign({}, baseCtx, {
      area: areaFromStores((cu.value && cu.value.hints) || []) || baseCtx.area,
      addresses: baseCtx.addresses
        .concat(((cu.value && cu.value.hints) || []).map((s) => (s && s.address) || ''))
        .filter(Boolean)
    });
    if (retryCtx.area) {
      const retried = await runChain(
        'emart24',
        () => collectEmart24(lat, lng, keyword, diag.emart24, retryCtx),
        diag.emart24,
        remaining()
      );
      if (retried.value.stores.length) em = retried;
    }
  }

  const addressRows = [].concat((cu.value && cu.value.hints) || [], (cu.value && cu.value.stores) || []);
  const ctx = {
    radius,
    area: areaFromStores(addressRows) || geoArea,
    addresses: [geo.address || '']
      .concat(addressRows.map((s) => (s && s.address) || ''))
      .filter(Boolean),
    geoQueries: geo.queries || [],
    barcodes: uniqBy(cu.value.products || [], (p) => p.code).map((p) => p.code),
    deadlineAt
  };

  /* 세븐일레븐은 CU 응답 뒤에 시작한다 — 남은 시간이 거의 없으면 시작하지 않고 사유를 남긴다
     (마감을 넘긴 응답보다 빨리 온 부분 결과가 낫다). */
  const se =
    deadlineAt - Date.now() > 2500
      ? await runChain('seven', () => collectSeven(lat, lng, ctx, diag.seven), diag.seven, remaining())
      : {
          ok: true,
          value: { stores: [], products: [], note: '시간 마감(27초)으로 세븐일레븐 조회를 건너뛰었습니다' }
        };

  const sources = {};
  const stores = [];
  for (const [name, res] of [['gs25', gs], ['emart24', em], ['cu', cu], ['seven', se]]) {
    const list = res.value.stores || [];
    const entry = { ok: res.ok, count: list.length };
    if (res.ok) {
      if (res.value.note) entry.note = res.value.note;
      const products = res.value.products || [];
      if (products.length) entry.products = products.length;
      /* v2.6 — 전종 조회가 시간 안에 다 끝났는지(지점·상품 기준)를 함께 남긴다 */
      if (res.value.coverage) entry.coverage = res.value.coverage;
    } else {
      entry.error = res.error;
      if (res.upstreamStatus) entry.upstream = res.upstreamStatus;
    }
    sources[name] = entry;
    stores.push(...list);
  }

  const merged = mergeStores(stores, lat, lng, nowIso).filter((s) => s.distanceM <= radius);
  /* sources.count 를 실제로 돌려주는 점포 수로 다시 센다(수집 단계 수와 화면 표시가 어긋나지 않게) */
  for (const name of Object.keys(sources)) {
    const mine = merged.filter((s) => s.brand === name);
    sources[name].count = mine.length;
    /* v2.6 — 일부 상품을 못 물은 점포 수(사이트가 「일부 미조회」로 표시한다) */
    const partial = mine.filter((s) => s.partial).length;
    if (partial) sources[name].partial = partial;
    const undisclosed = mine.filter((s) => s.undisclosed > 0).length;
    if (undisclosed) sources[name].undisclosed = undisclosed;
  }

  const value = {
    ok: true,
    relay: 'home-tablet',
    version: VERSION,
    lat,
    lng,
    keyword,
    radius,
    generatedAt: nowIso,
    elapsedMs: Date.now() - (deadlineAt - NEARBY_DEADLINE_MS),
    limits: { version: VERSION, maxStores: MAX_STORES, chainSoftDeadlineMs: CHAIN_SOFT_DEADLINE_MS, nearbyDeadlineMs: NEARBY_DEADLINE_MS },
    geo: {
      source: geo.source || '',
      city: geo.city || '',
      district: geo.district || '',
      dong: geo.dong || '',
      queries: geo.queries || []
    },
    sources,
    skus: Object.assign({ count: skuSummary().total }, skuSummary()),
    stores: merged
  };

  cacheWrite(key, value);
  return value;
}

/* 체인별로 "어디까지 됐는지"만 보여 주는 진단 — 태블릿에서 원인 확인용 */
async function diagnose(lat, lng, keyword, radius) {
  const diag = { emart24: [], cu: [], seven: [], gs25: [], geo: [] };
  /* 진단은 네 체인을 순서대로 돌리므로 전체 40초 예산을 미리 잡아 둔다(체인끼리 나눠 쓴다). */
  const deadlineAt = Date.now() + 40000;
  const steps = {};
  const safe = async (name, task) => {
    try {
      steps[name] = { ok: true, detail: await task() };
    } catch (err) {
      steps[name] = { ok: false, error: ((err && err.message) || String(err)).slice(0, 200) };
    }
  };

  const geo = await reverseGeocode(lat, lng, diag.geo).catch(() => ({ queries: [], address: '' }));
  steps.geo = {
    ok: !!(geo.queries && geo.queries.length),
    detail: { source: geo.source || '', city: geo.city, district: geo.district, dong: geo.dong, queries: geo.queries || [] }
  };

  const cuValue = await (async () => {
    try {
      return await collectCu(lat, lng, keyword, diag.cu, radius, deadlineAt);
    } catch (err) {
      steps.cu = { ok: false, error: ((err && err.message) || String(err)).slice(0, 200) };
      return { stores: [], products: [], hints: [] };
    }
  })();

  const addressRows = [].concat(cuValue.hints || [], cuValue.stores || []);
  const ctx = {
    radius,
    area: areaFromStores(addressRows) || (geo.queries && geo.queries[0]) || '',
    addresses: [geo.address || ''].concat(addressRows.map((s) => (s && s.address) || '')).filter(Boolean),
    geoQueries: geo.queries || [],
    barcodes: uniqBy(cuValue.products || [], (p) => p.code).map((p) => p.code),
    deadlineAt
  };
  if (!steps.cu) {
    steps.cu = {
      ok: true,
      detail: { cards: (cuValue.products || []).length, stores: (cuValue.stores || []).length, note: cuValue.note || '' }
    };
  }

  await safe('emart24', async () => {
    const value = await collectEmart24(lat, lng, keyword, diag.emart24, ctx);
    const first = (value.stores || [])[0];
    return {
      stores: (value.stores || []).length,
      hints: (value.hints || []).length,
      products: (value.products || []).length,
      note: value.note || '',
      sampleStore: first ? { name: first.name, items: (first.items || []).slice(0, 2) } : null
    };
  });

  await safe('seven', async () => {
    const value = await collectSeven(lat, lng, ctx, diag.seven);
    const first = (value.stores || [])[0];
    return {
      area: ctx.area || '(주소에서 자동)',
      queries: value.queries || [],
      strategies: value.strategies || [],
      stores: (value.stores || []).length,
      sampleStore: first
        ? { name: first.name, distanceM: distanceM(lat, lng, first.lat, first.lng), items: (first.items || []).slice(0, 2) }
        : null,
      note: value.note || ''
    };
  });

  await safe('gs25', async () => {
    gs25Load();
    const value = await collectGs25(lat, lng, keyword, radius, diag.gs25, deadlineAt);
    const first = (value.stores || [])[0];
    return {
      session: gs25Session.access ? gs25Session.source || 'set' : 'none',
      revoked: gs25Session.revoked || false,
      products: (value.products || []).map((p) => ({ code: p.code, name: p.name })),
      stores: (value.stores || []).length,
      sampleStore: first ? { name: first.name, items: (first.items || []).slice(0, 2) } : null,
      note: value.note || ''
    };
  });

  return { ok: true, version: VERSION, lat, lng, keyword, radius, steps, upstream: diag };
}

/* --------------------------------------------------------------- HTTP */

function cors(res, req) {
  /* v2.1 — 아무 사이트나 부를 수 있던 `*` 를 없앴습니다. 사이트·로컬 개발 서버만 허용합니다.
     (허용 목록 밖의 출처에는 헤더를 붙이지 않으므로 브라우저가 응답을 읽지 못합니다.) */
  const origin = (req && req.headers && req.headers.origin) || '';
  const allowed = isAllowedOrigin(origin);
  if (allowed) res.setHeader('access-control-allow-origin', origin);
  res.setHeader('vary', 'origin');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type, x-requested-with, x-admin-token, authorization');
  res.setHeader('access-control-max-age', '86400');
}

function isAllowedOrigin(origin) {
  const value = String(origin || '').trim();
  if (!value) return false;
  if (/^https:\/\/moa-kr\.github\.io$/.test(value)) return true;          /* 운영 사이트(구 주소) */
  if (/^https:\/\/pokemoa\.co\.kr$/.test(value)) return true;            /* 운영 사이트(커스텀 도메인) */
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(value)) return true; /* 로컬 확인 */
  return false;
}

function sendJson(res, code, body) {
  const text = JSON.stringify(body);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(text)
  });
  res.end(text);
}

const HELP_HTML = `<!doctype html><html lang="ko"><meta charset="utf-8">
<title>포켓몬카드모아 실재고 조회 서버</title>
<body style="font:15px/1.6 -apple-system,system-ui,'Malgun Gothic',sans-serif;max-width:640px;margin:48px auto;padding:0 20px;color:#16233c">
<h1 style="font-size:20px">포켓몬카드모아 실재고 조회 서버가 켜져 있습니다</h1>
<p>사이트(「동네에서 찾기」)가 이 주소로 주변 매장의 실제 재고를 조회합니다. 별도 설정 없이 자동 연결됩니다.</p>
<ul>
<li><code>GET /health</code> — 서버 상태</li>
<li><code>GET /api/nearby?lat=37.5665&amp;lng=126.9780&amp;keyword=포켓몬카드&amp;radius=3000</code> — 주변 점포 실재고 (lat·lng 필수)</li>
<li><code>GET /api/diag</code> — 체인별 조회 진단(어디서 막히는지)</li>
<li><code>GET /api/emart24</code> — 이마트24만 따로(점포 목록·점포별 수량)</li>
<li><code>GET /api/seven</code> — 세븐일레븐만 따로(지역명·점포·수량)</li>
<li><code>GET /api/gs25</code> — GS25만 따로(로그인 세션 상태·상품·매장별 수량)</li>
<li><code>GET /api/gs25-grid?lat=36.0733&amp;lng=129.3947&amp;radius=3000&amp;items=6970834313420,6970834313864</code> — GS25 상품 지정 3km 격자(팜사이즈 원더 피규어)</li>
<li><code>GET /api/lottemart/stores?area=서울</code> — 롯데마트·토이저러스 매장 목록(도와센터, 6시간 캐시)</li>
<li><code>GET /api/lottemart/stock?area=서울&amp;market=2302&amp;q=포켓몬</code> — 점포별 상품명·가격·재고 수량/품절(3분 캐시). <b>v2.5</b> 부터 상품이 20건을 넘으면 page 2·3… 을 끝까지 이어 읽어 합쳐 줍니다(상한 10장)</li>
<li><code>ANY /api/commerce-proxy?path=/external/…</code> — <b>v2.9</b> 네이버 커머스 API 중계(어드민 토큰 <code>X-Admin-Token</code> 필요 · 업스트림은 <code>api.commerce.naver.com</code> 하나로 고정)</li>
</ul>
<p style="color:#5b6b85">편의점·롯데마트 경로는 조회 전용입니다. 쓰기 요청은 자기 파일을 바꾸는 /admin/update 와 어드민 토큰이 필요한 /api/commerce-proxy(네이버 커머스 API 로의 전달만) 둘뿐입니다.</p>
</body></html>`;

/* ───────────────────────── 자가 업데이트(v2.0) ─────────────────────────
   어드민 버튼 → POST /admin/update(X-Admin-Token) → 토큰 확인 → 고정 주소에서 새 판
   내려받기 → 표식·문법 검사 → 백업·교체 → 응답 → 새 프로세스로 재시작.
   이 구역은 파일을 쓰지만 쓰는 대상이 자기 자신(server.js) 하나로 고정되어 있습니다. */
function secretEquals(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  if (!x.length || x.length !== y.length) return false;
  try { return crypto.timingSafeEqual(x, y); } catch (err) { return false; }
}

/* 토큰이 살아 있는지 확인한다. ① RELAY_ADMIN_TOKEN 과 같으면 통과(오프라인 대비),
   ② 아니면 복지모아 서버의 어드민 세션 확인 API 에 물어본다. */
async function verifyAdminToken(token) {
  if (UPDATER.sharedKey && secretEquals(token, UPDATER.sharedKey)) {
    return { ok: true, via: 'shared-key' };
  }
  let res;
  try {
    res = await fetch(UPDATER.verifyUrl, {
      headers: {
        authorization: 'Bearer ' + token,
        'x-sync-key': token,
        accept: 'application/json',
        'user-agent': 'pokemoa-relay/' + VERSION
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(UPDATER.verifyMs)
    });
  } catch (err) {
    return {
      ok: false,
      status: 503,
      error: '관리자 인증 서버(복지모아)에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
      reason: (err && err.message) || 'verify-fetch-failed'
    };
  }
  if (res.status === 200) {
    let data = null;
    try { data = await res.json(); } catch (err) { data = null; }
    if (data && data.ok) return { ok: true, via: 'bokjimoa' };
    return { ok: false, status: 403, error: '관리자 토큰을 확인하지 못했습니다.', reason: 'verify-body' };
  }
  if (res.status === 401 || res.status === 403) {
    return { ok: false, status: 403, error: '관리자 토큰이 올바르지 않거나 만료되었습니다. 어드민에서 다시 로그인해 주세요.', reason: 'verify-' + res.status };
  }
  return { ok: false, status: 502, error: '관리자 인증 확인 응답이 예상과 다릅니다(HTTP ' + res.status + ').', reason: 'verify-http-' + res.status };
}

/* 고정 주소에서 새 판을 받아 온다 — 받은 내용이 정말 우리 중계 서버인지 표식으로 본다. */
async function downloadLatestServerSource() {
  let res;
  try {
    res = await fetch(UPDATER.sourceUrl, {
      headers: { 'user-agent': 'pokemoa-relay-updater/' + VERSION, 'cache-control': 'no-cache' },
      cache: 'no-store',
      signal: AbortSignal.timeout(UPDATER.fetchMs)
    });
  } catch (err) {
    throw new Error('최신 판을 내려받지 못했습니다(네트워크·시간 초과). ' + ((err && err.message) || ''));
  }
  if (!res.ok) throw new Error('최신 판을 내려받지 못했습니다(HTTP ' + res.status + ').');
  const text = await res.text();
  if (!text || text.length < 4000) throw new Error('내려받은 파일이 너무 작습니다(' + (text ? text.length : 0) + ' bytes).');
  if (text.indexOf(UPDATER.marker) === -1) throw new Error('"' + UPDATER.marker + '" 표식이 없어 다른 파일로 보고 중단했습니다.');
  if (!/const VERSION = '[^']+'/.test(text)) throw new Error('VERSION 선언이 없어 중단했습니다.');
  return text;
}

function versionOfSource(text) {
  const m = /const VERSION = '([^']+)'/.exec(String(text || ''));
  return m ? m[1] : '?';
}

/* 응답을 끝까지 보낸 뒤, 새 프로세스를 먼저 띄우고 기존 연결을 정리하며 스스로 종료한다.
   새 프로세스가 먼저 떠서 포트가 아직 물려 있으면 listen 재시도가 받아 주고,
   기존 프로세스는 server.close() 뒤 5초 안에 반드시 빠진다.
   새 프로세스를 아예 못 띄웠다면 기존 프로세스를 그대로 두고 멈추지 않는다(무서버 상태 방지). */
function scheduleRestart() {
  setTimeout(() => {
    const dir = path.dirname(__filename);
    let child = null;
    try {
      const logFd = fs.openSync(path.join(dir, 'server.log'), 'a');
      child = cp.spawn(process.execPath, [__filename], {
        cwd: dir,
        detached: true,
        stdio: ['ignore', logFd, logFd],
        env: process.env
      });
      child.on('error', (err) => console.error('[update] 새 프로세스 오류:', (err && err.message) || err));
      child.unref();
      try { fs.closeSync(logFd); } catch (err) { /* 자식이 물고 있어도 된다 */ }
    } catch (err) {
      child = null;
      console.error('[update] 새 프로세스 시작 실패:', (err && err.message) || err);
    }
    if (!child || !child.pid) {
      console.error('[update] 새 프로세스를 띄우지 못했습니다 — 기존 프로세스(이 코드)로 계속 돌립니다. 태블릿에서 다시 시작해 주세요.');
      return;
    }
    console.log('[update] 새 프로세스 시작 pid=' + child.pid + ' — 기존 프로세스는 연결을 정리하고 종료합니다');
    const exitNow = () => { try { process.exit(0); } catch (err) { /* 무시 */ } };
    try { server.close(exitNow); } catch (err) { exitNow(); }
    /* 오래 붙어 있는 연결(최대 27초 조회)이 close 를 붙잡으면 여기서 끊고 넘어간다. */
    setTimeout(exitNow, UPDATER.restartDrainMs).unref();
  }, UPDATER.restartDelayMs);
}

async function handleAdminUpdate(req, res) {
  req.resume(); /* 본문은 쓰지 않는다(프록시가 남긴 본문을 흘려보낸다) */
  const now = Date.now();

  /* 인증 실패가 반복되면 잠시 잠근다(토큰 대입 시도를 늦추기 위한 최소한의 장치) */
  if (updateGuard.fails >= 8 && now - updateGuard.failWindowAt < 10 * 60e3) {
    sendJson(res, 429, { ok: false, error: '인증 실패가 반복되어 잠시 잠갔습니다. 10분 뒤에 다시 시도해 주세요.' });
    return;
  }
  if (!updateGuard.fails || now - updateGuard.failWindowAt >= 10 * 60e3) {
    updateGuard.fails = 0;
    updateGuard.failWindowAt = now;
  }

  const token = String(req.headers['x-admin-token'] || '').trim().slice(0, 4096);
  if (!token) {
    updateGuard.fails += 1;
    console.log('[update] 인증 실패: X-Admin-Token 헤더 없음');
    sendJson(res, 401, { ok: false, error: 'X-Admin-Token 헤더가 필요합니다.' });
    return;
  }
  const auth = await verifyAdminToken(token);
  if (!auth.ok) {
    updateGuard.fails += 1;
    console.log('[update] 인증 실패: ' + (auth.reason || 'unknown'));
    sendJson(res, auth.status || 403, { ok: false, error: auth.error });
    return;
  }

  if (updateGuard.running) {
    sendJson(res, 429, { ok: false, error: '업데이트가 이미 진행 중입니다. 잠시 뒤 상태를 확인해 주세요.' });
    return;
  }
  const sinceLast = updateGuard.lastAt ? now - updateGuard.lastAt : Infinity;
  if (sinceLast < UPDATER.minIntervalMs) {
    sendJson(res, 429, {
      ok: false,
      error: '방금 업데이트를 실행했습니다. ' + Math.ceil((UPDATER.minIntervalMs - sinceLast) / 1000) + '초 뒤에 다시 시도해 주세요.'
    });
    return;
  }

  updateGuard.running = true;
  const dir = path.dirname(__filename);
  const nextPath = path.join(dir, 'server.next.js');
  const bakPath = path.join(dir, 'server.js.bak');
  try {
    console.log('[update] 요청 인증 통과(' + (auth.via || 'token') + ') — ' + UPDATER.sourceUrl);
    const text = await downloadLatestServerSource();
    const nextVersion = versionOfSource(text);
    const current = fs.readFileSync(__filename, 'utf8');

    if (text === current) {
      updateGuard.lastAt = Date.now();
      sendJson(res, 200, {
        ok: true, previousVersion: VERSION, nextVersion, restarting: false, updated: false,
        note: '이미 같은 판입니다(내용이 같아 다시 시작하지 않았습니다).'
      });
      console.log('[update] 이미 같은 판(v' + VERSION + ') — 재시작하지 않음');
      return;
    }

    fs.writeFileSync(nextPath, text, { mode: 0o644 });
    const check = cp.spawnSync(process.execPath, ['--check', nextPath], { encoding: 'utf8', timeout: 20000 });
    if (check.status !== 0) {
      try { fs.rmSync(nextPath, { force: true }); } catch (err) { /* 무시 */ }
      const detail = String((check.stderr || (check.error && check.error.message) || '')).split('\n').filter(Boolean).slice(0, 3).join(' / ').slice(0, 300);
      console.error('[update] 문법 검사 실패 — 기존 server.js 유지:', detail);
      updateGuard.lastAt = Date.now();
      sendJson(res, 500, {
        ok: false,
        error: '내려받은 파일이 문법 검사를 통과하지 못해 기존 server.js 를 그대로 두었습니다.',
        detail, previousVersion: VERSION, nextVersion
      });
      return;
    }

    fs.copyFileSync(__filename, bakPath);   /* 직전 판 백업(server.js.bak) */
    fs.renameSync(nextPath, __filename);    /* 같은 폴더 안 이름 바꾸기 — 원자적 교체 */

    updateGuard.lastAt = Date.now();
    updateGuard.fails = 0;
    updateGuard.lastResult = { at: new Date().toISOString(), previousVersion: VERSION, nextVersion };
    console.log('[update] v' + VERSION + ' → v' + nextVersion + ' 교체 완료(백업 server.js.bak) — 재시작 예약');

    /* 응답을 완전히 보낸 뒤에 재시작한다(res.end 가 끝난 뒤 300ms). */
    sendJson(res, 200, {
      ok: true, previousVersion: VERSION, nextVersion, restarting: true, updated: true,
      backup: 'server.js.bak', at: updateGuard.lastResult.at
    });
    scheduleRestart();
  } catch (err) {
    console.error('[update] 실패:', (err && err.message) || err);
    try { fs.rmSync(nextPath, { force: true }); } catch (err2) { /* 무시 */ }
    if (!res.writableEnded) {
      sendJson(res, 500, { ok: false, error: (err && err.message) || '업데이트에 실패했습니다.', previousVersion: VERSION });
    }
  } finally {
    updateGuard.running = false;
  }
}

/* ───────────────── 롯데마트·토이저러스 도와센터 중계 (v2.3, 2026-11-26) ─────────────────
   포켓몬카드모아 지도가 롯데마트·토이저러스 점포별 실시간 재고를 받아 갈 수 있게,
   롯데마트 모바일 도와센터(company.lottemart.com/mobiledowa)의 공개 HTML 을 대신 읽어
   JSON 으로 돌려줍니다. 로그인·토큰은 쓰지 않습니다.
     GET /api/lottemart/stores?area=서울
     GET /api/lottemart/stock?area=서울&market=2302&q=포켓몬&page=1
   도와센터는 해외 IP 를 막아서(미국 리전 서버에서는 연결 자체가 안 됨) 집 태블릿처럼
   한국 IP 에서 도는 이 중계가 필요합니다. 매장 목록 6시간 · 재고 3분 캐시. */
const LOTTE_BASE = String(process.env.LOTTEMART_BASE_URL || 'https://company.lottemart.com/mobiledowa').replace(/\/+$/, '');
const LOTTE_TIMEOUT_MS = Number(process.env.LOTTEMART_TIMEOUT_MS || 9000);
const LOTTE_RETRY_BUDGET_MS = Math.max(0, Number(process.env.LOTTEMART_RETRY_BUDGET_MS || 4000));
const LOTTE_RETRY_DELAY_MS = Math.max(0, Number(process.env.LOTTEMART_RETRY_DELAY_MS || 500));
const LOTTE_STORE_TTL_MS = Math.max(500, Number(process.env.LOTTE_STORE_TTL_MS || 6 * 60 * 60 * 1000));
const LOTTE_STOCK_TTL_MS = Math.max(500, Number(process.env.LOTTE_STOCK_TTL_MS || 3 * 60 * 1000));
/* v2.5 — 한 점포에서 이어 읽을 상품 페이지 상한·전체 예산. 도와센터는 20건씩 끊어 주므로
   상품이 많은 대형 매장(120건이면 6장)까지 읽되, 업스트림·브라우저(12초)를 배려해 묶어 둔다. */
const LOTTE_MAX_PAGES = Math.min(20, Math.max(1, Math.floor(Number(process.env.LOTTE_MAX_PAGES) || 10)));
const LOTTE_PAGES_BUDGET_MS = Math.max(0, Number(process.env.LOTTE_PAGES_BUDGET_MS || 6000));
const LOTTE_STALE_MAX_AGE_MS = Math.max(LOTTE_STORE_TTL_MS, Number(process.env.LOTTE_STALE_MAX_AGE_MS || 7 * 24 * 60 * 60 * 1000));
const LOTTE_STALE_FILE = process.env.LOTTEMART_STALE_FILE === undefined
  ? path.join(__dirname, '.lotte-stores.json')
  : String(process.env.LOTTEMART_STALE_FILE || '');
const LOTTE_AREAS = ['서울', '경기', '인천', '강원', '충북', '충남', '대전', '경북', '경남', '대구', '부산', '울산', '전북', '전남', '광주', '제주'];
const lotteCache = new Map();
const lottePending = new Map();
const lotteLastGood = new Map();   /* 'stores:서울' → { stores, at } — 업스트림 실패 때 돌려줄 마지막 정상 목록 */
const lotteStats = { upstreamErrors: 0, retries: 0, staleServed: 0, marketUnknown: 0, stockPageFetches: 0, stockPageFails: 0, stockPartial: 0, parseRetries: 0, lastParse: '', lastParseAt: '', lastError: '', lastErrorAt: '' };

function lotteArea(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (text === '기타') return '제주';
  if (LOTTE_AREAS.indexOf(text) >= 0) return text;
  const short = text.replace(/(특별시|광역시|특별자치시|특별자치도|도|시)$/g, '').trim();
  return LOTTE_AREAS.indexOf(short) >= 0 ? short : '';
}

function lotteUpstreamArea(area) {
  return area === '제주' ? '기타' : area;
}

function lotteDecode(text) {
  return String(text || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function lotteNum(text) {
  const cleaned = String(text || '').replace(/[^\d.-]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function lotteStockState(text) {
  const raw = lotteDecode(text);
  if (!raw) return { stock: null, stockText: '', soldOut: false };
  if (/품절|없음/.test(raw)) return { stock: 0, stockText: '품절', soldOut: true };
  const n = lotteNum(raw);
  if (n === null) return { stock: null, stockText: raw, soldOut: false };
  return { stock: n, stockText: raw, soldOut: n <= 0 };
}

function lotteParseStores(html) {
  const out = [];
  const seen = {};
  const re = /<option\s+value="(\d{3,6})"\s*>([\s\S]*?)<\/option>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const name = lotteDecode(m[2]);
    if (!name || seen[m[1]]) continue;
    seen[m[1]] = 1;
    out.push({ code: m[1], name: name });
  }
  return out;
}

function lotteParseStock(html) {
  const src = String(html || '');
  const totalMatch = /검색결과\s*:\s*([\d,]+)\s*건/.exec(src);
  const total = totalMatch ? Number(totalMatch[1].replace(/,/g, '')) : null;
  const pagesMatch = /더보기\s*\(\s*(\d+)\s*\/\s*(\d+)\s*\)/.exec(src);
  const items = [];
  const liRe = /<li>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = liRe.exec(src))) {
    const chunk = m[1];
    const nameMatch = /class="prod-name">([\s\S]*?)<\/div>/.exec(chunk);
    if (!nameMatch) continue;
    const name = lotteDecode(nameMatch[1]);
    if (!name) continue;
    const countMatch = /class="prod-count">([\s\S]*?)<\/div>/.exec(chunk);
    const barcodeMatch = /<!--\s*(\d{8,14})\s*-->/.exec(countMatch ? countMatch[1] : chunk);
    const priceMatch = /가격[^<]*<\/th>\s*<td>([\s\S]*?)<\/td>/i.exec(chunk);
    const stockMatch = /재고[^<]*<\/th>\s*<td>([\s\S]*?)<\/td>/i.exec(chunk);
    const priceText = priceMatch ? lotteDecode(priceMatch[1]) : '';
    const st = lotteStockState(stockMatch ? stockMatch[1] : '');
    items.push({
      name: name,
      spec: countMatch ? lotteDecode(countMatch[1].replace(/<!--[\s\S]*?-->/g, ' ')) : '',
      barcode: barcodeMatch ? barcodeMatch[1] : '',
      price: lotteNum(priceText),
      priceText: priceText,
      stock: st.stock,
      stockText: st.stockText,
      soldOut: st.soldOut
    });
  }
  return { total: total, pages: pagesMatch ? Number(pagesMatch[2]) : (total ? 1 : 0), items: items };
}

/* ── 오류 코드·진단값 ────────────────────────────────────────────────
   브라우저에는 502 본문이 Cloudflare 오류 화면으로 바뀌어 보이므로(터널 특성, 2026-11-30 실측),
   원인은 /health 의 lotte.lastError 에도 남긴다. */
function lotteErrorCode(err) {
  const status = Number(err && err.upstreamStatus);
  if (status) return 'upstream_http_' + status;
  if (err && err.parseFailed) return 'parse_failed';
  if (err && err.timedOut) return 'upstream_timeout';
  return 'upstream_unreachable';
}

function lotteNoteError(err) {
  lotteStats.upstreamErrors += 1;
  lotteStats.lastError = lotteErrorCode(err) + (err && err.message ? ' · ' + String(err.message).slice(0, 120) : '');
  lotteStats.lastErrorAt = new Date().toISOString();
}

/* 파싱에 실패한 페이지의 '지문'만 남긴다 — 본문은 공개 /health 에 내보내지 않고,
   길이·상품 카드 수·표식 유무로 '빈 페이지인지 / 다른 페이지인지 / 상품 없는 페이지인지'를
   다음 점검에서 가릴 수 있게 한다(2026-12-07 16:40 parse_failed 재발 대비). */
function lotteNoteParse(html) {
  const src = String(html || '');
  lotteStats.lastParse = 'len=' + src.length +
    ' · li=' + ((src.match(/<li>/gi) || []).length) +
    ' · 결과표식=' + (/검색결과/.test(src) ? 'y' : 'n') +
    ' · 상품표식=' + (/prod-name/.test(src) ? 'y' : 'n') +
    ' · 점검=' + (/점검|오류|잠시/.test(src) ? 'y' : 'n') +
    ' · 무결과=' + (/(검색\s*결과가?\s*없|조회된\s*상품이?\s*없|상품이\s*없|결과가\s*없)/.test(src) ? 'y' : 'n');
  lotteStats.lastParseAt = new Date().toISOString();
}

/* 마지막 정상 매장 목록을 디스크에도 적어 둔다 — 태블릿이 재부팅되면 메모리가 비므로,
   그 직후 업스트림이 한 번 실패해도 사이트가 '롯데마트 없음'으로 비지 않게 한다. */
function lotteLoadSnapshot() {
  if (!LOTTE_STALE_FILE) return;
  try {
    const raw = JSON.parse(fs.readFileSync(LOTTE_STALE_FILE, 'utf8'));
    const now = Date.now();
    Object.keys(raw || {}).forEach((area) => {
      const row = raw[area];
      if (!row || !Array.isArray(row.stores) || !row.stores.length) return;
      const at = Date.parse(row.at || '');
      if (!Number.isFinite(at) || now - at > LOTTE_STALE_MAX_AGE_MS) return;
      if (LOTTE_AREAS.indexOf(area) < 0) return;
      lotteLastGood.set('stores:' + area, { stores: row.stores, at: new Date(at).toISOString() });
    });
    if (lotteLastGood.size) console.log(`[lottemart] 마지막 정상 매장 목록 ${lotteLastGood.size}개 시·도 복원`);
  } catch (err) {
    if (err && err.code !== 'ENOENT') console.log('[lottemart] 매장 목록 스냅샷을 읽지 못했습니다: ' + err.message);
  }
}

let lotteSaveTimer = null;
function lotteSaveSnapshot() {
  if (!LOTTE_STALE_FILE || lotteSaveTimer) return;
  lotteSaveTimer = setTimeout(() => {
    lotteSaveTimer = null;
    try {
      const out = {};
      for (const [key, row] of lotteLastGood) out[key.replace(/^stores:/, '')] = { at: row.at, stores: row.stores };
      fs.writeFileSync(LOTTE_STALE_FILE, JSON.stringify(out), 'utf8');
    } catch (err) { /* 쓰기 실패는 조용히 넘긴다 — 메모리 목록으로도 동작한다 */ }
  }, 2000);
  if (lotteSaveTimer.unref) lotteSaveTimer.unref();
}

lotteLoadSnapshot();

/* 업스트림 한 번 읽기 — 9초(기본) 안에 응답이 없으면 timedOut 을 달아 던진다. */
async function lotteFetchTextOnce(pathAndQuery, timeoutMs) {
  const limit = Number(timeoutMs) > 0 ? Number(timeoutMs) : LOTTE_TIMEOUT_MS;
  let res;
  try {
    res = await fetch(LOTTE_BASE + pathAndQuery, {
      headers: {
        'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'ko-KR,ko;q=0.9',
        referer: LOTTE_BASE + '/'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(limit)
    });
  } catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError' || /aborted|timeout/i.test(String(err && err.message)))) {
      const e = new Error('lottemart timeout ' + limit + 'ms');
      e.timedOut = true;
      throw e;
    }
    throw err;
  }
  const text = await res.text();
  if (!res.ok) {
    const err = new Error('lottemart HTTP ' + res.status);
    err.upstreamStatus = res.status;
    throw err;
  }
  return text;
}

/* 다시 읽을 가치가 있는 오류인가 — 네트워크 끊김·5xx·429 는 일시적이다.
   타임아웃은 이미 9초를 쓴 뒤라 다시 읽지 않는다(브라우저 12초 예산). */
function lotteTransient(err) {
  if (err && err.timedOut) return false;
  const status = Number(err && err.upstreamStatus);
  if (!status) return true;
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

async function lotteFetchText(pathAndQuery, timeoutMs) {
  const started = Date.now();
  try {
    return await lotteFetchTextOnce(pathAndQuery, timeoutMs);
  } catch (err) {
    if (!lotteTransient(err)) throw err;
    if (Date.now() - started > LOTTE_RETRY_BUDGET_MS) throw err;
    lotteStats.retries += 1;
    console.log(`[lottemart] 일시 오류(${lotteErrorCode(err)}) — ${LOTTE_RETRY_DELAY_MS}ms 뒤 한 번만 다시 읽습니다`);
    await new Promise((r) => setTimeout(r, LOTTE_RETRY_DELAY_MS));
    return lotteFetchTextOnce(pathAndQuery, timeoutMs);
  }
}

function lotteCached(key, ttl) {
  const hit = lotteCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > ttl) { lotteCache.delete(key); return null; }
  return hit.value;
}

function lotteRemember(key, value) {
  if (lotteCache.size > 240) {
    const first = lotteCache.keys().next();
    if (!first.done) lotteCache.delete(first.value);
  }
  lotteCache.set(key, { at: Date.now(), value: value });
  return value;
}

/* 롯데마트 조회는 한 번의 지도 조회에 매장 목록 1건 + 점포 재고 6건 안팎을 부른다.
   기존 편의점 조회 제한(분당 60건 · v2.8 상향)과 섞으면 사이트가 금방 링을 수 있으므로,
   이 경로만 따로 분당 제한을 둔다(캐시 응답은 세지 않는다). */
const LOTTE_RATE_PER_MIN = Math.max(10, Number(process.env.RELAY_LOTTE_RATE_LIMIT_PER_MIN || 90));
const lotteGuard = { perIp: new Map(), limitedCount: 0, lastLimitedAt: '' };
function countLotteRate(ip) {
  const now = Date.now();
  const list = (lotteGuard.perIp.get(ip) || []).filter((at) => now - at < RATE_WINDOW_MS);
  if (list.length >= LOTTE_RATE_PER_MIN) {
    lotteGuard.perIp.set(ip, list);
    lotteGuard.limitedCount += 1;
    lotteGuard.lastLimitedAt = new Date().toISOString();
    return false;
  }
  list.push(now);
  lotteGuard.perIp.set(ip, list);
  if (lotteGuard.perIp.size > 2000) {
    for (const [key, times] of lotteGuard.perIp) {
      if (!times.length || now - times[times.length - 1] > RATE_WINDOW_MS) lotteGuard.perIp.delete(key);
      if (lotteGuard.perIp.size <= 800) break;
    }
  }
  return true;
}

async function lotteStores(area) {
  const key = 'stores:' + area;
  const hit = lotteCached(key, LOTTE_STORE_TTL_MS);
  const good = lotteLastGood.get(key);
  if (hit) return { ok: true, area: area, stores: hit, fetchedAt: (good && good.at) || new Date().toISOString(), cached: true };
  if (lottePending.has(key)) return lottePending.get(key);
  const job = (async () => {
    const started = Date.now();
    try {
      let html = await lotteFetchText('/inc/asp/search_market_list.asp?p_area=' + encodeURIComponent(lotteUpstreamArea(area)) + '&p_type=1');
      let stores = lotteParseStores(html);
      /* 2026-12-08(v2.7 보완) — 업스트림이 200 으로 잠깐 점검·오류 페이지를 주는 일이 있습니다.
         상품 쪽과 같이 한 번만 다시 읽어 보고(4초 예산), 그래도 비어 있으면 종전처럼 알립니다. */
      if (!stores.length && Date.now() - started <= LOTTE_RETRY_BUDGET_MS) {
        lotteStats.parseRetries += 1;
        console.log(`[lottemart] ${area} 매장 목록이 비어 있음(parse_failed) — ${LOTTE_RETRY_DELAY_MS}ms 뒤 한 번만 다시 읽습니다`);
        await new Promise((r) => setTimeout(r, LOTTE_RETRY_DELAY_MS));
        try {
          html = await lotteFetchText('/inc/asp/search_market_list.asp?p_area=' + encodeURIComponent(lotteUpstreamArea(area)) + '&p_type=1');
          stores = lotteParseStores(html);
        } catch (again) { /* 아래 빈 목록 판정으로 넘긴다 */ }
      }
      if (!stores.length) {
        /* 업스트림이 200 으로 점검·오류 페이지를 주는 경우. 예전에는 이 빈 목록을 6시간 캐시해
           그 시·도의 롯데마트가 통째로 사라진 것처럼 보였습니다. */
        lotteNoteParse(html);
        const err = new Error('lottemart 매장 목록이 비어 있습니다(점검 페이지이거나 마크업 변경)');
        err.parseFailed = true;
        throw err;
      }
      const at = new Date().toISOString();
      lotteRemember(key, stores);
      lotteLastGood.set(key, { stores: stores, at: at });
      lotteSaveSnapshot();
      return { ok: true, area: area, stores: stores, fetchedAt: at, cached: false };
    } catch (err) {
      const stale = lotteLastGood.get(key);
      if (stale && stale.stores && stale.stores.length) {
        lotteNoteError(err);
        lotteStats.staleServed += 1;
        console.log(`[lottemart] ${area} 업스트림 실패(${lotteErrorCode(err)}) — 마지막 정상 목록 ${stale.stores.length}곳으로 응답`);
        return { ok: true, area: area, stores: stale.stores, fetchedAt: stale.at, cached: true, stale: true, staleReason: lotteErrorCode(err) };
      }
      throw err;   /* stale 목록도 없으면 라우트가 502 로 알린다(진단값도 거기서 남김) */
    }
  })().finally(() => { lottePending.delete(key); });
  lottePending.set(key, job);
  return job;
}

/* 상품 페이지 주소 — page 1 은 진입(검색) 페이지, 2 이상은 목록 조각 페이지입니다(v2.5). */
function lotteStockPath(market, q, page, area) {
  if (page > 1) {
    return '/inc/asp/search_product_list.asp?p_market=' + encodeURIComponent(market) +
      '&p_schWord=' + encodeURIComponent(q) + '&page=' + page;
  }
  return '/product/search_product.asp?p_market=' + encodeURIComponent(market) +
    '&p_schWord=' + encodeURIComponent(q) +
    (area ? '&p_area=' + encodeURIComponent(lotteUpstreamArea(area)) : '');
}

/* 여러 페이지를 합칠 때 같은 물건을 두 번 세지 않기 위한 열쇠 — 바코드가 있으면 바코드,
   없으면 이름+규격입니다(업스트림이 페이지 사이에 같은 상품을 다시 넣는 경우가 있음). */
function lotteItemKey(item) {
  if (!item) return '';
  if (item.barcode) return 'b:' + item.barcode;
  return 'n:' + String(item.name || '') + '|' + String(item.spec || '');
}

async function lotteStock(query) {
  const area = lotteArea(query.area);
  const market = /^\d{3,6}$/.test(String(query.market || '').trim()) ? String(query.market).trim() : '';
  const q = String(query.q || '').replace(/\s+/g, ' ').trim().slice(0, 30);
  /* page=2 이상을 명시하면 그 장만, 없거나 1 이면 점포의 전체 페이지를 합쳐 준다(v2.5). */
  const asked = Math.floor(Number(query.page) || 0);
  const page = Math.min(30, Math.max(1, asked || 1));
  const singlePage = asked > 1;
  if (!market) return { ok: false, status: 400, error: 'market_required' };
  if (q.replace(/\s/g, '').length < 2) return { ok: false, status: 400, error: 'query_too_short' };
  /* 닫힌·없는 매장 코드 — 업스트림은 500 을 주고 그것이 502 '중계 오류'로 보였습니다.
     방금 받아 둔(아직 신선한) 매장 목록에 없으면 업스트림까지 가지 않고 바로 알립니다. */
  const freshStores = area ? lotteCached('stores:' + area, LOTTE_STORE_TTL_MS) : null;
  if (freshStores && freshStores.length && !freshStores.some((s) => String(s.code) === market)) {
    lotteStats.marketUnknown += 1;
    return { ok: false, status: 404, error: 'market_unknown', area: area, market: market };
  }
  const key = 'stock:' + [area, market, q, singlePage ? 'p' + page : 'all'].join('|');
  const hit = lotteCached(key, LOTTE_STOCK_TTL_MS);
  if (hit) return Object.assign({}, hit, { cached: true });
  if (lottePending.has(key)) return lottePending.get(key);
  const job = (async () => {
    const started = Date.now();
    const startPage = singlePage ? page : 1;
    let html;
    try {
      html = await lotteFetchText(lotteStockPath(market, q, startPage, area));
    } catch (err) {
      lotteNoteError(err);
      const status = Number(err && err.upstreamStatus);
      /* 업스트림이 404·400 을 주면 그런 매장·페이지가 없는 것입니다(게이트웨이 장애와 구분).
         500 은 롯데마트 쪽 장애일 수도 있어 그대로 502 로 넘깁니다 — 여기서 '없는 매장'으로
         단정하면 장애 중에 모든 점포가 사라진 것처럼 보입니다. 없는 매장 코드는 위의
         신선한 매장 목록 대조에서 이미 걸러집니다. */
      if (status === 404 || status === 400) {
        lotteStats.marketUnknown += 1;
        return { ok: false, status: 404, error: 'market_unknown', area: area, market: market };
      }
      throw err;
    }
    let parsed = lotteParseStock(html);
    if (!parsed.items.length && parsed.total === null) {
      /* 2026-12-08(v2.7 보완) — 200 인데 상품도 총건수도 없는 페이지는 '일시적인 점검·빈 페이지'인
         경우가 많습니다(2026-12-07 16:40 parse_failed · 12-01 배포 직후 1건). 종전에는 곧바로 502 로
         버렸지만, 한 번(전체 4초 예산 안에서)만 다시 읽고 그래도 비어 있으면 종전처럼 알립니다.
         사이트 예산(12초)을 넘지 않도록 두 번째 읽기는 남은 시간 안에서만 합니다. */
      const spent = Date.now() - started;
      if (spent <= LOTTE_RETRY_BUDGET_MS) {
        lotteStats.parseRetries += 1;
        console.log(`[lottemart] ${market} "${q}" 상품 페이지 파싱 실패 — ${LOTTE_RETRY_DELAY_MS}ms 뒤 한 번만 다시 읽습니다`);
        await new Promise((r) => setTimeout(r, LOTTE_RETRY_DELAY_MS));
        try {
          html = await lotteFetchText(lotteStockPath(market, q, startPage, area), Math.min(LOTTE_TIMEOUT_MS, Math.max(2000, 9000 - spent)));
          parsed = lotteParseStock(html);
        } catch (again) { /* 아래 실패 판정으로 넘긴다 */ }
      }
    }
    if (!parsed.items.length && parsed.total === null) {
      lotteNoteParse(html);
      const err = new Error('lottemart 상품 페이지에서 아무것도 읽지 못했습니다(마크업 변경 의심)');
      err.parseFailed = true;
      lotteNoteError(err);
      return { ok: false, status: 502, error: 'parse_failed' };
    }

    /* page=2 이상을 직접 지정한 호출 — 예전처럼 그 장만 돌려준다 */
    if (singlePage) {
      const one = {
        ok: true,
        area: area,
        market: market,
        q: q,
        page: startPage,
        pages: parsed.pages,
        pagesFetched: 1,
        partial: false,
        total: parsed.total,
        items: parsed.items,
        fetchedAt: new Date().toISOString(),
        cached: false
      };
      lotteRemember(key, one);
      return one;
    }

    /* v2.5 — 첫 페이지가 알려 준 페이지 수만큼 page=2, 3, … 을 이어 읽어 합친다.
       상한(LOTTE_MAX_PAGES)·예산(LOTTE_PAGES_BUDGET_MS)을 넘기거나 뒷페이지가 실패하면
       이미 읽은 상품만 그대로 주고 partial:true 로 알린다(첫 장이 읽혔다면 통째로 버리지 않음). */
    const items = parsed.items.slice();
    const seen = new Set();
    items.forEach((it) => { const k = lotteItemKey(it); if (k) seen.add(k); });
    const pageSize = parsed.items.length || 20;   /* 한 장에 실린 건수 — 20건씩 끊어 준다 */
    let pagesReported = Math.max(1, Number(parsed.pages) || 1);
    if (pagesReported <= 1 && parsed.total && pageSize) {
      /* '더보기 (n/m)' 표시가 없어도 총 건수로 페이지 수를 셀 수 있다 */
      pagesReported = Math.ceil(parsed.total / pageSize);
    }
    const wanted = Math.min(pagesReported, LOTTE_MAX_PAGES);
    let pagesFetched = 1;
    let partial = false;
    let pageError = '';
    for (let p = 2; p <= wanted; p += 1) {
      if (parsed.total !== null && items.length >= parsed.total) break;
      if (Date.now() - started > LOTTE_PAGES_BUDGET_MS) { partial = true; pageError = 'page_budget'; break; }
      const remain = Math.max(1500, LOTTE_PAGES_BUDGET_MS - (Date.now() - started));
      try {
        const more = lotteParseStock(await lotteFetchText(lotteStockPath(market, q, p, area), Math.min(LOTTE_TIMEOUT_MS, remain)));
        pagesFetched = p;
        lotteStats.stockPageFetches += 1;
        if (!more.items.length) { if (p < wanted) partial = true; break; }
        more.items.forEach((it) => {
          const k = lotteItemKey(it);
          if (k && seen.has(k)) return;
          if (k) seen.add(k);
          items.push(it);
        });
        if (more.items.length < pageSize) break;   /* 짧은 장이면 마지막 페이지 */
      } catch (err) {
        lotteStats.stockPageFails += 1;
        lotteNoteError(err);
        pageError = lotteErrorCode(err);
        partial = true;
        console.log(`[lottemart] ${market} 상품 ${p}페이지 실패(${pageError}) — ${items.length}건으로 응답`);
        break;
      }
    }
    if (partial) lotteStats.stockPartial += 1;
    /* 상한·짧은 장으로 여기서 끝났는데 아직 총 건수에 못 미치면 '일부만 받았다'를 남긴다 */
    if (!partial && parsed.total !== null && items.length < parsed.total) {
      partial = true;
      pageError = pagesReported > wanted ? 'page_cap' : 'page_short';
      lotteStats.stockPartial += 1;
    }
    const payload = {
      ok: true,
      area: area,
      market: market,
      q: q,
      page: 1,
      pages: pagesReported,
      pagesFetched: pagesFetched,
      partial: partial,
      pageError: pageError || undefined,
      total: parsed.total === null ? items.length : parsed.total,
      items: items,
      fetchedAt: new Date().toISOString(),
      cached: false
    };
    lotteRemember(key, payload);
    return payload;
  })().finally(() => { lottePending.delete(key); });
  lottePending.set(key, job);
  return job;
}

/* ───────────────── 네이버 커머스 API 중계 (v2.9) ─────────────────
   집 태블릿(한국 고정 회선)이 대신 호출해 주는 통로입니다.
     GET|POST|PUT|PATCH|DELETE /api/commerce-proxy?path=<URL 인코딩한 /external/… 경로>
   · 요청의 ?path= 값만 검증해 업스트림 URL 을 만듭니다. 호스트·전체 URL 은 받지 않습니다.
   · 인증은 /admin/update 와 같은 verifyAdminToken(X-Admin-Token) 하나뿐입니다. */
function parseCommerceTarget(raw) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return { ok: false, error: 'path 값이 필요합니다. 예) /api/commerce-proxy?path=%2Fexternal%2Fv2%2Fproducts%2Forigin-products%2F13904131137' };
  if (s.length > 2048) return { ok: false, error: 'path 값이 너무 깁니다.' };
  if (s.indexOf('/external/') !== 0) return { ok: false, error: 'path 는 /external/ 로 시작해야 합니다.' };
  if (/[\u0000-\u0020\u007f\\#]/.test(s)) return { ok: false, error: 'path 에 허용되지 않는 문자(공백·제어문자·역슬래시·#)가 있습니다.' };
  const qIndex = s.indexOf('?');
  const rawPath = qIndex === -1 ? s : s.slice(0, qIndex);
  const rawQuery = qIndex === -1 ? '' : s.slice(qIndex);
  if (rawPath.indexOf('..') !== -1 || rawPath.indexOf('//') !== -1) return { ok: false, error: 'path 에 .. 또는 // 는 쓸 수 없습니다.' };
  if (rawPath.split('/').some((seg) => seg === '.')) return { ok: false, error: 'path 에 . 경로 조각은 쓸 수 없습니다.' };
  if (rawPath.indexOf('%') !== -1) return { ok: false, error: 'path 경로 부분에는 퍼센트 인코딩을 쓸 수 없습니다.' };
  if (!/^\/external\/[A-Za-z0-9._~/-]+$/.test(rawPath)) return { ok: false, error: 'path 경로에 허용되지 않는 문자가 있습니다.' };
  let target;
  try {
    target = new URL(COMMERCE_ORIGIN + rawPath + rawQuery);
  } catch (err) {
    return { ok: false, error: 'path 를 주소로 만들지 못했습니다.' };
  }
  if (target.origin !== COMMERCE_ORIGIN || !target.pathname.startsWith('/external/') || target.username || target.password) {
    return { ok: false, error: '업스트림 주소는 api.commerce.naver.com/external/... 하나만 허용합니다.' };
  }
  return { ok: true, url: target, pathname: target.pathname };
}

/* 요청 본문을 상한까지 그대로 읽는다(JSON·폼·multipart 구분 없이 원본 바이트). */
function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const finish = (err, buf) => {
      if (settled) return;
      settled = true;
      if (err) reject(err); else resolve(buf);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > maxBytes) {
        finish(Object.assign(new Error('요청 본문이 너무 큽니다.'), { code: 'body_too_large' }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => finish(null, Buffer.concat(chunks)));
    req.on('error', (err) => finish(err));
    req.on('aborted', () => finish(Object.assign(new Error('요청이 중단되었습니다.'), { code: 'request_aborted' })));
  });
}

function commerceRateOk(ip) {
  const now = Date.now();
  const list = (commerceGuard.perIp.get(ip) || []).filter((at) => now - at < RATE_WINDOW_MS);
  if (list.length >= COMMERCE_RATE_PER_MIN) {
    commerceGuard.perIp.set(ip, list);
    return false;
  }
  list.push(now);
  commerceGuard.perIp.set(ip, list);
  if (commerceGuard.perIp.size > 2000) {
    for (const [key, times] of commerceGuard.perIp) {
      if (!times.length || now - times[times.length - 1] > RATE_WINDOW_MS) commerceGuard.perIp.delete(key);
      if (commerceGuard.perIp.size <= 1000) break;
    }
  }
  return true;
}

function commerceAuthLocked(ip) {
  const rec = commerceGuard.authFails.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.since >= COMMERCE_AUTH_WINDOW_MS) { commerceGuard.authFails.delete(ip); return false; }
  return rec.count >= COMMERCE_AUTH_MAX_FAILS;
}

function commerceAuthFail(ip) {
  const now = Date.now();
  const rec = commerceGuard.authFails.get(ip);
  if (!rec || now - rec.since >= COMMERCE_AUTH_WINDOW_MS) commerceGuard.authFails.set(ip, { count: 1, since: now });
  else rec.count += 1;
}

function sendCommerceLimited(res) {
  commerceGuard.limitedCount += 1;
  commerceGuard.lastLimitedAt = new Date().toISOString();
  res.setHeader('retry-after', '60');
  sendJson(res, 429, {
    ok: false,
    code: 'commerce_rate_limited',
    retryAfterSec: 60,
    message: '커머스 중계 요청이 너무 잦습니다. 잠시 뒤 다시 시도해 주세요.'
  });
}

async function handleCommerceProxy(req, res, url) {
  const started = Date.now();
  const method = String(req.method || '').toUpperCase();
  const drain = () => { try { req.resume(); } catch (err) { /* 무시 */ } };

  if (!COMMERCE_METHODS.includes(method)) {
    drain();
    sendJson(res, 405, { ok: false, code: 'commerce_method_not_allowed', error: '커머스 중계는 GET·POST·PUT·PATCH·DELETE 만 받습니다.' });
    return;
  }

  const ip = clientIp(req);
  if (commerceAuthLocked(ip)) {
    drain();
    res.setHeader('retry-after', '600');
    sendJson(res, 429, { ok: false, code: 'commerce_auth_locked', error: '토큰 인증 실패가 반복되어 잠시 잠갔습니다. 10분 뒤에 다시 시도해 주세요.' });
    return;
  }

  /* ① 인증 — /admin/update 와 같은 어드민 토큰. 통과하기 전에는 업스트림에 닿지 않는다. */
  const token = String(req.headers['x-admin-token'] || '').trim().slice(0, 4096);
  if (!token) {
    drain();
    sendJson(res, 401, { ok: false, code: 'admin_token_required', error: 'X-Admin-Token 헤더가 필요합니다.' });
    return;
  }
  const auth = await verifyAdminToken(token);
  if (!auth.ok) {
    commerceAuthFail(ip);
    drain();
    console.log('[commerce] 인증 실패: ' + (auth.reason || 'unknown'));
    sendJson(res, auth.status || 403, { ok: false, code: 'admin_auth_failed', error: auth.error });
    return;
  }
  commerceGuard.authFails.delete(ip);

  /* ② 경로 검증 — /external/… 만, 호스트는 고정 */
  const target = parseCommerceTarget(url.searchParams.get('path'));
  if (!target.ok) {
    commerceGuard.rejected += 1;
    drain();
    sendJson(res, 400, { ok: false, code: 'commerce_path_rejected', error: target.error });
    return;
  }

  /* ③ 이 경로만의 요청 제한(기존 편의점·롯데마트 통계와 섞지 않는다) */
  if (!commerceRateOk(ip)) {
    drain();
    sendCommerceLimited(res);
    return;
  }
  if (commerceGuard.inflight >= COMMERCE_MAX_CONCURRENT) {
    drain();
    sendCommerceLimited(res);
    return;
  }

  /* ④ 본문 — GET 은 본문 없이, 나머지는 원본 바이트를 그대로(JSON·폼·multipart) */
  let body = Buffer.alloc(0);
  if (method === 'GET') {
    drain();
  } else {
    try {
      body = await readRawBody(req, COMMERCE_MAX_BODY_BYTES);
    } catch (err) {
      if (err && err.code === 'body_too_large') {
        res.setHeader('connection', 'close');
        sendJson(res, 413, { ok: false, code: 'commerce_body_too_large', error: '요청 본문이 상한(' + Math.round(COMMERCE_MAX_BODY_BYTES / 1048576) + 'MB)을 넘었습니다.' });
      } else {
        sendJson(res, 400, { ok: false, code: 'commerce_body_read_failed', error: '요청 본문을 읽지 못했습니다.' });
      }
      return;
    }
  }

  /* ⑤ 넘길 헤더는 Authorization·Content-Type·Accept 세 개만. 나머지(쿠키·XFF 등)는 버린다. */
  const fwd = { 'user-agent': 'pokemoa-relay-commerce/' + VERSION, 'accept-encoding': 'identity' };
  const inAuth = req.headers['authorization'];
  if (typeof inAuth === 'string' && inAuth.trim()) fwd.authorization = inAuth.trim().slice(0, 8192);
  const inCt = req.headers['content-type'];
  if (typeof inCt === 'string' && inCt.trim()) fwd['content-type'] = inCt.trim().slice(0, 512);
  const inAccept = req.headers['accept'];
  if (typeof inAccept === 'string' && inAccept.trim()) fwd.accept = inAccept.trim().slice(0, 256);

  const init = {
    method,
    headers: fwd,
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(COMMERCE_TIMEOUT_MS)
  };
  if (method !== 'GET' && body.length) init.body = body;

  commerceGuard.inflight += 1;
  try {
    const upstream = await fetch(target.url.href, init);
    const buf = Buffer.from(await upstream.arrayBuffer());
    const ctOut = upstream.headers.get('content-type') || 'application/octet-stream';
    commerceGuard.calls += 1;
    commerceGuard.lastStatus = upstream.status;
    commerceGuard.lastCallAt = new Date().toISOString();
    if (res.writableEnded) return;
    res.writeHead(upstream.status, {
      'content-type': ctOut,
      'cache-control': 'no-store',
      'content-length': buf.length
    });
    res.end(buf);
    console.log(`[commerce] ${method} ${target.pathname} → ${upstream.status} ${buf.length}b ${Date.now() - started}ms`);
  } catch (err) {
    const msg = String((err && err.message) || '');
    const timedOut = (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) || /timeout/i.test(msg);
    if (timedOut) commerceGuard.timeouts += 1; else commerceGuard.upstreamErrors += 1;
    commerceGuard.calls += 1;
    commerceGuard.lastCallAt = new Date().toISOString();
    console.error(`[commerce] ${method} ${target.pathname} → ${timedOut ? 'timeout' : 'upstream_error'} ${Date.now() - started}ms`);
    if (!res.writableEnded) {
      sendJson(res, timedOut ? 504 : 502, {
        ok: false,
        code: timedOut ? 'commerce_upstream_timeout' : 'commerce_upstream_error',
        error: timedOut
          ? '네이버 커머스 API 응답이 제한 시간(' + COMMERCE_TIMEOUT_MS + 'ms) 안에 오지 않았습니다.'
          : '네이버 커머스 API 에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'
      });
    }
  } finally {
    commerceGuard.inflight -= 1;
  }
}

const server = http.createServer(async (req, res) => {
  cors(res, req);
  const started = Date.now();
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  /* v2.0 — 어드민 원클릭 자가 업데이트(인증이 필요한 유일한 POST) */
  if (path === '/admin/update') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: '/admin/update 는 POST 로만 부를 수 있습니다.' });
      return;
    }
    try {
      await handleAdminUpdate(req, res);
    } catch (err) {
      console.error('[update] 처리 중 오류', (err && err.message) || err);
      if (!res.writableEnded) sendJson(res, 500, { ok: false, error: '업데이트 처리 중 오류가 났습니다.' });
    }
    return;
  }

  /* v2.9 — 네이버 커머스 API 중계(어드민 토큰 필요 · 업스트림은 api.commerce.naver.com 하나로 고정) */
  if (path === '/api/commerce-proxy') {
    try {
      await handleCommerceProxy(req, res, url);
    } catch (err) {
      console.error('[commerce] 처리 중 오류', (err && err.message) || err);
      if (!res.writableEnded) sendJson(res, 500, { ok: false, code: 'commerce_internal_error', error: '커머스 중계 처리 중 오류가 났습니다.' });
    }
    return;
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: '조회 전용 서버입니다 (GET, OPTIONS, /admin/update POST, /api/commerce-proxy 만 지원)' });
    return;
  }

  try {
    if (path === '/health') {
      sendJson(res, 200, {
        ok: true,
        service: SERVICE,
        version: VERSION,
        time: new Date().toISOString(),
        uptimeSec: Math.round(process.uptime()),
        /* 주디 긴급 감시 스케줄이 읽는 값 — 과다 요청·오류·캐시 상태를 여기서 본다 */
        rateLimitedCount: guard.rateLimitedCount,
        lastRateLimitedAt: guard.lastRateLimitedAt,
        errorCount: guard.errorCount,
        lastErrorAt: guard.lastErrorAt,
        cacheSize: cache.size,
        cacheTtlSec: Math.round(CACHE_MS / 1000),
        inflight: guard.inflight,
        /* 롯데마트 경로 진단 — 502 가 나면 여기서 원인을 가린다(2026-11-30 v2.4) */
        lotte: {
          version: VERSION,
          storeAreas: lotteLastGood.size,
          storeCacheTtlSec: Math.round(LOTTE_STORE_TTL_MS / 1000),
          stockCacheTtlSec: Math.round(LOTTE_STOCK_TTL_MS / 1000),
          upstreamTimeoutMs: LOTTE_TIMEOUT_MS,
          maxStockPages: LOTTE_MAX_PAGES,
          stockPagesBudgetMs: LOTTE_PAGES_BUDGET_MS,
          stockPageFetches: lotteStats.stockPageFetches,
          stockPageFails: lotteStats.stockPageFails,
          stockPartial: lotteStats.stockPartial,
          parseRetries: lotteStats.parseRetries,
          lastParse: lotteStats.lastParse,
          lastParseAt: lotteStats.lastParseAt,
          upstreamErrors: lotteStats.upstreamErrors,
          retries: lotteStats.retries,
          staleServed: lotteStats.staleServed,
          marketUnknown: lotteStats.marketUnknown,
          lastError: lotteStats.lastError,
          lastErrorAt: lotteStats.lastErrorAt,
          rateLimited: lotteGuard.limitedCount,
          lastRateLimitedAt: lotteGuard.lastLimitedAt
        },
        /* v2.9 — 네이버 커머스 API 중계 상태(호출 수·오류·제한만. 토큰·본문·경로 쿼리는 남기지 않는다) */
        commerce: {
          version: VERSION,
          upstream: COMMERCE_ORIGIN,
          timeoutMs: COMMERCE_TIMEOUT_MS,
          maxBodyBytes: COMMERCE_MAX_BODY_BYTES,
          perIpPerMin: COMMERCE_RATE_PER_MIN,
          maxConcurrent: COMMERCE_MAX_CONCURRENT,
          calls: commerceGuard.calls,
          upstreamErrors: commerceGuard.upstreamErrors,
          timeouts: commerceGuard.timeouts,
          rejected: commerceGuard.rejected,
          limitedCount: commerceGuard.limitedCount,
          lastLimitedAt: commerceGuard.lastLimitedAt,
          lastStatus: commerceGuard.lastStatus,
          lastCallAt: commerceGuard.lastCallAt
        },
        /* v2.6 — SKU 레지스트리가 어디서 왔는지, 체인별로 몇 종을 묻는지 */
        skus: Object.assign(
          { file: SKU_STATE.file, error: SKU_STATE.error || undefined, qtyCache: SKU_CACHE.size, undisclosedAt: UNDISCLOSED_QTY },
          skuSummary()
        ),
        limits: {
          perIpPerMin: RATE_LIMIT_PER_MIN,
          maxConcurrent: MAX_CONCURRENT,
          cacheTtlSec: Math.round(CACHE_MS / 1000),
          gs25Skus: skuSummary().gs25,
          cuSkus: skuSummary().cu,
          emart24Skus: skuSummary().emart24
        }
      });
      return;
    }

    if (path === '/api/nearby') {
      const point = readPoint(url, res);
      if (!point) return;
      const { lat, lng } = point;
      const keyword = (url.searchParams.get('keyword') || DEFAULT_KEYWORD).trim().slice(0, 40) || DEFAULT_KEYWORD;
      const radius = Math.min(20000, Math.max(300, num(url.searchParams.get('radius'), DEFAULT_RADIUS)));

      /* ① 캐시에 있으면 그대로 돌려준다 — 셈에도 넣지 않는다(같은 동네 재방문은 무료) */
      const key = cacheKey(lat, lng, keyword, radius);
      const hit = cacheRead(key);
      if (hit) {
        sendJson(res, 200, Object.assign({}, hit, { cached: true }));
        console.log(`[nearby] ${lat.toFixed(3)},${lng.toFixed(3)} r=${radius} → cache ${hit.stores.length}곳`);
        return;
      }

      /* ② 캐시에 없는 요청만 IP 분당 횟수·동시 조회 수를 본다 */
      if (!countRate(clientIp(req))) {
        sendRateLimited(res);
        return;
      }
      if (guard.inflight >= MAX_CONCURRENT) {
        sendRateLimited(res);
        return;
      }

      guard.inflight += 1;
      try {
        const value = await nearby(lat, lng, keyword, radius);
        sendJson(res, 200, value);
        console.log(
          `[nearby] ${lat.toFixed(4)},${lng.toFixed(4)} "${keyword}" r=${radius} ` +
            `emart24=${value.sources.emart24.count} cu=${value.sources.cu.count} seven=${value.sources.seven.count} ` +
            `gs25=${(value.sources.gs25 || {}).count || 0} ` +
            `→ ${value.stores.length}곳 ${Date.now() - started}ms${value.cached ? ' (cache)' : ''}`
        );
      } finally {
        guard.inflight -= 1;
      }
      return;
    }

    if (path === '/api/skus') {
      /* v2.6 — 공용 SKU 레지스트리(전종 조회의 단일 출처). 태블릿·사이트가 같은 목록을 본다.
         /api/skus?brand=gs25 로 체인별만 볼 수도 있다. */
      const brand = (url.searchParams.get('brand') || '').trim().toLowerCase();
      loadSkuRegistry();
      const list = brand ? skuListFor(brand) : SKU_STATE.items;
      sendJson(res, 200, {
        ok: true,
        version: VERSION,
        generatedAt: SKU_STATE.generatedAt || '',
        source: SKU_STATE.source,
        file: SKU_STATE.file,
        error: SKU_STATE.error || undefined,
        undisclosedQty: UNDISCLOSED_QTY,
        counts: {
          total: SKU_STATE.items.length,
          gs25: SKU_STATE.byBrand.gs25.length,
          cu: SKU_STATE.byBrand.cu.length,
          emart24: SKU_STATE.byBrand.emart24.length,
          packs: SKU_STATE.items.filter((s) => s.unit === 'pack').length,
          boxes: SKU_STATE.items.filter((s) => s.unit === 'box').length
        },
        items: list.map((s) => ({
          code: s.code,
          name: s.name,
          names: s.names,
          unit: s.unit,
          priority: s.priority,
          brands: s.brands
        }))
      });
      return;
    }

    if (path === '/api/diag') {
      const point = readPoint(url, res);
      if (!point) return;
      const { lat, lng } = point;
      const keyword = (url.searchParams.get('keyword') || DEFAULT_KEYWORD).trim().slice(0, 40) || DEFAULT_KEYWORD;
      const radius = Math.min(20000, Math.max(300, num(url.searchParams.get('radius'), DEFAULT_RADIUS)));
      const value = await diagnose(lat, lng, keyword, radius);
      sendJson(res, 200, value);
      console.log(`[diag] ${Date.now() - started}ms`);
      return;
    }

    if (path === '/api/seven') {
      /* 세븐일레븐만 따로 조회해 보는 진단 — 태블릿에서 한 줄로 확인할 때 씁니다.
         /api/seven?lat=36.0733&lng=129.3947&q=포항  (q 생략 시 주소에서 자동) */
      const point = readPoint(url, res);
      if (!point) return;
      const { lat, lng } = point;
      const radius = Math.min(20000, Math.max(300, num(url.searchParams.get('radius'), DEFAULT_RADIUS)));
      const manual = (url.searchParams.get('q') || url.searchParams.get('area') || '').trim().slice(0, 40);
      const item = (url.searchParams.get('item') || '').trim();
      const barcodes = item
        ? [item]
        : String(process.env.SEVEN_ITEM_CDS || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
      if (!barcodes.length) barcodes.push('8800286279372'); /* CU에서 확인한 포켓몬 카드 바코드 */
      const diag = [];
      const geo = manual
        ? { queries: [], address: '' }
        : await reverseGeocode(lat, lng, diag).catch(() => ({ queries: [], address: '' }));
      let value;
      try {
        value = await collectSeven(
          lat,
          lng,
          { radius, area: manual, addresses: manual ? [manual] : geo.address ? [geo.address] : [], geoQueries: geo.queries || [], barcodes },
          diag
        );
      } catch (err) {
        value = { stores: [], products: [], queries: [], note: '오류: ' + ((err && err.message) || String(err)).slice(0, 160) };
      }
      sendJson(res, 200, {
        ok: true,
        version: VERSION,
        lat,
        lng,
        radius,
        area: manual || '(주소에서 자동)',
        barcodes,
        products: (value.products || []).map((m) => ({ itemCd: m.itemCd, smCd: m.smCd, name: m.name })),
        queries: value.queries || [],
        strategies: value.strategies || [],
        stores: (value.stores || []).map((s) => ({
          id: s.id,
          name: s.name,
          address: s.address,
          distanceM: distanceM(lat, lng, s.lat, s.lng),
          items: s.items
        })),
        note: value.note || '',
        upstream: diag
      });
      console.log(`[seven] ${lat.toFixed(4)},${lng.toFixed(4)} → ${(value.stores || []).length}곳`);
      return;
    }

    if (path === '/api/gs25') {
      /* GS25만 따로 — 세션 상태·상품 검색·매장별 수량을 한 번에 확인합니다.
         /api/gs25?lat=36.0733&lng=129.3947&keyword=포켓몬카드&item=바코드 */
      const point = readPoint(url, res);
      if (!point) return;
      const { lat, lng } = point;
      const radius = Math.min(20000, Math.max(300, num(url.searchParams.get('radius'), DEFAULT_RADIUS)));
      const keyword = (url.searchParams.get('keyword') || DEFAULT_KEYWORD).trim().slice(0, 40) || DEFAULT_KEYWORD;
      const item = (url.searchParams.get('item') || '').trim();
      const dg = [];
      gs25Load();
      let products = [];
      let stores = [];
      let note = '';
      try {
        products = item
          ? [{ code: item, name: '(직접 지정한 상품)', price: null }]
          : await gs25Search(keyword, dg);
        if (!gs25Session.access) {
          note = 'GS25 로그인 세션(GS25_ACCESS_TOKEN) 필요';
        } else if (products.length) {
          const lists = await mapLimit(products.slice(0, Math.max(1, GS25_MAX_ITEMS)), 1, (p) =>
            gs25StockForItem(lat, lng, p, radius, dg)
          );
          const byStore = new Map();
          for (const list of lists) {
            for (const row of list) {
              const cur = byStore.get(row.id) || Object.assign({}, row, { items: [] });
              cur.items.push(row.item);
              byStore.set(row.id, cur);
            }
          }
          stores = Array.from(byStore.values());
          if (!stores.length) note = '반경 안에서 수량이 확인된 GS25 점포가 없습니다';
        }
      } catch (err) {
        note = '오류: ' + ((err && err.message) || String(err)).slice(0, 160);
      }
      sendJson(res, 200, {
        ok: true,
        version: VERSION,
        lat,
        lng,
        radius,
        keyword,
        session: {
          configured: !!gs25Session.access,
          source: gs25Session.source || 'none',
          deviceIdSet: !!gs25Session.deviceId,
          revoked: gs25Session.revoked || false
        },
        products: products.map((p) => ({ code: p.code, name: p.name, price: p.price })),
        stores: stores.map((s) => ({
          id: s.id,
          name: s.name,
          address: s.address,
          distanceM: distanceM(lat, lng, s.lat, s.lng),
          items: s.items
        })),
        note,
        upstream: dg
      });
      console.log(`[gs25] ${lat.toFixed(4)},${lng.toFixed(4)} → ${stores.length}곳 (session ${gs25Session.access ? 'O' : 'X'})`);
      return;
    }

    if (path === '/api/gs25-grid') {
      /* v2.2 — GS25 상품 지정 3km 격자 조회(피규어).
         /api/gs25-grid?lat=36.0733&lng=129.3947&radius=3000&items=6970834313420,6970834313864
         items 를 생략하면 피규어 1·2·3탄 바코드를 씁니다. */
      const point = readPoint(url, res);
      if (!point) return;
      const { lat, lng } = point;
      const radius = Math.min(20000, Math.max(300, num(url.searchParams.get('radius'), DEFAULT_RADIUS)));
      const items = parseGridItems(url.searchParams.get('items'));
      if (!items.length) {
        sendJson(res, 400, { ok: false, code: 'items_invalid', error: 'items 에 6~14짜리 숫자 상품코드(바코드)를 주세요.' });
        return;
      }

      /* ① 캐시 — 같은 자리·반경·바코드면 300초 동안 그대로 돌려준다(셈에 넣지 않는다) */
      const key = gridCacheKey(lat, lng, items, radius);
      const hit = cacheRead(key);
      if (hit) {
        sendJson(res, 200, Object.assign({}, hit, { cached: true }));
        console.log(`[gs25-grid] ${lat.toFixed(3)},${lng.toFixed(3)} r=${radius} → cache ${hit.stores.length}곳`);
        return;
      }

      /* ② 캐시에 없는 요청만 IP 분당 횟수·동시 조회 수를 본다(v2.1 과 같은 규칙) */
      if (!countRate(clientIp(req))) {
        sendRateLimited(res);
        return;
      }
      if (guard.inflight >= MAX_CONCURRENT) {
        sendRateLimited(res);
        return;
      }

      guard.inflight += 1;
      const startedAt = Date.now();
      try {
        const deadlineAt = Date.now() + NEARBY_DEADLINE_MS;
        const diag = [];
        const value = await collectGs25Grid(lat, lng, items, radius, diag, deadlineAt);
        const body = {
          ok: true,
          relay: 'home-tablet',
          version: VERSION,
          lat,
          lng,
          radius,
          items: value.items.map((i) => ({ code: i.code, name: i.name })),
          grid: { points: value.points || 0, queries: value.queries || 0, skipped: value.skipped || 0 },
          summary: value.summary || [],
          session: { configured: !!gs25Session.access, revoked: gs25Session.revoked || false },
          sources: {
            gs25: {
              ok: !value.sessionNeeded && !value.failed,
              count: value.stores.length,
              products: value.items.length,
              note: value.note || ''
            }
          },
          stores: value.stores.map((s) => ({
            brand: 'gs25',
            id: s.id,
            name: s.name,
            address: s.address,
            lat: s.lat,
            lng: s.lng,
            distanceM: distanceM(lat, lng, s.lat, s.lng),
            status: (s.items || []).some((i) => Number(i.qty) > 0) ? 'in_stock' : 'out_of_stock',
            items: (s.items || []).map((i) => ({ name: i.name, code: String(i.code), qty: Number(i.qty) })),
            updatedAt: new Date().toISOString()
          })),
          generatedAt: new Date().toISOString(),
          elapsedMs: Date.now() - startedAt
        };
        if (value.sessionNeeded) body.note = value.note;
        /* 세션 없음·업체 오류는 캐시에 남기지 않는다 — 세션을 붙인 뒤 다시 부르면 바로 조회된다 */
        if (!value.sessionNeeded && !/받지 못했습니다/.test(String(value.note || ''))) cacheWrite(key, body);
        sendJson(res, 200, body);
        console.log(
          `[gs25-grid] ${lat.toFixed(4)},${lng.toFixed(4)} r=${radius} items=${items.length} ` +
            `points=${body.grid.points} → ${body.stores.length}곳 ${body.elapsedMs}ms`
        );
      } catch (err) {
        guard.errorCount += 1;
        guard.lastErrorAt = new Date().toISOString();
        sendJson(res, 500, { ok: false, error: (err && err.message) || 'GS25 격자 조회 오류' });
      } finally {
        guard.inflight -= 1;
      }
      return;
    }

    if (path === '/api/emart24') {
      /* 이마트24만 따로 — 점포 목록이 어느 경로로 왔는지, 점포별 수량이 어떻게 나오는지 확인용.
         /api/emart24?lat=36.0016&lng=129.4028  (q 를 주면 그 지역명으로 공개 매장 API 조회) */
      const point = readPoint(url, res);
      if (!point) return;
      const { lat, lng } = point;
      const radius = Math.min(20000, Math.max(300, num(url.searchParams.get('radius'), DEFAULT_RADIUS)));
      const manual = (url.searchParams.get('q') || '').trim().slice(0, 40);
      const keyword = (url.searchParams.get('keyword') || DEFAULT_KEYWORD).trim().slice(0, 40) || DEFAULT_KEYWORD;
      const diag = [];
      const geo = await reverseGeocode(lat, lng, diag).catch(() => ({ queries: [], address: '' }));
      const ctx = {
        radius,
        area: manual || (geo.queries && geo.queries[0]) || '',
        addresses: manual ? [manual] : geo.address ? [geo.address] : [],
        geoQueries: manual ? [manual] : geo.queries || []
      };
      let value;
      try {
        value = await collectEmart24(lat, lng, keyword, diag, ctx);
      } catch (err) {
        value = { stores: [], products: [], hints: [], note: '오류: ' + ((err && err.message) || String(err)).slice(0, 160) };
      }
      sendJson(res, 200, {
        ok: true,
        version: VERSION,
        lat,
        lng,
        radius,
        geo: { source: geo.source || '', queries: geo.queries || [] },
        note: value.note || '',
        products: (value.products || []).map((p) => ({ code: p.code, name: p.name })),
        hints: (value.hints || []).map((s) => ({ id: s.id, name: s.name, distanceM: distanceM(lat, lng, s.lat, s.lng) })),
        stores: (value.stores || []).map((s) => ({
          id: s.id,
          name: s.name,
          address: s.address,
          distanceM: distanceM(lat, lng, s.lat, s.lng),
          items: s.items
        })),
        upstream: diag
      });
      console.log(`[emart24] ${lat.toFixed(4)},${lng.toFixed(4)} → ${(value.stores || []).length}곳`);
      return;
    }

    if (path === '/api/geo') {
      const point = readPoint(url, res);
      if (!point) return;
      const { lat, lng } = point;
      const diag = [];
      const geo = await reverseGeocode(lat, lng, diag);
      sendJson(res, 200, { ok: true, version: VERSION, lat, lng, geo, upstream: diag });
      return;
    }

    if (path === '/api/kream-movers') {
      /* 계약(안) — 사이트의 「시세·팝수」 탭이 이 응답이 있으면 정적 값을 대체합니다.
         KREAM은 로그인·검색 API 제한이 있어 수집기를 태블릿에서 따로 돌려 붙이는 단계입니다.
         그 전까지는 명확한 501로 답해 사이트가 정적 데이터를 그대로 쓰게 합니다. */
      sendJson(res, 501, {
        ok: false,
        error: 'kream_movers_not_configured',
        hint: 'KREAM 시세 수집기를 연결하면 이 경로가 items 배열을 돌려줍니다.'
      });
      return;
    }

    if (path === '/api/pop') {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 60);
      const company = (url.searchParams.get('company') || '').trim().slice(0, 12);
      sendJson(res, 501, {
        ok: false,
        error: 'pop_lookup_not_configured',
        query: q,
        company,
        hint: 'PSA·BRG 팝수 조회기를 연결하면 이 경로가 카드별 팝수를 돌려줍니다.'
      });
      return;
    }

    if (path === '/api/lottemart/stores') {
      const area = lotteArea(url.searchParams.get('area'));
      if (!area) {
        sendJson(res, 400, { ok: false, error: '지역(area)은 서울·경기·인천 등 17개 시·도 중 하나여야 합니다.' });
        return;
      }
      if (!lotteCached('stores:' + area, LOTTE_STORE_TTL_MS) && !countLotteRate(clientIp(req))) {
        sendRateLimited(res);
        return;
      }
      try {
        const value = await lotteStores(area);
        sendJson(res, 200, value);
        console.log(`[lottemart] ${area} 매장 ${value.stores.length}곳${value.stale ? ' (stale · ' + value.staleReason + ')' : ''}`);
      } catch (err) {
        lotteNoteError(err);
        sendJson(res, 502, {
          ok: false,
          error: lotteErrorCode(err),
          detail: (err && err.message) || ''
        });
      }
      return;
    }

    if (path === '/api/lottemart/stock') {
      if (!countLotteRate(clientIp(req))) {
        sendRateLimited(res);
        return;
      }
      const value = await lotteStock({
        area: url.searchParams.get('area'),
        market: url.searchParams.get('market'),
        q: url.searchParams.get('q'),
        page: url.searchParams.get('page')
      }).catch((err) => {
        lotteNoteError(err);
        return {
          ok: false,
          status: 502,
          error: lotteErrorCode(err),
          detail: (err && err.message) || ''
        };
      });
      if (!value.ok) {
        const status = value.status === 400 ? 400 : (value.status === 404 ? 404 : 502);
        sendJson(res, status, { ok: false, error: value.error, detail: value.detail || '', market: value.market || undefined, area: value.area || undefined });
        return;
      }
      sendJson(res, 200, value);
      return;
    }

    if (path === '/' || path === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(HELP_HTML);
      return;
    }

    sendJson(res, 404, { ok: false, error: '없는 경로입니다. /health, /api/nearby, /api/gs25-grid, /api/diag, /api/lottemart/stores 를 쓰세요.' });
  } catch (err) {
    guard.errorCount += 1;
    guard.lastErrorAt = new Date().toISOString();
    console.error('[error]', err && err.message);
    sendJson(res, 500, { ok: false, error: (err && err.message) || '서버 오류' });
  }
});

function start() {
  /* v2.0 — 자가 업데이트로 새 프로세스가 뜰 때 기존 프로세스가 포트를 놓는 순간이 있습니다.
     EADDRINUSE 면 조금씩 더 기다렸다가 다시 listen 합니다(최대 20회 ≈ 8초). */
  let attempts = 0;
  let listening = false;
  const onListening = () => {
    listening = true;
    console.log(`포켓몬카드모아 실재고 조회 서버 v${VERSION} — http://${HOST}:${PORT}`);
    console.log(`  상태 확인: curl http://${HOST}:${PORT}/health`);
    console.log(`  실재고:    curl "http://${HOST}:${PORT}/api/nearby?lat=37.5665&lng=126.9780&keyword=${encodeURIComponent(DEFAULT_KEYWORD)}&radius=3000"`);
    console.log('             (lat·lng 는 필수입니다 — 예: 서울시청 37.5665/126.9780)');
    console.log(`  진단:      curl "http://${HOST}:${PORT}/api/diag"`);
    console.log('  바깥에서 쓰려면: cloudflared tunnel --url http://' + HOST + ':' + PORT);
    console.log('  자가 업데이트: 모아 어드민 → ⑤ 저장·배포 → 🔌 태블릿 중계 서버 → 최신 버전 업데이트');
  };
  server.on('listening', onListening);
  server.on('error', (err) => {
    const code = err && err.code;
    if (code === 'EADDRINUSE' && !listening && attempts < 20) {
      attempts += 1;
      const wait = Math.min(2000, 250 * attempts);
      console.log(`[listen] 포트 ${PORT} 이(가) 아직 사용 중 — ${wait}ms 뒤 다시 시도 (${attempts}/20)`);
      setTimeout(() => { try { server.listen(PORT, HOST); } catch (e) { /* 다음 error 로 */ } }, wait);
      return;
    }
    console.error('[fatal]', (err && err.message) || err);
    process.exit(1);
  });
  server.listen(PORT, HOST);
}

/* 멈출 때는 열린 연결을 먼저 닫는다(다음 판이 포트를 바로 쓸 수 있게). */
function shutdown(signal) {
  console.log(`[${signal}] 서버를 정리하고 종료합니다`);
  try { server.close(() => process.exit(0)); } catch (err) { process.exit(0); }
  setTimeout(() => process.exit(0), 1500).unref();
}
['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((signal) => process.on(signal, () => shutdown(signal)));

if (require.main === module) start();

module.exports = {
  start,
  server,
  UPDATER,
  verifyAdminToken,
  downloadLatestServerSource,
  versionOfSource,
  COMMERCE_ORIGIN,
  parseCommerceTarget,
  handleCommerceProxy,
  commerceGuard,
  nearby,
  diagnose,
  mergeStores,
  distanceM,
  cuTimeoutFor,
  ringPoints,
  ringPlan,
  looksLikeCard,
  loadSkuRegistry,
  skuListFor,
  skuSummary,
  stockItem,
  qtyState,
  tallyItems,
  sweepPoints,
  cuSweepPoints,
  SKU_STATE,
  areaFromStores,
  collectSeven,
  sevenStoreSearch,
  sevenAreaQueries,
  sevenRsaEncrypt,
  sevenStoresByRsa,
  sevenFlatRow,
  sevenRsaRows,
  collectEmart24,
  collectCu,
  collectGs25,
  collectGs25Grid,
  parseGridItems,
  gs25Search,
  gs25StockForItem,
  gs25Session,
  gs25Load,
  emart24StoresPublic,
  emart24Queries,
  reverseGeocode,
  geoQueries
};
