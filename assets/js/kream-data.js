/* =========================================================================
 * 포켓몬카드모아 — KREAM 공개 체결 시세 (assets/js/kream-data.js)
 *
 *   왜 data.js 에서 떼어 냈나 (2026-12-11)
 *     시세는 자주 갱신되는 값인데, data.js 는 세트·가이드·카드 정적 페이지의 내용 출처라
 *     시세만 고쳐도 sitemap.xml 의 lastmod 60개가 통째로 오늘 날짜로 밀렸습니다.
 *     이 파일만 고치면 홈(index.html)과 guides/market-pop.html 의 lastmod 만 따라갑니다.
 *     build-static.py 의 HOME_DATA_FILES·content_sources 에 이 파일이 들어 있습니다.
 *
 *   갱신 방법
 *     1) kream.co.kr 상품 페이지(비로그인)의 '체결 거래' 목록에서 옵션·거래가·거래일을 읽습니다.
 *     2) lastPrice/lastOpt/lastWhen = 가장 최근 체결, prev* = 같은 옵션의 직전 체결.
 *     3) KREAM 이 화면에 표시하는 '직전 거래 대비' 값은 pageDelta 에 그대로 옮기고 비교 대상을 적습니다.
 *     4) 확인 시각(checked.date·time)을 지금으로 바꿉니다.
 *        날짜는 반드시 YYYY-MM-DD 로 적습니다. "7시간 전" 같은 상대 시간은 쓰지 않습니다
 *        (스냅숏이 멈춘 뒤에도 최신처럼 읽혀서 2026-11-18 값이 12월에 '7시간 전'으로 남았습니다).
 * ========================================================================= */
