/* =========================================================================
 * 포켓몬카드모아(PokemonCardMoa) — 데이터 계층
 * 가격·일정은 공개 자료를 정리한 값이고, KREAM 리셀 시세만 SITE.kreamCheckedAt 확인 시점 기준입니다.
 * 화면에는 기준일을 박아 두지 않고, 오늘 날짜는 app.js 가 KST 로 그립니다(v4.61).
 * 지도 매장 위치는 카카오맵 장소 검색(Places) 결과를 쓰고, 실시간 조회가 막힐 때만
 * 예전에 수집해 둔 실제 좌표 스냅샷(OpenStreetMap, 2026-11-17)으로 대체합니다.
 * 재고 수량은 편의점 앱에서 실시간으로 조회한 실제 값만 쓰고, 재고 0은 「없음」, 확인되지 않은 매장은 「미조회」입니다.
 * ========================================================================= */
window.POKEMOA_DATA = (function () {
  "use strict";

  var SITE = {
    name: "포켓몬카드모아",
    nameEn: "PokemonCardMoa",
    tagline: "포켓몬 카드의 정가·입고·재고를 한 곳에 모아",
    kreamCheckedAt: "2026-11-17",   /* KREAM 리셀 시세를 마지막으로 확인한 날 */
    dataTime: "11:00",
    siteUrl: "https://pokemoa.example"
  };

  /* ---------------------------------------------------------------- 세트 */
  var SET_TARGET = {
    id: "m6a",
    name: "30th CELEBRATION",
    series: "MEGA 확장팩",
    code: "M6a",
    release: "2026-09-16",
    packPrice: 3500,
    boxPrice: 70000,
    packsPerBox: 20,
    cardsPerPack: 6,
    cardsPerBox: 120,
    totalCards: 176,
    pikaCards: 30,
    officialUrl:
      "https://www.pokemonstore.co.kr/pages/pokemoncardgame30th/product/index.html"
  };

  /* ------------------------------------------------------ 정가 구매처 보드 */
  var channels = [
    {
      id: "pokemonstore",
      name: "포켓몬스토어 온라인",
      kind: "official",
      kindLabel: "공식 스토어",
      badge: "추첨 판매",
      price: "70,000원",
      priceNote: "무료배송 · 1박스(20팩) 단위만",
      features: [
        "1인 1계정 1회 응모 · 응모 순서는 결과와 무관",
        "쿠폰·적립금 사용 불가, 월별 뱃지 이벤트 제외",
        "당첨 후 기한 내 결제하지 않으면 당첨 무효"
      ],
      tip:
        "확장팩 1차(9/8~9/13)·2차(10/19~10/25) 추첨은 모두 종료됐습니다. 다음 회차 공지는 포켓몬 카드 게임 공지와 30주년 특설 페이지에서 가장 먼저 올라옵니다.",
      links: [
        { label: "30주년 특설 페이지", url: "https://www.pokemonstore.co.kr/pages/pokemoncardgame30th/product/index.html" },
        { label: "포켓몬스토어", url: "https://www.pokemonstore.co.kr/" }
      ]
    },
    {
      id: "ssg",
      name: "SSG 공식인증샵",
      kind: "online",
      kindLabel: "온라인몰",
      badge: "정가 + 배송비",
      price: "70,000원",
      priceNote: "배송비 3,000원 별도 (제주·도서산간 +3,000원)",
      features: [
        "판매자: 포켓몬카드게임공식인증샵(게임피아)",
        "CJ대한통운 택배 · 리뷰 평점 5.0",
        "총 결제액 73,000원(박스 1개 기준)"
      ],
      tip:
        "정가에 배송비가 붙는 구조입니다. 박스를 1개만 살 때는 총액 73,000원을, 여러 개 살 때는 배송비가 한 번만 붙는지 장바구니에서 확인하세요.",
      links: [
        { label: "SSG 상품 페이지", url: "https://www.ssg.com/item/itemView.ssg?itemId=1000881834004" }
      ]
    },
    {
      id: "gmarket",
      name: "G마켓 공식인증샵",
      kind: "online",
      kindLabel: "온라인몰",
      badge: "정가 + 배송비",
      price: "70,000원",
      priceNote: "배송비 3,000원 · 낱팩 옵션 상품 별도",
      features: [
        "판매자: 게임피아(주) · 포켓몬 카드 공식 인증샵",
        "1팩·2팩·3팩·5팩·10팩·15팩 등 옵션 상품 운영",
        "상담 평일 10:00~17:00 (토·일·공휴일 휴무)"
      ],
      tip:
        "낱팩 옵션은 팩당 단가가 정가(3,500원)보다 높게 책정된 경우가 있습니다. 결제 전에 총액을 팩 수로 나눠 팩당 단가로 비교하세요.",
      links: [
        { label: "G마켓 공식인증샵", url: "https://minishop.gmarket.co.kr/pokemoncard" }
      ]
    },
    {
      id: "tcgbox",
      name: "티씨지박스 (TCGBOX)",
      kind: "online",
      kindLabel: "전문 카드샵",
      badge: "정가 · 품절 잦음",
      price: "70,000원",
      priceNote: "정가 판매 · 재고 변동 빠름",
      features: [
        "온라인 전문 카드샵 · 싱글카드 16,000장 이상 보유",
        "인기 세트는 예약 오픈 직후 마감되는 편",
        "상담 070-8262-0805 · 평일 10:00~17:00"
      ],
      tip:
        "박스가 품절이면 목표 카드를 싱글카드로 사는 쪽이 예산을 아끼는 경우가 많습니다. 박스 1개 값으로 원하는 카드 1장을 확보하는 계산을 먼저 해보세요.",
      links: [{ label: "티씨지박스", url: "https://tcgbox.co.kr/" }]
    },
    {
      id: "mart",
      name: "토이저러스 · 롯데마트",
      kind: "offline",
      kindLabel: "오프라인",
      badge: "정가 채널",
      price: "70,000원",
      priceNote: "매장 표기 정가 · 지점별 입고 상이",
      features: [
        "완구코너·토이저러스 매장에서 정가 판매",
        "포켓몬 카드 자판기가 함께 있는 매장이 많음",
        "수·목 오전 진열 빈도가 높다는 후기 다수(공식 아님)"
      ],
      tip:
        "지점마다 입고일과 수량이 달라 '마트면 있겠지'는 위험합니다. 방문 전 매장 고객센터로 박스 판매 여부와 수량을 확인하세요.",
      links: [{ label: "롯데마트", url: "https://www.lottemart.com/" }]
    },
    {
      id: "cvs",
      name: "편의점 4사 (GS25·CU·세븐일레븐·이마트24)",
      kind: "offline",
      kindLabel: "오프라인",
      badge: "낱팩 3,500원",
      price: "3,500원",
      priceNote: "낱팩 정가 · 매장별 입고·수량 차이",
      features: [
        "세븐일레븐 10/1 판매 시작, 1~5일 1차 물량 80% 소진",
        "GS25 10/6부터 점포당 발주 수량 제한",
        "CU 10/7 예약 발주 → 10/24부터 매장 입고",
        "이마트24는 점포별 취급·발주 차이가 커서 앱에서 매장 확인"
      ],
      tip:
        "편의점 앱 재고는 전산값입니다. 방문 직전 앱으로 확인하고, 박스로 살 계획이면 매장에 전화해 판매 단위를 먼저 물어보세요.",
      links: [
        { label: "GS25 (우리동네GS)", url: "https://www.gs25.com/main.do" },
        { label: "CU (포켓CU)", url: "https://www.cu.co.kr/" },
        { label: "세븐일레븐", url: "https://www.7-eleven.co.kr/" },
        { label: "이마트24", url: "https://emart24.co.kr/" }
      ]
    }
  ];

  /* --------------------------------------------------------- 인기 카드팩 */
  var trends = [
    {
      id: "m6a",
      name: "30th CELEBRATION",
      code: "M6a · MEGA",
      release: "2026-09-16",
      pack: "3,500원",
      box: "70,000원",
      config: "1팩 6장 / 1박스 20팩",
      highlights: ["FUR 뮤 ex·뮤츠 ex", "피카츄 홀로 30종", "복각 카드 30종"],
      note: "팩마다 30주년 피카츄 1장·기본 에너지 1장이 확정 봉입됩니다.",
      hot: true,
      tag: "현재 최고 수요"
    },
    {
      id: "sv9",
      name: "배틀파트너즈",
      code: "SV9 · 스칼렛&바이올렛",
      release: "2025-03-21",
      pack: "1,000원",
      box: "30,000원",
      config: "1팩 5장 / 1상자 30팩",
      highlights: ["N의 조로아크 ex", "릴리에의 삐삐 ex", "트레이너의 포켓몬"],
      note: "입문용으로 낱팩 부담이 가장 적은 세트입니다.",
      hot: false,
      tag: "가성비"
    },
    {
      id: "m5",
      name: "어비스아이",
      code: "M5 · MEGA",
      release: "2026-06-26",
      pack: "1,500원",
      box: "45,000원",
      config: "1팩 5장 / 1상자 30팩",
      highlights: ["메가다크라이 ex", "MUR 1종", "SAR 6종"],
      note: "2026년 6월부터 적용된 가격 조정 이후 세트입니다.",
      hot: false,
      tag: "최신 MEGA"
    },
    {
      id: "sv11b",
      name: "블랙볼트",
      code: "SV11B · 스칼렛&바이올렛",
      release: "2025-08-01",
      pack: "2,000원",
      box: "40,000원",
      config: "1팩 7장 / 1박스 20팩",
      highlights: ["제크로무 ex BWR", "N의 방안 SAR", "174종"],
      note: "BWR 제크로무 ex가 세트 최고가 카드로 꼽힙니다.",
      hot: false,
      tag: "고가 카드"
    }
  ];

  /* ----------------------------------------------------------- 카드 도감 */
  var cards = [
    { id: "fur-mew", name: "뮤 ex", rarity: "FUR", tag: "fur", num: "135/103", illus: "YOSHIROTTEN", note: "30주년 신규 레어도. 크롬처럼 빛나는 질감과 벤치 포켓몬의 기술을 모두 쓰는 특성 '기억의 나선'으로 주목받는 카드입니다." },
    { id: "fur-mewtwo", name: "뮤츠 ex", rarity: "FUR", tag: "fur", num: "134/103", illus: "YOSHIROTTEN", note: "세트 최상위 희귀도 FUR 2종 중 하나. 뮤 ex와 함께 30주년을 대표하는 카드입니다." },

    { id: "sar-fuecoco", name: "뜨아거 ex", rarity: "SAR", tag: "sar", illus: "Atsushi Furusawa", note: "스타터 ex의 스페셜 아트. SAR 10종 중 하나입니다." },
    { id: "sar-greninja", name: "개굴닌자 ex", rarity: "SAR", tag: "sar", illus: "GIDORA", note: "데미지 카운터를 활용하는 배틀 카드로도 쓰입니다." },
    { id: "sar-pikachu-a", name: "피카츄 ex", rarity: "SAR", tag: "sar", illus: "Kantaro", note: "피카츄 ex SAR은 2종이 수록됩니다." },
    { id: "sar-mewtwo", name: "뮤츠 ex", rarity: "SAR", tag: "sar", illus: "Yano Keiji", note: "FUR과는 다른 일러스트의 스페셜 아트 버전입니다." },
    { id: "sar-mew", name: "뮤 ex", rarity: "SAR", tag: "sar", illus: "Kuroimori", note: "뮤 ex의 스페셜 아트. FUR과 함께 인기 수집 대상입니다." },
    { id: "sar-sylveon", name: "님피아 ex", rarity: "SAR", tag: "sar", illus: "You Iribi", note: "이브이 계열 ex 중 하나로 컬렉터 수요가 있습니다." },
    { id: "sar-gengar", name: "팬텀 ex", rarity: "SAR", tag: "sar", illus: "CHORISO", note: "고전 인기 포켓몬의 스페셜 아트입니다." },
    { id: "sar-jirachi", name: "지라치 ex", rarity: "SAR", tag: "sar", illus: "AKIRA EGAWA", note: "30주년 기념 라인업에 포함된 전설 포켓몬 카드입니다." },
    { id: "sar-salamence", name: "보만다 ex", rarity: "SAR", tag: "sar", illus: "Ryota Murayama", note: "배틀과 수집을 함께 노리는 카드입니다." },

    { id: "ar-exeggutor", name: "알로라 나시", rarity: "AR", tag: "ar", illus: "AYUMI ODASHIMA", note: "AR 20종 중 하나. 일러스트 감상용으로 인기가 많습니다." },
    { id: "ar-lapras", name: "라프라스", rarity: "AR", tag: "ar", illus: "Amelicart", note: "AR 일러스트 카드." },
    { id: "ar-drifloon", name: "흔들풍손", rarity: "AR", tag: "ar", illus: "Whisker", note: "AR 일러스트 카드." },
    { id: "ar-chandelure", name: "샹델라", rarity: "AR", tag: "ar", illus: "YASHIRO Nanaco", note: "AR 일러스트 카드." },
    { id: "ar-lycanroc", name: "루가루암", rarity: "AR", tag: "ar", illus: "Raita Kazama", note: "AR 일러스트 카드." },
    { id: "ar-zorua", name: "히스이 조로아", rarity: "AR", tag: "ar", illus: "0313", note: "히스이 폼 조로아의 AR 카드." },

    { id: "pika-sugimori", name: "피카츄 (Ken Sugimori)", rarity: "피카츄 30종", tag: "pika", illus: "Ken Sugimori", note: "30종 피카츄의 01번. 1996년 정글 시리즈 피카츄 일러스트를 원화 작가가 다시 그린 카드입니다." },
    { id: "pika-sowsow", name: "피카츄 (sowsow)", rarity: "피카츄 30종", tag: "pika", illus: "sowsow", note: "017~046번 30종 피카츄 중 한 장. 카드마다 01/30~30/30 마크가 들어갑니다." },
    { id: "pika-teeziro", name: "피카츄 (Teeziro)", rarity: "피카츄 30종", tag: "pika", illus: "Teeziro", note: "30명의 일러스트레이터가 한 장씩 맡은 피카츄 시리즈입니다." },
    { id: "pika-kanda", name: "피카츄 (Shinji Kanda)", rarity: "피카츄 30종", tag: "pika", illus: "Shinji Kanda", note: "전 카드에 불꽃놀이 홀로 처리가 들어갑니다." },
    { id: "pika-nishida", name: "피카츄 (Atsuko Nishida)", rarity: "피카츄 30종", tag: "pika", illus: "Atsuko Nishida", note: "피카츄를 처음 디자인한 작가의 참여로 화제가 된 카드입니다." },
    { id: "pika-group", name: "피카츄 30종 한눈에", rarity: "피카츄 30종", tag: "pika", illus: "30명", note: "017~046번이 모두 피카츄입니다. 1박스는 20팩이라 한 박스로 30종을 모두 모을 수 없습니다. 30종 수집은 박스 2개 이상 또는 싱글 구매를 병행해야 합니다." },

    { id: "classic-pikachu", name: "피카츄 (1996)", rarity: "복각", tag: "classic", illus: "Mitsuhiro Arita", note: "포켓몬 카드 게임 제1탄을 상징하는 카드의 복각판입니다." },
    { id: "classic-charizard", name: "리자몽 (1996)", rarity: "복각", tag: "classic", illus: "Mitsuhiro Arita", note: "1996년 첫 확장팩 리자몽의 복각 카드. 문구는 당시 그대로입니다." },
    { id: "classic-celebi", name: "빛나는 세레비", rarity: "복각", tag: "classic", illus: "Hironobu Yoshida", note: "Shining 시리즈의 대표 카드 복각판입니다." },
    { id: "classic-lugia", name: "루기아", rarity: "복각", tag: "classic", illus: "Naoyo Kimura", note: "Wind from the Sea 루기아의 복각 카드로 꼽힙니다." },
    { id: "classic-darkrai", name: "다크라이 & 크레세리아 LEGEND", rarity: "복각", tag: "classic", illus: "Noriko Takaya · Shinji Higuchi", note: "LEGEND 카드 복각. 2장 연결 일러스트로 유명합니다." },
    { id: "classic-mewvmax", name: "뮤 VMAX", rarity: "복각", tag: "classic", illus: "5ban Graphics", note: "2021년 세트를 대표했던 카드의 복각판입니다." },
    { id: "classic-arceus", name: "아르세우스 VSTAR", rarity: "복각", tag: "classic", illus: "5ban Graphics", note: "신오 지방을 상징하는 카드의 복각판입니다." },
    { id: "classic-magikarp", name: "잉어킹 (2023 AR)", rarity: "복각", tag: "classic", illus: "Shinji Kanda", note: "최근 복각 중 가장 최신 연도의 카드로 꼽힙니다." },

    { id: "energy", name: "기본 에너지 8종", rarity: "에너지", tag: "energy", illus: "YOSHIROTTEN", note: "팩마다 기본 에너지 1장이 확정 봉입됩니다. 일러스트를 YOSHIROTTEN이 맡아 수집 대상이 됐습니다." },
    { id: "rgb-mew", name: "뮤 (RGB Rare)", rarity: "RGB", tag: "energy", illus: "YOSHIROTTEN", note: "번호 대신 R/RGB·G/RGB·B/RGB로 표기되는 뮤 3종입니다." },
    { id: "rr-pikachu", name: "피카츄 ex (RR)", rarity: "RR", tag: "energy", illus: "5ban Graphics", note: "배틀용 더블 레어. 스페셜 아트와는 별도 카드입니다." }
  ];

  /* ---------------------------------------- 세트별 도감·가이드 (v3.3 확장) */
  /* 정가·구성: 포켓몬 카드 게임 공식 제품 정보(pokemoncard.co.kr) 2026-11-17 확인
   * 시세: KREAM 한글판 1박스 즉시구매 최저가 2026-11-17 확인 (배송비·수수료 별도)
   * 카드: 공식 카드검색·TCGHeart·리치몬의 번호·레어도 대조, 대표 카드만 골라 수록 */
  var SETS = [
    {
      id: "m6a",
      mark: "30",
      short: "30th CELEBRATION",
      name: "MEGA 확장팩 「30th CELEBRATION」",
      code: "M6a",
      series: "MEGA",
      release: "2026-09-16",
      packPrice: 3500,
      packsPerBox: 20,
      cardsPerPack: 6,
      boxPrice: 70000,
      unit: "팩",
      total: "176종(기본 103종)",
      summary:
        "30주년 기념팩. 팩마다 30주년 피카츄 1장과 기본 에너지 1장이 확정 봉입되고, 카드 전 종이 포일입니다.",
      official: "https://pokemoncard.co.kr/card/960",
      extraLink: {
        label: "포켓몬스토어 30주년 특설 페이지",
        url: "https://www.pokemonstore.co.kr/pages/pokemoncardgame30th/product/m6a/index.html"
      },
      kream: [
        { label: "KREAM 슈링크", price: 76000, url: "https://kream.co.kr/products/1072895" },
        { label: "KREAM 논슈링크", price: 72000, url: "https://kream.co.kr/products/1094196" }
      ],
      extra: [{ label: "SSG 공식인증샵 총액", price: 73000, note: "정가 70,000원 + 배송비 3,000원" }],
      dexNote:
        "카드 번호는 공식 표기가 확인된 카드만 표시합니다. 017~046번은 30명의 일러스트레이터가 그린 피카츄 30종입니다.",
      cards: cards
    },
    {
      id: "m5",
      mark: "M5",
      short: "어비스아이",
      name: "MEGA 확장팩 「어비스아이」",
      code: "M5",
      series: "MEGA",
      release: "2026-06-26",
      packPrice: 1500,
      packsPerBox: 30,
      cardsPerPack: 5,
      boxPrice: 45000,
      unit: "팩",
      total: "118종(기본 81종)",
      summary:
        "메가다크라이 ex가 세트를 대표합니다. 2026년 6월 가격 조정 이후 발매돼 1팩 1,500원·1박스 45,000원입니다.",
      official: "https://pokemoncard.co.kr/card/907",
      kream: [{ label: "KREAM 한글판", price: 42000, url: "https://kream.co.kr/products/974080" }],
      dexNote:
        "시크릿 카드 37장을 포함한 118종 가운데 대표 카드만 골랐습니다. 세트 이름 '어비스아이'는 메가다크라이 ex의 기술 이름이기도 합니다.",
      cards: [
        { id: "m5-mur-darkrai", name: "메가다크라이 ex", rarity: "MUR", tag: "mur", num: "118/081", note: "세트 최상위 레어도 MUR 1종. 세트에서 시세가 가장 높은 카드입니다. 기술 '어비스아이'는 상대 배틀 포켓몬이 특수 상태라면 기절시킵니다." },
        { id: "m5-sar-muku", name: "무쿠", rarity: "SAR", tag: "sar", num: "117/081", note: "트레이너 무쿠의 스페셜 아트. 세트 SAR 가운데 시세 상위권입니다." },
        { id: "m5-sar-gladio", name: "글라디오의 결전", rarity: "SAR", tag: "sar", num: "116/081", note: "글라디오 테마 서포트 카드의 스페셜 아트입니다." },
        { id: "m5-sar-morpeko", name: "모르페코 ex", rarity: "SAR", tag: "sar", num: "115/081", note: "모르페코 ex의 스페셜 아트." },
        { id: "m5-sar-darkrai", name: "메가다크라이 ex", rarity: "SAR", tag: "sar", num: "114/081", note: "MUR과는 다른 일러스트의 스페셜 아트. 세트 SAR 중 두 번째로 시세가 높습니다." },
        { id: "m5-sar-chandelure", name: "메가샹델라 ex", rarity: "SAR", tag: "sar", num: "113/081", note: "메가진화 ex의 스페셜 아트입니다." },
        { id: "m5-sar-zeraora", name: "메가제라오라 ex", rarity: "SAR", tag: "sar", num: "112/081", note: "메가진화 ex의 스페셜 아트입니다." },
        { id: "m5-sr-misty", name: "이슬의 기력", rarity: "SR", tag: "sr", num: "111/081", note: "이슬 테마 서포트의 SR 판입니다." },
        { id: "m5-sr-excadrill", name: "메가몰드류 ex", rarity: "SR", tag: "sr", num: "101/081", note: "메가몰드류 ex의 SR 판." },
        { id: "m5-sr-bangle", name: "브레이브뱅글", rarity: "SR", tag: "sr", num: "106/081", note: "도구 카드의 SR 판입니다." }
      ]
    },
    {
      id: "sv11b",
      mark: "SV11B",
      short: "블랙볼트",
      name: "스칼렛&바이올렛 확장팩 「블랙볼트」",
      code: "SV11B",
      series: "스칼렛&바이올렛",
      release: "2025-08-01",
      packPrice: 2000,
      packsPerBox: 20,
      cardsPerPack: 7,
      boxPrice: 40000,
      unit: "팩",
      total: "174종(기본 86종)",
      summary:
        "1팩 7장·1박스 20팩으로 다른 확장팩과 구성이 다릅니다. BWR 제크로무 ex가 세트 최고가 카드로 꼽힙니다.",
      official: "https://pokemoncard.co.kr/card/797",
      kream: [{ label: "KREAM 한글판", price: 43000, url: "https://kream.co.kr/products/627575" }],
      dexNote:
        "AR이 72종 수록된 세트라 시크릿 카드 비중이 큽니다. 아래는 최고가 카드와 대표 SAR·SR만 골랐습니다.",
      cards: [
        { id: "sv11b-bwr-zekrom", name: "제크로무 ex", rarity: "BWR", tag: "bwr", num: "174/086", note: "세트 유일한 BWR. 세트 최고가 카드입니다." },
        { id: "sv11b-sar-nplan", name: "N의 방안", rarity: "SAR", tag: "sar", num: "173/086", note: "트레이너 서포트 'N의 방안'의 스페셜 아트." },
        { id: "sv11b-sar-genesect", name: "게노세크트 ex", rarity: "SAR", tag: "sar", num: "172/086", note: "게노세크트 ex의 스페셜 아트." },
        { id: "sv11b-sar-excadrill", name: "몰드류 ex", rarity: "SAR", tag: "sar", num: "171/086", note: "몰드류 ex의 스페셜 아트." },
        { id: "sv11b-sar-meloetta", name: "메로엣타 ex", rarity: "SAR", tag: "sar", num: "170/086", note: "메로엣타 ex의 스페셜 아트." },
        { id: "sv11b-sar-zekrom", name: "제크로무 ex", rarity: "SAR", tag: "sar", num: "169/086", note: "BWR과 다른 일러스트의 스페셜 아트 판." },
        { id: "sv11b-sar-kyurem", name: "큐레무 ex", rarity: "SAR", tag: "sar", num: "168/086", note: "큐레무 ex의 스페셜 아트." },
        { id: "sv11b-sar-serperior", name: "샤로다 ex", rarity: "SAR", tag: "sar", num: "167/086", note: "샤로다 ex의 스페셜 아트." },
        { id: "sv11b-sr-nplan", name: "N의 방안", rarity: "SR", tag: "sr", num: "165/086", note: "N의 방안 SR 판. SAR보다 저렴해 덱용으로 많이 찾습니다." },
        { id: "sv11b-ar-cinccino", name: "치라치노", rarity: "AR", tag: "ar", num: "158/086", note: "AR 72종 가운데 하나. 일러스트 감상용으로 인기가 있습니다." }
      ]
    },
    {
      id: "sv10",
      mark: "SV10",
      short: "로켓단의 영광",
      name: "스칼렛&바이올렛 확장팩 「로켓단의 영광」",
      code: "SV10",
      series: "스칼렛&바이올렛",
      release: "2025-06-20",
      packPrice: 1000,
      packsPerBox: 30,
      cardsPerPack: 5,
      boxPrice: 30000,
      unit: "팩",
      total: "132종(기본 98종)",
      summary:
        "로켓단 카드군이 메인인 세트. 정가는 30,000원이지만 KREAM 시세가 세트 가운데 가장 크게 붙었습니다.",
      official: "https://pokemoncard.co.kr/card/785",
      kream: [{ label: "KREAM 한글판", price: 41000, url: "https://kream.co.kr/products/627583" }],
      dexNote:
        "SAR 6종·UR 3종이 수록됩니다. 아래는 SAR 전 종과 대표 UR·RR을 정리한 것입니다.",
      cards: [
        { id: "sv10-sar-mewtwo", name: "로켓단의 뮤츠 ex", rarity: "SAR", tag: "sar", num: "125/098", note: "세트 최고가. 로켓단의 뮤츠 ex 스페셜 아트입니다." },
        { id: "sv10-sar-ariana", name: "로켓단의 아테나", rarity: "SAR", tag: "sar", num: "129/098", note: "로켓단 간부 아테나의 스페셜 아트." },
        { id: "sv10-sar-giovanni", name: "로켓단의 비주기", rarity: "SAR", tag: "sar", num: "128/098", note: "로켓단 보스 비주기의 스페셜 아트." },
        { id: "sv10-sar-crobat", name: "로켓단의 크로뱃 ex", rarity: "SAR", tag: "sar", num: "127/098", note: "로켓단의 크로뱃 ex 스페셜 아트." },
        { id: "sv10-sar-nidoking", name: "로켓단의 니드킹 ex", rarity: "SAR", tag: "sar", num: "126/098", note: "로켓단의 니드킹 ex 스페셜 아트." },
        { id: "sv10-sar-moltres", name: "로켓단의 파이어 ex", rarity: "SAR", tag: "sar", num: "124/098", note: "로켓단이 손에 넣은 전설의 새, 파이어의 스페셜 아트." },
        { id: "sv10-ur-mewtwo", name: "로켓단의 뮤츠 ex", rarity: "UR", tag: "ur", num: "130/098", note: "골드 UR 판. 세트 UR 3종 중 하나입니다." },
        { id: "sv10-ur-crobat", name: "로켓단의 크로뱃 ex", rarity: "UR", tag: "ur", num: "131/098", note: "크로뱃 ex의 골드 UR 판." },
        { id: "sv10-ur-jamming", name: "재밍타워", rarity: "UR", tag: "ur", num: "132/098", note: "스타디움 카드의 골드 UR 판." },
        { id: "sv10-rr-mewtwo", name: "로켓단의 뮤츠 ex", rarity: "RR", tag: "rr", num: "039/098", note: "덱에서 쓰는 기본 더블 레어 판. SAR·UR보다 훨씬 저렴합니다." }
      ]
    },
    {
      id: "sv9a",
      mark: "SV9a",
      short: "열풍의 아레나",
      name: "스칼렛&바이올렛 강화 확장팩 「열풍의 아레나」",
      code: "SV9a",
      series: "스칼렛&바이올렛",
      release: "2025-05-16",
      packPrice: 1000,
      packsPerBox: 30,
      cardsPerPack: 5,
      boxPrice: 30000,
      unit: "팩",
      total: "92종(기본 63종)",
      summary:
        "심향·난천·이슬·페퍼의 포켓몬과 오거폰 가면이 함께 들어간 강화 확장팩입니다. 카드 수가 적어 SAR 5종에 수요가 모입니다.",
      official: "https://pokemoncard.co.kr/card/772",
      kream: [{ label: "KREAM 한글판", price: 33000, url: "https://kream.co.kr/products/627587" }],
      dexNote:
        "번호 표기 63장에 시크릿 29장이 더해진 92종입니다. 아래는 SAR 5종 전부와 대표 AR·UR을 골랐습니다.",
      cards: [
        { id: "sv9a-sar-garchomp", name: "난천의 한카리아스 ex", rarity: "SAR", tag: "sar", num: "087/063", note: "세트 최고가 카드로 꼽힙니다. 난천의 한카리아스 ex 스페셜 아트." },
        { id: "sv9a-sar-hooh", name: "심향의 칠색조 ex", rarity: "SAR", tag: "sar", num: "086/063", note: "심향의 칠색조 ex 스페셜 아트. 세트 시세 2위입니다." },
        { id: "sv9a-sar-mabosstiff", name: "페퍼의 마피티프 ex", rarity: "SAR", tag: "sar", num: "088/063", note: "페퍼의 마피티프 ex 스페셜 아트." },
        { id: "sv9a-sar-adventure", name: "심향의 모험", rarity: "SAR", tag: "sar", num: "089/063", note: "서포트 카드의 스페셜 아트. 심향의 포켓몬과 기본 불꽃 에너지를 최대 3장까지 가져옵니다." },
        { id: "sv9a-sar-yanmega", name: "메가자리 ex", rarity: "SAR", tag: "sar", num: "085/063", note: "메가자리 ex의 스페셜 아트." },
        { id: "sv9a-ar-psyduck", name: "이슬의 고라파덕", rarity: "AR", tag: "ar", num: "071/063", note: "AR 12종 중 하나. 가격은 낮지만 일러스트 인기가 많은 카드입니다." },
        { id: "sv9a-ar-lapras", name: "이슬의 라프라스", rarity: "AR", tag: "ar", num: "072/063", note: "이슬 테마 AR." },
        { id: "sv9a-ur-garchomp", name: "난천의 한카리아스 ex", rarity: "UR", tag: "ur", num: "091/063", note: "한카리아스 ex의 골드 UR 판." },
        { id: "sv9a-ur-hooh", name: "심향의 칠색조 ex", rarity: "UR", tag: "ur", num: "090/063", note: "칠색조 ex의 골드 UR 판." },
        { id: "sv9a-ur-levincia", name: "누룩스시티", rarity: "UR", tag: "ur", num: "092/063", note: "스타디움 카드의 골드 UR 판." }
      ]
    },
    {
      id: "sv9",
      mark: "SV9",
      short: "배틀 파트너즈",
      name: "스칼렛&바이올렛 확장팩 「배틀파트너즈」",
      code: "SV9",
      series: "스칼렛&바이올렛",
      release: "2025-03-21",
      packPrice: 1000,
      packsPerBox: 30,
      cardsPerPack: 5,
      boxPrice: 30000,
      unit: "팩",
      total: "132종(기본 100종)",
      summary:
        "N·릴리에·호브·모야모의 포켓몬이 중심인 세트. 1팩 1,000원으로 부담이 가장 적어 입문용으로 많이 선택됩니다.",
      official: "https://pokemoncard.co.kr/card/731",
      kream: [{ label: "KREAM 한글판", price: 34000, url: "https://kream.co.kr/products/476611" }],
      dexNote:
        "SAR 6종·UR 4종이 수록됩니다. 아래는 SAR 6종과 대표 SR·RR을 정리한 것입니다.",
      cards: [
        { id: "sv9-sar-zoroark", name: "N의 조로아크 ex", rarity: "SAR", tag: "sar", num: "127/100", note: "세트 대표 체이스. N의 조로아크 ex 스페셜 아트입니다." },
        { id: "sv9-sar-clefairy", name: "릴리에의 삐삐 ex", rarity: "SAR", tag: "sar", num: "126/100", note: "릴리에의 삐삐 ex 스페셜 아트. SAR 중 시세 상위권입니다." },
        { id: "sv9-sar-zacian", name: "호브의 자시안 ex", rarity: "SAR", tag: "sar", num: "128/100", note: "호브의 자시안 ex 스페셜 아트." },
        { id: "sv9-sar-salamence", name: "보만다 ex", rarity: "SAR", tag: "sar", num: "129/100", note: "보만다 ex 스페셜 아트. 배틀에서도 쓰는 카드입니다." },
        { id: "sv9-sar-bellibolt", name: "모야모의 찌리배리 ex", rarity: "SAR", tag: "sar", num: "125/100", note: "모야모의 찌리배리 ex 스페셜 아트." },
        { id: "sv9-sar-volcanion", name: "볼케니온 ex", rarity: "SAR", tag: "sar", num: "124/100", note: "볼케니온 ex 스페셜 아트." },
        { id: "sv9-sr-zoroark", name: "N의 조로아크 ex", rarity: "SR", tag: "sr", num: "117/100", note: "SAR보다 저렴한 SR 판. 덱용 수요가 있습니다." },
        { id: "sv9-sr-brock", name: "웅의 스카우트", rarity: "SR", tag: "sr", num: "123/100", note: "트레이너 서포트의 SR 판." },
        { id: "sv9-sr-iris", name: "아이리스의 투지", rarity: "SR", tag: "sr", num: "122/100", note: "트레이너 서포트의 SR 판." },
        { id: "sv9-ur-spiky", name: "스파이크 에너지", rarity: "UR", tag: "ur", num: "132/100", note: "특수 에너지 카드의 골드 UR 판." },
        { id: "sv9-rr-zoroark", name: "N의 조로아크 ex", rarity: "RR", tag: "rr", num: "061/100", note: "덱에서 쓰는 기본 더블 레어 판." }
      ]
    },
    {
      id: "sv8a",
      mark: "SV8a",
      short: "테라스탈 페스타 ex",
      name: "스칼렛&바이올렛 하이클래스팩 「테라스탈 페스타 ex」",
      code: "SV8a",
      series: "스칼렛&바이올렛",
      release: "2025-01-22",
      packPrice: 5000,
      packsPerBox: 10,
      cardsPerPack: 10,
      boxPrice: 50000,
      unit: "팩",
      total: "237종(기본 187종)",
      summary:
        "이브이와 진화형 8종의 SAR 9장이 세트 가치를 이끄는 하이클래스팩. 1팩 10장·1상자 10팩으로 팩당 단가가 가장 높습니다.",
      official: "https://pokemoncard.co.kr/card/708",
      kream: [{ label: "KREAM 한글판", price: 67000, url: "https://kream.co.kr/products/430328" }],
      dexNote:
        "SAR 44종이 수록된 대형 세트라, 시세 상위 이브이 계열과 대표 카드만 골랐습니다. 번호는 한글판 SV8a 기준입니다.",
      cards: [
        { id: "sv8a-sar-umbreon", name: "블래키 ex", rarity: "SAR", tag: "sar", num: "217/187", note: "이브이 진화형 SAR 가운데 최고가. 세트 시세 1위 카드입니다." },
        { id: "sv8a-sar-sylveon", name: "님피아 ex", rarity: "SAR", tag: "sar", num: "212/187", note: "세트 시세 2위. 님피아 ex 스페셜 아트." },
        { id: "sv8a-sar-leafeon", name: "리피아 ex", rarity: "SAR", tag: "sar", num: "200/187", note: "리피아 ex 스페셜 아트. 이브이 계열 SAR 9장 중 하나." },
        { id: "sv8a-sar-espeon", name: "에브이 ex", rarity: "SAR", tag: "sar", num: "211/187", note: "에브이 ex 스페셜 아트." },
        { id: "sv8a-sar-vaporeon", name: "샤미드 ex", rarity: "SAR", tag: "sar", num: "205/187", note: "샤미드 ex 스페셜 아트." },
        { id: "sv8a-sar-glaceon", name: "글레이시아 ex", rarity: "SAR", tag: "sar", num: "206/187", note: "글레이시아 ex 스페셜 아트." },
        { id: "sv8a-sar-flareon", name: "부스터 ex", rarity: "SAR", tag: "sar", num: "202/187", note: "부스터 ex 스페셜 아트." },
        { id: "sv8a-sar-jolteon", name: "쥬피썬더 ex", rarity: "SAR", tag: "sar", num: "209/187", note: "쥬피썬더 ex 스페셜 아트." },
        { id: "sv8a-sar-eevee", name: "이브이 ex", rarity: "SAR", tag: "sar", num: "223/187", note: "이브이 본체의 스페셜 아트. 같은 카드가 223·224 두 종류로 수록됩니다." },
        { id: "sv8a-sar-moon", name: "고동치는달 ex", rarity: "SAR", tag: "sar", num: "218/187", note: "고동치는달 ex 스페셜 아트. 이브이 계열 다음으로 시세가 높습니다." },
        { id: "sv8a-sar-terapagos", name: "테라파고스 ex", rarity: "SAR", tag: "sar", num: "226/187", note: "테라파고스 ex 스페셜 아트." },
        { id: "sv8a-sar-ceruledge", name: "파라블레이즈 ex", rarity: "SAR", tag: "sar", num: "203/187", note: "파라블레이즈 ex 스페셜 아트." },
        { id: "sv8a-sar-janine", name: "도희의 비기", rarity: "SAR", tag: "sar", num: "228/187", note: "트레이너 서포트의 스페셜 아트." },
        { id: "sv8a-ur-pikachu", name: "피카츄 ex", rarity: "UR", tag: "ur", num: "236/187", note: "골드 UR. 세트 UR 5종 가운데 하나입니다." }
      ]
    },
    {
      id: "sv8",
      mark: "SV8",
      short: "초전 브레이커",
      name: "스칼렛&바이올렛 확장팩 「초전브레이커」",
      code: "SV8",
      series: "스칼렛&바이올렛",
      release: "2024-11-27",
      packPrice: 1000,
      packsPerBox: 30,
      cardsPerPack: 5,
      boxPrice: 30000,
      unit: "팩",
      total: "138종(기본 106종)",
      summary:
        "전기 타입이 테마인 확장팩. 피카츄 ex SAR이 세트 최고가로 꼽히고, 출시 2년이 지난 지금도 시세가 정가 위에 있습니다.",
      official: "https://pokemoncard.co.kr/card/675",
      kream: [{ label: "KREAM 한글판", price: 41000, url: "https://kream.co.kr/products/432254" }],
      dexNote:
        "SAR 6종·UR 3종이 수록됩니다. 아래는 SAR 전 종과 UR 3종을 정리한 것입니다.",
      cards: [
        { id: "sv8-sar-pikachu", name: "피카츄 ex", rarity: "SAR", tag: "sar", num: "132/106", note: "세트 최고가. SAR 가운데 시세가 가장 높습니다." },
        { id: "sv8-sar-milotic", name: "밀로틱 ex", rarity: "SAR", tag: "sar", num: "131/106", note: "밀로틱 ex 스페셜 아트. 세트 시세 2위권입니다." },
        { id: "sv8-sar-hydreigon", name: "삼삼드래 ex", rarity: "SAR", tag: "sar", num: "133/106", note: "삼삼드래 ex 스페셜 아트." },
        { id: "sv8-sar-grusha", name: "규리의 눈빛", rarity: "SAR", tag: "sar", num: "134/106", note: "트레이너 서포트의 스페셜 아트." },
        { id: "sv8-sar-citron", name: "시트론의 재치", rarity: "SAR", tag: "sar", num: "135/106", note: "트레이너 서포트의 스페셜 아트." },
        { id: "sv8-sar-ironhands", name: "아이앤트 ex", rarity: "SAR", tag: "sar", num: "130/106", note: "아이앤트 ex 스페셜 아트." },
        { id: "sv8-ur-pikachu", name: "피카츄 ex", rarity: "UR", tag: "ur", num: "136/106", note: "피카츄 ex의 골드 UR 판. 세트 UR 3종 중 하나입니다." },
        { id: "sv8-ur-nightstretcher", name: "밤의 들것", rarity: "UR", tag: "ur", num: "137/106", note: "도구 카드의 골드 UR 판." },
        { id: "sv8-ur-gravity", name: "그래비티 마운틴", rarity: "UR", tag: "ur", num: "138/106", note: "스타디움 카드의 골드 UR 판." }
      ]
    },
    {
      id: "starter",
      mark: "DECK",
      short: "스타터 세트",
      name: "MEGA 스타터 세트 ex 「이브이 ex」",
      code: "구축덱",
      series: "MEGA",
      release: "2026-09-30",
      packPrice: 17000,
      packsPerBox: 1,
      cardsPerPack: 60,
      boxPrice: 17000,
      unit: "세트",
      total: "카드 60장(덱 고정)",
      summary:
        "덱 60장과 데미지 카운터·플레이매트·동전이 한 번에 들어 있는 구축덱입니다. 확장팩과 달리 팩을 뜯는 상품이 아닙니다.",
      official: "https://pokemoncard.co.kr/card/966",
      kream: [{ label: "KREAM 한글판", price: 20000, url: "https://kream.co.kr/products/1109235" }],
      dexNote:
        "구축덱은 팩이 아니라 덱 구성이 정해진 상품이라 레어도 대신 덱 구성 카드로 표시합니다. 카드 60장 전체가 아니라 대표 카드만 실었습니다.",
      cards: [
        { id: "deck-eevee", name: "이브이 ex", rarity: "덱", tag: "deck", note: "덱의 중심 카드. 60장 덱에 들어 있습니다." },
        { id: "deck-jolteon", name: "쥬피썬더", rarity: "덱", tag: "deck", note: "전기 타입 진화 라인의 카드입니다." },
        { id: "deck-pawmot", name: "빠르모트", rarity: "덱", tag: "deck", note: "빠모·빠모트로 이어지는 진화 라인의 최종 진화." },
        { id: "deck-miraidon", name: "미라이돈", rarity: "덱", tag: "deck", note: "전기 타입 어태커로 쓰이는 카드입니다." },
        { id: "deck-tauros", name: "켄타로스", rarity: "덱", tag: "deck", note: "무색 타입 어태커." },
        { id: "deck-lillie", name: "릴리에의 결심", rarity: "덱", tag: "deck", note: "서포트 카드. 패를 정리할 때 씁니다." },
        { id: "deck-boss", name: "보스의 지령", rarity: "덱", tag: "deck", note: "서포트 카드. 상대 벤치 포켓몬을 끌어옵니다." },
        { id: "deck-judge", name: "저지맨", rarity: "덱", tag: "deck", note: "서포트 카드. 서로 패를 4장으로 다시 뽑습니다." },
        { id: "deck-rare-candy", name: "이상한사탕", rarity: "덱", tag: "deck", note: "도구 카드. 진화를 한 단계 건너뜁니다." },
        { id: "deck-ultra-ball", name: "하이퍼볼", rarity: "덱", tag: "deck", note: "도구 카드. 패 2장을 버리고 포켓몬을 찾습니다." },
        { id: "deck-dawn", name: "빛나", rarity: "덱", tag: "deck", note: "서포트 카드." },
        { id: "deck-lightning", name: "기본 번개 에너지", rarity: "덱", tag: "deck", note: "덱의 기본 에너지." }
      ]
    }
  ];

  /* ------------------------------------------------------------- 일정 */
  var timeline = [
    {
      date: "2026-09-08 ~ 09-13",
      title: "확장팩 1차 구매권 추첨",
      body: "포켓몬스토어 온라인 · 1인 1계정 1회 · 1박스 70,000원",
      tag: "추첨",
      state: "done"
    },
    {
      date: "2026-09-16",
      title: "30th CELEBRATION 정식 발매",
      body: "전 세계 동시 발매 · 1팩 3,500원 / 1박스 70,000원",
      tag: "발매",
      state: "done"
    },
    {
      date: "2026-09-29 ~ 10-05",
      title: "FUTURISTIC BOX 추첨",
      body: "275,000원 · 10/7 발표 · 10/14 이후 순차 배송",
      tag: "추첨",
      state: "done"
    },
    {
      date: "2026-10-01",
      title: "세븐일레븐 판매 시작",
      body: "1~5일 1차 공급 물량의 80% 판매 · 추가 물량 준비",
      tag: "편의점",
      state: "done"
    },
    {
      date: "2026-10-19 ~ 10-25",
      title: "확장팩 2차 구매권 추첨",
      body: "10/27 발표 · 10/30 자정까지 결제 · 11/2 이후 순차 배송",
      tag: "추첨",
      state: "done"
    },
    {
      date: "2026-10-24",
      title: "CU 매장 입고 시작",
      body: "10/7부터 점포별 예약 발주 → 10/24부터 매장 입고",
      tag: "편의점",
      state: "done"
    },
    {
      date: "2026-11-17",
      title: "현재 — 다음 추첨·재입고 공지 대기",
      body: "새 회차 공지는 포켓몬 카드 게임 공지와 30주년 특설 페이지에서 확인",
      tag: "진행 중",
      state: "now"
    },
    {
      date: "미정",
      title: "3차 추첨 또는 재입고",
      body: "공식 공지 전까지 일정 확정 없음 · 포켓몬카드모아가 공지 확인처를 안내",
      tag: "예정",
      state: "next"
    }
  ];

  var weekdayGuide = [
    { day: "월", focus: "온라인 공지 확인", detail: "공식 스토어·카드샵 재입고 알림을 켜두고, 주말에 빠진 물량이 풀리는지 확인", place: "온라인" },
    { day: "화", focus: "이마트·롯데마트 등 완구코너", detail: "오전에 진열이 도는 편이라 점심 전 방문이 유리", place: "마트" },
    { day: "수", focus: "이마트·롯데마트·토이저러스", detail: "수·목 오전 진열 빈도가 높다는 후기가 많음(공식 아님)", place: "마트" },
    { day: "목", focus: "카드샵·자판기", detail: "주말 물량을 미리 받는 곳이 있어 카드샵 문의 가치가 큼", place: "카드샵" },
    { day: "금", focus: "편의점 주말 물량", detail: "퇴근 시간 이후 빠르게 소진 · 오전~오후 초반이 승부", place: "편의점" },
    { day: "토", focus: "오픈런 주의", detail: "인기 매장은 대기 발생 · 방문 전 전화로 재고 확인", place: "전체" },
    { day: "일", focus: "편의점 위주", detail: "카드샵 휴무가 많아 편의점·자판기로 범위를 좁히기", place: "편의점" }
  ];

  var recentStock = [
    { when: "11-17 09:40", where: "GS25 환호공원점", what: "30th 낱팩 6개 확인", type: "in", region: "포항 북구" },
    { when: "11-17 09:15", where: "세븐일레븐 포항해맞이점", what: "재고 0개 확인", type: "none", region: "포항 북구" },
    { when: "11-16 18:20", where: "CU 포항양덕점", what: "30th 낱팩 입고 제보", type: "in", region: "포항 북구" },
    { when: "11-16 14:05", where: "이마트24 포항양덕점", what: "30th 낱팩 품절", type: "none", region: "포항 북구" },
    { when: "11-16 11:30", where: "카드샵 포항TCG", what: "박스 1인 1박스 제한", type: "check", region: "포항 북구" },
    { when: "11-15 16:10", where: "롯데마트 포항점 자판기", what: "낱팩 일부 남음(확인 필요)", type: "check", region: "포항 북구" }
  ];

  /* ------------------------------------------------------- 입고 캘린더 */
  var calendar = {
    year: 2026,
    month: 12,
    firstWeekday: 2, // 2026-12-01 = 화요일
    days: 31,
    today: 2,
    marks: {
      3: ["cvs"], 5: ["mart"], 10: ["shop"], 12: ["cvs", "mart"],
      17: ["cvs"], 19: ["mart"], 24: ["cvs"], 26: ["shop"], 28: ["mart"]
    }
  };

  /* 지역 메타데이터: id · 이름 · 시/도 · 시군구 · 동네 · 좌표 · 20km 허용 여부 */
  /* allow20: false = 도심(5km까지) / true = 지방·외곽(20km까지)
     ── 2026-11-20 전국 확장: 처음 56개 거점(README 의 「55개 지역」)은 id·좌표·allow20 을
        한 글자도 바꾸지 않고 그대로 두고, 빠져 있던 시·군·구를 뒤에 덧붙였다.
        합계 232개 항목 = 전국 230개 기초자치단체 전부 + 거점이 둘인 서울 종로(광화문·명동)와
        포항(북구·남구). 좌표는 각 시·군·구청(대표 중심지)을 Nominatim(OpenStreetMap)으로
        확인해 소수점 5자리까지 넣었다.
        allow20 기준: 서울·부산·대구·인천·광주·대전·울산의 구(도심)와 서울 생활권에 붙은
        경기 도심 시(수원·성남·용인·고양·부천·안양·광명·과천·구리·하남·군포·시흥·의왕)는 false,
        그 밖의 시·군(지방 중소도시·군 지역)은 true.
        2026-07-01 인천 「2군 9구」 개편(중구 내륙+동구→제물포구, 중구 영종→영종구,
        서구→서해구·검단구)을 반영해 인천은 11개 구·군이다. 옛 이름은 label 에 남겨
        「중구」·「서구」로도 검색된다. 옹진군은 군청이 미추홀구에 있어 섬 지역 대표
        중심지인 백령면을 좌표로 썼다. */
  var regions = [
    /* 첫 화면 기본값 — 서울 광화문 */
    { id: "seoul-gwanghwamun", name: "서울 · 종로 · 광화문", short: "서울 종로 광화문", label: "광화문", province: "서울", district: "종로 · 광화문", lat: 37.5759, lng: 126.9768, zoom: 15, allow20: false },
    { id: "seoul-gangnam", name: "서울 · 강남 · 역삼", short: "서울 강남 역삼", label: "역삼동", province: "서울", district: "강남 · 역삼", lat: 37.49988, lng: 127.03856, zoom: 15, allow20: false },
    { id: "seoul-hongdae", name: "서울 · 홍대 · 마포", short: "서울 홍대 마포", label: "서교동", province: "서울", district: "홍대 · 마포", lat: 37.55507, lng: 126.92382, zoom: 15, allow20: false },
    { id: "seoul-nowon", name: "서울 · 노원 · 강북", short: "서울 노원 강북", label: "상계동", province: "서울", district: "노원 · 강북", lat: 37.66727, lng: 127.07242, zoom: 15, allow20: false },
    { id: "seoul-jamsil", name: "서울 · 잠실 · 송파", short: "서울 잠실 송파", label: "잠실동", province: "서울", district: "잠실 · 송파", lat: 37.51228, lng: 127.0856, zoom: 15, allow20: false },
    { id: "seoul-yeouido", name: "서울 · 여의도 · 영등포", short: "서울 여의도 영등포", label: "여의도동", province: "서울", district: "여의도 · 영등포", lat: 37.52846, lng: 126.93005, zoom: 15, allow20: false },
    { id: "seoul-jongno", name: "서울 · 종로 · 명동", short: "서울 종로 명동", label: "명동", province: "서울", district: "종로 · 명동", lat: 37.56131, lng: 126.98509, zoom: 15, allow20: false },
    { id: "busan-seomyeon", name: "부산 · 서면 · 부산진", short: "부산 서면 부산진", label: "부전동", province: "부산", district: "서면 · 부산진", lat: 35.157, lng: 129.05858, zoom: 15, allow20: false },
    { id: "busan-haeundae", name: "부산 · 해운대", short: "부산 해운대", label: "우동", province: "부산", district: "해운대", lat: 35.16184, lng: 129.14278, zoom: 15, allow20: false },
    { id: "busan-nampo", name: "부산 · 남포 · 중구", short: "부산 남포 중구", label: "남포동", province: "부산", district: "남포 · 중구", lat: 35.0976, lng: 129.03064, zoom: 15, allow20: false },
    { id: "busan-sasang", name: "부산 · 사상 · 북구", short: "부산 사상 북구", label: "괘법동", province: "부산", district: "사상 · 북구", lat: 35.16249, lng: 128.989, zoom: 15, allow20: false },
    { id: "daegu-dongseongro", name: "대구 · 동성로 · 중구", short: "대구 동성로 중구", label: "동성로", province: "대구", district: "동성로 · 중구", lat: 35.87297, lng: 128.59583, zoom: 15, allow20: false },
    { id: "daegu-suseong", name: "대구 · 수성구", short: "대구 수성구", label: "범어동", province: "대구", district: "수성구", lat: 35.85709, lng: 128.63264, zoom: 15, allow20: false },
    { id: "daegu-dalseo", name: "대구 · 달서구", short: "대구 달서구", label: "상인동", province: "대구", district: "달서구", lat: 35.81713, lng: 128.54372, zoom: 15, allow20: false },
    { id: "incheon-songdo", name: "인천 · 송도 · 연수", short: "인천 송도 연수", label: "송도동", province: "인천", district: "송도 · 연수", lat: 37.38515, lng: 126.64574, zoom: 15, allow20: false },
    { id: "incheon-bupyeong", name: "인천 · 부평", short: "인천 부평", label: "부평동", province: "인천", district: "부평", lat: 37.4907, lng: 126.72382, zoom: 15, allow20: false },
    { id: "incheon-guweol", name: "인천 · 구월 · 남동", short: "인천 구월 남동", label: "구월동", province: "인천", district: "구월 · 남동", lat: 37.44739, lng: 126.70629, zoom: 15, allow20: false },
    { id: "gwangju-chungjangro", name: "광주 · 충장로 · 동구", short: "광주 충장로 동구", label: "충장로", province: "광주", district: "충장로 · 동구", lat: 35.1507, lng: 126.91366, zoom: 15, allow20: false },
    { id: "gwangju-sangmu", name: "광주 · 상무 · 서구", short: "광주 상무 서구", label: "치평동", province: "광주", district: "상무 · 서구", lat: 35.15276, lng: 126.84499, zoom: 15, allow20: false },
    { id: "daejeon-dunsan", name: "대전 · 둔산 · 서구", short: "대전 둔산 서구", label: "둔산동", province: "대전", district: "둔산 · 서구", lat: 36.35607, lng: 127.39066, zoom: 15, allow20: false },
    { id: "daejeon-yuseong", name: "대전 · 유성구", short: "대전 유성구", label: "봉명동", province: "대전", district: "유성구", lat: 36.35373, lng: 127.34498, zoom: 15, allow20: false },
    { id: "ulsan-samsan", name: "울산 · 삼산 · 남구", short: "울산 삼산 남구", label: "삼산동", province: "울산", district: "삼산 · 남구", lat: 35.54126, lng: 129.34388, zoom: 15, allow20: false },
    { id: "ulsan-junggu", name: "울산 · 중구", short: "울산 중구", label: "성남동", province: "울산", district: "중구", lat: 35.55284, lng: 129.31823, zoom: 15, allow20: false },
    { id: "sejong-boram", name: "세종 · 세종시청 · 보람동", short: "세종 세종시청 보람동", label: "보람동", province: "세종", district: "세종시청 · 보람동", lat: 36.47771, lng: 127.28983, zoom: 15, allow20: true },
    { id: "gyeonggi-suwon", name: "경기 · 수원 · 영통", short: "경기 수원 영통", label: "영통동", province: "경기", district: "수원 · 영통", lat: 37.25471, lng: 127.07193, zoom: 15, allow20: false },
    { id: "gyeonggi-seongnam", name: "경기 · 성남 · 판교", short: "경기 성남 판교", label: "판교동", province: "경기", district: "성남 · 판교", lat: 37.38995, lng: 127.09859, zoom: 15, allow20: false },
    { id: "gyeonggi-yongin", name: "경기 · 용인 · 수지", short: "경기 용인 수지", label: "수지구", province: "경기", district: "용인 · 수지", lat: 37.32229, lng: 127.09721, zoom: 15, allow20: false },
    { id: "gyeonggi-goyang", name: "경기 · 고양 · 일산", short: "경기 고양 일산", label: "일산동구", province: "경기", district: "고양 · 일산", lat: 37.6495, lng: 126.76539, zoom: 15, allow20: false },
    { id: "gyeonggi-bucheon", name: "경기 · 부천", short: "경기 부천", label: "부천시", province: "경기", district: "부천", lat: 37.50144, lng: 126.76601, zoom: 15, allow20: false },
    { id: "gyeonggi-hwaseong", name: "경기 · 화성 · 동탄", short: "경기 화성 동탄", label: "동탄", province: "경기", district: "화성 · 동탄", lat: 37.20641, lng: 127.07216, zoom: 15, allow20: true },
    { id: "gyeonggi-pyeongtaek", name: "경기 · 평택", short: "경기 평택", label: "평택시", province: "경기", district: "평택", lat: 36.9925, lng: 127.11272, zoom: 15, allow20: true },
    { id: "gyeonggi-uijeongbu", name: "경기 · 의정부", short: "경기 의정부", label: "의정부시", province: "경기", district: "의정부", lat: 37.73807, lng: 127.03397, zoom: 15, allow20: true },
    { id: "gangwon-chuncheon", name: "강원 · 춘천", short: "강원 춘천", label: "춘천시", province: "강원", district: "춘천", lat: 37.88106, lng: 127.72976, zoom: 15, allow20: true },
    { id: "gangwon-wonju", name: "강원 · 원주", short: "강원 원주", label: "단계동", province: "강원", district: "원주", lat: 37.35256, lng: 127.93427, zoom: 15, allow20: true },
    { id: "gangwon-gangneung", name: "강원 · 강릉", short: "강원 강릉", label: "강릉시", province: "강원", district: "강릉", lat: 37.75253, lng: 128.87595, zoom: 15, allow20: true },
    { id: "chungbuk-cheongju", name: "충북 · 청주", short: "충북 청주", label: "성안동", province: "충북", district: "청주", lat: 36.64246, lng: 127.48904, zoom: 15, allow20: true },
    { id: "chungbuk-chungju", name: "충북 · 충주", short: "충북 충주", label: "충주시", province: "충북", district: "충주", lat: 36.99073, lng: 127.92599, zoom: 15, allow20: true },
    { id: "chungnam-cheonan", name: "충남 · 천안", short: "충남 천안", label: "불당동", province: "충남", district: "천안", lat: 36.81197, lng: 127.10897, zoom: 15, allow20: true },
    { id: "chungnam-asan", name: "충남 · 아산", short: "충남 아산", label: "온천동", province: "충남", district: "아산", lat: 36.78994, lng: 127.00256, zoom: 15, allow20: true },
    { id: "jeonbuk-jeonju", name: "전북 · 전주", short: "전북 전주", label: "효자동", province: "전북", district: "전주", lat: 35.80455, lng: 127.11226, zoom: 15, allow20: true },
    { id: "jeonbuk-iksan", name: "전북 · 익산", short: "전북 익산", label: "익산시", province: "전북", district: "익산", lat: 35.94793, lng: 126.9578, zoom: 15, allow20: true },
    { id: "jeonbuk-gunsan", name: "전북 · 군산", short: "전북 군산", label: "군산시", province: "전북", district: "군산", lat: 35.968, lng: 126.7369, zoom: 15, allow20: true },
    { id: "jeonnam-suncheon", name: "전남 · 순천", short: "전남 순천", label: "순천시", province: "전남", district: "순천", lat: 34.95055, lng: 127.4873, zoom: 15, allow20: true },
    { id: "jeonnam-yeosu", name: "전남 · 여수", short: "전남 여수", label: "여수시", province: "전남", district: "여수", lat: 34.75463, lng: 127.65986, zoom: 15, allow20: true },
    { id: "jeonnam-mokpo", name: "전남 · 목포", short: "전남 목포", label: "목포시", province: "전남", district: "목포", lat: 34.79033, lng: 126.38475, zoom: 15, allow20: true },
    { id: "pohang-north", name: "경북 · 포항 · 북구", short: "경북 포항 북구", label: "환호동", province: "경북", district: "포항 · 북구", lat: 36.0662, lng: 129.394, zoom: 15, allow20: true },
    { id: "pohang-south", name: "경북 · 포항 · 남구", short: "경북 포항 남구", label: "이동", province: "경북", district: "포항 · 남구", lat: 36.03273, lng: 129.33032, zoom: 15, allow20: true },
    { id: "gyeongbuk-gyeongju", name: "경북 · 경주", short: "경북 경주", label: "성건동", province: "경북", district: "경주", lat: 35.85571, lng: 129.19366, zoom: 15, allow20: true },
    { id: "gyeongbuk-gumi", name: "경북 · 구미", short: "경북 구미", label: "원평동", province: "경북", district: "구미", lat: 36.12686, lng: 128.34196, zoom: 15, allow20: true },
    { id: "gyeongbuk-andong", name: "경북 · 안동", short: "경북 안동", label: "안동시", province: "경북", district: "안동", lat: 36.56349, lng: 128.72608, zoom: 15, allow20: true },
    { id: "gyeongnam-changwon", name: "경남 · 창원 · 성산", short: "경남 창원 성산", label: "상남동", province: "경남", district: "창원 · 성산", lat: 35.21831, lng: 128.68951, zoom: 15, allow20: true },
    { id: "gyeongnam-gimhae", name: "경남 · 김해", short: "경남 김해", label: "내외동", province: "경남", district: "김해", lat: 35.2352, lng: 128.86462, zoom: 15, allow20: true },
    { id: "gyeongnam-jinju", name: "경남 · 진주", short: "경남 진주", label: "중앙동", province: "경남", district: "진주", lat: 35.19839, lng: 128.09104, zoom: 15, allow20: true },
    { id: "gyeongnam-yangsan", name: "경남 · 양산", short: "경남 양산", label: "물금읍", province: "경남", district: "양산", lat: 35.31022, lng: 128.98654, zoom: 15, allow20: true },
    { id: "jeju-jejusi", name: "제주 · 제주시", short: "제주 제주시", label: "이도동", province: "제주", district: "제주시", lat: 33.5059, lng: 126.5278, zoom: 15, allow20: true },
    { id: "jeju-seogwipo", name: "제주 · 서귀포시", short: "제주 서귀포시", label: "서귀포시", province: "제주", district: "서귀포시", lat: 33.25285, lng: 126.56103, zoom: 15, allow20: true },

    /* ── 서울 19곳 추가 */
    { id: "seoul-junggu", name: "서울 · 중구", short: "서울 중구", label: "중구", province: "서울", district: "중구", lat: 37.56376, lng: 126.99757, zoom: 15, allow20: false },
    { id: "seoul-yongsan", name: "서울 · 용산구", short: "서울 용산구", label: "용산구", province: "서울", district: "용산구", lat: 37.53258, lng: 126.99042, zoom: 15, allow20: false },
    { id: "seoul-seongdong", name: "서울 · 성동구", short: "서울 성동구", label: "성동구", province: "서울", district: "성동구", lat: 37.56347, lng: 127.0369, zoom: 15, allow20: false },
    { id: "seoul-gwangjin", name: "서울 · 광진구", short: "서울 광진구", label: "광진구", province: "서울", district: "광진구", lat: 37.53632, lng: 127.0878, zoom: 15, allow20: false },
    { id: "seoul-dongdaemun", name: "서울 · 동대문구", short: "서울 동대문구", label: "동대문구", province: "서울", district: "동대문구", lat: 37.57431, lng: 127.04004, zoom: 15, allow20: false },
    { id: "seoul-jungnang", name: "서울 · 중랑구", short: "서울 중랑구", label: "중랑구", province: "서울", district: "중랑구", lat: 37.60648, lng: 127.09283, zoom: 15, allow20: false },
    { id: "seoul-seongbuk", name: "서울 · 성북구", short: "서울 성북구", label: "성북구", province: "서울", district: "성북구", lat: 37.58944, lng: 127.01673, zoom: 15, allow20: false },
    { id: "seoul-gangbuk", name: "서울 · 강북구", short: "서울 강북구", label: "강북구", province: "서울", district: "강북구", lat: 37.63972, lng: 127.02569, zoom: 15, allow20: false },
    { id: "seoul-dobong", name: "서울 · 도봉구", short: "서울 도봉구", label: "도봉구", province: "서울", district: "도봉구", lat: 37.66872, lng: 127.0473, zoom: 15, allow20: false },
    { id: "seoul-eunpyeong", name: "서울 · 은평구", short: "서울 은평구", label: "은평구", province: "서울", district: "은평구", lat: 37.60278, lng: 126.92918, zoom: 15, allow20: false },
    { id: "seoul-seodaemun", name: "서울 · 서대문구", short: "서울 서대문구", label: "서대문구", province: "서울", district: "서대문구", lat: 37.57836, lng: 126.93613, zoom: 15, allow20: false },
    { id: "seoul-yangcheon", name: "서울 · 양천구", short: "서울 양천구", label: "양천구", province: "서울", district: "양천구", lat: 37.51711, lng: 126.86677, zoom: 15, allow20: false },
    { id: "seoul-gangseo", name: "서울 · 강서구", short: "서울 강서구", label: "강서구", province: "서울", district: "강서구", lat: 37.55108, lng: 126.84956, zoom: 15, allow20: false },
    { id: "seoul-guro", name: "서울 · 구로구", short: "서울 구로구", label: "구로구", province: "서울", district: "구로구", lat: 37.49544, lng: 126.88732, zoom: 15, allow20: false },
    { id: "seoul-geumcheon", name: "서울 · 금천구", short: "서울 금천구", label: "금천구", province: "서울", district: "금천구", lat: 37.4569, lng: 126.89538, zoom: 15, allow20: false },
    { id: "seoul-dongjak", name: "서울 · 동작구", short: "서울 동작구", label: "동작구", province: "서울", district: "동작구", lat: 37.50422, lng: 126.94022, zoom: 15, allow20: false },
    { id: "seoul-gwanak", name: "서울 · 관악구", short: "서울 관악구", label: "관악구", province: "서울", district: "관악구", lat: 37.47829, lng: 126.95149, zoom: 15, allow20: false },
    { id: "seoul-seocho", name: "서울 · 서초구", short: "서울 서초구", label: "서초구", province: "서울", district: "서초구", lat: 37.48365, lng: 127.03271, zoom: 15, allow20: false },
    { id: "seoul-gangdong", name: "서울 · 강동구", short: "서울 강동구", label: "강동구", province: "서울", district: "강동구", lat: 37.53014, lng: 127.12384, zoom: 15, allow20: false },

    /* ── 부산 12곳 추가 */
    { id: "busan-seo", name: "부산 · 서구", short: "부산 서구", label: "서구", province: "부산", district: "서구", lat: 35.09778, lng: 129.02366, zoom: 15, allow20: false },
    { id: "busan-dong", name: "부산 · 동구", short: "부산 동구", label: "동구", province: "부산", district: "동구", lat: 35.12936, lng: 129.04531, zoom: 15, allow20: false },
    { id: "busan-yeongdo", name: "부산 · 영도구", short: "부산 영도구", label: "영도구", province: "부산", district: "영도구", lat: 35.09125, lng: 129.06789, zoom: 15, allow20: false },
    { id: "busan-dongnae", name: "부산 · 동래구", short: "부산 동래구", label: "동래구", province: "부산", district: "동래구", lat: 35.19642, lng: 129.09357, zoom: 15, allow20: false },
    { id: "busan-nam", name: "부산 · 남구", short: "부산 남구", label: "남구", province: "부산", district: "남구", lat: 35.13654, lng: 129.08442, zoom: 15, allow20: false },
    { id: "busan-saha", name: "부산 · 사하구", short: "부산 사하구", label: "사하구", province: "부산", district: "사하구", lat: 35.103, lng: 128.97504, zoom: 15, allow20: false },
    { id: "busan-geumjeong", name: "부산 · 금정구", short: "부산 금정구", label: "금정구", province: "부산", district: "금정구", lat: 35.24241, lng: 129.09318, zoom: 15, allow20: false },
    { id: "busan-gangseo", name: "부산 · 강서구", short: "부산 강서구", label: "강서구", province: "부산", district: "강서구", lat: 35.21198, lng: 128.98053, zoom: 15, allow20: true },
    { id: "busan-yeonje", name: "부산 · 연제구", short: "부산 연제구", label: "연제구", province: "부산", district: "연제구", lat: 35.17621, lng: 129.07972, zoom: 15, allow20: false },
    { id: "busan-suyeong", name: "부산 · 수영구", short: "부산 수영구", label: "수영구", province: "부산", district: "수영구", lat: 35.14555, lng: 129.11313, zoom: 15, allow20: false },
    { id: "busan-sasangu", name: "부산 · 사상구", short: "부산 사상구", label: "사상구", province: "부산", district: "사상구", lat: 35.1521, lng: 128.9911, zoom: 15, allow20: false },
    { id: "busan-gijang", name: "부산 · 기장", short: "부산 기장", label: "기장군", province: "부산", district: "기장", lat: 35.24439, lng: 129.22217, zoom: 15, allow20: true },

    /* ── 대구 6곳 추가 */
    { id: "daegu-dong", name: "대구 · 동구", short: "대구 동구", label: "동구", province: "대구", district: "동구", lat: 35.88658, lng: 128.63561, zoom: 15, allow20: false },
    { id: "daegu-seo", name: "대구 · 서구", short: "대구 서구", label: "서구", province: "대구", district: "서구", lat: 35.87172, lng: 128.55917, zoom: 15, allow20: false },
    { id: "daegu-nam", name: "대구 · 남구", short: "대구 남구", label: "남구", province: "대구", district: "남구", lat: 35.84572, lng: 128.5973, zoom: 15, allow20: false },
    { id: "daegu-buk", name: "대구 · 북구", short: "대구 북구", label: "북구", province: "대구", district: "북구", lat: 35.88566, lng: 128.58292, zoom: 15, allow20: false },
    { id: "daegu-dalseong", name: "대구 · 달성", short: "대구 달성", label: "달성군", province: "대구", district: "달성", lat: 35.77457, lng: 128.43146, zoom: 15, allow20: true },
    { id: "daegu-gunwi", name: "대구 · 군위", short: "대구 군위", label: "군위군", province: "대구", district: "군위", lat: 36.24303, lng: 128.57301, zoom: 15, allow20: true },

    /* ── 인천 8곳 추가 */
    { id: "incheon-jemulpo", name: "인천 · 제물포구", short: "인천 제물포구", label: "제물포구(중구·동구)", province: "인천", district: "제물포구", lat: 37.47358, lng: 126.62176, zoom: 15, allow20: false },
    { id: "incheon-yeongjong", name: "인천 · 영종구", short: "인천 영종구", label: "영종구(중구 영종)", province: "인천", district: "영종구", lat: 37.48447, lng: 126.48626, zoom: 15, allow20: false },
    { id: "incheon-michuhol", name: "인천 · 미추홀구", short: "인천 미추홀구", label: "미추홀구", province: "인천", district: "미추홀구", lat: 37.4638, lng: 126.65046, zoom: 15, allow20: false },
    { id: "incheon-gyeyang", name: "인천 · 계양구", short: "인천 계양구", label: "계양구", province: "인천", district: "계양구", lat: 37.53745, lng: 126.7378, zoom: 15, allow20: false },
    { id: "incheon-seohae", name: "인천 · 서해구", short: "인천 서해구", label: "서해구(서구)", province: "인천", district: "서해구", lat: 37.54541, lng: 126.67605, zoom: 15, allow20: false },
    { id: "incheon-geomdan", name: "인천 · 검단구", short: "인천 검단구", label: "검단구(서구 검단)", province: "인천", district: "검단구", lat: 37.59152, lng: 126.68164, zoom: 15, allow20: false },
    { id: "incheon-ganghwa", name: "인천 · 강화", short: "인천 강화", label: "강화군", province: "인천", district: "강화", lat: 37.74656, lng: 126.48797, zoom: 15, allow20: true },
    { id: "incheon-ongjin", name: "인천 · 옹진", short: "인천 옹진", label: "옹진군", province: "인천", district: "옹진", lat: 37.94861, lng: 124.67981, zoom: 15, allow20: true },

    /* ── 광주 3곳 추가 */
    { id: "gwangju-nam", name: "광주 · 남구", short: "광주 남구", label: "남구", province: "광주", district: "남구", lat: 35.13279, lng: 126.90246, zoom: 15, allow20: false },
    { id: "gwangju-buk", name: "광주 · 북구", short: "광주 북구", label: "북구", province: "광주", district: "북구", lat: 35.17435, lng: 126.91215, zoom: 15, allow20: false },
    { id: "gwangju-gwangsan", name: "광주 · 광산구", short: "광주 광산구", label: "광산구", province: "광주", district: "광산구", lat: 35.13952, lng: 126.79372, zoom: 15, allow20: false },

    /* ── 대전 3곳 추가 */
    { id: "daejeon-dong", name: "대전 · 동구", short: "대전 동구", label: "동구", province: "대전", district: "동구", lat: 36.31182, lng: 127.45481, zoom: 15, allow20: false },
    { id: "daejeon-junggu", name: "대전 · 중구", short: "대전 중구", label: "중구", province: "대전", district: "중구", lat: 36.32558, lng: 127.42149, zoom: 15, allow20: false },
    { id: "daejeon-daedeok", name: "대전 · 대덕구", short: "대전 대덕구", label: "대덕구", province: "대전", district: "대덕구", lat: 36.34667, lng: 127.41557, zoom: 15, allow20: false },

    /* ── 울산 3곳 추가 */
    { id: "ulsan-dong", name: "울산 · 동구", short: "울산 동구", label: "동구", province: "울산", district: "동구", lat: 35.5049, lng: 129.41665, zoom: 15, allow20: false },
    { id: "ulsan-buk", name: "울산 · 북구", short: "울산 북구", label: "북구", province: "울산", district: "북구", lat: 35.58272, lng: 129.3613, zoom: 15, allow20: false },
    { id: "ulsan-ulju", name: "울산 · 울주", short: "울산 울주", label: "울주군", province: "울산", district: "울주", lat: 35.5219, lng: 129.24244, zoom: 15, allow20: true },

    /* ── 경기 23곳 추가 */
    { id: "gyeonggi-anyang", name: "경기 · 안양", short: "경기 안양", label: "안양시", province: "경기", district: "안양", lat: 37.39429, lng: 126.95687, zoom: 15, allow20: false },
    { id: "gyeonggi-gwangmyeong", name: "경기 · 광명", short: "경기 광명", label: "광명시", province: "경기", district: "광명", lat: 37.47856, lng: 126.86464, zoom: 15, allow20: false },
    { id: "gyeonggi-dongducheon", name: "경기 · 동두천", short: "경기 동두천", label: "동두천시", province: "경기", district: "동두천", lat: 37.90357, lng: 127.06048, zoom: 15, allow20: true },
    { id: "gyeonggi-ansan", name: "경기 · 안산", short: "경기 안산", label: "안산시", province: "경기", district: "안산", lat: 37.32202, lng: 126.83083, zoom: 15, allow20: true },
    { id: "gyeonggi-gwacheon", name: "경기 · 과천", short: "경기 과천", label: "과천시", province: "경기", district: "과천", lat: 37.42922, lng: 126.98759, zoom: 15, allow20: false },
    { id: "gyeonggi-guri", name: "경기 · 구리", short: "경기 구리", label: "구리시", province: "경기", district: "구리", lat: 37.59435, lng: 127.12965, zoom: 15, allow20: false },
    { id: "gyeonggi-namyangju", name: "경기 · 남양주", short: "경기 남양주", label: "남양주시", province: "경기", district: "남양주", lat: 37.6105, lng: 127.1712, zoom: 15, allow20: true },
    { id: "gyeonggi-osan", name: "경기 · 오산", short: "경기 오산", label: "오산시", province: "경기", district: "오산", lat: 37.14986, lng: 127.07748, zoom: 15, allow20: true },
    { id: "gyeonggi-siheung", name: "경기 · 시흥", short: "경기 시흥", label: "시흥시", province: "경기", district: "시흥", lat: 37.38007, lng: 126.80308, zoom: 15, allow20: false },
    { id: "gyeonggi-gunpo", name: "경기 · 군포", short: "경기 군포", label: "군포시", province: "경기", district: "군포", lat: 37.36144, lng: 126.93537, zoom: 15, allow20: false },
    { id: "gyeonggi-uiwang", name: "경기 · 의왕", short: "경기 의왕", label: "의왕시", province: "경기", district: "의왕", lat: 37.34471, lng: 126.96825, zoom: 15, allow20: false },
    { id: "gyeonggi-hanam", name: "경기 · 하남", short: "경기 하남", label: "하남시", province: "경기", district: "하남", lat: 37.53931, lng: 127.2149, zoom: 15, allow20: false },
    { id: "gyeonggi-paju", name: "경기 · 파주", short: "경기 파주", label: "파주시", province: "경기", district: "파주", lat: 37.75989, lng: 126.77963, zoom: 15, allow20: true },
    { id: "gyeonggi-icheon", name: "경기 · 이천", short: "경기 이천", label: "이천시", province: "경기", district: "이천", lat: 37.27235, lng: 127.43502, zoom: 15, allow20: true },
    { id: "gyeonggi-anseong", name: "경기 · 안성", short: "경기 안성", label: "안성시", province: "경기", district: "안성", lat: 37.0081, lng: 127.27977, zoom: 15, allow20: true },
    { id: "gyeonggi-gimpo", name: "경기 · 김포", short: "경기 김포", label: "김포시", province: "경기", district: "김포", lat: 37.61549, lng: 126.71543, zoom: 15, allow20: true },
    { id: "gyeonggi-gwangju", name: "경기 · 광주", short: "경기 광주", label: "광주시", province: "경기", district: "광주", lat: 37.42951, lng: 127.25517, zoom: 15, allow20: true },
    { id: "gyeonggi-yangju", name: "경기 · 양주", short: "경기 양주", label: "양주시", province: "경기", district: "양주", lat: 37.78533, lng: 127.0458, zoom: 15, allow20: true },
    { id: "gyeonggi-pocheon", name: "경기 · 포천", short: "경기 포천", label: "포천시", province: "경기", district: "포천", lat: 37.89493, lng: 127.20035, zoom: 15, allow20: true },
    { id: "gyeonggi-yeoju", name: "경기 · 여주", short: "경기 여주", label: "여주시", province: "경기", district: "여주", lat: 37.29823, lng: 127.63714, zoom: 15, allow20: true },
    { id: "gyeonggi-yeoncheon", name: "경기 · 연천", short: "경기 연천", label: "연천군", province: "경기", district: "연천", lat: 38.09652, lng: 127.07528, zoom: 15, allow20: true },
    { id: "gyeonggi-gapyeong", name: "경기 · 가평", short: "경기 가평", label: "가평군", province: "경기", district: "가평", lat: 37.83123, lng: 127.50958, zoom: 15, allow20: true },
    { id: "gyeonggi-yangpyeong", name: "경기 · 양평", short: "경기 양평", label: "양평군", province: "경기", district: "양평", lat: 37.49167, lng: 127.48791, zoom: 15, allow20: true },

    /* ── 강원 15곳 추가 */
    { id: "gangwon-donghae", name: "강원 · 동해", short: "강원 동해", label: "동해시", province: "강원", district: "동해", lat: 37.52476, lng: 129.11449, zoom: 15, allow20: true },
    { id: "gangwon-taebaek", name: "강원 · 태백", short: "강원 태백", label: "태백시", province: "강원", district: "태백", lat: 37.1641, lng: 128.98576, zoom: 15, allow20: true },
    { id: "gangwon-sokcho", name: "강원 · 속초", short: "강원 속초", label: "속초시", province: "강원", district: "속초", lat: 38.20732, lng: 128.59197, zoom: 15, allow20: true },
    { id: "gangwon-samcheok", name: "강원 · 삼척", short: "강원 삼척", label: "삼척시", province: "강원", district: "삼척", lat: 37.44991, lng: 129.16519, zoom: 15, allow20: true },
    { id: "gangwon-hongcheon", name: "강원 · 홍천", short: "강원 홍천", label: "홍천군", province: "강원", district: "홍천", lat: 37.69722, lng: 127.88876, zoom: 15, allow20: true },
    { id: "gangwon-hoengseong", name: "강원 · 횡성", short: "강원 횡성", label: "횡성군", province: "강원", district: "횡성", lat: 37.49174, lng: 127.98512, zoom: 15, allow20: true },
    { id: "gangwon-yeongwol", name: "강원 · 영월", short: "강원 영월", label: "영월군", province: "강원", district: "영월", lat: 37.1837, lng: 128.46184, zoom: 15, allow20: true },
    { id: "gangwon-pyeongchang", name: "강원 · 평창", short: "강원 평창", label: "평창군", province: "강원", district: "평창", lat: 37.37077, lng: 128.3902, zoom: 15, allow20: true },
    { id: "gangwon-jeongseon", name: "강원 · 정선", short: "강원 정선", label: "정선군", province: "강원", district: "정선", lat: 37.38061, lng: 128.66086, zoom: 15, allow20: true },
    { id: "gangwon-cheorwon", name: "강원 · 철원", short: "강원 철원", label: "철원군", province: "강원", district: "철원", lat: 38.14676, lng: 127.31339, zoom: 15, allow20: true },
    { id: "gangwon-hwacheon", name: "강원 · 화천", short: "강원 화천", label: "화천군", province: "강원", district: "화천", lat: 38.10622, lng: 127.70823, zoom: 15, allow20: true },
    { id: "gangwon-yanggu", name: "강원 · 양구", short: "강원 양구", label: "양구군", province: "강원", district: "양구", lat: 38.10998, lng: 127.98995, zoom: 15, allow20: true },
    { id: "gangwon-inje", name: "강원 · 인제", short: "강원 인제", label: "인제군", province: "강원", district: "인제", lat: 38.06972, lng: 128.17039, zoom: 15, allow20: true },
    { id: "gangwon-goseong", name: "강원 · 고성", short: "강원 고성", label: "고성군", province: "강원", district: "고성", lat: 38.38063, lng: 128.46787, zoom: 15, allow20: true },
    { id: "gangwon-yangyang", name: "강원 · 양양", short: "강원 양양", label: "양양군", province: "강원", district: "양양", lat: 38.07549, lng: 128.619, zoom: 15, allow20: true },

    /* ── 충북 9곳 추가 */
    { id: "chungbuk-jecheon", name: "충북 · 제천", short: "충북 제천", label: "제천시", province: "충북", district: "제천", lat: 37.13264, lng: 128.19104, zoom: 15, allow20: true },
    { id: "chungbuk-boeun", name: "충북 · 보은", short: "충북 보은", label: "보은군", province: "충북", district: "보은", lat: 36.48928, lng: 127.73037, zoom: 15, allow20: true },
    { id: "chungbuk-okcheon", name: "충북 · 옥천", short: "충북 옥천", label: "옥천군", province: "충북", district: "옥천", lat: 36.30651, lng: 127.57148, zoom: 15, allow20: true },
    { id: "chungbuk-yeongdong", name: "충북 · 영동", short: "충북 영동", label: "영동군", province: "충북", district: "영동", lat: 36.17502, lng: 127.78343, zoom: 15, allow20: true },
    { id: "chungbuk-jeungpyeong", name: "충북 · 증평", short: "충북 증평", label: "증평군", province: "충북", district: "증평", lat: 36.78533, lng: 127.58151, zoom: 15, allow20: true },
    { id: "chungbuk-jincheon", name: "충북 · 진천", short: "충북 진천", label: "진천군", province: "충북", district: "진천", lat: 36.85543, lng: 127.43577, zoom: 15, allow20: true },
    { id: "chungbuk-goesan", name: "충북 · 괴산", short: "충북 괴산", label: "괴산군", province: "충북", district: "괴산", lat: 36.81536, lng: 127.78664, zoom: 15, allow20: true },
    { id: "chungbuk-eumseong", name: "충북 · 음성", short: "충북 음성", label: "음성군", province: "충북", district: "음성", lat: 36.9402, lng: 127.69048, zoom: 15, allow20: true },
    { id: "chungbuk-danyang", name: "충북 · 단양", short: "충북 단양", label: "단양군", province: "충북", district: "단양", lat: 36.98467, lng: 128.36555, zoom: 15, allow20: true },

    /* ── 충남 13곳 추가 */
    { id: "chungnam-gongju", name: "충남 · 공주", short: "충남 공주", label: "공주시", province: "충남", district: "공주", lat: 36.44679, lng: 127.11911, zoom: 15, allow20: true },
    { id: "chungnam-boryeong", name: "충남 · 보령", short: "충남 보령", label: "보령시", province: "충남", district: "보령", lat: 36.33368, lng: 126.61293, zoom: 15, allow20: true },
    { id: "chungnam-seosan", name: "충남 · 서산", short: "충남 서산", label: "서산시", province: "충남", district: "서산", lat: 36.78491, lng: 126.45036, zoom: 15, allow20: true },
    { id: "chungnam-nonsan", name: "충남 · 논산", short: "충남 논산", label: "논산시", province: "충남", district: "논산", lat: 36.18728, lng: 127.09869, zoom: 15, allow20: true },
    { id: "chungnam-gyeryong", name: "충남 · 계룡", short: "충남 계룡", label: "계룡시", province: "충남", district: "계룡", lat: 36.27447, lng: 127.24852, zoom: 15, allow20: true },
    { id: "chungnam-dangjin", name: "충남 · 당진", short: "충남 당진", label: "당진시", province: "충남", district: "당진", lat: 36.88995, lng: 126.64577, zoom: 15, allow20: true },
    { id: "chungnam-geumsan", name: "충남 · 금산", short: "충남 금산", label: "금산군", province: "충남", district: "금산", lat: 36.1089, lng: 127.48805, zoom: 15, allow20: true },
    { id: "chungnam-buyeo", name: "충남 · 부여", short: "충남 부여", label: "부여군", province: "충남", district: "부여", lat: 36.27531, lng: 126.91002, zoom: 15, allow20: true },
    { id: "chungnam-seocheon", name: "충남 · 서천", short: "충남 서천", label: "서천군", province: "충남", district: "서천", lat: 36.07814, lng: 126.70276, zoom: 15, allow20: true },
    { id: "chungnam-cheongyang", name: "충남 · 청양", short: "충남 청양", label: "청양군", province: "충남", district: "청양", lat: 36.45935, lng: 126.80198, zoom: 15, allow20: true },
    { id: "chungnam-hongseong", name: "충남 · 홍성", short: "충남 홍성", label: "홍성군", province: "충남", district: "홍성", lat: 36.60129, lng: 126.6608, zoom: 15, allow20: true },
    { id: "chungnam-yesan", name: "충남 · 예산", short: "충남 예산", label: "예산군", province: "충남", district: "예산", lat: 36.68087, lng: 126.84509, zoom: 15, allow20: true },
    { id: "chungnam-taean", name: "충남 · 태안", short: "충남 태안", label: "태안군", province: "충남", district: "태안", lat: 36.74569, lng: 126.29805, zoom: 15, allow20: true },

    /* ── 전북 11곳 추가 */
    { id: "jeonbuk-jeongeup", name: "전북 · 정읍", short: "전북 정읍", label: "정읍시", province: "전북", district: "정읍", lat: 35.56992, lng: 126.85601, zoom: 15, allow20: true },
    { id: "jeonbuk-namwon", name: "전북 · 남원", short: "전북 남원", label: "남원시", province: "전북", district: "남원", lat: 35.41642, lng: 127.39046, zoom: 15, allow20: true },
    { id: "jeonbuk-gimje", name: "전북 · 김제", short: "전북 김제", label: "김제시", province: "전북", district: "김제", lat: 35.80382, lng: 126.88056, zoom: 15, allow20: true },
    { id: "jeonbuk-wanju", name: "전북 · 완주", short: "전북 완주", label: "완주군", province: "전북", district: "완주", lat: 35.90456, lng: 127.16153, zoom: 15, allow20: true },
    { id: "jeonbuk-jinan", name: "전북 · 진안", short: "전북 진안", label: "진안군", province: "전북", district: "진안", lat: 35.79166, lng: 127.42481, zoom: 15, allow20: true },
    { id: "jeonbuk-muju", name: "전북 · 무주", short: "전북 무주", label: "무주군", province: "전북", district: "무주", lat: 36.00684, lng: 127.66077, zoom: 15, allow20: true },
    { id: "jeonbuk-jangsu", name: "전북 · 장수", short: "전북 장수", label: "장수군", province: "전북", district: "장수", lat: 35.64726, lng: 127.52105, zoom: 15, allow20: true },
    { id: "jeonbuk-imshil", name: "전북 · 임실", short: "전북 임실", label: "임실군", province: "전북", district: "임실", lat: 35.61769, lng: 127.28891, zoom: 15, allow20: true },
    { id: "jeonbuk-sunchang", name: "전북 · 순창", short: "전북 순창", label: "순창군", province: "전북", district: "순창", lat: 35.37447, lng: 127.13735, zoom: 15, allow20: true },
    { id: "jeonbuk-gochang", name: "전북 · 고창", short: "전북 고창", label: "고창군", province: "전북", district: "고창", lat: 35.43581, lng: 126.7021, zoom: 15, allow20: true },
    { id: "jeonbuk-buan", name: "전북 · 부안", short: "전북 부안", label: "부안군", province: "전북", district: "부안", lat: 35.73183, lng: 126.73327, zoom: 15, allow20: true },

    /* ── 전남 19곳 추가 */
    { id: "jeonnam-naju", name: "전남 · 나주", short: "전남 나주", label: "나주시", province: "전남", district: "나주", lat: 35.01607, lng: 126.71084, zoom: 15, allow20: true },
    { id: "jeonnam-gwangyang", name: "전남 · 광양", short: "전남 광양", label: "광양시", province: "전남", district: "광양", lat: 34.94065, lng: 127.69595, zoom: 15, allow20: true },
    { id: "jeonnam-damyang", name: "전남 · 담양", short: "전남 담양", label: "담양군", province: "전남", district: "담양", lat: 35.32119, lng: 126.98824, zoom: 15, allow20: true },
    { id: "jeonnam-gokseong", name: "전남 · 곡성", short: "전남 곡성", label: "곡성군", province: "전남", district: "곡성", lat: 35.28202, lng: 127.29198, zoom: 15, allow20: true },
    { id: "jeonnam-gurye", name: "전남 · 구례", short: "전남 구례", label: "구례군", province: "전남", district: "구례", lat: 35.20252, lng: 127.4629, zoom: 15, allow20: true },
    { id: "jeonnam-goheung", name: "전남 · 고흥", short: "전남 고흥", label: "고흥군", province: "전남", district: "고흥", lat: 34.60452, lng: 127.27552, zoom: 15, allow20: true },
    { id: "jeonnam-boseong", name: "전남 · 보성", short: "전남 보성", label: "보성군", province: "전남", district: "보성", lat: 34.77149, lng: 127.08006, zoom: 15, allow20: true },
    { id: "jeonnam-hwasun", name: "전남 · 화순", short: "전남 화순", label: "화순군", province: "전남", district: "화순", lat: 35.06432, lng: 126.9865, zoom: 15, allow20: true },
    { id: "jeonnam-jangheung", name: "전남 · 장흥", short: "전남 장흥", label: "장흥군", province: "전남", district: "장흥", lat: 34.68164, lng: 126.9071, zoom: 15, allow20: true },
    { id: "jeonnam-gangjin", name: "전남 · 강진", short: "전남 강진", label: "강진군", province: "전남", district: "강진", lat: 34.64197, lng: 126.76701, zoom: 15, allow20: true },
    { id: "jeonnam-haenam", name: "전남 · 해남", short: "전남 해남", label: "해남군", province: "전남", district: "해남", lat: 34.57392, lng: 126.5994, zoom: 15, allow20: true },
    { id: "jeonnam-yeongam", name: "전남 · 영암", short: "전남 영암", label: "영암군", province: "전남", district: "영암", lat: 34.80023, lng: 126.69683, zoom: 15, allow20: true },
    { id: "jeonnam-muan", name: "전남 · 무안", short: "전남 무안", label: "무안군", province: "전남", district: "무안", lat: 34.99046, lng: 126.48171, zoom: 15, allow20: true },
    { id: "jeonnam-hampyeong", name: "전남 · 함평", short: "전남 함평", label: "함평군", province: "전남", district: "함평", lat: 35.06597, lng: 126.51668, zoom: 15, allow20: true },
    { id: "jeonnam-yeonggwang", name: "전남 · 영광", short: "전남 영광", label: "영광군", province: "전남", district: "영광", lat: 35.27728, lng: 126.51204, zoom: 15, allow20: true },
    { id: "jeonnam-jangseong", name: "전남 · 장성", short: "전남 장성", label: "장성군", province: "전남", district: "장성", lat: 35.30193, lng: 126.78478, zoom: 15, allow20: true },
    { id: "jeonnam-wando", name: "전남 · 완도", short: "전남 완도", label: "완도군", province: "전남", district: "완도", lat: 34.31099, lng: 126.75512, zoom: 15, allow20: true },
    { id: "jeonnam-jindo", name: "전남 · 진도", short: "전남 진도", label: "진도군", province: "전남", district: "진도", lat: 34.48683, lng: 126.26353, zoom: 15, allow20: true },
    { id: "jeonnam-sinan", name: "전남 · 신안", short: "전남 신안", label: "신안군", province: "전남", district: "신안", lat: 34.83356, lng: 126.35141, zoom: 15, allow20: true },

    /* ── 경북 18곳 추가 */
    { id: "gyeongbuk-gimcheon", name: "경북 · 김천", short: "경북 김천", label: "김천시", province: "경북", district: "김천", lat: 36.13988, lng: 128.11365, zoom: 15, allow20: true },
    { id: "gyeongbuk-yeongju", name: "경북 · 영주", short: "경북 영주", label: "영주시", province: "경북", district: "영주", lat: 36.80567, lng: 128.62406, zoom: 15, allow20: true },
    { id: "gyeongbuk-yeongcheon", name: "경북 · 영천", short: "경북 영천", label: "영천시", province: "경북", district: "영천", lat: 35.97334, lng: 128.93889, zoom: 15, allow20: true },
    { id: "gyeongbuk-sangju", name: "경북 · 상주", short: "경북 상주", label: "상주시", province: "경북", district: "상주", lat: 36.41101, lng: 128.15911, zoom: 15, allow20: true },
    { id: "gyeongbuk-mungyeong", name: "경북 · 문경", short: "경북 문경", label: "문경시", province: "경북", district: "문경", lat: 36.58658, lng: 128.18717, zoom: 15, allow20: true },
    { id: "gyeongbuk-gyeongsan", name: "경북 · 경산", short: "경북 경산", label: "경산시", province: "경북", district: "경산", lat: 35.82509, lng: 128.74151, zoom: 15, allow20: true },
    { id: "gyeongbuk-uiseong", name: "경북 · 의성", short: "경북 의성", label: "의성군", province: "경북", district: "의성", lat: 36.3527, lng: 128.69718, zoom: 15, allow20: true },
    { id: "gyeongbuk-cheongsong", name: "경북 · 청송", short: "경북 청송", label: "청송군", province: "경북", district: "청송", lat: 36.43627, lng: 129.05709, zoom: 15, allow20: true },
    { id: "gyeongbuk-yeongyang", name: "경북 · 영양", short: "경북 영양", label: "영양군", province: "경북", district: "영양", lat: 36.66674, lng: 129.11243, zoom: 15, allow20: true },
    { id: "gyeongbuk-yeongdeok", name: "경북 · 영덕", short: "경북 영덕", label: "영덕군", province: "경북", district: "영덕", lat: 36.41502, lng: 129.36527, zoom: 15, allow20: true },
    { id: "gyeongbuk-cheongdo", name: "경북 · 청도", short: "경북 청도", label: "청도군", province: "경북", district: "청도", lat: 35.64701, lng: 128.73396, zoom: 15, allow20: true },
    { id: "gyeongbuk-goryeong", name: "경북 · 고령", short: "경북 고령", label: "고령군", province: "경북", district: "고령", lat: 35.72609, lng: 128.26291, zoom: 15, allow20: true },
    { id: "gyeongbuk-seongju", name: "경북 · 성주", short: "경북 성주", label: "성주군", province: "경북", district: "성주", lat: 35.91922, lng: 128.28307, zoom: 15, allow20: true },
    { id: "gyeongbuk-chilgok", name: "경북 · 칠곡", short: "경북 칠곡", label: "칠곡군", province: "경북", district: "칠곡", lat: 35.99558, lng: 128.40176, zoom: 15, allow20: true },
    { id: "gyeongbuk-yecheon", name: "경북 · 예천", short: "경북 예천", label: "예천군", province: "경북", district: "예천", lat: 36.64695, lng: 128.43739, zoom: 15, allow20: true },
    { id: "gyeongbuk-bonghwa", name: "경북 · 봉화", short: "경북 봉화", label: "봉화군", province: "경북", district: "봉화", lat: 36.89313, lng: 128.73249, zoom: 15, allow20: true },
    { id: "gyeongbuk-uljin", name: "경북 · 울진", short: "경북 울진", label: "울진군", province: "경북", district: "울진", lat: 36.99308, lng: 129.40063, zoom: 15, allow20: true },
    { id: "gyeongbuk-ulleung", name: "경북 · 울릉", short: "경북 울릉", label: "울릉군", province: "경북", district: "울릉", lat: 37.48442, lng: 130.90578, zoom: 15, allow20: true },

    /* ── 경남 14곳 추가 */
    { id: "gyeongnam-tongyeong", name: "경남 · 통영", short: "경남 통영", label: "통영시", province: "경남", district: "통영", lat: 34.85406, lng: 128.4334, zoom: 15, allow20: true },
    { id: "gyeongnam-sacheon", name: "경남 · 사천", short: "경남 사천", label: "사천시", province: "경남", district: "사천", lat: 35.00363, lng: 128.06453, zoom: 15, allow20: true },
    { id: "gyeongnam-miryang", name: "경남 · 밀양", short: "경남 밀양", label: "밀양시", province: "경남", district: "밀양", lat: 35.50365, lng: 128.74608, zoom: 15, allow20: true },
    { id: "gyeongnam-geoje", name: "경남 · 거제", short: "경남 거제", label: "거제시", province: "경남", district: "거제", lat: 34.88048, lng: 128.62126, zoom: 15, allow20: true },
    { id: "gyeongnam-uiryeong", name: "경남 · 의령", short: "경남 의령", label: "의령군", province: "경남", district: "의령", lat: 35.32214, lng: 128.26151, zoom: 15, allow20: true },
    { id: "gyeongnam-haman", name: "경남 · 함안", short: "경남 함안", label: "함안군", province: "경남", district: "함안", lat: 35.27248, lng: 128.40651, zoom: 15, allow20: true },
    { id: "gyeongnam-changnyeong", name: "경남 · 창녕", short: "경남 창녕", label: "창녕군", province: "경남", district: "창녕", lat: 35.54463, lng: 128.49218, zoom: 15, allow20: true },
    { id: "gyeongnam-goseong", name: "경남 · 고성", short: "경남 고성", label: "고성군", province: "경남", district: "고성", lat: 34.97294, lng: 128.32248, zoom: 15, allow20: true },
    { id: "gyeongnam-namhae", name: "경남 · 남해", short: "경남 남해", label: "남해군", province: "경남", district: "남해", lat: 34.83748, lng: 127.89233, zoom: 15, allow20: true },
    { id: "gyeongnam-hadong", name: "경남 · 하동", short: "경남 하동", label: "하동군", province: "경남", district: "하동", lat: 35.06731, lng: 127.75131, zoom: 15, allow20: true },
    { id: "gyeongnam-sancheong", name: "경남 · 산청", short: "경남 산청", label: "산청군", province: "경남", district: "산청", lat: 35.41556, lng: 127.87347, zoom: 15, allow20: true },
    { id: "gyeongnam-hamyang", name: "경남 · 함양", short: "경남 함양", label: "함양군", province: "경남", district: "함양", lat: 35.52054, lng: 127.72518, zoom: 15, allow20: true },
    { id: "gyeongnam-geochang", name: "경남 · 거창", short: "경남 거창", label: "거창군", province: "경남", district: "거창", lat: 35.6861, lng: 127.9097, zoom: 15, allow20: true },
    { id: "gyeongnam-hapcheon", name: "경남 · 합천", short: "경남 합천", label: "합천군", province: "경남", district: "합천", lat: 35.56667, lng: 128.16582, zoom: 15, allow20: true },
  ];

  /* ------------------------------------------------ 내장 실제 좌표 스냅샷 */
  /* 스냅샷(전국 55개 거점 · 152KB)은 v4.84 부터 assets/js/data-osm.js 로 분리했습니다.
     지도가 실시간 조회를 못 할 때만 map.js 가 그 파일을 불러 window.POKEMOA_OSM_SNAPSHOT 을 읽습니다.
     여기서는 자리만 비워 두고, 로드 전에는 null 이라 스냅샷 대신 안내 문구만 나옵니다. */
  var osmSnapshot = null;

  /* 편의점 4사 브랜드 메타 (OSM 태그 → 서비스 브랜드) */
  /* short: 지도 말풍선·매장 카드 배지에 그대로 쓰는 브랜드 표기.
     숫자만(7·24) 쓰면 재고 수량·거리와 헷갈리므로 브랜드명을 그대로 적는다.
     ink: 브랜드 배경 위 글자색 — 노란 이마트24는 흰 글자가 읽히지 않아 진한 갈색을 쓴다. */
  var brandMeta = {
    gs25: { label: "GS25", short: "GS25", color: "#0f7ad4", ink: "#ffffff", soft: "#e3f1fd" },
    cu: { label: "CU", short: "CU", color: "#5aa72c", ink: "#ffffff", soft: "#ecf7e6" },
    seven: { label: "세븐일레븐", short: "세븐일레븐", color: "#d33a2c", ink: "#ffffff", soft: "#fdeceb" },
    /* v4.91 — 이마트24의 밝은 노랑(#f5b100)이 GS25 파랑·CU 초록 사이에서 너무 쨍하게 튄다는
       지적("노란색이 너무 눈에 띄는데 색상 좀 다운 안되니")으로 차분한 머스타드 골드로 낮췄다.
       흰 글씨가 읽히도록 어두운 골드(#b8860b)를 쓰고, 흰 바탕 '수량 비공개' 말풍선과는
       배경색으로 그대로 구분된다. */
    emart24: { label: "이마트24", short: "이마트24", color: "#b8860b", ink: "#ffffff", soft: "#fbf1d8" },
    /* 이마트(대형마트) — 이마트24(편의점)와 다른 브랜드다. 노란 사인에 검은 글자가 기본이지만
       v4.91 에서 이마트24와 함께 톤을 낮추고, 둘이 겹쳐 보이지 않도록 한 단계 더 진한 골드를 쓴다. */
    emart: { label: "이마트", short: "이마트", color: "#9a6f0a", ink: "#ffffff", soft: "#f7edd2" },
    mart: { label: "이마트·롯데마트 등", short: "마트", color: "#1f6feb", ink: "#ffffff", soft: "#e6effd" },
    artbox: { label: "아트박스", short: "아트박스", color: "#ff4d8d", ink: "#ffffff", soft: "#ffe9f1" },
    vending: { label: "공식 자판기", short: "자판기", color: "#7c4dff", ink: "#ffffff", soft: "#f0eaff" },
    cardshop: { label: "공인 카드샵", short: "카드샵", color: "#12854a", ink: "#ffffff", soft: "#e4f5ec" }
  };

  var brands = [
    { id: "all", label: "전체" },
    { id: "gs25", label: "GS25" },
    { id: "cu", label: "CU" },
    { id: "seven", label: "세븐일레븐" },
    { id: "emart24", label: "이마트24" }
  ];

  /* ------------------------------------- 편의점 4사 취급 카드 상품 (필터) */
  /* 카드 상품 이름 목록 — 매장 카드에는 실시간 조회로 확인한 상품만 붙는다(샘플 배정 없음). */
  var cardProducts = [
    { id: "celebration30", name: "MEGA 확장팩 30th CELEBRATION", short: "30th CELEBRATION", unit: "낱팩" },
    { id: "battle-partners", name: "스칼렛&바이올렛 배틀 파트너즈", short: "배틀 파트너즈", unit: "낱팩" },
    { id: "terastal-festa", name: "하이클래스팩 테라스탈 페스타 ex", short: "테라스탈 페스타 ex", unit: "낱팩" },
    { id: "rocket-glory", name: "확장팩 로켓단의 영광", short: "로켓단의 영광", unit: "낱팩" },
    { id: "super-electric", name: "확장팩 초전 브레이커", short: "초전 브레이커", unit: "낱팩" },
    { id: "starter-set", name: "스타터 세트", short: "스타터 세트", unit: "세트" }
  ];

  /* --------------------------------------------------------- 외부 바로가기 */
  var shortcuts = [
    { id: "gs", label: "우리동네GS", desc: "GS25 매장 재고찾기", url: "https://www.gs25.com/main.do" },
    { id: "cu", label: "포켓CU", desc: "CU 앱 재고 조회", url: "https://www.cu.co.kr/" },
    { id: "seven", label: "세븐일레븐", desc: "매장·상품 안내", url: "https://www.7-eleven.co.kr/" },
    { id: "pokeconv", label: "PokeConv", desc: "편의점 재고 지도", url: "https://pokeconv.shop" },
    { id: "cardcatch", label: "CardCatch · PokeConv", desc: "두 서비스 모아보기", url: "https://rokeshot.com/conv" },
    { id: "pokamap", label: "포카맵", desc: "자판기·카드샵 지도", url: "https://pokamap.shop/" },
    { id: "emart24", label: "이마트24", desc: "매장·상품 안내", url: "https://emart24.co.kr/" },
    { id: "vending", label: "공식 자판기 지도", desc: "포켓몬코리아 안내", url: "https://pokemonkorea.co.kr/card_vending_machine" }
  ];

  /* ------------------------------------------------------------ FAQ */
  var faq = [
    {
      q: "30th CELEBRATION 정가는 얼마인가요?",
      a: "공식 기준 1팩 3,500원, 1박스(20팩) 70,000원입니다. 1팩에는 카드 6장이 랜덤으로 들어가고, 1박스는 120장입니다. 이 가격이 정가 구매처를 판단하는 기준선입니다."
    },
    {
      q: "편의점에서 박스로 살 수 있나요?",
      a: "매장마다 다릅니다. 편의점은 낱팩 위주로 입고되고, 박스 판매 여부는 점포 정책에 따라 갈립니다. 박스가 목적이라면 방문 전 매장에 판매 단위를 먼저 확인하세요."
    },
    {
      q: "포켓몬카드모아에 보이는 재고는 실제인가요?",
      a: "매장 위치·이름은 카카오맵 실제 장소 데이터입니다. 재고는 편의점 앱(이마트24·CU·세븐일레븐)에서 실시간으로 조회한 실제 수량만 표시하고, 재고가 0으로 확인되면 「없음」, 수량을 받지 못한 매장은 「미조회」로 표시합니다. 샘플·추정 수량은 쓰지 않습니다. 조회 시점 기준이므로 방문 전에는 각 편의점 공식 앱과 매장 전화로 확인하세요."
    },
    {
      q: "포켓몬스토어 추첨에 당첨되면 자동 결제되나요?",
      a: "아닙니다. 당첨은 구매권이고, 안내된 기한 안에 직접 결제해야 합니다. 2차 추첨은 10월 30일 자정까지였고, 기한을 넘기면 당첨이 무효가 됩니다. 결제 다음 날 오전 9시 이후에는 취소와 배송지 변경이 어렵습니다."
    },
    {
      q: "박스 한 개로 피카츄 30종을 다 모을 수 있나요?",
      a: "어렵습니다. 피카츄 홀로 카드는 30종인데 1박스는 20팩입니다. 게다가 공식 안내에도 한 상자에 모든 카드가 들어 있지 않고 같은 카드가 중복될 수 있다고 적혀 있습니다. 30종 수집은 여러 박스 또는 싱글 구매를 병행해야 합니다."
    },
    {
      q: "미개봉(슈링크) 박스는 어떻게 구별하나요?",
      a: "박스 외부 비닐(슈링크)이 원형대로 있고, 접힘선·열봉인 상태가 자연스러운지 봅니다. 재포장 흔적(비닐 이중, 테이프 자국, 박스 모서리 눌림)이 있으면 개봉 후 재포장을 의심하세요. 온라인 구매는 판매자 평가와 반품 조건을 함께 확인하는 것이 안전합니다."
    },
    {
      q: "리셀가는 어느 정도면 비싼 건가요?",
      a: "정가 기준으로 계산하세요. 박스 70,000원은 팩당 3,500원입니다. KREAM 미개봉 시세는 슈링크 76,000원(팩당 3,800원, +9%), 논슈링크 72,000원(팩당 3,600원, +3%)이고 배송비는 별도입니다. 배송비를 더한 총액은 정가보다 약 7~16% 높습니다. 가이드 탭의 계산기에 금액을 넣으면 바로 환산됩니다."
    },
    {
      q: "확장팩만 사면 바로 대전할 수 있나요?",
      a: "할 수 없습니다. 공식 안내에 확장팩만으로는 대전이 불가능하다고 적혀 있습니다. 덱이 구성된 스타터 세트가 따로 필요하고, 확장팩은 덱 강화와 수집용으로 쓰는 것이 기본입니다."
    }
  ];

  /* --------------------------- 다른 확장팩·박스 정가 구매처 (v4.6 추가)
   * 판매처·상품 URL과 품절 표시는 2026-11-18 직접 접속해 확인한 값입니다.
   * 정가는 포켓몬 카드 게임 공식 제품 정보 기준이고, 실제 재고 수량·실시간 가격은
   * 판매처 페이지에서 확인해야 하므로 사이트에는 재고 수량이나 임의의 가격을 적지 않습니다.
   *  · 포켓몬스토어: 상품 페이지가 확인된 세트만 productNo로 연결하고,
   *    상품이 없는 세트(로켓단의 영광·초전 브레이커)는 카드 게임 카테고리로 안내합니다.
   *  · G마켓 공식인증샵(게임피아): 미니샵 목록 검색 파라미터는 keyword입니다.
   *  · SSG: search.ssg?target=all&query= / 티씨지박스: /product/search.html?keyword=
   *  · 롯데ON: /search/search/search.ecn?render=search&q= (토이저러스 몰은 mall_no=9)
   */
  var STORE_CHECK = "2026-11-18";
  var POKEMONSTORE_CARD_CATEGORY =
    "https://www.pokemonstore.co.kr/pages/product/product-list.html?categoryNo=488339";
  var NAVER_BRAND_CARD_CATEGORY =
    "https://brand.naver.com/pokemon/category/c94139abcef14362997090c5da975e28";
  var BOX_STORE_META = {
    m5: {
      product: "https://www.pokemonstore.co.kr/pages/product/product-detail.html?productNo=133843162",
      query: "어비스아이",
      state: "품절 표시",
      stateKind: "out",
      stateNote: "포켓몬스토어 45,000원 · SOLD OUT 표시 (11월 18일 확인)"
    },
    sv11b: {
      product: "https://www.pokemonstore.co.kr/pages/product/product-detail.html?productNo=131326182",
      query: "블랙볼트",
      stateNote: "포켓몬스토어 40,000원으로 등록 (11월 18일 확인)"
    },
    sv10: {
      query: "로켓단의 영광",
      stateNote: "포켓몬스토어에는 현재 상품이 없어 카드 게임 카테고리로 연결합니다"
    },
    sv9a: {
      product: "https://www.pokemonstore.co.kr/pages/product/product-detail.html?productNo=130382695",
      query: "열풍의 아레나",
      stateNote: "포켓몬스토어 30,000원으로 등록 (11월 18일 확인)"
    },
    sv9: {
      product: "https://www.pokemonstore.co.kr/pages/product/product-detail.html?productNo=128841940",
      query: "배틀 파트너즈",
      stateNote: "포켓몬스토어 30,000원으로 등록 (11월 18일 확인)"
    },
    sv8a: {
      product: "https://www.pokemonstore.co.kr/pages/product/product-detail.html?productNo=124381031",
      query: "테라스탈 페스타 ex",
      stateNote: "포켓몬스토어 50,000원으로 등록 (11월 18일 확인)"
    },
    sv8: {
      query: "초전 브레이커",
      stateNote: "포켓몬스토어에는 현재 상품이 없어 카드 게임 카테고리로 연결합니다"
    },
    starter: {
      product: "https://www.pokemonstore.co.kr/pages/product/product-detail.html?productNo=137272307",
      query: "스타터 세트 ex",
      state: "품절 표시",
      stateKind: "out",
      stateNote: "포켓몬스토어 17,000원 · SOLD OUT 표시 (11월 18일 확인)",
      gmarketState: "17,000원 판매 중",
      gmarketKind: "in"
    }
  };

  /* 판매처 정의 — 정가로 살 수 있는 공식·인증 채널만 넣습니다. */
  function buildBoxStores(s) {
    var meta = BOX_STORE_META[s.id] || {};
    var q = encodeURIComponent(meta.query || s.short);
    var list = [
      {
        id: "pokemonstore",
        short: "포켓몬스토어",
        initial: "P",
        brand: "#ffcb05",
        brandInk: "#3a2c00",
        state: meta.state || "",
        stateKind: meta.stateKind || "none",
        url: meta.product || POKEMONSTORE_CARD_CATEGORY,
        label: meta.product ? "이 박스 상품 페이지" : "카드 게임 카테고리",
        sub: "1인 1개 · 배송 3,000원"
      },
      {
        id: "naver",
        short: "네이버 브랜드스토어",
        initial: "N",
        brand: "#03c75a",
        brandInk: "#ffffff",
        state: "",
        stateKind: "none",
        url: NAVER_BRAND_CARD_CATEGORY,
        label: "카드 게임 카테고리",
        sub: "카드 게임 검색"
      },
      {
        id: "gmarket",
        short: "G마켓 공식샵",
        initial: "G",
        brand: "#0f6ef2",
        brandInk: "#ffffff",
        state: meta.gmarketState || "",
        stateKind: meta.gmarketKind || "none",
        url: "https://minishop.gmarket.co.kr/pokemoncard/List?keyword=" + q,
        label: "인증샵에서 이 박스 검색",
        sub: "인증샵 검색"
      },
      {
        id: "ssg",
        short: "SSG",
        initial: "S",
        brand: "#1f2430",
        brandInk: "#ffffff",
        state: "",
        stateKind: "none",
        url: "https://www.ssg.com/search.ssg?target=all&query=" + q,
        label: "SSG에서 이 박스 검색",
        sub: "공식인증샵 검색"
      },
      {
        id: "tcgbox",
        short: "티씨지박스",
        initial: "T",
        brand: "#7c4dff",
        brandInk: "#ffffff",
        state: "",
        stateKind: "none",
        url: "https://tcgbox.co.kr/product/search.html?banner_action=&keyword=" + q,
        label: "티씨지박스에서 검색",
        sub: "전문 카드샵 검색"
      },
      {
        id: "lotteon",
        short: "롯데ON",
        initial: "L",
        brand: "#e60013",
        brandInk: "#ffffff",
        state: "",
        stateKind: "none",
        url: "https://www.lotteon.com/search/search/search.ecn?render=search&q=" + q,
        label: "롯데ON에서 이 박스 검색",
        sub: "토이저러스 검색"
      }
    ];
    return list;
  }

  SETS.forEach(function (s) {
    if (s.id === "m6a") return; /* 30th는 위 정가 구매처 보드에서 다룹니다 */
    s.stores = buildBoxStores(s);
    s.storeMemo = (BOX_STORE_META[s.id] || {}).stateNote || "";
  });

  /* ------------------------------------------- 오프라인 판매처 (지도 표시용) */
  /* 2026-11-18 확인. 편의점 4사와 달리 **재고는 공개 데이터가 없어** 모두
     '확인 필요(방문·매장 문의)' 또는 '공식 설치 지점'으로만 표시한다. */
  var offlineBrands = [
    { id: "mart", label: "이마트·롯데마트 등", short: "마트" },
    { id: "artbox", label: "아트박스", short: "아트" },
    { id: "vending", label: "공식 자판기", short: "자판" },
    { id: "cardshop", label: "공인 카드샵", short: "카드샵" }
  ];
  /* 포켓몬코리아 「포켓몬 카드 게임 자판기」 페이지가 불러오는 공식 목록
     (https://www.pokemonkorea.co.kr/card_vending_machine → venderlist.json, 178곳 · 176곳은 2026-11-18, 나머지 2곳은 2026-11-26 주소로 좌표 확인) */
  var vendingPoints = [
    { n: "CGV 구로점", b: "CGV", k: "cinema", a: "서울특별시 구로구 구로중앙로 152", la: 37.50147, ln: 126.882261 },
    { n: "CGV 등촌점", b: "CGV", k: "cinema", a: "서울특별시 강서구 공항대로45길 63", la: 37.557974, ln: 126.855998 },
    { n: "CGV 천호점", b: "CGV", k: "cinema", a: "서울특별시 강동구 양재대로 1571", la: 37.545896, ln: 127.142222 },
    { n: "CGV 방학점", b: "CGV", k: "cinema", a: "서울특별시 도봉구 도봉로 684 8층", la: 37.665398, ln: 127.043514 },
    { n: "CGV 고양백석점", b: "CGV", k: "cinema", a: "경기도 고양시 일산동구 중앙로 1036 고양종합터미널", la: 37.643525, ln: 126.790451 },
    { n: "CGV 김포운양점", b: "CGV", k: "cinema", a: "경기도 김포시 운양동 김포한강11로 288-31", la: 37.654645, ln: 126.684031 },
    { n: "CGV 김포점", b: "CGV", k: "cinema", a: "경기도 김포시 풍무동 풍무로 128", la: 37.607016, ln: 126.723227 },
    { n: "CGV 동탄역점", b: "CGV", k: "cinema", a: "경기도 화성시 동탄구 동탄대로 537", la: 37.202285, ln: 127.098147 },
    { n: "CGV 동탄호수공원점", b: "CGV", k: "cinema", a: "경기도 화성시 동탄대로 181", la: 37.171104, ln: 127.104922 },
    { n: "CGV 소풍점", b: "CGV", k: "cinema", a: "경기도 부천시 송내대로 239", la: 37.504098, ln: 126.756754 },
    { n: "CGV 야탑점", b: "CGV", k: "cinema", a: "경기도 성남시 분당구 성남대로925번길 16 테마폴리스 지하 2층", la: 37.413329, ln: 127.12761 },
    { n: "CGV 양주옥정점", b: "CGV", k: "cinema", a: "경기도 양주시 옥정로 200", la: 37.819482, ln: 127.092096 },
    { n: "CGV 오리점", b: "CGV", k: "cinema", a: "경기도 성남시 분당구 탄천상로151번길 20 CGV스퀘어 4층", la: 37.340803, ln: 127.106729 },
    { n: "CGV 의정부점", b: "CGV", k: "cinema", a: "경기도 의정부시 평화로 525", la: 37.737732, ln: 127.045683 },
    { n: "CGV 일산점", b: "CGV", k: "cinema", a: "경기도 고양시 일산동구 정발산로 24", la: 37.655285, ln: 126.772354 },
    { n: "CGV 파주문산점", b: "CGV", k: "cinema", a: "경기도 파주시 문산읍 방촌로 1719-10", la: 37.866771, ln: 126.784117 },
    { n: "CGV 판교점", b: "CGV", k: "cinema", a: "경기도 성남시 분당구 판교역로146번길 20 까르띠에 현대백화점 판교점 5층", la: 37.392824, ln: 127.112158 },
    { n: "CGV 배곧점", b: "CGV", k: "cinema", a: "경기도 시흥시 서울대학로278번길 61 7층", la: 37.368573, ln: 126.730846 },
    { n: "CGV 스타필드시티위례점", b: "CGV", k: "cinema", a: "경기도 하남시 위례대로 200", la: 37.480171, ln: 127.148231 },
    { n: "CGV 인천연수점", b: "CGV", k: "cinema", a: "인천광역시 연수구 동춘동 청능대로 210", la: 37.406365, ln: 126.68336 },
    { n: "CGV 인천점", b: "CGV", k: "cinema", a: "인천광역시 남동구 예술로 198", la: 37.451998, ln: 126.701866 },
    { n: "CGV 인천학익점", b: "CGV", k: "cinema", a: "인천광역시 미추홀구 매소홀로 255", la: 37.445683, ln: 126.651762 },
    { n: "CGV 계양점", b: "CGV", k: "cinema", a: "인천광역시 계양구 장제로 738 메트로몰 8층", la: 37.533767, ln: 126.734587 },
    { n: "CGV 강릉점", b: "CGV", k: "cinema", a: "강원특별자치도 강릉시 경강로 2120", la: 37.755725, ln: 128.898681 },
    { n: "CGV 춘천점", b: "CGV", k: "cinema", a: "강원특별자치도 춘천시 지석로 80", la: 37.850634, ln: 127.743684 },
    { n: "CGV 천안터미널점", b: "CGV", k: "cinema", a: "충청남도 천안시 동남구 만남로 43 B관 5층", la: 36.819443, ln: 127.155671 },
    { n: "CGV 천안펜타포트점", b: "CGV", k: "cinema", a: "충청남도 천안시 서북구 공원로 196", la: 36.798596, ln: 127.101007 },
    { n: "CGV 청주(서문)점", b: "CGV", k: "cinema", a: "충청북도 청주시 상당구 상당로81번길 63", la: 36.635069, ln: 127.486923 },
    { n: "CGV 청주지웰시티점", b: "CGV", k: "cinema", a: "충청북도 청주시 흥덕구 복대동 3381", la: 36.64315, ln: 127.429172 },
    { n: "CGV 대전가오점", b: "CGV", k: "cinema", a: "대전광역시 동구 은어송로 72", la: 36.306998, ln: 127.45802 },
    { n: "CGV 대전점", b: "CGV", k: "cinema", a: "대전광역시 중구 계백로 1700 6 세이백화점 7층", la: 36.321016, ln: 127.409022 },
    { n: "CGV 대전터미널점", b: "CGV", k: "cinema", a: "대전광역시 동구 동서대로1695번길 30", la: 36.351306, ln: 127.437558 },
    { n: "CGV 세종점", b: "CGV", k: "cinema", a: "세종특별자치시 도움1로 108", la: 36.502677, ln: 127.24764 },
    { n: "CGV 대구스타디움점", b: "CGV", k: "cinema", a: "대구광역시 수성구 유니버시아드로 140", la: 35.832234, ln: 128.686669 },
    { n: "CGV 대구월성점", b: "CGV", k: "cinema", a: "대구광역시 달서구 조암로 29", la: 35.824654, ln: 128.527115 },
    { n: "CGV 동래점", b: "CGV", k: "cinema", a: "부산광역시 동래구 중앙대로 1523", la: 35.221889, ln: 129.085305 },
    { n: "CGV 아시아드점", b: "CGV", k: "cinema", a: "부산광역시 연제구 종합운동장로 7", la: 35.191147, ln: 129.064155 },
    { n: "CGV 센텀시티점", b: "CGV", k: "cinema", a: "부산광역시 해운대구 센텀남대로 35 신세계센텀시티 7F", la: 35.168791, ln: 129.129704 },
    { n: "CGV 거제점", b: "CGV", k: "cinema", a: "경상남도 거제시 장평로 12", la: 34.891206, ln: 128.616556 },
    { n: "CGV 김해점", b: "CGV", k: "cinema", a: "경상남도 김해시 내외중앙로 137", la: 35.242243, ln: 128.868609 },
    { n: "CGV 광주첨단점", b: "CGV", k: "cinema", a: "광주광역시 광산구 임방울대로826번길 29-31", la: 35.216452, ln: 126.85031 },
    { n: "CGV 광주하남점", b: "CGV", k: "cinema", a: "광주광역시 광산구 용아로400번길 30 테라스56피크닉몰 2층", la: 35.178249, ln: 126.806447 },
    { n: "CGV 광주상무점", b: "CGV", k: "cinema", a: "광주광역시 서구 치평동 시청로 67", la: 35.15436, ln: 126.851114 },
    { n: "CGV 서전주점", b: "CGV", k: "cinema", a: "전북특별자치도 전주시 완산구 홍산로 260", la: 35.816787, ln: 127.10641 },
    { n: "CGV 전주고사점", b: "CGV", k: "cinema", a: "전북특별자치도 전주시 완산구 전주객사3길 72", la: 35.820452, ln: 127.142043 },
    { n: "CGV 전주효자점", b: "CGV", k: "cinema", a: "전북특별자치도 전주시 완산구 용머리로 45", la: 35.806906, ln: 127.115738 },
    { n: "CGV 순천신대점", b: "CGV", k: "cinema", a: "전라남도 순천시 해광로 199", la: 34.926134, ln: 127.552279 },
    { n: "메가박스 강남점", b: "메가박스", k: "cinema", a: "서울특별시 서초구 서초대로77길 3 아라타워", la: 37.497976, ln: 127.026537 },
    { n: "메가박스 마곡점", b: "메가박스", k: "cinema", a: "서울특별시 강서구 공항대로 247", la: 37.559273, ln: 126.834949 },
    { n: "메가박스 상암월드컵경기장점", b: "메가박스", k: "cinema", a: "서울특별시 마포구 월드컵로 240", la: 37.569264, ln: 126.898345 },
    { n: "메가박스 센트럴점", b: "메가박스", k: "cinema", a: "서울특별시 서초구 신반포로 176", la: 37.504432, ln: 127.003546 },
    { n: "메가박스 이수점", b: "메가박스", k: "cinema", a: "서울특별시 동작구 동작대로 89", la: 37.484711, ln: 126.981611 },
    { n: "메가박스 코엑스점", b: "메가박스", k: "cinema", a: "서울특별시 강남구 봉은사로 524", la: 37.512751, ln: 127.058674 },
    { n: "메가박스 화곡점", b: "메가박스", k: "cinema", a: "서울특별시 강서구 화곡로 142", la: 37.540613, ln: 126.83759 },
    { n: "메가박스 수원AK플라자점", b: "메가박스", k: "cinema", a: "경기도 수원시 팔달구 덕영대로 924", la: 37.266626, ln: 126.999935 },
    { n: "메가박스 고양스타필드점", b: "메가박스", k: "cinema", a: "경기도 고양시 덕양구 고양대로 1955", la: 37.646805, ln: 126.892526 },
    { n: "메가박스 김포한강신도시점", b: "메가박스", k: "cinema", a: "경기도 김포시 구래동 한강9로75번길 180", la: 37.64485, ln: 126.624294 },
    { n: "메가박스 남양주현대아울렛스페이스원점", b: "메가박스", k: "cinema", a: "경기도 남양주시 다산순환로 50 현대프리미엄 아울렛 스페이스원 3층", la: 37.616215, ln: 127.152503 },
    { n: "메가박스 부천스타필드시티점", b: "메가박스", k: "cinema", a: "경기도 부천시 소사구 옥길로 1", la: 37.461732, ln: 126.813819 },
    { n: "메가박스 안성스타필드점", b: "메가박스", k: "cinema", a: "경기도 안성시 공도읍 서동대로 3930-39", la: 36.994687, ln: 127.145723 },
    { n: "메가박스 킨텍스점", b: "메가박스", k: "cinema", a: "경기도 고양시 일산서구 호수로 817 레이킨스몰 3층", la: 37.668005, ln: 126.751743 },
    { n: "메가박스 하남스타필드점", b: "메가박스", k: "cinema", a: "경기도 하남시 미사대로 750", la: 37.545544, ln: 127.223708 },
    { n: "메가박스 송도점", b: "메가박스", k: "cinema", a: "인천광역시 연수구 D동 송도과학로16번길 33-4 2~4층 트리플스트리트", la: 37.378685, ln: 126.662839 },
    { n: "메가박스 대전중앙로점", b: "메가박스", k: "cinema", a: "대전광역시 중구 중앙로 126", la: 36.327667, ln: 127.424059 },
    { n: "메가박스 대전현대아울렛점", b: "메가박스", k: "cinema", a: "대전광역시 유성구 테크노중앙로 123", la: 36.424021, ln: 127.398658 },
    { n: "메가박스 세종나성점", b: "메가박스", k: "cinema", a: "세종특별자치시 나성로 38", la: 36.483581, ln: 127.263804 },
    { n: "롯데시네마 건대입구점", b: "롯데시네마", k: "cinema", a: "서울특별시 광진구 아차산로 262", la: 37.538539, ln: 127.073215 },
    { n: "롯데시네마 김포공항점", b: "롯데시네마", k: "cinema", a: "서울특별시 강서구 하늘길 77", la: 37.56381, ln: 126.803746 },
    { n: "롯데시네마 노원점", b: "롯데시네마", k: "cinema", a: "서울특별시 노원구 동일로 1414 롯데백화점 노원점 10층", la: 37.654871, ln: 127.061155 },
    { n: "롯데시네마 신대방점", b: "롯데시네마", k: "cinema", a: "서울특별시 동작구 시흥대로 606", la: 37.486479, ln: 126.905151 },
    { n: "롯데시네마 신림점", b: "롯데시네마", k: "cinema", a: "서울특별시 관악구 신림로 330", la: 37.484003, ln: 126.930287 },
    { n: "롯데시네마 월드타워점", b: "롯데시네마", k: "cinema", a: "서울특별시 송파구 올림픽로 300", la: 37.513998, ln: 127.104864 },
    { n: "롯데시네마 은평점", b: "롯데시네마", k: "cinema", a: "서울특별시 은평구 통일로 1050", la: 37.636774, ln: 126.917909 },
    { n: "롯데시네마 청량리점", b: "롯데시네마", k: "cinema", a: "서울특별시 동대문구 왕산로 214", la: 37.580688, ln: 127.048712 },
    { n: "롯데시네마 광명아울렛점", b: "롯데시네마", k: "cinema", a: "경기도 광명시 일직로 17", la: 37.424795, ln: 126.884286 },
    { n: "롯데시네마 구리아울렛점", b: "롯데시네마", k: "cinema", a: "경기도 구리시 동구릉로136번길 47", la: 37.611902, ln: 127.140657 },
    { n: "롯데시네마 동탄점", b: "롯데시네마", k: "cinema", a: "경기도 화성시 동탄역로 160", la: 37.200487, ln: 127.097963 },
    { n: "롯데시네마 별내점", b: "롯데시네마", k: "cinema", a: "경기도 남양주시 별내중앙로 10", la: 37.644652, ln: 127.127602 },
    { n: "롯데시네마 산본피트인점", b: "롯데시네마", k: "cinema", a: "경기도 군포시 번영로 485", la: 37.357896, ln: 126.930457 },
    { n: "롯데시네마 성남중앙점", b: "롯데시네마", k: "cinema", a: "경기도 성남시 수정구 산성대로 267", la: 37.441299, ln: 127.146401 },
    { n: "롯데시네마 수원점", b: "롯데시네마", k: "cinema", a: "경기도 수원시 권선구 세화로 134", la: 37.264451, ln: 126.997303 },
    { n: "롯데시네마 수지점", b: "롯데시네마", k: "cinema", a: "경기도 용인시 수지구 성복2로 38", la: 37.312647, ln: 127.081806 },
    { n: "롯데시네마 안산점", b: "롯데시네마", k: "cinema", a: "경기도 안산시 상록구 항가울로 422 롯데마트 안산점 4층", la: 37.318311, ln: 126.846263 },
    { n: "롯데시네마 용인기흥점", b: "롯데시네마", k: "cinema", a: "경기도 용인시 기흥구 기흥역로 63", la: 37.274613, ln: 127.116636 },
    { n: "롯데시네마 의정부민락점", b: "롯데시네마", k: "cinema", a: "경기도 의정부시 천보로 44", la: 37.744311, ln: 127.096295 },
    { n: "롯데시네마 파주운정점", b: "롯데시네마", k: "cinema", a: "경기도 파주시 목동동 청암로17번길 17", la: 37.729567, ln: 126.736601 },
    { n: "롯데시네마 평촌점", b: "롯데시네마", k: "cinema", a: "경기도 안양시 동안구 시민대로 180", la: 37.390226, ln: 126.950611 },
    { n: "롯데시네마 부평점", b: "롯데시네마", k: "cinema", a: "인천광역시 부평구 대정로 66", la: 37.493637, ln: 126.726567 },
    { n: "롯데시네마 인천아시아드점", b: "롯데시네마", k: "cinema", a: "인천광역시 서구 봉수대로 806", la: 37.546345, ln: 126.666462 },
    { n: "롯데시네마 원주무실점", b: "롯데시네마", k: "cinema", a: "강원특별자치도 원주시 능라동길 51", la: 37.334951, ln: 127.929998 },
    { n: "롯데시네마 제주연동점", b: "롯데시네마", k: "cinema", a: "제주특별자치도 제주시 과원로 128 B1F", la: 33.48086, ln: 126.494694 },
    { n: "롯데시네마 아산터미널점", b: "롯데시네마", k: "cinema", a: "충청남도 아산시 번영로 225", la: 36.784929, ln: 127.015906 },
    { n: "롯데시네마 서청주점", b: "롯데시네마", k: "cinema", a: "충청북도 청주시 흥덕구 비하동 순환로 1004", la: 36.644949, ln: 127.421249 },
    { n: "롯데시네마 대전관저점", b: "롯데시네마", k: "cinema", a: "대전광역시 서구 봉우로8번길 23", la: 36.302404, ln: 127.333762 },
    { n: "롯데시네마 대구상인점", b: "롯데시네마", k: "cinema", a: "대구광역시 달서구 월곡로 247", la: 35.816491, ln: 128.539222 },
    { n: "롯데시네마 대구율하점", b: "롯데시네마", k: "cinema", a: "대구광역시 동구 안심로 80", la: 35.867873, ln: 128.694075 },
    { n: "롯데시네마 울산점", b: "롯데시네마", k: "cinema", a: "울산광역시 남구 삼산로 282 롯데백화점 영플라자 3층", la: 35.538256, ln: 129.338149 },
    { n: "롯데시네마 광복점", b: "롯데시네마", k: "cinema", a: "부산광역시 중구 중앙대로 2 롯데백화점 아쿠아몰 9F", la: 35.098064, ln: 129.036071 },
    { n: "롯데시네마 동래점", b: "롯데시네마", k: "cinema", a: "부산광역시 동래구 중앙대로 1393", la: 35.211535, ln: 129.077648 },
    { n: "롯데시네마 동부산점", b: "롯데시네마", k: "cinema", a: "부산광역시 기장군 기장해안로 147 롯데몰 3층", la: 35.192329, ln: 129.212936 },
    { n: "롯데시네마 부산본점", b: "롯데시네마", k: "cinema", a: "부산광역시 부산진구 가야대로 772 롯데백화점부산본점 10F", la: 35.156905, ln: 129.056679 },
    { n: "롯데시네마 진주혁신점", b: "롯데시네마", k: "cinema", a: "경상남도 진주시 충무 공동 35", la: 35.18056, ln: 128.140214 },
    { n: "롯데시네마 광주수완점", b: "롯데시네마", k: "cinema", a: "광주광역시 광산구 장신로 98", la: 35.190367, ln: 126.820163 },
    { n: "롯데시네마 군산몰점", b: "롯데시네마", k: "cinema", a: "전북특별자치도 군산시 조촌로 130 롯데몰 군산점 4F", la: 35.976561, ln: 126.73863 },
    { n: "롯데시네마 전주점", b: "롯데시네마", k: "cinema", a: "전북특별자치도 전주시 완산구 온고을로 2", la: 35.83462, ln: 127.121958 },
    { n: "롯데마트 김포공항점", b: "롯데마트", k: "mart", a: "서울특별시 강서구 하늘길 38", la: 37.563391, ln: 126.803137 },
    { n: "롯데마트 양평점", b: "롯데마트", k: "mart", a: "경기도 양평군 양평읍 남북로 76", la: 37.489648, ln: 127.502575 },
    { n: "롯데마트 월드타워점", b: "롯데마트", k: "mart", a: "서울특별시 송파구 올림픽로 300", la: 37.514164, ln: 127.10482 },
    { n: "롯데마트 은평점", b: "롯데마트", k: "mart", a: "서울특별시 은평구 통일로 1050", la: 37.638256, ln: 126.917858 },
    { n: "롯데마트 제타플렉스점", b: "롯데마트", k: "mart", a: "서울특별시 송파구 올림픽로 240", la: 37.511646, ln: 127.096254 },
    { n: "롯데마트 중계점", b: "롯데마트", k: "mart", a: "서울특별시 노원구 노원로 330", la: 37.646814, ln: 127.07102 },
    { n: "롯데마트 청량리점", b: "롯데마트", k: "mart", a: "서울특별시 동대문구 왕산로 214", la: 37.580537, ln: 127.048556 },
    { n: "롯데마트 광교점", b: "롯데마트", k: "mart", a: "경기도 수원시 영통구 센트럴타운로22번길 85", la: 37.290315, ln: 127.049705 },
    { n: "롯데마트 김포한강점", b: "롯데마트", k: "mart", a: "경기도 김포시 장기동 김포한강2로 41", la: 37.640573, ln: 126.677481 },
    { n: "롯데마트 신갈점", b: "롯데마트", k: "mart", a: "경기 용인시 기흥구 중부대로 375 기흥역롯데캐슬스카이", la: 37.272465, ln: 127.10891 },
    { n: "롯데마트 수원몰점", b: "롯데마트", k: "mart", a: "경기도 수원시 권선구 세화로 134", la: 37.263578, ln: 126.996088 },
    { n: "롯데마트 수지몰점", b: "롯데마트", k: "mart", a: "경기도 용인시 수지구 성복2로 38", la: 37.312304, ln: 127.082252 },
    { n: "롯데마트 안산점", b: "롯데마트", k: "mart", a: "경기도 안산시 상록구 항가울로 422", la: 37.318015, ln: 126.846208 },
    { n: "롯데마트 덕소점", b: "롯데마트", k: "mart", a: "경기도 남양주시 와부읍 월문천로 33", la: 37.584765, ln: 127.214607 },
    { n: "롯데마트 판교점", b: "롯데마트", k: "mart", a: "경기도 성남시 분당구 대왕판교로606번길 58", la: 37.395611, ln: 127.11333 },
    { n: "롯데마트 삼산점", b: "롯데마트", k: "mart", a: "인천광역시 부평구 길주로 623", la: 37.508063, ln: 126.732067 },
    { n: "롯데마트 송도점", b: "롯데마트", k: "mart", a: "인천광역시 연수구 컨벤시아대로 177", la: 37.388292, ln: 126.643208 },
    { n: "롯데마트 청라국제도시점", b: "롯데마트", k: "mart", a: "인천광역시 서구 청라커낼로 252", la: 37.531391, ln: 126.648749 },
    { n: "롯데마트 춘천점", b: "롯데마트", k: "mart", a: "강원특별자치도 춘천시 방송길 84", la: 37.868696, ln: 127.717993 },
    { n: "롯데마트 대구율하점", b: "롯데마트", k: "mart", a: "대구광역시 동구 율하동 1117", la: 35.868882, ln: 128.692788 },
    { n: "롯데마트 수완점", b: "롯데마트", k: "mart", a: "광주광역시 광산구 장신로 98", la: 35.190276, ln: 126.821003 },
    { n: "롯데마트 아산터미널점", b: "롯데마트", k: "mart", a: "충청남도 아산시 모종동 번영로 225", la: 36.784662, ln: 127.016027 },
    { n: "롯데마트 서산점", b: "롯데마트", k: "mart", a: "충청남도 서산시 충의로 27", la: 36.773401, ln: 126.439264 },
    { n: "KTX 영등포역", b: "KTX", k: "station", a: "서울특별시 영등포구 경인로 846", la: 37.515602, ln: 126.907307 },
    { n: "KTX 행신역", b: "KTX", k: "station", a: "경기도 고양시 덕양구 소원로 102", la: 37.612278, ln: 126.834058 },
    { n: "KTX 서대전역", b: "KTX", k: "station", a: "대전광역시 중구 오류로 23", la: 36.322531, ln: 127.403802 },
    { n: "KTX 부산역", b: "KTX", k: "station", a: "부산광역시 동구 초량제3동 중앙대로", la: 35.115235, ln: 129.042176 },
    { n: "KTX 천안아산역", b: "KTX", k: "station", a: "충남 아산시 배방읍 희망로 100", la: 36.794538, ln: 127.104345 },
    { n: "롯데월드 부스럭롯데월드몰", b: "롯데월드", k: "themepark", a: "서울특별시 송파구 올림픽로 240", la: 37.511124, ln: 127.098022 },
    { n: "롯데월드 2층 어드벤처", b: "롯데월드", k: "themepark", a: "서울특별시 송파구 올림픽로 240 2층", la: 37.511124, ln: 127.098022 },
    { n: "롯데월드 4층 어드벤처", b: "롯데월드", k: "themepark", a: "서울특별시 송파구 올림픽로 240 4층", la: 37.511124, ln: 127.098022 },
    { n: "이마트 천호점", b: "이마트", k: "mart", a: "서울특별시 강동구 천호대로 1017", la: 37.538655, ln: 127.125368 },
    { n: "이마트 하월곡점", b: "이마트", k: "mart", a: "서울특별시 성북구 종암로 167", la: 37.604839, ln: 127.030908 },
    { n: "이마트 용산점", b: "이마트", k: "mart", a: "서울특별시 용산구 한강대로23길 55", la: 37.529563, ln: 126.965491 },
    { n: "이마트 왕십리점", b: "이마트", k: "mart", a: "서울특별시 성동구 왕십리광장로 17", la: 37.561977, ln: 127.038223 },
    { n: "이마트 월계점", b: "이마트", k: "mart", a: "서울특별시 노원구 마들로3길 15", la: 37.626542, ln: 127.061952 },
    { n: "이마트 자양점", b: "이마트", k: "mart", a: "서울특별시 광진구 아차산로 272", la: 37.538458, ln: 127.072862 },
    { n: "이마트 목동점", b: "이마트", k: "mart", a: "서울특별시 양천구 오목로 299", la: 37.525904, ln: 126.870327 },
    { n: "이마트 구로점", b: "이마트", k: "mart", a: "서울특별시 구로구 디지털로32길 43", la: 37.484427, ln: 126.897903 },
    { n: "이마트 마포점", b: "이마트", k: "mart", a: "서울특별시 마포구 백범로 212", la: 37.542367, ln: 126.953353 },
    { n: "이마트 명일점", b: "이마트", k: "mart", a: "서울특별시 강동구 고덕로 276", la: 37.554784, ln: 127.156062 },
    { n: "이마트 신도림점", b: "이마트", k: "mart", a: "서울특별시 구로구 새말로 97", la: 37.507111, ln: 126.890251 },
    { n: "이마트 영등포점", b: "이마트", k: "mart", a: "서울특별시 영등포구 영중로 15B2F", la: 37.517156, ln: 126.90292 },
    { n: "이마트 은평점", b: "이마트", k: "mart", a: "서울특별시 은평구 은평로 111", la: 37.600463, ln: 126.920172 },
    { n: "이마트 TK고양점", b: "이마트", k: "mart", a: "경기도 고양시 덕양구 고양대로 1955", la: 37.648114, ln: 126.897174 },
    { n: "이마트 TK하남점", b: "이마트", k: "mart", a: "경기도 하남시 미사대로 750", la: 37.545696, ln: 127.223911 },
    { n: "이마트 TK안성점", b: "이마트", k: "mart", a: "경기도 안성시 공도읍 서동대로 3930-39", la: 36.994574, ln: 127.148078 },
    { n: "이마트 하남점", b: "이마트", k: "mart", a: "경기도 하남시 덕풍서로 70 풍산지구 이마트", la: 37.55278, ln: 127.205405 },
    { n: "이마트 죽전점", b: "이마트", k: "mart", a: "경기도 용인시 수지구 포은대로 552", la: 37.325308, ln: 127.109907 },
    { n: "이마트 수지점", b: "이마트", k: "mart", a: "경기도 용인시 수지구 수지로 203", la: 37.319818, ln: 127.083436 },
    { n: "이마트 이천점", b: "이마트", k: "mart", a: "경기도 이천시 이섭대천로 1440-50", la: 37.29395, ln: 127.459151 },
    { n: "스타필드마켓 동탄점", b: "이마트", k: "mart", a: "경기도 화성시 동탄중앙로 376", la: 37.214454, ln: 127.079434 },
    { n: "이마트 수원점", b: "이마트", k: "mart", a: "경기도 수원시 권선구 경수대로 270", la: 37.249908, ln: 127.021761 },
    { n: "이마트 여주점", b: "이마트", k: "mart", a: "경기도 여주시 시 세종로 151", la: 37.284574, ln: 127.635438 },
    { n: "이마트 산본점", b: "이마트", k: "mart", a: "경기도 군포시 산본로 347", la: 37.361136, ln: 126.931269 },
    { n: "이마트 파주운정점", b: "이마트", k: "mart", a: "경기도 파주시 한울로 123", la: 37.710493, ln: 126.745055 },
    { n: "이마트 김포한강점", b: "이마트", k: "mart", a: "경기도 김포시 김포한강7로 71", la: 37.644428, ln: 126.628343 },
    { n: "이마트 풍산점", b: "이마트", k: "mart", a: "경기도 고양시 일산동구 하늘마을1로 25", la: 37.673968, ln: 126.787127 },
    { n: "이마트 광명소하점", b: "이마트", k: "mart", a: "경기도 광명시 소하로 97", la: 37.446736, ln: 126.884565 },
    { n: "이마트 부천중동점", b: "이마트", k: "mart", a: "경기도 부천시 원미구 석천로 188", la: 37.504103, ln: 126.763913 },
    { n: "이마트 분당점", b: "이마트", k: "mart", a: "경기도 성남시 분당구 불정로 134", la: 37.358902, ln: 127.11976 },
    { n: "이마트 의정부점", b: "이마트", k: "mart", a: "경기도 의정부시 민락로 210", la: 37.743174, ln: 127.102222 },
    { n: "이마트 TK스타필드수원점", b: "이마트", k: "mart", a: "경기도 수원시 장안구 수성로 175", la: 37.287427, ln: 126.991937 },
    { n: "이마트 화정점", b: "이마트", k: "mart", a: "경기도 고양시 덕양구 백양로 79", la: 37.632765, ln: 126.833388 },
    { n: "이마트 검단점", b: "이마트", k: "mart", a: "인천광역시 서구 당하동 서곶로 754", la: 37.585619, ln: 126.677216 },
    { n: "이마트 대전터미널점", b: "이마트", k: "mart", a: "대전광역시 동구 동서대로 1689 3층, 4층", la: 36.350232, ln: 127.436654 },
    { n: "이마트 세종점", b: "이마트", k: "mart", a: "세종특별자치시 금송로 687", la: 36.470903, ln: 127.250562 },
    { n: "이마트 월배점", b: "이마트", k: "mart", a: "대구광역시 달서구 진천로 92", la: 35.8173, ln: 128.523548 },
    { n: "이마트 김해점", b: "이마트", k: "mart", a: "경상남도 김해시 김해대로 2232", la: 35.230292, ln: 128.871831 },
    { n: "이마트 양산점", b: "이마트", k: "mart", a: "경상남도 양산시 양산역6길 12", la: 35.336882, ln: 129.02647 },
    { n: "이마트 천안서북점", b: "이마트", k: "mart", a: "충청남도 천안시 서북구 삼성대로 20", la: 36.838695, ln: 127.122334 },
    /* 2026-11-26 보강 — 공식 목록에는 있으나 좌표가 비어 있던 2곳(주소로 확인) */
    { n: "롯데마트 평촌점", b: "롯데마트", k: "mart", a: "경기도 안양시 동안구 시민대로160번길 20", la: 37.388582, ln: 126.950259 },
    { n: "롯데마트 롯데아울렛 파주점", b: "롯데마트", k: "mart", a: "경기도 파주시 회동길 390", la: 37.717819, ln: 126.693762 },
  ];
  /* 포켓몬코리아 「포켓몬 카드샵」 목록 16곳 (https://www.pokemonkorea.co.kr/pokemon_cardshop, 2026-11-18).
     lat·lng 는 2026-11-26 카카오 주소 검색(Geocoder)으로 공식 주소를 직접 찾아 넣은 값입니다.
     예전에는 지도가 열릴 때마다 카카오 키워드 검색(q)으로 좌표를 구했는데, 검색이 실패하면
     그 카드샵이 영구히 사라지고 검색 결과가 다른 동네 매장이면 엉뚱한 곳에 찍혔습니다
     (실측: 'TCG라인 구리' → 성남, '카드롤 대전' → 검색 실패). 이제 좌표는 고정값을 먼저 쓰고,
     q 는 좌표가 없는 항목의 예비 수단으로만 남깁니다. */
  var cardShops = [
    { id: "용산", name: "포켓몬 카드샵 용산", addr: "서울특별시 용산구 한강대로23길 55 아이파크몰 리빙파크 8층", q: "pokemon 카드샵 용산 아이파크몰", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu329", lat: 37.52985, lng: 126.964803 },
    { id: "역삼", name: "포켓몬 카드샵 카드냥 역삼", addr: "서울특별시 강남구 논현로77길 9 태원빌딩 4층", q: "카드냥 역삼", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu178", lat: 37.49679, lng: 127.037723 },
    { id: "목동", name: "포켓몬 카드샵 카드 챔프 목동", addr: "서울특별시 양천구 오목로 194 정우빌딩 2층", q: "카드챔프 목동", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu758", lat: 37.525199, lng: 126.858943 },
    { id: "인천", name: "포켓몬 카드샵 카드팝 인천", addr: "인천광역시 부평구 부평문화로66번길 21 4층", q: "카드팝 인천", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu211", lat: 37.493093, lng: 126.723935 },
    { id: "수원", name: "포켓몬 카드샵 카드플래닛 수원", addr: "경기도 수원시 영통구 청명로 73-1 2층", q: "카드플래닛 수원", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu193", lat: 37.253558, lng: 127.079068 },
    { id: "평택", name: "포켓몬 카드샵 카드홀릭 평택", addr: "경기도 평택시 평택2로 16 3층", q: "카드홀릭 평택", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu214", lat: 36.992738, lng: 127.088357 },
    { id: "구리", name: "포켓몬 카드샵 TCG 라인 구리", addr: "경기도 구리시 장자대로86번길 32 2층", q: "TCG라인 구리", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu789", lat: 37.586641, lng: 127.139527 },
    { id: "일산", name: "포켓몬 카드샵 카드필드 일산", addr: "경기도 고양시 일산서구 일중로15번길 23 2층", q: "카드필드 일산", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu825", lat: 37.681382, lng: 126.773024 },
    { id: "원주", name: "포켓몬 카드샵 카드스페이스 원주", addr: "강원도 원주시 능라동길 42 602호", q: "카드스페이스 원주", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu202", lat: 37.333831, lng: 127.929225 },
    { id: "강릉", name: "포켓몬 카드샵 카드웨이브 강릉", addr: "강원도 강릉시 솔올로 40 3층", q: "카드웨이브 강릉", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu809", lat: 37.765474, lng: 128.878406 },
    { id: "천안", name: "포켓몬 카드샵 카드프라임 천안", addr: "충청남도 천안시 서북구 백석로 130 2층", q: "카드프라임 천안", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu776", lat: 36.822354, lng: 127.125621 },
    { id: "대전", name: "포켓몬 카드샵 카드롤 대전", addr: "대전광역시 서구 둔산로 72 등오빌딩 5층", q: "카드롤 대전", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu749", lat: 36.35105, lng: 127.381835 },
    { id: "대구", name: "포켓몬 카드샵 트레이너 스쿨 대구", addr: "대구광역시 달서구 성당동 488-1 2층", q: "트레이너 스쿨 대구", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu246", lat: 35.841718, lng: 128.553059 },
    { id: "울산", name: "포켓몬 카드샵 TCG팩토리 울산", addr: "울산광역시 중구 번영로 454-1 1층", q: "TCG팩토리 울산", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu226", lat: 35.562588, lng: 129.333936 },
    { id: "부산", name: "포켓몬 카드샵 카드베이스 부산", addr: "부산광역시 동래구 명륜로129번길 54 4층", q: "카드베이스 부산", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu661", lat: 35.205445, lng: 129.079334 },
    { id: "광주", name: "포켓몬 카드샵 화성스토어TCG 광주", addr: "광주광역시 동구 중앙로160번길 22 2층", q: "화성스토어 광주", url: "https://www.pokemonkorea.co.kr/pokemon_cardshop/menu213", lat: 35.146972, lng: 126.915101 }
  ];

  /* 토이저러스 전국 13곳 (롯데마트 모바일 도와센터 매장 목록, 2026-11-26 확인).
     code 는 도와센터 점포 코드(점포별 재고 조회 키)이고, 좌표는 2026-11-26 카카오 장소 검색으로
     점포마다 확인한 값입니다. 카카오 업종(MT1 대형마트) 검색에는 토이저러스가 잡히지 않아
     (업종이 완구점) 지도에 따로 서지 않았습니다 — 이 표를 먼저 쓰고, 표에 없는 이름만 검색합니다.
     place 는 같은 건물(쇼핑몰·아울렛) 표기이고, host 는 같은 건물의 도와센터 롯데마트 점포 코드입니다
     (있으면 지도에서 한 마커로 묶어 '토이저러스 함께'로 적고, 없으면 토이저러스 단독 매장으로 그립니다). */
  var toysrusBranches = [
    { code: "2343", name: "토이저러스 은평점", place: "롯데몰 은평", host: "2342", lat: 37.637646, lng: 126.917578, addr: "서울 은평구 통일로 1050" },
    { code: "2326", name: "토이저러스 제타플렉스", place: "롯데마트 제타플렉스 잠실점", host: "2302", lat: 37.51167, lng: 127.096476, addr: "서울 송파구 올림픽로 240" },
    { code: "2339", name: "토이저러스 중계점", place: "롯데마트 중계점", host: "2307", lat: 37.64684, lng: 127.070956, addr: "서울 노원구 노원로 330" },
    { code: "2489", name: "토이저러스 광교점", place: "롯데마트 광교점", host: "2463", lat: 37.290811, lng: 127.049778, addr: "경기 수원시 영통구 센트럴타운로 85" },
    { code: "2416", name: "토이저러스 광명점", place: "롯데몰 광명점", host: "", lat: 37.423068, lng: 126.884801, addr: "경기 광명시 일직로 17" },
    { code: "2496", name: "토이저러스 기흥점", place: "롯데프리미엄아울렛 기흥점", host: "", lat: 37.225718, lng: 127.121736, addr: "경기 용인시 기흥구 신고매로 124" },
    { code: "2448", name: "토이저러스 롯데몰수지점", place: "롯데몰 수지점", host: "2446", lat: 37.312797, lng: 127.081667, addr: "경기 용인시 수지구 성복2로 38" },
    { code: "2492", name: "토이저러스 이천점", place: "롯데프리미엄아울렛 이천점", host: "", lat: 37.243197, lng: 127.399291, addr: "경기 이천시 호법면 프리미엄아울렛로 177-76" },
    { code: "2497", name: "토이저러스 파주점", place: "롯데프리미엄아울렛 파주점", host: "", lat: 37.719997, lng: 126.692672, addr: "경기 파주시 문발로 302" },
    { code: "2722", name: "토이저러스 수완점", place: "롯데마트 수완점", host: "2715", lat: 35.19036, lng: 126.82093, addr: "전남광주통합특별시 광산구 장신로 98" },
    { code: "2649", name: "토이저러스 대구율하점", place: "롯데마트 대구율하점", host: "2629", lat: 35.867935, lng: 128.693955, addr: "대구 동구 안심로 80" },
    { code: "2664", name: "토이저러스 대구죽전점", place: "롯데마트 대구죽전점", host: "", lat: 35.850884, lng: 128.538212, addr: "대구 달서구 달구벌대로 1567" },
    { code: "2662", name: "토이저러스 동부산점", place: "롯데마트 동부산점", host: "2658", lat: 35.192454, lng: 129.212313, addr: "부산 기장군 기장읍 기장해안로 147" }
  ];

  /* ==================================================================
   * v4.9 시세·이슈·신규팩·팝수 (「시세·팝수」 탭 데이터)
   * 시세: 2026-11-18 19:10 KST, KREAM 한글판 단품 상품 페이지의
   *   비로그인 공개 최근 체결 내역을 직접 확인한 값입니다.
   *   등락률은 "같은 옵션(Ungraded A)의 최근 두 체결"만 비교해 계산했고,
   *   KREAM이 페이지에 표시하는 '직전 거래 대비' 값은 등급·언어가 다른 체결과
   *   비교될 수 있어 pageDelta 에 그대로 옮겨 적었습니다(비고에 근거 표기).
   *   체결가는 수수료·배송비 반영 전 값이고, 상태·등급에 따라 달라집니다.
   * ================================================================== */

  /* ================================================================
   * 카드 실제 이미지 (v4.98, 2026-12-05)
   *   KREAM 상품 사진(한글판 우선, 없으면 일어판·영문판)과 TCGdex 공식 카드 이미지를
   *   내려받아 assets/cards/<카드 id>.webp 로 두고, 도감·퀴즈·주목 카드 TOP 5 가 이 파일을 씁니다.
   *   파일이 없는 카드는 예전처럼 그라데이션 카드로 그립니다.
   * ================================================================ */
  /* ================================================================
   * 세트 박스 실제 이미지 (v4.99, 2026-12-05)
   *   포켓몬스토어 공식 상품 이미지(m5·sv11b·sv9a·sv9·sv8a)와 KREAM 한글판
   *   미개봉 박스 상품 사진(m6a·sv10·sv8·starter)을 내려받아 투명 여백을 잘라
   *   assets/boxes/<세트 id>.webp 로 두고, 도감 세트 선택·세트 헤더·다른 박스
   *   정가 구매처 칩과 박스 보드가 이 파일을 씁니다. 파일이 없으면 이미지를
   *   넣지 않고 예전처럼 글자만으로 그립니다.
   * ================================================================ */
  var BOX_IMG = {
    m6a: "assets/boxes/m6a.webp",
    m5: "assets/boxes/m5.webp",
    sv11b: "assets/boxes/sv11b.webp",
    sv10: "assets/boxes/sv10.webp",
    sv9a: "assets/boxes/sv9a.webp",
    sv9: "assets/boxes/sv9.webp",
    sv8a: "assets/boxes/sv8a.webp",
    sv8: "assets/boxes/sv8.webp",
    starter: "assets/boxes/starter.webp"
  };

  var CARD_IMG = {
    "lugia-rs": 1,
    "mew-fur": 1,
    "mewtwo-fur": 1,
    "charizard-rh": 1,
    "magikarp-ar": 1,
    "pikachu-ex-126": 1,
    "ar-chandelure": 1,
    "ar-drifloon": 1,
    "ar-exeggutor": 1,
    "ar-lapras": 1,
    "ar-lycanroc": 1,
    "ar-zorua": 1,
    "classic-charizard": 1,
    "classic-lugia": 1,
    "classic-magikarp": 1,
    "classic-mewvmax": 1,
    "classic-pikachu": 1,
    "fur-mew": 1,
    "fur-mewtwo": 1,
    "m5-mur-darkrai": 1,
    "m5-sar-chandelure": 1,
    "m5-sar-darkrai": 1,
    "m5-sar-gladio": 1,
    "m5-sar-morpeko": 1,
    "m5-sar-muku": 1,
    "m5-sar-zeraora": 1,
    "m5-sr-misty": 1,
    "rgb-mew": 1,
    "sar-fuecoco": 1,
    "sar-gengar": 1,
    "sar-greninja": 1,
    "sar-jirachi": 1,
    "sar-mew": 1,
    "sar-mewtwo": 1,
    "sar-pikachu-a": 1,
    "sar-salamence": 1,
    "sar-sylveon": 1,
    "sv10-rr-mewtwo": 1,
    "sv10-sar-ariana": 1,
    "sv10-sar-crobat": 1,
    "sv10-sar-giovanni": 1,
    "sv10-sar-mewtwo": 1,
    "sv10-sar-moltres": 1,
    "sv10-sar-nidoking": 1,
    "sv10-ur-crobat": 1,
    "sv10-ur-jamming": 1,
    "sv10-ur-mewtwo": 1,
    "sv11b-bwr-zekrom": 1,
    "sv11b-sar-kyurem": 1,
    "sv11b-sar-meloetta": 1,
    "sv11b-sar-nplan": 1,
    "sv11b-sar-zekrom": 1,
    "sv8-sar-grusha": 1,
    "sv8-sar-milotic": 1,
    "sv8-sar-pikachu": 1,
    "sv8a-sar-ceruledge": 1,
    "sv8a-sar-eevee": 1,
    "sv8a-sar-espeon": 1,
    "sv8a-sar-flareon": 1,
    "sv8a-sar-glaceon": 1,
    "sv8a-sar-jolteon": 1,
    "sv8a-sar-leafeon": 1,
    "sv8a-sar-moon": 1,
    "sv8a-sar-sylveon": 1,
    "sv8a-sar-terapagos": 1,
    "sv8a-sar-umbreon": 1,
    "sv8a-sar-vaporeon": 1,
    "sv8a-ur-pikachu": 1,
    "sv9-sar-bellibolt": 1,
    "sv9-sar-clefairy": 1,
    "sv9-sar-salamence": 1,
    "sv9-sar-volcanion": 1,
    "sv9-sar-zacian": 1,
    "sv9-sar-zoroark": 1,
    "sv9-sr-iris": 1,
    "sv9-sr-zoroark": 1,
    "sv9a-ar-lapras": 1,
    "sv9a-ar-psyduck": 1,
    "sv9a-sar-adventure": 1,
    "sv9a-sar-garchomp": 1,
    "sv9a-sar-hooh": 1,
    "sv9a-sar-mabosstiff": 1,
    "sv9a-ur-garchomp": 1,
    "sv9a-ur-hooh": 1
  };

  var KREAM_CHECKED = {
    date: "2026-11-18",
    time: "19:10",
    label: "KREAM 한글판 · 비로그인 공개 최근 체결",
    collection: "https://kream.co.kr/content/17991",
    search: "https://kream.co.kr/search?keyword=30%EC%A3%BC%EB%85%84%20%EA%B8%B0%EB%85%90%ED%8C%A9%20%ED%95%9C%EA%B8%80%ED%8C%90"
  };

  var kreamMovers = [
    {
      id: "lugia-rs", name: "루기아 RS", en: "Lugia RS", num: "142/103", model: "M6A142-103",
      rarity: "RS", tag: "classic", set: "30th CELEBRATION", kreamId: 1094183,
      url: "https://kream.co.kr/products/1094183",
      lastPrice: 42000, lastWhen: "1시간 전", prevPrice: 32000, prevWhen: "3시간 전",
      trades: 249, dir: "up", pct: 31.3, diff: 10000, pageDelta: null
    },
    {
      id: "mew-fur", name: "뮤 ex FUR", en: "Mew ex FUR", num: "135/103", model: "M6A135-103",
      rarity: "FUR", tag: "fur", set: "30th CELEBRATION", kreamId: 1094181,
      url: "https://kream.co.kr/products/1094181",
      lastPrice: 25000, lastWhen: "3시간 전", prevPrice: 20000, prevWhen: "6시간 전",
      trades: 305, dir: "up", pct: 25.0, diff: 5000,
      pageDelta: { text: "▼ 50,000원 (-66.7%)", kind: "down", note: "BRG 10 영문 75,000원 체결과 비교된 값" }
    },
    {
      id: "pikachu-ex-126", name: "피카츄 ex", en: "Pikachu ex", num: "126/103", model: "M6A126-103",
      rarity: "SAR", tag: "sar", set: "30th CELEBRATION", kreamId: 1094178,
      url: "https://kream.co.kr/products/1094178",
      lastPrice: 22000, lastWhen: "46분 전", prevPrice: 21000, prevWhen: "6시간 전",
      trades: 229, dir: "up", pct: 4.8, diff: 1000, pageDelta: null
    },
    {
      id: "charizard-rh", name: "리자몽 RH", en: "Charizard RH", num: "137/103", model: "M6A137-103",
      rarity: "RH", tag: "classic", set: "30th CELEBRATION", kreamId: 1094182,
      url: "https://kream.co.kr/products/1094182",
      lastPrice: 49000, lastWhen: "7시간 전", prevPrice: 48000, prevWhen: "7시간 전",
      trades: 331, dir: "up", pct: 2.1, diff: 1000,
      pageDelta: { text: "▼ 101,000원 (-67.3%)", kind: "down", note: "BRG 10 영문 150,000원 체결과 비교된 값" }
    },
    {
      id: "pikachu-ex-127", name: "피카츄 ex", en: "Pikachu ex", num: "127/103", model: "M6A127-103",
      rarity: "SAR", tag: "sar", set: "30th CELEBRATION", kreamId: 1094179,
      url: "https://kream.co.kr/products/1094179",
      lastPrice: 21000, lastWhen: "46분 전", prevPrice: 22000, prevWhen: "6시간 전",
      trades: 204, dir: "down", pct: -4.5, diff: -1000,
      pageDelta: { text: "▼ 1,000원 (-4.5%)", kind: "down", note: "같은 옵션끼리 비교된 값" }
    },
    {
      id: "magikarp-ar", name: "잉어킹 AR", en: "Magikarp AR", num: "165/103", model: "M6A165-103",
      rarity: "AR", tag: "ar", set: "30th CELEBRATION", kreamId: 1094186,
      url: "https://kream.co.kr/products/1094186",
      lastPrice: 20000, lastWhen: "2시간 전", prevPrice: 20000, prevWhen: "8시간 전",
      trades: 224, dir: "flat", pct: 0, diff: 0, pageDelta: null
    },
    {
      id: "mewtwo-fur", name: "뮤츠 ex FUR", en: "Mewtwo ex FUR", num: "134/103", model: "M6A134-103",
      rarity: "FUR", tag: "fur", set: "30th CELEBRATION", kreamId: 1094180,
      url: "https://kream.co.kr/products/1094180",
      lastPrice: 75000, lastWhen: "7시간 전", prevPrice: 21000, prevWhen: "등급 없음",
      trades: 282, dir: "na", pct: null, diff: null,
      pageDelta: { text: "▲ 54,000원 (+257.1%)", kind: "up", note: "직전 Ungraded A 21,000원과 비교된 값 · 75,000원 체결은 등급 표기 없음" }
    }
  ];

  /* 번호·카드명 조회용 인덱스 — KREAM 상품 페이지의 모델번호로 확인한 번호만 넣었습니다. */
  var cardNumbers = [
    { num: "126/103", name: "피카츄 ex", en: "Pikachu ex", rarity: "SAR", tag: "sar", set: "30th CELEBRATION", kream: "https://kream.co.kr/products/1094178" },
    { num: "127/103", name: "피카츄 ex", en: "Pikachu ex", rarity: "SAR", tag: "sar", set: "30th CELEBRATION", kream: "https://kream.co.kr/products/1094179" },
    { num: "129/103", name: "뮤 ex", en: "Mew ex", rarity: "SAR", tag: "sar", set: "30th CELEBRATION", kream: "" },
    { num: "130/103", name: "님피아 ex", en: "Sylveon ex", rarity: "SAR", tag: "sar", set: "30th CELEBRATION", kream: "https://kream.co.kr/products/1120208" },
    { num: "134/103", name: "뮤츠 ex", en: "Mewtwo ex", rarity: "FUR", tag: "fur", set: "30th CELEBRATION", kream: "https://kream.co.kr/products/1094180" },
    { num: "135/103", name: "뮤 ex", en: "Mew ex", rarity: "FUR", tag: "fur", set: "30th CELEBRATION", kream: "https://kream.co.kr/products/1094181" },
    { num: "137/103", name: "리자몽", en: "Charizard", rarity: "RH", tag: "classic", set: "30th CELEBRATION", kream: "https://kream.co.kr/products/1094182" },
    { num: "142/103", name: "루기아", en: "Lugia", rarity: "RS", tag: "classic", set: "30th CELEBRATION", kream: "https://kream.co.kr/products/1094183" },
    { num: "165/103", name: "잉어킹", en: "Magikarp", rarity: "AR", tag: "ar", set: "30th CELEBRATION", kream: "https://kream.co.kr/products/1094186" }
  ];

  /* 번호 구간 안내 — 30th CELEBRATION 017~046은 피카츄 30종입니다. */
  var cardRanges = [
    { set: "30th CELEBRATION", total: 176, from: 17, to: 46, label: "피카츄 30종 (017~046)", note: "30명의 일러스트레이터가 한 장씩 그린 피카츄 시리즈입니다. 카드마다 01/30~30/30 마크가 들어갑니다." }
  ];

  /* -------------------------------------------------- 신규 팩 발매 소식 */
  var newReleases = [
    {
      date: "2026-12-23", status: "예정", kind: "soon",
      name: "확장팩 「파동시커」 (한글판)", type: "확장팩 · 한글판",
      price: "1팩 1,500원 / 1상자 45,000원", config: "1팩 5장 · 1상자 30팩(150장) · 12/18 카드샵 선행",
      url: "https://pokemoncard.co.kr/card/1004",
      note: "12월 18일(금) 전국 포켓몬 카드샵 선행 발매 후 12월 23일(수) 정식 발매. 일본 M7 「하도우시커(Aura Seeker)」의 한글판입니다. 점포에 따라 상자 단위로만 파는 곳이 있습니다."
    },
    {
      date: "2026-12-11", status: "예정", kind: "soon",
      name: "MEGA 스페셜 덱 세트 「메가장크로다일·메가망나뇽·메가팬텀」", type: "구축덱 · 한글판",
      price: "55,000원", config: "덱 3종 각 60장 · 포켓몬 동전 3 · 플레이매트 · 카드 박스",
      url: "https://pokemoncard.co.kr/card/1003",
      note: "구축덱 3종과 배틀에 필요한 구성품이 한 상자에 들어 있습니다. 같은 카드가 여러 장 들어 있는 구축덱입니다."
    },
    {
      date: "2026-11-20", status: "발매", kind: "done",
      name: "GS25 포켓몬스터 팜사이즈 원더 피규어", type: "편의점 굿즈 · GS25",
      price: "개당 5,800원", config: "1탄 6종 · 2탄 8종 · 3탄 6종 = 총 20종 랜덤 · 몬스터볼 케이스",
      url: "https://product.woodongs.com/item/gs25/6970834313420",
      note: "출시일 2026-11-20. 종료일은 따로 공지되지 않았고 점포별 재고 소진 시까지 판매합니다. 지도 탭의 '팜사이즈 원더 피규어'에서 주변 GS25 재고를 확인할 수 있습니다."
    },
    {
      date: "2026-11-20", status: "예정", kind: "soon",
      name: "아크릴 카드 홀더 세트 「개굴닌자」", type: "특별 제품 · 한글판",
      price: "30,000원", config: "프로모 「개굴닌자 ex」 1장 · 아크릴 카드 홀더 1개 · 30th CELEBRATION 3팩",
      url: "https://pokemoncard.co.kr/card/990",
      note: "공식 제품 페이지 발매일 2026-11-20 기준. 매장 입고는 점포별로 다를 수 있습니다."
    },
    {
      date: "2026-11-20", status: "예정", kind: "soon",
      name: "아크릴 카드 홀더 세트 「님피아」", type: "특별 제품 · 한글판",
      price: "30,000원", config: "프로모 「님피아 ex」 1장 · 아크릴 카드 홀더 1개 · 30th CELEBRATION 3팩",
      url: "https://pokemoncard.co.kr/card/988",
      note: "개굴닌자 세트와 홀더 수량·동봉 확장팩은 같고 프로모 카드만 다릅니다."
    },
    {
      date: "2026-11-27", status: "해외", kind: "overseas",
      name: "확장팩 「하도우시커」 (일본 M7)", type: "확장팩 · 일본판",
      price: "1팩 200엔 (약 1,700원)", config: "1팩 5장 · 메가루카리오Z ex · 메가한카리아스Z ex · 메가앱솔Z ex",
      url: "https://tcgnews.kr/article/256",
      note: "일본판은 2026-11-27 발매로 1팩 200엔입니다. 한글판 「파동시커」는 12/18 카드샵 선행·12/23 정식 발매이고 1팩 1,500원·1상자 45,000원입니다."
    },
    {
      date: "2026-10-07", status: "발매", kind: "done",
      name: "30th CELEBRATION FUTURISTIC BOX", type: "특별 세트 · 한글판",
      price: "275,000원", config: "FUR 피카츄 ex 프로모 2종 · 카드 실드 64장 · 플레이매트 · 덱·카운터 케이스 · 금속 데미지 카운터 주사위 12개 · 디스플레이 프레임",
      url: "https://pokemoncard.co.kr/card/975",
      store: "https://www.pokemonstore.co.kr/pages/pokemoncardgame30th/product/furbox/index.html",
      note: "확장팩은 들어 있지 않은 배틀 구성품 세트입니다."
    },
    {
      date: "2026-09-30", status: "발매", kind: "done",
      name: "MEGA 스타터 세트 ex 3종", type: "구축덱 · 한글판",
      price: "각 17,000원", config: "이브이 ex · 조로아&조로아크 ex · 나오하&마스카나 ex · 덱 60장 + 데미지 카운터·동전·플레이매트·가이드",
      url: "https://pokemoncard.co.kr/card/966",
      note: "구축덱은 팩이 아니라 덱 구성이 정해진 상품입니다. 확장팩만으로는 대전할 수 없습니다."
    },
    {
      date: "2026-09-16", status: "발매", kind: "done",
      name: "확장팩 「30th CELEBRATION」", type: "확장팩 · 한글판",
      price: "1팩 3,500원 / 1박스 70,000원", config: "1팩 6장 · 1박스 20팩(120장) · 176종(기본 103종)",
      url: "https://pokemoncard.co.kr/card/960",
      note: "전 세계 동시 발매. KREAM 미개봉 1박스는 72,000~76,000원선입니다(시세 확인 시점 기준)."
    },
    {
      date: "2026-08-21", status: "발매", kind: "done",
      name: "확장팩 「스톰에메랄다」", type: "확장팩 · 한글판",
      price: "1팩 1,500원 / 1상자 45,000원", config: "1팩 5장 · 1상자 30팩(150장) · 메가레쿠쟈 ex",
      url: "https://pokemoncard.co.kr/card/938",
      note: "2026-08-16 포켓몬 카드샵 선행 발매 후 8/21 일반 발매."
    }
  ];

  /* ------------------------------------------- 실시간 재고 조회 서버 프리셋 */
  /* 2026-12-04 열린 임시 터널 주소입니다. 태블릿에서 cloudflared 터널을 다시 열면
     주소가 바뀌면 이 값만 고치면 사이트 전체가 새 주소로 조회합니다.
     주의: 이 페이지는 공개 사이트라 주소도 함께 공개됩니다. 조회 서버는 읽기 전용입니다. */
  var relayPreset = {
    label: "home-tablet v2.6 · 고정 터널",
    url: "https://relay.pokemoa.co.kr",
    updated: "2026-12-04"
  };

  /* ------------------------------------------------------ 팝수 조회 도구 */
  var popTools = {
    note: "PSA Pop Report와 BRG 팝 리포트는 로그인·CORS·자동화 차단 때문에 이 사이트 안에서 표를 직접 읽어 오지 못합니다. 검색어를 복사해 공식 사이트에서 확인하는 방식이고, 실시간 조회(/api/pop?q=)가 연결되면 같은 화면에서 결과를 받아 표시합니다.",
    psa: { label: "PSA Pop Report", url: "https://www.psacard.com/Pop/Search", home: "https://www.psacard.com/pop" },
    brg: { label: "BRG 팝 리포트", url: "https://break.co.kr/pop-report", global: "https://www.breakgrading.com" },
    kream: "https://kream.co.kr/search?keyword=",
    pricecharting: "https://www.pricecharting.com/search-products?q="
  };

  /* ------------------------------------------- GS25 신상 피규어 (2026-11-20) */
  /* 출처: GS25 공식 SNS(2026-11-20)를 인용한 금강일보 보도, 우리동네GS 상품 검색 API·상품 페이지(2026-11-21 확인).
     상품코드는 우리동네GS 검색 API가 돌려준 바코드로, 중계 서버의 GS25 재고 조회(/api/gs25?item=)에 그대로 씁니다.
     이미지는 GS25 공식 SNS 판매 이미지와 우리동네GS 공식 상품 이미지를 저장해 상대 경로로 씁니다(핫링크 차단 회피). */
  var figure = {
    id: "gs25-palmsize-wonders",
    brand: "gs25",
    brandLabel: "GS25",
    name: "포켓몬스터 팜사이즈 원더 피규어",
    short: "팜사이즈 원더 피규어",
    english: "PALMSIZE WONDERS",
    release: "2026-11-20",
    releaseLabel: "2026.11.20 출시",
    periodNote: "별도 종료일 없이 점포별 재고가 소진될 때까지 판매합니다.",
    price: 5800,
    priceLabel: "개당 5,800원",
    unit: "개",
    totalCount: 20,
    config: "1탄 6종 · 2탄 8종 · 3탄 6종 · 총 20종 랜덤",
    summary: "손바닥에 쏙 들어오는 팜사이즈 랜덤 피규어입니다. 몬스터볼 모양 케이스에 담겨 나오고, 시리즈별로 1종이 랜덤으로 들어 있습니다.",
    image: "assets/img/figure/palmsize-wonders-gs25.jpg",
    imageWidth: 600,
    imageHeight: 736,
    imageAlt: "GS25 포켓몬스터 팜사이즈 원더 피규어 공식 판매 이미지 — 몬스터볼 케이스와 1탄 6종 피규어",
    sourceNote: "사진 = GS25 공식 SNS(2026-11-20) · 금강일보 보도",
    keywords: ["팜사이즈", "팜 사이즈", "원더", "원더피규어", "원더 피규어", "피규어", "포켓볼", "몬스터볼", "palmsize", "wonders", "gs25 피규어", "gs25피규어"],
    series: [
      {
        no: 1,
        count: 6,
        code: "6970834313420",
        itemName: "퍼니즘)포켓몬스터팜사이즈원더1",
        lineup: ["파이리", "꼬부기", "이상해씨", "고라파덕", "이브이", "피카츄"],
        image: "assets/img/figure/palmsize-wonder-1.jpg",
        url: "https://product.woodongs.com/item/gs25/6970834313420"
      },
      {
        no: 2,
        count: 8,
        code: "6970834313864",
        itemName: "퍼니즘)포켓몬스터팜사이즈원더2",
        lineup: ["샤미드", "쥬피썬더", "에브이", "부스터", "리피아", "블래키", "글레이시아", "님피아"],
        image: "assets/img/figure/palmsize-wonder-2.jpg",
        url: "https://product.woodongs.com/item/gs25/6970834313864"
      },
      {
        no: 3,
        count: 6,
        code: "6971680453339",
        itemName: "퍼니즘)포켓몬스터팜사이즈원더3",
        lineup: ["뮤츠", "식스테일", "망나뇽", "팬텀", "푸린", "뮤"],
        image: "assets/img/figure/palmsize-wonder-3.jpg",
        url: "https://product.woodongs.com/item/gs25/6971680453339"
      }
    ],
    officialUrl: "https://woodongs.com/",
    productUrl: "https://product.woodongs.com/item/gs25/6970834313420",
    sources: [
      { label: "금강일보 보도(2026-11-20 · 사진=GS25 공식 SNS)", url: "https://www.ggilbo.com/news/articleView.html?idxno=1194475" },
      { label: "우리동네GS 공식 상품 페이지", url: "https://product.woodongs.com/item/gs25/6970834313420" }
    ],
    /* 재고 조회 — 중계 v2.2 의 상품 지정 3km 격자(/api/gs25-grid)를 씁니다.
       지도의 반경 1km·3km 선택을 따라 조회하고, 태블릿이 아직 v2.1 이면(404)
       예전 상품 지정 조회(/api/gs25?item=, 1km)로 자동으로 물러납니다. */
    stock: {
      mode: "gs25-grid",
      note: "GS25 앱(우리동네GS) 실시간 재고를 중계 서버로 조회합니다. 중계 v2.2 부터는 지도에서 고른 반경(1km·3km) 안 GS25 점포를 격자로 함께 확인합니다."
    }
  };

  /* ------------------------------------------------------ 사실 메모(출처) */
  var facts = [
    { label: "정가·구성", text: "포켓몬 카드 게임 공식 제품 정보 (1팩 3,500원 / 1상자 70,000원, 1팩 6장, 1상자 20팩)", url: "https://pokemoncard.co.kr/card/960" },
    { label: "추첨 일정", text: "포켓몬스토어 30주년 특설 페이지 및 2차 추첨 안내 보도(10/20)", url: "https://www.pokemonstore.co.kr/pages/pokemoncardgame30th/product/index.html" },
    { label: "편의점 입고", text: "편의점 판매 일정 보도(10/9 세계일보 · 10/20 TCG뉴스 정리)", url: "https://tcgnews.kr/article/34" },
    { label: "SSG 판매 조건", text: "SSG 공식인증샵 상품 페이지 (70,000원 + 배송비 3,000원)", url: "https://www.ssg.com/item/itemView.ssg?itemId=1000881834004" },
    { label: "수록 카드", text: "30th CELEBRATION 카드 목록 (176종 · FUR 2종 · SAR 10종 · AR 20종 · 복각 30종)", url: "https://www.tcgheart.com/set/30th-celebration-korean" },
    { label: "KREAM 시세", text: "KREAM 미개봉 1박스 (한글판 · 슈링크 76,000원 / 논슈링크 72,000원 · 배송비·수수료 별도 · 확인 시점 기준)", url: "https://kream.co.kr/search?keyword=30th%20CELEBRATION" }
  ];

  return {
    SITE: SITE,
    SET: SET_TARGET,
    SETS: SETS,
    STORE_CHECK: STORE_CHECK,
    channels: channels,
    trends: trends,
    cards: cards,
    timeline: timeline,
    weekdayGuide: weekdayGuide,
    recentStock: recentStock,
    calendar: calendar,
    regions: regions,
    osmSnapshot: osmSnapshot,
    cardProducts: cardProducts,
    brands: brands,
    brandMeta: brandMeta,
    offlineBrands: offlineBrands,
    vendingPoints: vendingPoints,
    cardShops: cardShops,
    toysrusBranches: toysrusBranches,
    shortcuts: shortcuts,
    faq: faq,
    facts: facts,
    BOX_IMG: BOX_IMG,
    CARD_IMG: CARD_IMG,
    KREAM_CHECKED: KREAM_CHECKED,
    kreamMovers: kreamMovers,
    cardNumbers: cardNumbers,
    cardRanges: cardRanges,
    newReleases: newReleases,
    figure: figure,
    popTools: popTools,
    relayPreset: relayPreset
  };
})();
