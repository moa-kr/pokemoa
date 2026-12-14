/* 포켓몬카드모아 — 구글 애드센스 설정 (2026-12-14)
 *
 * 애드센스 승인 심사 중에는 아래 enabled 를 false 로 둡니다. 이 상태에서는
 * assets/js/ads-slot.js 가 하단 광고 슬롯 div 를 DOM 에서 지우고 adsbygoogle.push 도
 * 부르지 않아, 심사 화면에 빈 광고 박스나 여백이 1px 도 남지 않습니다.
 *
 * 승인이 나면 이 파일의 두 값만 채우면 됩니다. HTML·생성 스크립트는 건드리지 않습니다.
 *   1) enabled: false → true
 *   2) bottomSlot: "" → 애드센스 콘솔 > 광고 > 광고 단위 > 디스플레이에서 만든 슬롯 ID
 *      예: bottomSlot: "1234567890"   (data-ad-slot 에 들어가는 숫자)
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
  bottomFormat: "horizontal"
};
