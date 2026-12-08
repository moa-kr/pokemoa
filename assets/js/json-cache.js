/* 같은 JSON 을 여러 모듈이 함께 쓸 때 요청은 한 번만 — 2026-12-08
   포케모아 첫 화면에서 pokemongo.json·collabs.json 을 각각 두 번 받던 문제를 고칩니다.
   pokemongo.js(일정 칸) · collabs.js(콜라보 칸) · week-badge.js(이번 주 띠)가 같은 파일을
   따로 부르고 있었기 때문입니다. 아래 로더가 url 별 약속(promise)을 하나만 만들어 나눠 씁니다.
   - 실패는 캐시하지 않습니다(다음 모듈이 다시 시도할 수 있게 지웁니다).
   - 하루 단위로 새로 받도록 ?d=YYYYMMDD 를 붙입니다(서비스워커·브라우저 캐시와 무관하게 최신). */
(function () {
  "use strict";
  var cache = {};

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function dayKey() {
    var d = new Date();
    return "" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  }

  function load(url) {
    var key = String(url || "");
    if (!key) return Promise.reject(new Error("빈 주소"));
    if (!cache[key]) {
      var withDay = key + (key.indexOf("?") >= 0 ? "&" : "?") + "d=" + dayKey();
      cache[key] = fetch(withDay, { cache: "no-cache" })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .catch(function (err) {
          delete cache[key];
          throw err;
        });
    }
    return cache[key];
  }

  window.MoaJson = { load: load };
})();
