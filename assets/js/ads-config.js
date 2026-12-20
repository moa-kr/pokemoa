/* 포켓몬카드모아 — 광고 설정 (구글 애드센스 2026-12-14 · 카카오 애드핏 투트랙 대비 2026-12-21)
 *
 * 하단 슬롯 하나(assets/js/ads-slot.js)에 아래 두 광고망 중 켜진 쪽 하나만 그립니다.
 *  1) 구글 애드센스 — enabled:true + bottomSlot 숫자
 *  2) 카카오 애드핏 — adfit.enabled:true + adfit.unitId(DAN-…)
 * 기본값은 둘 다 OFF 입니다. OFF 이면 ads-slot.js 가 하단 슬롯 div 를 DOM 에서 지우고
 * 광고 스크립트(adsbygoogle.push·ba.min.js)를 부르지 않아, 심사 화면에 빈 광고 박스나
 * 여백이 1px 도 남지 않습니다.
 *
 * [구글 애드센스] 승인이 나면 이 파일의 두 값만 채우면 됩니다. HTML·생성 스크립트는 건드리지 않습니다.
 *   1) enabled: false → true
 *   2) bottomSlot: "" → 애드센스 콘솔 > 광고 > 광고 단위 > 디스플레이에서 만든 슬롯 ID
 *      예: bottomSlot: "1234567890"   (data-ad-slot 에 들어가는 숫자)
 *
 * [카카오 애드핏] 제휴 승인·광고 단위 발급(DAN-…) 뒤 아래 adfit 블록만 채우면 됩니다.
 *   1) adfit.enabled: false → true
 *   2) adfit.unitId: "" → 발급받은 광고 단위 코드 예: "DAN-AbCdEf123456"
 *   3) adfit.width · adfit.height → 광고 단위를 만들 때 고른 크기(기본 320×100)
 *   ads.txt 에는 카카오가 발급한 레코드를 루트 ads.txt 의 주석 자리에 그대로 적습니다.
 *   (ads.txt 는 정적 파일이라 서버 환경변수가 없습니다 — 파일에서 직접 주석을 풉니다.)
 *
 * client 는 게시자 ID(2026-11-18 발급)입니다. 모든 페이지 <head> 가 같은 값으로
 * adsbygoogle.js 를 이미 싣고 있어 그대로 둡니다.
 */
window.POKEMOA_ADS = {
  enabled: false,
  client: "ca-pub-2702295880931505",
  bottomSlot: "",
  /* 하단 슬롯 광고 단위 형식 — 가로형(horizontal)으로 시작합니다.
   * 애드센스 콘솔에서 만든 단위가 반응형(auto)이면 "auto" 로 바꾸면 됩니다. */
  bottomFormat: "horizontal",
  /* 카카오 애드핏(AdFit) 투트랙 대비 — 2026-12-21. 기본 OFF. */
  adfit: {
    enabled: false,
    unitId: "",
    width: 320,
    height: 100
  }
};