window.POKEMOA_KREAM = (function () {
  "use strict";

  /* ==================================================================
   * KREAM 공개 체결 시세 — 「주목 카드 TOP 5」·시세 표·가이드 표가 쓰는 값
   * 시세: 2026-12-28 07:39 KST, KREAM 한글판 단품 상품 페이지의
   *   비로그인 공개 최근 체결 내역을 직접 확인한 값입니다.
   *   · lastOpt/prevOpt — 그 체결의 옵션(등급·언어). KREAM은 같은 카드라도 옵션마다
   *     값이 따로 붙기 때문에, 옵션을 함께 적지 않으면 가격이 다른 옵션 것으로 오해됩니다.
   *   · 등락률(dir·pct·diff)은 "같은 옵션의 최근 두 체결"만 비교해 계산하고, 같은 옵션의
   *     직전 체결이 공개 목록에 없으면 dir:"na"(비교 불가)로 둡니다.
   *   · pageDelta — KREAM 페이지에 표시되는 '직전 거래 대비' 값을 그대로 옮겨 적은 것으로,
   *     등급·언어가 다른 체결과 비교된 값일 수 있습니다(비고에 비교 대상을 적었습니다).
   *   · lastWhen/prevWhen — 체결일. 2026-12-11 이전 스냅숏은 KREAM이 상대 시간("7시간 전")을
   *     그대로 보여 주던 값을 옮겨 적은 것이라, 화면에 상대 시간이 그대로 남았습니다. 이제는
   *     확인 시점(위 시각)을 기준으로 날짜(YYYY-MM-DD)로 바꿔 적고, 상대 시간은 쓰지 않습니다.
   *   체결가는 수수료·배송비 반영 전 값이고, 상태·등급에 따라 달라집니다.
   * ================================================================== */

  var checked = {
    date: "2026-12-28",
    time: "07:39",
    label: "KREAM 한글판 · 비로그인 공개 최근 체결",
    collection: "https://kream.co.kr/content/17991",
    search: "https://kream.co.kr/search?keyword=30%EC%A3%BC%EB%85%84%20%EA%B8%B0%EB%85%90%ED%8C%A9%20%ED%95%9C%EA%B8%80%ED%8C%90"
  };

  var movers = [
    {
      id: "lugia-rs", name: "루기아 RS", en: "Lugia RS", num: "142/103", model: "M6A142-103",
      rarity: "RS", tag: "classic", set: "30th CELEBRATION", kreamId: 1094183,
      url: "https://kream.co.kr/products/1094183",
      lastPrice: 34000, lastOpt: "Ungraded A", lastWhen: "2026-12-27",
      prevPrice: 30000, prevOpt: "Ungraded A", prevWhen: "2026-12-26",
      trades: 414, dir: "up", pct: 13.3, diff: 4000,
      pageDelta: { text: "▼ 37,000원 (-52.1%)", kind: "down", note: "Ungraded A 34,000원과 직전 BRG 10 영문 71,000원(2026-12-27)을 비교한 KREAM 표시값" }
    },
    {
      id: "mew-fur", name: "뮤 ex FUR", en: "Mew ex FUR", num: "135/103", model: "M6A135-103",
      rarity: "FUR", tag: "fur", set: "30th CELEBRATION", kreamId: 1094181,
      url: "https://kream.co.kr/products/1094181",
      lastPrice: 33000, lastOpt: "Ungraded A", lastWhen: "2026-12-27",
      prevPrice: 28000, prevOpt: "Ungraded A", prevWhen: "2026-12-27",
      trades: 490, dir: "up", pct: 17.9, diff: 5000,
      pageDelta: { text: "▲ 5,000원 (+17.9%)", kind: "up", note: "Ungraded A 33,000원과 직전 Ungraded A 28,000원(2026-12-27)을 비교한 KREAM 표시값" }
    },
    {
      id: "pikachu-ex-126", name: "피카츄 ex", en: "Pikachu ex", num: "126/103", model: "M6A126-103",
      rarity: "SAR", tag: "sar", set: "30th CELEBRATION", kreamId: 1094178,
      url: "https://kream.co.kr/products/1094178",
      lastPrice: 64000, lastOpt: "BRG 10 영문", lastWhen: "2026-12-28",
      prevPrice: 51000, prevOpt: "BRG 10 영문", prevWhen: "2026-12-27",
      trades: 348, dir: "up", pct: 25.5, diff: 13000,
      pageDelta: { text: "▲ 40,000원 (+166.7%)", kind: "up", note: "BRG 10 영문 64,000원과 직전 Ungraded A 24,000원(2026-12-27)을 비교한 KREAM 표시값" }
    },
    {
      id: "charizard-rh", name: "리자몽 RH", en: "Charizard RH", num: "137/103", model: "M6A137-103",
      rarity: "RH", tag: "classic", set: "30th CELEBRATION", kreamId: 1094182,
      url: "https://kream.co.kr/products/1094182",
      lastPrice: 46000, lastOpt: "Ungraded A", lastWhen: "2026-12-28",
      prevPrice: 57000, prevOpt: "Ungraded A", prevWhen: "2026-12-27",
      trades: 552, dir: "down", pct: -19.3, diff: -11000,
      pageDelta: { text: "▼ 22,000원 (-32.4%)", kind: "down", note: "Ungraded A 46,000원과 직전 BRG 9 영문 68,000원(2026-12-27)을 비교한 KREAM 표시값" }
    },
    {
      id: "pikachu-ex-127", name: "피카츄 ex", en: "Pikachu ex", num: "127/103", model: "M6A127-103",
      rarity: "SAR", tag: "sar", set: "30th CELEBRATION", kreamId: 1094179,
      url: "https://kream.co.kr/products/1094179",
      lastPrice: 59000, lastOpt: "BRG 10 영문", lastWhen: "2026-12-28",
      prevPrice: 27000, prevOpt: "BRG 9 영문", prevWhen: "2026-12-27",
      trades: 320, dir: "na", pct: null, diff: null,
      pageDelta: { text: "▲ 32,000원 (+118.5%)", kind: "up", note: "BRG 10 영문 59,000원과 직전 BRG 9 영문 27,000원(2026-12-27)을 비교한 KREAM 표시값" }
    },
    {
      id: "magikarp-ar", name: "잉어킹 AR", en: "Magikarp AR", num: "165/103", model: "M6A165-103",
      rarity: "AR", tag: "ar", set: "30th CELEBRATION", kreamId: 1094186,
      url: "https://kream.co.kr/products/1094186",
      lastPrice: 20000, lastOpt: "Ungraded A", lastWhen: "2026-12-27",
      prevPrice: 31000, prevOpt: "Ungraded A", prevWhen: "2026-12-25",
      trades: 312, dir: "down", pct: -35.5, diff: -11000,
      pageDelta: { text: "▼ 7,000원 (-25.9%)", kind: "down", note: "Ungraded A 20,000원과 직전 BRG 9 영문 27,000원(2026-12-27)을 비교한 KREAM 표시값" }
    },
    {
      id: "mewtwo-fur", name: "뮤츠 ex FUR", en: "Mewtwo ex FUR", num: "134/103", model: "M6A134-103",
      rarity: "FUR", tag: "fur", set: "30th CELEBRATION", kreamId: 1094180,
      url: "https://kream.co.kr/products/1094180",
      lastPrice: 21000, lastOpt: "BRG 9 영문", lastWhen: "2026-12-27",
      prevPrice: 20000, prevOpt: "BRG 9 영문", prevWhen: "2026-12-27",
      trades: 413, dir: "up", pct: 5.0, diff: 1000,
      pageDelta: { text: "▼ 4,000원 (-16.0%)", kind: "down", note: "BRG 9 영문 21,000원과 직전 Ungraded A 25,000원(2026-12-27)을 비교한 KREAM 표시값" }
    }
  ];

  return {
    updatedAt: checked.date,
    checked: checked,
    movers: movers
  };
})();
