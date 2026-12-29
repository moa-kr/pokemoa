# -*- coding: utf-8 -*-
"""포켓몬카드모아 — 추가 가이드 8편(2026-12-30).

tools/build-static.py 가 GUIDES 목록과 함께 읽어 guides/{slug}.html 을 만듭니다.
본문은 정가·구성·시세를 assets/js/data.js 값(정가, KREAM 박스 시세 2026-11-17 확인,
최근 카드 체결 2026-12-28 기준)과 맞춰 적었습니다. 숫자를 바꿀 때는 data.js 를 먼저 고치고
이 파일의 본문도 같이 확인하세요.
"""

UPDATED = "2026-12-30T09:00:00+09:00"
UPDATED_DATE = "2026-12-30"

EXTRA_GUIDES = [
    # ------------------------------------------------------------------ 1. 초보 수집
    {
        "slug": "beginner",
        "nav": "초보 수집 가이드",
        "title": "포켓몬 카드 초보 수집 가이드 — 첫 팩·박스 고르기와 예산 잡는 법",
        "short": "정가표 읽기, 세트 고르기, 박스와 싱글 비교, 첫 달 예산 예시",
        "h1": "포켓몬 카드 초보 수집 가이드 — 첫 팩·박스 고르기와 예산 잡는 법",
        "desc": "포켓몬 카드를 처음 모으는 사람을 위해 1팩·1박스 정가 비교표, 레어도 약어, 박스와 싱글카드 선택 기준, 첫 달 예산 예시, 구매 전 체크리스트를 정리했습니다.",
        "body": """<p class="lead">포켓몬 카드를 처음 모으기로 마음먹었을 때 가장 먼저 부딪히는 질문은 “어느 세트를, 얼마어치를 사야 하나”입니다. 이 글은 정가표를 읽는 법부터 박스와 싱글카드 사이에서 고르는 기준, 첫 달 예산을 나누는 예시, 구매 전에 확인할 체크리스트까지 순서대로 정리했습니다.</p>

<div class="panel">
  <h3 style="margin-top:4px">30초 요약</h3>
  <ul>
    <li>정가는 <strong>1팩 가격 × 팩 수 = 1박스 가격</strong>입니다. 박스에 웃돈이 붙었는지는 이 곱셈과 비교하면 바로 보입니다.</li>
    <li>세트를 고를 때는 <strong>1팩 정가(1,000~5,000원)</strong>와 <strong>1팩에 든 장수(5~10장)</strong>를 함께 봅니다.</li>
    <li>카드 한 장이 목표라면 <strong>번호를 지정한 싱글카드</strong>, 그림과 등급을 즐기며 모으려면 <strong>박스나 낱팩</strong>이 기본입니다.</li>
  </ul>
</div>

<h2>먼저 외우는 세 가지 숫자</h2>
<p>확장팩은 1팩에 몇 장이 들었는지, 1박스에 팩이 몇 개인지가 세트마다 다릅니다. 2026년 12월 기준 이 사이트 도감에 실린 세트를 한 표로 정리하면 아래와 같습니다. ‘장당 정가’는 1박스 정가를 박스에 든 장수로 나눈 값으로, 싱글카드와 값을 비교할 때 기준선으로 씁니다.</p>
<div class="table-scroll"><table>
<caption>확장팩 9종·스타터 세트 정가 비교 · 2026-12-30 기준</caption>
<thead><tr><th>세트</th><th class="num right">1팩 정가</th><th class="num right">1박스 정가</th><th class="num">1팩 장수</th><th class="num">1박스 팩 수</th><th class="num right">장당 정가</th></tr></thead>
<tbody>
<tr><td><a href="../sets/sv8.html">초전 브레이커</a></td><td class="num right">1,000원</td><td class="num right">30,000원</td><td class="num">5장</td><td class="num">30팩</td><td class="num right">200원</td></tr>
<tr><td><a href="../sets/sv8a.html">테라스탈 페스타 ex</a></td><td class="num right">5,000원</td><td class="num right">50,000원</td><td class="num">10장</td><td class="num">10팩</td><td class="num right">500원</td></tr>
<tr><td><a href="../sets/sv9.html">배틀 파트너즈</a></td><td class="num right">1,000원</td><td class="num right">30,000원</td><td class="num">5장</td><td class="num">30팩</td><td class="num right">200원</td></tr>
<tr><td><a href="../sets/sv9a.html">열풍의 아레나</a></td><td class="num right">1,000원</td><td class="num right">30,000원</td><td class="num">5장</td><td class="num">30팩</td><td class="num right">200원</td></tr>
<tr><td><a href="../sets/sv10.html">로켓단의 영광</a></td><td class="num right">1,000원</td><td class="num right">30,000원</td><td class="num">5장</td><td class="num">30팩</td><td class="num right">200원</td></tr>
<tr><td><a href="../sets/sv11b.html">블랙볼트</a></td><td class="num right">2,000원</td><td class="num right">40,000원</td><td class="num">7장</td><td class="num">20팩</td><td class="num right">286원</td></tr>
<tr><td><a href="../sets/m5.html">어비스아이</a></td><td class="num right">1,500원</td><td class="num right">45,000원</td><td class="num">5장</td><td class="num">30팩</td><td class="num right">300원</td></tr>
<tr><td><a href="../sets/m6a.html">30th CELEBRATION</a></td><td class="num right">3,500원</td><td class="num right">70,000원</td><td class="num">6장</td><td class="num">20팩</td><td class="num right">약 583원</td></tr>
<tr><td><a href="../sets/starter.html">스타터 세트(구축덱)</a></td><td class="num right">17,000원</td><td class="num right">—</td><td class="num">60장</td><td class="num">—</td><td class="num right">—</td></tr>
</tbody></table></div>
<p class="note">스타터 세트는 팩을 뜯는 상품이 아니라 카드 60장과 데미지 카운터·동전·플레이매트가 든 구축덱입니다. 확장팩만으로는 대전할 수 없어 덱이 필요하다면 스타터 세트가 출발점이 됩니다.</p>

<h2>레어도 약어는 이름 옆의 글자입니다</h2>
<p>포켓몬 카드 값은 같은 포켓몬이라도 사양에 따라 크게 갈립니다. 카드 오른쪽 아래의 약어를 먼저 읽는 습관이 필요합니다. RR은 박스에서 여러 장이 나오는 기본 상위 등급, SR은 풀아트 사양, SAR은 그림을 크게 넣은 수집용 사양, AR은 일러스트 감상용, UR은 골드 사양입니다. 30th CELEBRATION에는 여기에 MUR·BWR·FUR 같은 세트 전용 약어가 더해집니다. 약어 8가지와 시크릿 번호 읽기는 <a href="./rarity.html">레어도·번호 읽기 가이드</a>에 따로 정리해 두었습니다.</p>

<h2>박스를 뜯을까, 싱글카드를 살까</h2>
<p>2026-12-28 기준 KREAM 한글판 최근 체결을 보면 30th CELEBRATION 피카츄 ex SAR(126/103)은 BRG 10 영문 64,000원, 뮤 ex FUR은 Ungraded A 33,000원입니다. 반면 박스는 정가 70,000원(20팩·120장)에 KREAM 슈링크 76,000원·논슈링크 72,000원입니다. 원하는 카드 한 장이 정해져 있다면 박스 한 개 값(70,000원)과 그 카드의 싱글 가격을 비교해 보세요. 싱글 쪽이 싸면 나머지 예산으로 다른 카드를 채우거나 낱팩을 몇 개 사는 편이 만족도가 높습니다.</p>
<p>반대로 모으는 목적이 ‘등급별 사양을 직접 맞혀 보기’, ‘세트를 천천히 채워 보기’라면 박스가 맞습니다. 다만 박스 한 개에서 특정 SAR이나 FUR을 확정으로 얻을 수는 없습니다. 30th CELEBRATION은 1박스가 20팩이라 피카츄 30종(017~046번)을 한 박스로 다 채울 수도 없습니다. 박스는 ‘확률’의 상품이고, 싱글카드는 ‘확정’의 상품이라는 차이를 기억하세요.</p>

<h2>첫 달 예산 예시</h2>
<div class="table-scroll"><table>
<caption>처음 시작하는 달의 예산별 구성 예시 — 가격은 2026-12-30 기준</caption>
<thead><tr><th>월 예산</th><th>구성 예시</th><th>이런 분께</th></tr></thead>
<tbody>
<tr><td class="num">3만 원</td><td><a href="../sets/sv9.html">배틀 파트너즈</a> 박스 1개(정가 30,000원) 또는 낱팩 10~20팩과 슬리브·탑로더</td><td>뜯는 재미로 시작해 보고 싶을 때</td></tr>
<tr><td class="num">5만 원</td><td><a href="../sets/m5.html">어비스아이</a> 박스 1개(정가 45,000원)와 슬리브·탑로더, 남은 돈으로 싱글 1장</td><td>박스와 싱글을 같이 경험해 보고 싶을 때</td></tr>
<tr><td class="num">10만 원</td><td>30th CELEBRATION 박스 1개(정가 70,000원) + 보호 용품, 또는 원하는 SAR 1장 + 낱팩</td><td>인기 세트를 한 번 제대로 열어 보고 싶을 때</td></tr>
</tbody></table></div>

<h2>처음 살 때 체크리스트</h2>
<ul>
<li>☐ 사려는 세트의 1팩 정가와 1박스 정가를 외웠는지 확인합니다.</li>
<li>☐ 박스 총액에서 배송비를 더한 금액이 정가보다 얼마나 높은지 계산합니다.</li>
<li>☐ 카드 한 장이 목표라면 번호(예: 126/103)와 사양 표기(SAR·FUR 등)를 정해 두었는지 확인합니다.</li>
<li>☐ 슬리브와 탑로더를 먼저 준비합니다. 카드는 맨손으로 만지지 말고 <a href="./storage.html">보관법 가이드</a>대로 넣습니다.</li>
<li>☐ 온라인 거래라면 판매자 평가와 반품 조건을 확인하고, 봉투를 여는 과정을 영상으로 남깁니다.</li>
<li>☐ 소량씩 사서 목표를 정하고, 마음에 드는 카드가 나오면 무리해서 더 사지 않습니다.</li>
</ul>

<h2>함께 보는 가이드</h2>
<div class="cards">
<a class="card-link" href="./rarity.html"><span class="t">레어도·번호 읽기</span><span class="s">RR·SR·SAR·AR·UR·MUR·BWR·FUR</span></a>
<a class="card-link" href="./storage.html"><span class="t">카드 보관법</span><span class="s">슬리브·탑로더·바인더와 PVC 주의</span></a>
<a class="card-link" href="./price-channels.html"><span class="t">정가 구매처 비교</span><span class="s">포켓몬스토어·SSG·G마켓·카드샵·마트·편의점</span></a>
<a class="card-link" href="../sets/"><span class="t">확장팩 도감 전체</span><span class="s">9개 세트 정가·시세 비교표</span></a>
</div>
<p><a class="cta" href="../#home">홈에서 정가 보드 보기</a><a class="cta ghost" href="../sets/">확장팩 도감 보기</a></p>
<p class="note">가격·구성은 공개 자료를 정리한 값이고 시세는 확인 시점 기준입니다. 카드를 사지도, 팔지도 않으며 구매 판단은 이용자 몫입니다.</p>
""",
    },
    # ------------------------------------------------------------------ 2. 카드 보관법
    {
        "slug": "storage",
        "nav": "카드 보관법",
        "title": "포켓몬 카드 보관법 — 슬리브·탑로더·바인더와 PVC 주의점",
        "short": "슬리브 3종과 탑로더 크기, 바인더·PVC 주의, 습기·광선·온도 관리",
        "h1": "포켓몬 카드 보관법 — 슬리브·탑로더·바인더와 PVC 주의점",
        "desc": "포켓몬 카드를 오래 보관하는 방법입니다. 페니슬리브·퍼펙트핏·탑로더 크기, 9포켓 바인더, PVC 소재 주의점, 습도·직사광선·무게 관리와 보관 점검 체크리스트를 정리했습니다.",
        "body": """<p class="lead">포켓몬 카드의 상태는 값에 그대로 반영됩니다. 모서리가 눌리거나 표면에 기스가 나면 같은 카드라도 시세가 크게 달라집니다. 비싼 용품보다 중요한 것은 ‘소재’와 ‘자세’입니다. 슬리브와 탑로더의 종류, 바인더 고르는 법, PVC 주의점, 보관 환경을 순서대로 정리했습니다.</p>

<h2>보관 3단계: 슬리브 → 탑로더 → 바인더·케이스</h2>
<dl class="defs">
  <dt>1단계 · 페니슬리브 (표준 크기 슬리브)</dt>
  <dd>카드 한 장을 그대로 넣는 가장 기본 슬리브입니다. 살짝 느슨해서 카드를 밀어 넣기 쉽고, 그 위에 탑로더를 씌우는 용도로 가장 많이 씁니다. 두께(마이크론)와 재질 표기(PP·무산소 등)를 확인하세요.</dd>
  <dt>2단계 · 탑로더 (3×4인치, 35pt 등)</dt>
  <dd>페니슬리브를 씌운 카드를 넣는 단단한 투명 케이스입니다. 일반 포켓몬 카드에 맞는 35pt 크기를 쓰면 되고, 너무 빡빡한 크기는 카드를 밀어 넣다 모서리를 다치게 합니다. 카드를 꺼낼 때는 카드가 아니라 케이스를 거꾸로 흔들어 빼세요.</dd>
  <dt>3단계 · 바인더 또는 케이스</dt>
  <dd>낱장을 모아 두는 바인더, 또는 고가 카드를 한 장씩 보관하는 탑로더·슬라브 케이스입니다. 바인더는 세로로 세워 보관하고, 카드가 가득 찬 바인더를 눕히거나 무거운 것을 올리지 않습니다.</dd>
</dl>
<p class="note">게임용 ‘카드 실드(카드 슬리브)’는 예쁜 색·그림이 있지만 표면 인쇄가 있는 제품이 많아 보관용으로는 무인쇄 페니슬리브 다음 자리에 쓰거나 사용하지 않는 편이 안전합니다. 덱에 넣어 쓰는 카드와 수집용 카드는 슬리브를 나눠 쓰세요.</p>

<h2>PVC 주의 — 소재 표기를 확인하세요</h2>
<p>오래된 슬리브·바인더 포켓 중에는 PVC(폴리염화비닐) 소재가 있습니다. PVC는 장기간 같은 자리에 닿아 있으면 가소제가 빠져나와 카드 표면이 끈적해지거나 변색될 수 있습니다. 보관 용품을 살 때는 <strong>PP(폴리프로필렌)</strong>, <strong>무산소(acid-free)</strong>, <strong>PVC-free</strong> 같은 표기가 있는지 확인하세요. 표기가 없는 제품은 낱개로 꺼내 냄새가 강하거나 눌어붙는 느낌이 있으면 카드 보관용으로 쓰지 않는 편이 좋습니다.</p>
<p>특히 30th CELEBRATION처럼 포일 처리가 들어간 세트(카드 전 종 포일)나 FUR·UR·BWR처럼 반사가 강한 카드는 표면 변화가 눈에 잘 띕니다. 새 슬리브에 한 장씩 넣어 보고 카드가 달라붙지 않는지 확인하면 안전합니다.</p>

<h2>환경 — 빛, 습기, 온도, 무게</h2>
<ul>
  <li><strong>직사광선·창가를 피합니다.</strong> 오래 쬐이면 색이 바래고 카드가 휩니다. 서랍이나 옷장 안, 해가 들지 않는 선반이 좋습니다.</li>
  <li><strong>습도와 온도 변화를 줄입니다.</strong> 장마철·겨울 난방철에는 습도가 크게 변합니다. 보관함 안에 실리카겔(제습제)을 한두 개 넣고, 젖은 상태로 넣지 않습니다.</li>
  <li><strong>세워서 보관합니다.</strong> 카드 뭉치를 눕히거나 위에 무거운 것을 올리면 휘거나 모서리가 눌립니다. 바인더도 세로로 세우고, 고무줄로 묶지 않습니다.</li>
  <li><strong>맨손으로 만지지 않습니다.</strong> 지문은 포일·FUR 표면에 남기 쉽습니다. 카드를 밀어 넣을 때도 카드가 아니라 슬리브를 잡습니다.</li>
  <li><strong>닦지 않습니다.</strong> 기스가 났거나 얼룩이 졌을 때 물·세정제·연마제를 쓰면 상태가 더 나빠집니다. 마른 극세사 천으로 가볍게 쓸거나 그대로 두는 편이 안전합니다.</li>
</ul>

<h2>고가 카드는 따로: 슬라브 보관</h2>
<p>PSA·BGS·CGC·BRG 같은 감정사에서 등급을 받으면 카드가 슬라브(밀봉 케이스)에 들어옵니다. 슬라브는 카드 자체를 보호해 주지만 슬라브 표면에 기스가 나면 거래 가격에 영향을 줄 수 있으니 슬라브 슬리브(슬라브 백)를 씌워 보관하고, 무거운 물건 밑에 두지 않습니다. 감정 절차와 등급사 차이는 <a href="./grading.html">그레이딩 비교 가이드</a>에 정리해 두었습니다.</p>

<h2>보관 점검 체크리스트</h2>
<div class="table-scroll"><table>
<caption>3개월에 한 번 해 보면 좋은 점검 항목</caption>
<thead><tr><th>항목</th><th>확인할 것</th></tr></thead>
<tbody>
<tr><td>슬리브</td><td>☐ 카드가 달라붙거나 끈적한 부분이 없는지 · ☐ 슬리브가 찢어지거나 벌어지지 않았는지</td></tr>
<tr><td>탑로더</td><td>☐ 케이스 표면 기스와 갈라짐 · ☐ 카드가 케이스 안에서 흔들리지 않는지</td></tr>
<tr><td>바인더</td><td>☐ 페이지에 눌림·휘어짐 · ☐ 세워서 보관 중인지 · ☐ 무거운 것을 올려 두지 않았는지</td></tr>
<tr><td>환경</td><td>☐ 직사광선이 닿지 않는지 · ☐ 제습제 교체 시기 · ☐ 난방·냉방 바람이 직접 닿지 않는지</td></tr>
<tr><td>고가 카드</td><td>☐ 슬라브 표면 기스 · ☐ 슬라브 백 상태 · ☐ 카드 목록과 번호(예: 135/103) 대조</td></tr>
</tbody></table></div>

<h2>함께 보는 가이드</h2>
<div class="cards">
<a class="card-link" href="./grading.html"><span class="t">그레이딩 등급사 비교</span><span class="s">PSA·BGS·CGC·BRG 차이</span></a>
<a class="card-link" href="./fake-check.html"><span class="t">가품·리실 구별 체크리스트</span><span class="s">슈링크 재포장·카드 가품·슬라브</span></a>
<a class="card-link" href="../cards/fur-mew.html"><span class="t">뮤 ex (FUR) 카드</span><span class="s">표면 반사가 강한 30주년 FUR</span></a>
<a class="card-link" href="../cards/sv8a-sar-umbreon.html"><span class="t">블래키 ex (SAR) 카드</span><span class="s">테라스탈 페스타 ex 체이스</span></a>
</div>
<p><a class="cta ghost" href="../cards/">카드 도감 보기</a><a class="cta ghost" href="../guides/">가이드 전체 보기</a></p>
<p class="note">보관 용품의 소재·크기 표기는 제품마다 다르니 구매 전 제품 설명을 확인하세요. 이 페이지는 특정 브랜드를 추천하지 않습니다.</p>
""",
    },
    # ------------------------------------------------------------------ 3. 그레이딩
    {
        "slug": "grading",
        "nav": "그레이딩 비교",
        "title": "포켓몬 카드 그레이딩 비교 — PSA·BGS·CGC·BRG 차이와 고르는 법",
        "short": "4개 등급사 등급 체계·특징, 감정 보낼 카드 고르기와 준비물",
        "h1": "포켓몬 카드 그레이딩 비교 — PSA·BGS·CGC·BRG 차이와 고르는 법",
        "desc": "포켓몬 카드 그레이딩(감정)을 이해하기 위한 가이드입니다. PSA·BGS·CGC·BRG의 등급 체계와 표기 차이, 어떤 카드를 감정에 보내야 하는지 계산하는 법, 보내기 전 준비물과 체크리스트를 정리했습니다.",
        "body": """<p class="lead">그레이딩은 카드의 상태를 등급으로 확정하고 밀봉(슬라브)해 주는 과정입니다. 같은 카드라도 등급과 등급사에 따라 거래 가격이 크게 달라지기 때문에, 보낼 가치가 있는지 먼저 계산해 보는 것이 순서입니다. PSA·BGS·CGC·BRG의 차이와 감정 전에 알아 둘 점을 정리했습니다.</p>

<h2>그레이딩이 해 주는 일</h2>
<ul>
  <li><strong>등급 확정</strong> — 센터링, 모서리, 엣지, 표면을 보고 점수를 매깁니다.</li>
  <li><strong>밀봉</strong> — 카드를 슬라브에 넣어 개봉하지 않은 상태로 거래할 수 있게 합니다.</li>
  <li><strong>기록</strong> — 감정 수량(팝 리포트)이 쌓여 같은 등급의 희소성을 판단하는 근거가 됩니다.</li>
</ul>

<h2>등급사 4곳 비교</h2>
<div class="table-scroll"><table>
<caption>포켓몬 카드에서 자주 보이는 등급사 4곳 · 표기는 각 사 공식 안내를 따릅니다</caption>
<thead><tr><th>등급사</th><th>등급 체계</th><th>특징</th><th>국내 거래에서 보이는 표기</th></tr></thead>
<tbody>
<tr><td><strong>PSA</strong><br><small>미국</small></td><td class="num">1~10 정수</td><td>가장 널리 쓰이는 등급사. 10점은 GEM MT, 9점은 MINT로 표기하고, 반점(9.5)은 쓰지 않습니다.</td><td class="num">PSA 10 · PSA 9</td></tr>
<tr><td><strong>BGS</strong><br><small>Beckett</small></td><td class="num">1~10, 0.5 단위</td><td>센터링·모서리·엣지·표면 4개 항목에 부분 점수를 매깁니다. 9.5는 Gem Mint, 10은 Pristine이며, 네 항목이 모두 10이면 ‘블랙 라벨’로 부릅니다.</td><td class="num">BGS 10 · BGS 9.5</td></tr>
<tr><td><strong>CGC</strong><br><small>미국</small></td><td class="num">1~10, 반점 포함</td><td>10점 안에서 Pristine 10과 Gem Mint 10을 나눕니다. 9.5는 Gem Mint로 표기합니다.</td><td class="num">CGC 10 · CGC 9.5</td></tr>
<tr><td><strong>BRG</strong><br><small>국내</small></td><td class="num">10점 만점</td><td>국내에서 운영하는 등급사로, 팝 리포트를 공개합니다. 국내 거래에서 영문판·한글판 모두 BRG 등급이 붙은 개체가 올라옵니다.</td><td class="num">BRG 10 · BRG 9</td></tr>
</tbody></table></div>
<p class="note">표기와 등급 기준은 각 사 공식 안내가 최종 기준입니다. 같은 10점이라도 등급사마다 표기 이름이 다르므로, 거래 글의 ‘10급’이라는 표현만 보고 판단하지 말고 어느 등급사인지 확인하세요. 팝 리포트 주소는 <a href="../guides/market-pop.html">시세·팝수 읽기 가이드</a>에 링크해 두었습니다.</p>

<h2>감정에 보낼 가치가 있나 — 계산해 보기</h2>
<p>감정은 공짜가 아닙니다. 카드마다 등급 요금이 붙고, 카드 수·옵션·왕복 배송·대행 수수료가 더해집니다. 요금과 기간은 등급사·대행사마다 자주 바뀌므로 공식 페이지에서 확인해야 하고, 그 전에 ‘등급이 붙으면 얼마나 오르는가’를 먼저 계산해야 합니다.</p>
<p>2026-12-28 기준 KREAM 한글판 최근 체결에서 30th CELEBRATION 피카츄 ex SAR(126/103)은 같은 카드의 Ungraded A(감정 없음) 체결이 24,000원(2026-12-27), BRG 10 영문이 64,000원(2026-12-28)으로 기록됐습니다. 감정 등급이 붙으면 값이 크게 뛸 수 있지만, 여기에는 ‘영문’ 옵션과 등급이 함께 붙어 있어 한글판 10점의 값과는 다릅니다. KREAM에서는 카드라도 옵션(등급·언어)마다 값이 따로 붙으니, 같은 옵션의 최근 체결끼리 비교해야 합니다.</p>
<div class="table-scroll"><table>
<caption>감정을 고려할 때의 간단한 계산 순서</caption>
<thead><tr><th>단계</th><th>내용</th></tr></thead>
<tbody>
<tr><td class="num">1</td><td>같은 카드·같은 언어의 감정 없음(로우) 시세를 확인합니다.</td></tr>
<tr><td class="num">2</td><td>목표 등급(예: PSA 10 · BRG 10)의 최근 체결가를 확인합니다.</td></tr>
<tr><td class="num">3</td><td>차액에서 감정 요금·배송비·대행 수수료를 뺍니다.</td></tr>
<tr><td class="num">4</td><td>예상 등급이 낮게 나올 위험(센터링·모서리·표면)을 따로 봅니다.</td></tr>
</tbody></table></div>

<h2>등급을 가르는 네 가지</h2>
<ol>
  <li><strong>센터링</strong> — 카드 앞면·뒷면의 테두리 여백 비율입니다. 좌우나 상하가 치우치면 감점 요인이 됩니다.</li>
  <li><strong>모서리</strong> — 네 모서리의 벗김·눌림·흰 점(엣지 웨어).</li>
  <li><strong>엣지</strong> — 테두리 가장자리 깔끔함. 들뜸이나 찍힘.</li>
  <li><strong>표면</strong> — 기스, 눌림, 인쇄선, 얼룩. 포일 카드는 조명 각도에 따라 기스가 숨거나 드러납니다.</li>
</ol>
<p>감정 전에 카드를 밝은 곳에서 각도를 달리해 사진으로 남겨 두면, 받은 뒤 등급이 기대와 달랐을 때 비교하기 좋습니다. 카드가 휘어 있으면 감정에서 불리할 수 있으니 평평하게 눌러 두되, 무리한 힘으로 펴지는 마세요.</p>

<h2>보내기 전 준비물 체크리스트</h2>
<ul>
  <li>☐ 카드를 페니슬리브에 넣고, 그 위에 탑로더나 카드 세이버를 씌웁니다. 테이프를 카드에 직접 붙이지 않습니다.</li>
  <li>☐ 탑로더 사이에 종이나 버블랩을 넣어 흔들리지 않게 포장합니다.</li>
  <li>☐ 접수 양식에 카드 이름·세트·번호(예: 126/103)를 정확히 적습니다.</li>
  <li>☐ 접수 정보·운송장·카드 목록을 복사해 둡니다.</li>
  <li>☐ 등급사 공식 홈페이지에서 현재 요금과 기간을 직접 확인합니다.</li>
  <li>☐ 감정을 맡길 카드가 정품임을 먼저 확인합니다(<a href="./fake-check.html">가품·리실 구별 가이드</a>).</li>
</ul>

<h2>함께 보는 가이드</h2>
<div class="cards">
<a class="card-link" href="./pop-report.html"><span class="t">팝 리포트 읽는 법</span><span class="s">등급별 감정 수량과 프리미엄</span></a>
<a class="card-link" href="./market-pop.html"><span class="t">시세·팝수 읽기</span><span class="s">KREAM 체결가와 PSA·BRG 팝 리포트</span></a>
<a class="card-link" href="./storage.html"><span class="t">카드 보관법</span><span class="s">슬라브 보관과 PVC 주의</span></a>
<a class="card-link" href="../cards/fur-mewtwo.html"><span class="t">뮤츠 ex (FUR) 카드</span><span class="s">BRG 9 최근 체결이 기록된 카드</span></a>
</div>
<p><a class="cta ghost" href="../cards/">카드 도감 보기</a><a class="cta ghost" href="../guides/">가이드 전체 보기</a></p>
<p class="note">이 페이지는 특정 등급사·대행사를 추천하지 않으며, 요금·기간은 각 사 공식 안내를 확인해야 합니다.</p>
""",
    },
    # ------------------------------------------------------------------ 4. 발매·입고 일정
    {
        "slug": "release-cycle",
        "nav": "발매·입고 일정 읽기",
        "title": "포켓몬 카드 발매·입고 일정 읽는 법 — 선행 발매·추첨·정가 확인 순서",
        "short": "2026년 발매 흐름, 선행 발매와 정식 발매, 추첨·예약, 정가 확인 순서",
        "h1": "포켓몬 카드 발매·입고 일정 읽는 법 — 선행 발매·추첨·정가 확인 순서",
        "desc": "포켓몬 카드 신제품이 어떤 순서로 나오는지 정리한 가이드입니다. 카드샵 선행 발매와 정식 발매, 포켓몬스토어 추첨, 예약·입고 일정, 정가가 바뀌는 시점과 새 세트를 확인하는 순서를 다룹니다.",
        "body": """<p class="lead">새 확장팩은 어느 날 갑자기 매장에 꽂히지 않습니다. 공지 → 카드샵 선행 발매 → 정식 발매 → 추첨·예약 같은 순서가 있고, 세트마다 발매일과 정가, 입고 경로가 다릅니다. 2026년에 나온 제품 흐름을 예로 들어 발매·입고 일정을 읽는 법을 정리했습니다.</p>

<h2>2026년 발매 흐름으로 보는 순서</h2>
<div class="table-scroll"><table>
<caption>2026년 포켓몬 카드 관련 발매 기록 — 포켓몬 카드 게임 공식 제품 페이지·공지 기준</caption>
<thead><tr><th class="num">발매일</th><th>제품</th><th>구성·정가</th></tr></thead>
<tbody>
<tr><td class="num">2026-08-21</td><td>확장팩 「스톰에메랄다」</td><td>1팩 1,500원 / 1상자 45,000원 · 1팩 5장 · 30팩(150장) · 8/16 카드샵 선행</td></tr>
<tr><td class="num">2026-09-16</td><td>확장팩 「30th CELEBRATION」</td><td>1팩 3,500원 / 1박스 70,000원 · 1팩 6장 · 20팩(120장) · 176종</td></tr>
<tr><td class="num">2026-09-30</td><td>MEGA 스타터 세트 ex 3종</td><td>각 17,000원 · 덱 60장 + 데미지 카운터·동전·플레이매트</td></tr>
<tr><td class="num">2026-10-07</td><td>30th CELEBRATION FUTURISTIC BOX</td><td>275,000원 · FUR 피카츄 ex 프로모 2종 + 배틀 구성품</td></tr>
<tr><td class="num">2026-11-20</td><td>아크릴 카드 홀더 세트 「개굴닌자」·「님피아」</td><td>각 30,000원 · 프로모 카드 1장 + 홀더 + 30th CELEBRATION 3팩</td></tr>
<tr><td class="num">2026-12-11</td><td>MEGA 스페셜 덱 세트</td><td>55,000원 · 구축덱 3종(각 60장) + 동전·플레이매트·카드 박스</td></tr>
<tr><td class="num">2026-12-23</td><td>확장팩 「파동시커」 (한글판)</td><td>1팩 1,500원 / 1상자 45,000원 · 1팩 5장 · 30팩(150장) · 12/18 카드샵 선행</td></tr>
</tbody></table></div>
<p>이 표에서 읽을 수 있는 규칙은 세 가지입니다. 첫째, 확장팩은 카드샵 선행 발매(보통 정식 발매 며칠 전) → 정식 발매 순서로 나옵니다. 둘째, 2026년 6월 가격 조정 이후 확장팩 정가는 ‘1팩 1,500원 · 1상자 45,000원’이 기준선이고, 30th CELEBRATION처럼 기념 세트는 1팩 3,500원·1박스 70,000원처럼 따로 책정됩니다. 셋째, 확장팩과 별개로 스타터 세트·아크릴 홀더 세트·FUTURISTIC BOX 같은 특별 제품이 중간중간 발매됩니다.</p>

<h2>추첨·예약은 일정표에 따로 적습니다</h2>
<p>30th CELEBRATION처럼 인기 세트는 포켓몬스토어 온라인에서 추첨 판매를 합니다. 2026년에는 1차(9/8~9/13)와 2차(10/19~10/25) 추첨이 열렸고, 1인 1계정 1회 응모, 당첨 후 기한 내 결제하지 않으면 무효라는 조건이 붙었습니다. 추첨은 응모 기간·발표일·결제 기한이 모두 따로 있어, 발매일만 챙기면 놓치기 쉽습니다.</p>
<p>편의점은 30th CELEBRATION에서 세븐일레븐이 10/1 판매를 시작했고, GS25는 10/6부터 점포당 발주 수량을 제한했으며, CU는 10/7 예약 발주 후 10/24부터 매장에 입고됐습니다. 같은 세트라도 채널마다 ‘판매 시작일’이 다르다는 점을 기억하세요. 편의점·마트 입고 요일은 <a href="./cvs-stock.html">편의점 재고·입고 요일 가이드</a>에서 요일별로 정리해 두었습니다.</p>

<h2>새 세트가 나오면 확인하는 순서</h2>
<ol>
  <li><strong>공식 제품 페이지에서 정가·구성 확인</strong> — 1팩 정가, 1팩 장수, 1박스 팩 수, 총 수록 종수, 확정 봉입 여부를 봅니다. 이 값이 모든 비교의 기준선입니다.</li>
  <li><strong>정가 구매처 비교</strong> — 포켓몬스토어(추첨), SSG·G마켓 공식인증샵(정가+배송비), 티씨지박스, 마트·토이저러스, 편의점을 표로 비교합니다(<a href="./price-channels.html">정가 구매처 비교</a>).</li>
  <li><strong>박스 시세 확인</strong> — 발매 직후 KREAM 미개봉 박스 시세가 정가보다 얼마나 높은지 봅니다. 슈링크(비닐 유지)와 논슈링크(개봉)의 값이 다른 것도 확인합니다.</li>
  <li><strong>수록 카드와 레어도 확인</strong> — 세트 페이지의 대표 카드와 번호, 레어도 약어를 확인합니다(<a href="./rarity.html">레어도·번호 읽기</a>).</li>
  <li><strong>일정 확인</strong> — 발매일·선행 발매·추첨 기간·예약 기간을 <a href="../calendar.html">이벤트 캘린더</a>에서 한 번에 봅니다.</li>
</ol>

<h2>정가가 바뀌는 시점과 주의점</h2>
<p>확장팩 정가는 오랜 기간 유지되다가도 어느 시점에 조정됩니다. 2026년 6월 가격 조정 이후에 나온 어비스아이는 1팩 1,500원·1박스 45,000원, 30th CELEBRATION은 1팩 3,500원·1박스 70,000원으로 세트마다 정가가 다릅니다. 예전 세트(2025년 발매)는 1팩 1,000원·1박스 30,000원인 곳이 많으니, ‘같은 박스’라도 발매 연도에 따라 정가가 다르다는 점을 염두에 두세요.</p>
<p>예약 판매·추첨은 공지가 게시되고 며칠 안에 시작되는 경우가 많습니다. 포켓몬 카드 게임 공식 새소식과 포켓몬스토어 공지를 확인하면 발매 며칠 전에 안내가 올라옵니다. 이 사이트의 <a href="../news/">소식 아카이브</a>와 <a href="../calendar.html">이벤트 캘린더</a>는 공식 공지를 확인해 날짜를 정리하므로, 새 공지가 올라오면 함께 갱신됩니다.</p>

<h2>발매일 체크리스트</h2>
<ul>
  <li>☐ 정식 발매일과 카드샵 선행 발매일을 각각 확인했는지.</li>
  <li>☐ 추첨·예약이 있다면 응모·결제 기한을 달력에 적었는지.</li>
  <li>☐ 1팩 정가와 1박스 정가, 박스에 든 팩 수를 확인했는지.</li>
  <li>☐ 박스 시세가 정가보다 높은지 낮은지 확인했는지.</li>
  <li>☐ 구하고 싶은 카드의 번호와 사양을 정해 두었는지.</li>
  <li>☐ 슬리브·탑로더 등 보관 용품을 준비했는지(<a href="./storage.html">보관법 가이드</a>).</li>
</ul>

<h2>함께 보는 페이지</h2>
<div class="cards">
<a class="card-link" href="../calendar.html"><span class="t">이벤트 캘린더</span><span class="s">포켓몬 GO·공식 콜라보·카드 발매 일정</span></a>
<a class="card-link" href="../news/"><span class="t">소식 아카이브</span><span class="s">발매·대회·이벤트를 1차 출처로 정리</span></a>
<a class="card-link" href="./price-channels.html"><span class="t">정가 구매처 비교</span><span class="s">채널별 가격·배송비·조건</span></a>
<a class="card-link" href="../sets/"><span class="t">확장팩 도감</span><span class="s">9개 세트 발매일·정가·시세</span></a>
</div>
<p><a class="cta" href="../calendar.html">이벤트 캘린더 보기</a><a class="cta ghost" href="../sets/">확장팩 도감 보기</a></p>
<p class="note">발매일과 판매 방식은 공식 공지가 최종 기준입니다. 이 페이지의 날짜는 2026-12-30까지 확인한 공식 자료를 정리한 값입니다.</p>
""",
    },
    # ------------------------------------------------------------------ 5. 구매 채널 비교
    {
        "slug": "secondhand",
        "nav": "구매 채널 비교",
        "title": "포켓몬 카드 구매 채널 비교 — 공식몰·KREAM·번개장터·중고나라·eBay",
        "short": "정가 채널·리셀 마켓·중고 거래·해외 직구의 차이와 사기 예방 체크",
        "h1": "포켓몬 카드 구매 채널 비교 — 공식몰·KREAM·번개장터·중고나라·eBay",
        "desc": "포켓몬 카드 구매 채널을 비교한 가이드입니다. 공식몰·공식인증샵, 카드샵 싱글, KREAM, 번개장터·중고나라, eBay·해외 구매의 가격·수수료·보호 제도와 구매 전 확인 사항을 정리했습니다.",
        "body": """<p class="lead">같은 카드라도 어디서 사느냐에 따라 값과 위험도가 완전히 다릅니다. 정가로 파는 공식 채널, 시세가 기록되는 리셀 마켓, 개인 간 중고 거래, 해외 직구는 각각 장단점이 있습니다. 채널을 고르는 기준과 사기 예방 수칙을 정리했습니다.</p>

<h2>다섯 갈래 채널 한눈에</h2>
<div class="table-scroll"><table>
<caption>포켓몬 카드 구매 채널 비교 · 2026-12-30 기준</caption>
<thead><tr><th>채널</th><th>무엇을 사나</th><th>가격 기준</th><th>주의점</th></tr></thead>
<tbody>
<tr><td><strong>포켓몬스토어·공식인증샵</strong><br><small>SSG·G마켓</small></td><td>미개봉 박스·낱팩·특별 세트</td><td>정가(30th CELEBRATION 1박스 70,000원)</td><td>추첨 응모·당첨 후 기한 결제, 배송비 별도, 낱팩 단가가 정가보다 높을 수 있음</td></tr>
<tr><td><strong>카드샵 싱글</strong><br><small>전문 카드샵</small></td><td>번호를 지정한 카드 1장</td><td>매장·온라인 표시가</td><td>사진과 실물 상태·재고 확인, 매장별 가격 차이</td></tr>
<tr><td><strong>KREAM</strong></td><td>카드 1장, 미개봉 박스</td><td>실제 체결가(옵션별)</td><td>옵션(등급·언어) 확인, 배송비·수수료 별도</td></tr>
<tr><td><strong>번개장터·중고나라</strong></td><td>카드·박스·일괄 매물</td><td>판매자 호가·협의</td><td>사기·재포장 위험, 판매자 이력·안전결제 확인</td></tr>
<tr><td><strong>eBay·해외 구매</strong></td><td>영문판·일본판·그레이딩 개체</td><td>달러·엔 표시 + 배송·환율</td><td>관세·배송·반품, 판본(한글판·영문판·일본판) 확인</td></tr>
</tbody></table></div>

<h2>정가 채널 — 박스를 정가로 사는 길</h2>
<p>30th CELEBRATION 기준으로 포켓몬스토어 추첨은 1박스 70,000원 무료배송, SSG·G마켓 공식인증샵은 정가 70,000원에 배송비 3,000원이 붙어 총액 73,000원입니다. 티씨지박스는 정가 판매지만 인기 세트는 예약 직후 품절되는 편이고, 마트·토이저러스와 편의점은 매장별 입고가 달라 방문 전에 확인해야 합니다. 채널별 조건은 <a href="./price-channels.html">정가 구매처 비교</a>에 표로 정리해 두었습니다.</p>
<p>박스가 목적이 아니라면 낱팩·싱글을 비교하세요. 30th CELEBRATION 1박스가 70,000원(20팩·120장)이니, KREAM에서 피카츄 ex SAR(126/103) BRG 10 영문 64,000원(2026-12-28) 같은 가격을 보면 ‘박스 하나 대신 그 카드 한 장’이라는 계산이 가능합니다.</p>

<h2>KREAM — 시세가 기록되는 마켓</h2>
<p>KREAM은 거래 기록이 남는 리셀 마켓입니다. 박스는 슈링크 76,000원·논슈링크 72,000원(2026-11-17 확인)처럼 개봉 여부로 값이 갈리고, 카드는 옵션(등급·언어)마다 값이 따로 붙습니다. 예를 들어 2026-12-28 기준 뮤 ex FUR은 Ungraded A 33,000원, 뮤츠 ex FUR은 BRG 9 영문 21,000원으로 옵션이 다릅니다. 시세를 볼 때는 ‘같은 옵션의 최근 체결’인지 확인하는 것이 첫 단계입니다.</p>
<p>KREAM에서 사는 이점은 가격 비교가 쉽다는 점이고, 단점은 배송비·수수료와 함께 옵션을 잘못 보면 다른 카드를 받는다는 점입니다. 구매 전 카드 번호(예: 135/103), 등급사·점수, 언어 표기를 세 가지 모두 확인하세요.</p>

<h2>번개장터·중고나라 — 싸지만 확인이 필요한 곳</h2>
<p>개인 간 거래는 정가보다 싸게 나올 수 있지만, 사진 도용·미송·재포장·상태 과장 위험이 있습니다. 아래를 확인하세요.</p>
<ul>
  <li>판매자 거래 이력과 후기, 계정 생성 시점을 봅니다.</li>
  <li>실물 사진이 ‘오늘 날짜·판매자 닉네임 메모’와 함께 찍혔는지 확인합니다.</li>
  <li>미개봉 박스는 <a href="./fake-check.html">리실(재포장) 체크리스트</a>대로 슈링크 접힘·이음새 사진을 요청합니다.</li>
  <li>안전결제(에스크로) 없이 선입금을 요구하면 거래를 멈춥니다.</li>
  <li>받은 뒤에는 봉투를 여는 과정을 영상으로 남깁니다.</li>
</ul>

<h2>eBay·해외 — 판본과 환율·배송까지 계산</h2>
<p>해외 사이트에서는 영문판·일본판 카드가 많고, 그레이딩 개체(PSA·BGS 등)와 한정 프로모가 올라옵니다. 한글판 시세와 다르기 때문에 KREAM 한글판 가격과 바로 비교하면 안 됩니다. 달러·엔 가격에 국제 배송비와 환율, 경우에 따라 관세·부가세가 더해진다는 점도 계산에 넣으세요. 판매자의 평가 수, 반품 조건, 실제 발송 국가와 배송 기간을 확인하고, ‘판본’ 표기(Japanese / Korean / English)를 꼭 봅니다.</p>

<h2>구매 전 체크리스트</h2>
<div class="table-scroll"><table>
<thead><tr><th>확인 항목</th><th>세부</th></tr></thead>
<tbody>
<tr><td>카드 번호</td><td>☐ 번호(예: 126/103) · ☐ 세트 이름 · ☐ 사양 표기(SAR·FUR·UR 등)</td></tr>
<tr><td>옵션</td><td>☐ 등급(감정 없음·PSA 10·BRG 10 등) · ☐ 언어(한글판·영문판·일본판)</td></tr>
<tr><td>가격</td><td>☐ 최근 같은 옵션 체결가 · ☐ 배송비·수수료 포함 총액</td></tr>
<tr><td>판매자</td><td>☐ 거래 이력·후기 · ☐ 반품·환불 조건 · ☐ 안전결제 여부</td></tr>
<tr><td>상태</td><td>☐ 정면·뒷면·모서리 사진 · ☐ 비스듬한 각도의 표면 사진</td></tr>
</tbody></table></div>

<h2>함께 보는 가이드</h2>
<div class="cards">
<a class="card-link" href="./market-pop.html"><span class="t">시세·팝수 읽기</span><span class="s">KREAM 체결가와 팝 리포트</span></a>
<a class="card-link" href="./fake-check.html"><span class="t">가품·리실 구별 체크리스트</span><span class="s">박스·카드·슬라브 구별</span></a>
<a class="card-link" href="../cards/sv8a-sar-umbreon.html"><span class="t">블래키 ex (SAR) 카드</span><span class="s">테라스탈 페스타 ex 체이스</span></a>
<a class="card-link" href="../sets/m6a.html"><span class="t">30th CELEBRATION 도감</span><span class="s">정가·구성·대표 카드</span></a>
</div>
<p><a class="cta ghost" href="../guides/">가이드 전체 보기</a><a class="cta ghost" href="../cards/">카드 도감 보기</a></p>
<p class="note">거래 사고의 최종 판단과 책임은 이용자에게 있습니다. 이 페이지는 특정 판매처를 보증하지 않습니다.</p>
""",
    },
    # ------------------------------------------------------------------ 6. 팝 리포트
    {
        "slug": "pop-report",
        "nav": "팝 리포트 읽기",
        "title": "포켓몬 카드 팝 리포트 읽는 법 — 등급별 감정 수량과 시세 프리미엄",
        "short": "팝 리포트 표 읽는 순서, 같은 카드의 등급·언어별 가격 차이 해석",
        "h1": "포켓몬 카드 팝 리포트 읽는 법 — 등급별 감정 수량과 시세 프리미엄",
        "desc": "PSA·BRG 팝 리포트에서 등급별 감정 수량을 읽는 방법과, 같은 카드라도 등급·언어 옵션에 따라 시세가 갈리는 이유를 정리했습니다. 팝 리포트를 조회하는 순서와 해석할 때 주의할 점입니다.",
        "body": """<p class="lead">팝 리포트는 감정사가 카드를 몇 장 · 어떤 등급으로 감정했는지 세어 둔 표입니다. 같은 10점이라도 감정 수량이 적으면 거래에서 희소하게 취급됩니다. 반대로 수량이 많다고 값이 무조건 낮지는 않습니다. 팝 리포트를 읽는 방법과 시세와 함께 보는 법을 정리했습니다.</p>

<h2>팝 리포트 표에는 무엇이 적히나</h2>
<div class="table-scroll"><table>
<caption>팝 리포트 한 줄을 읽는 예 (수치는 설명용 형식)</caption>
<thead><tr><th>칸</th><th>뜻</th><th>볼 때 확인할 점</th></tr></thead>
<tbody>
<tr><td class="num">Total</td><td>그 카드의 전체 감정 수</td><td>카드 이름·세트·번호가 같은지, 프로모·재판이 섞이지 않았는지</td></tr>
<tr><td class="num">10</td><td>최상위 등급 수</td><td>Pristine·Gem Mint 같은 세부 표기를 구분</td></tr>
<tr><td class="num">9 · 9.5</td><td>그 아래 등급 수</td><td>반점 등급이 있는 등급사인지 확인</td></tr>
<tr><td class="num">괄호 안 수</td><td>“+ ” 같은 표기로 따로 세는 수(하위 등급·특수 라벨 등)</td><td>표 머리글의 설명을 먼저 읽기</td></tr>
</tbody></table></div>
<p>팝 리포트는 등급사 공식 페이지에서 카드 이름이나 세트·번호로 검색해 봅니다. PSA Pop Report, BRG 팝 리포트, 해외 시세를 보려면 PriceCharting 링크를 <a href="./market-pop.html">시세·팝수 가이드</a>에 모아 두었습니다. 로그인·자동 조회 차단 때문에 이 사이트가 표를 직접 대신 읽지는 못하고, 검색어를 복사해 공식 페이지에서 확인하는 방식을 씁니다.</p>

<h2>같은 카드인데 값이 다른 이유 — 옵션</h2>
<p>포켓몬 카드 시세는 ‘카드 이름’ 하나로 정해지지 않습니다. 2026-12-28 기준 KREAM 한글판 최근 체결을 보면 같은 30th CELEBRATION의 피카츄 ex SAR이라도 126/103은 BRG 10 영문 64,000원, 127/103은 BRG 10 영문 59,000원으로 번호가 다르면 값도 다릅니다. 뮤 ex FUR은 Ungraded A 33,000원, 뮤츠 ex FUR은 BRG 9 영문 21,000원으로 등급과 언어 옵션까지 값에 붙습니다.</p>
<p>그래서 팝 리포트를 볼 때도 ‘어떤 옵션의 시세와 비교하는지’가 중요합니다. 감정 없음(로우) 체결과 10등급 체결을 나란히 놓고 평균을 내면 안 되고, 한글판·영문판·일본판의 감정 수량과 시세는 서로 다른 시장으로 봐야 합니다.</p>

<h2>희소성과 수요, 둘 다 봅니다</h2>
<p>팝 리포트에서 10등급 수가 적은 카드는 같은 등급 안에서 희소합니다. 하지만 값은 그 카드를 사려는 사람이 얼마나 있는지(수요)에 따라 움직입니다. 예를 들어 30th CELEBRATION의 FUR은 뮤 ex·뮤츠 ex 2종뿐이고, 시크릿 번호대의 마지막 자리(134·135번)에 놓여 있습니다. 그리고 이 세트에는 피카츄 30종처럼 번호·작가별로 모으는 수집 라인도 따로 있어, 희소성만으로 세트 전체의 인기를 설명하기는 어렵습니다.</p>
<p>판단의 순서는 이렇게 잡으면 됩니다. ① 카드 번호와 세트를 확인하고 ② 팝 리포트에서 등급별 수량을 보고 ③ 같은 옵션의 최근 체결가와 거래 건수를 보고 ④ 박스 정가·시세와 비교해 ‘싱글 vs 박스’를 정합니다.</p>

<h2>팝 리포트를 조회하는 순서</h2>
<ol>
  <li>카드 아래쪽의 번호(예: 126/103)와 세트 이름을 확인합니다.</li>
  <li>PSA Pop Report에서 세트·카드 번호로 검색해 등급별 감정 수량을 봅니다.</li>
  <li>BRG 팝 리포트에서 국내 감정 등급별 수량을 함께 봅니다.</li>
  <li>같은 카드·같은 옵션의 KREAM 최근 체결가와 거래 건수를 확인합니다.</li>
  <li>감정 수량이 적은데 시세가 낮게 형성됐는지 비교해 봅니다.</li>
</ol>

<h2>자주 틀리는 세 가지</h2>
<ul>
  <li><strong>이름이 같은 다른 사양을 섞습니다.</strong> 뮤츠 ex 하나에도 FUR·SAR·UR이 있고, 로켓단의 뮤츠 ex는 SAR·UR·RR로 나뉩니다. 번호로 구분하세요.</li>
  <li><strong>판본을 섞습니다.</strong> 한글판·영문판·일본판은 감정 수량과 시세가 따로 움직입니다.</li>
  <li><strong>‘10급’이라는 말만 믿습니다.</strong> 등급사마다 10점 표기가 다르고(PSA GEM MT 10, BGS Pristine 10, CGC Pristine 10·Gem Mint 10, BRG 10), 같은 10점이라도 부분 점수·라벨 종류가 다를 수 있습니다.</li>
</ul>

<h2>함께 보는 가이드</h2>
<div class="cards">
<a class="card-link" href="./grading.html"><span class="t">그레이딩 등급사 비교</span><span class="s">PSA·BGS·CGC·BRG 차이</span></a>
<a class="card-link" href="./market-pop.html"><span class="t">시세·팝수 읽기</span><span class="s">KREAM 체결가와 팝 리포트 조회</span></a>
<a class="card-link" href="../cards/fur-mew.html"><span class="t">뮤 ex (FUR) 카드</span><span class="s">30th CELEBRATION 135/103</span></a>
<a class="card-link" href="../cards/sv8-sar-pikachu.html"><span class="t">피카츄 ex (SAR) 카드</span><span class="s">초전 브레이커 132/106</span></a>
</div>
<p><a class="cta ghost" href="../cards/">카드 도감 보기</a><a class="cta ghost" href="../guides/">가이드 전체 보기</a></p>
<p class="note">팝 리포트 수치와 시세는 확인 시점 기준입니다. 투자 판단의 근거로 쓰기 전에 각 등급사 공식 페이지에서 다시 확인하세요.</p>
""",
    },
    # ------------------------------------------------------------------ 7. 가품·리실
    {
        "slug": "fake-check",
        "nav": "가품·리실 구별",
        "title": "포켓몬 카드 가품·리실(재포장) 구별 체크리스트 — 박스·카드·슬라브",
        "short": "미개봉 박스 재포장 흔적, 가품 카드, 위조 슬라브 구별 항목",
        "h1": "포켓몬 카드 가품·리실(재포장) 구별 체크리스트 — 박스·카드·슬라브",
        "desc": "포켓몬 카드 미개봉 박스의 리실(재포장)과 가품 카드, 위조 슬라브를 구별하는 체크리스트입니다. 슈링크 접힘·이음새, 카드 인쇄·번호·뒷면, 인증번호 조회, 안전 거래 수칙을 정리했습니다.",
        "body": """<p class="lead">카드 거래에서 가장 흔한 사고는 가짜 카드보다 ‘개봉한 박스를 다시 포장한 리실(재포장)’입니다. 카드 한 장의 가품과 감정 슬라브 위조까지, 받기 전에 확인할 수 있는 항목을 체크리스트로 정리했습니다.</p>

<div class="panel">
  <h3 style="margin-top:4px">가장 중요한 세 가지</h3>
  <ul>
    <li>미개봉 박스는 <strong>슈링크(비닐)의 이음새·접힘·열봉인</strong> 사진을 요청합니다.</li>
    <li>카드 한 장은 <strong>번호·레어도 기호·뒷면 색·인쇄 상태</strong>를 공식 카드 DB와 대조합니다.</li>
    <li>슬라브는 <strong>인증번호 조회</strong>와 라벨·홀로그램 상태를 확인합니다.</li>
  </ul>
</div>

<h2>미개봉 박스 리실(재포장) 체크리스트</h2>
<div class="table-scroll"><table>
<caption>박스를 받기 전에 사진으로 확인하고, 받은 뒤 개봉 전에 다시 봅니다</caption>
<thead><tr><th>부위</th><th>정상</th><th>의심</th></tr></thead>
<tbody>
<tr><td>슈링크(외부 비닐)</td><td>비닐이 매끄럽고 원래의 팽팽함이 있음</td><td>느슨하거나 주름이 과하게 잡힘, 비닐이 이중으로 겹침</td></tr>
<tr><td>열봉인선</td><td>접힘선을 따라 자연스럽게 이어짐</td><td>봉인선이 두 줄이거나 한 곳만 다시 붙은 자국</td></tr>
<tr><td>접힘·모서리</td><td>박스 모서리 각이 서 있고 눌림이 적음</td><td>모서리 눌림·찢김, 개봉 후 다시 접은 흔적</td></tr>
<tr><td>박스 표면</td><td>인쇄가 선명하고 로고 위치가 반듯함</td><td>테이프 자국, 스티커를 떼어 낸 끈적임, 인쇄 번짐</td></tr>
<tr><td>무게·흔들림</td><td>팩이 빈틈없이 차 있음</td><td>흔들 때 팩이 헐겁게 움직임</td></tr>
</tbody></table></div>
<p>정가가 오르고 인기 세트가 품절되면 리실 매물이 늘어납니다. 30th CELEBRATION처럼 KREAM 박스 시세가 정가보다 높게 형성된 세트(슈링크 76,000원·논슈링크 72,000원, 2026-11-17 확인)는 정가 이하로 나오는 ‘급처’ 매물을 특히 조심하세요. 박스 판매 글에 슈링크 사진이 없거나 ‘개봉 후 미사용’이라고만 적혀 있으면 그 자체로 박스 상태를 알 수 없습니다.</p>

<h2>낱팩·카드 가품 구별</h2>
<ul>
  <li><strong>팩 봉인</strong> — 팩 뒷면의 봉인 이음새가 반듯한지, 다시 붙인 흔적이나 이중 봉인이 없는지 봅니다.</li>
  <li><strong>인쇄 상태</strong> — 글자 번짐, 잉크 번짐, 색이 탁한 경우를 의심합니다. 공식 카드 DB의 이미지와 색·테두리를 대조하세요.</li>
  <li><strong>번호·레어도 기호</strong> — 카드 아래 번호(예: 135/103)와 오른쪽 아래 레어도 기호가 세트·공식 표기와 맞는지 봅니다. 번호가 없는 카드에 번호가 찍혀 있으면 이상합니다.</li>
  <li><strong>홀로·포일 패턴</strong> — 각도에 따라 빛이 흐르는지 봅니다. 30th CELEBRATION은 카드 전 종이 포일이라 표면 반사가 균일해야 합니다.</li>
  <li><strong>뒷면</strong> — 파란색·엣지·몬스터볼 문양의 인쇄가 선명하고 비율이 맞는지 확인합니다.</li>
  <li><strong>카드 두께·질감</strong> — 너무 휘거나 질감이 다른 카드는 의심합니다. 단, 공식 DB와 대조가 최종 확인입니다.</li>
</ul>
<p class="note">가품은 사진만으로 100% 판별하기 어렵습니다. 애매하면 구매를 멈추고 <a href="../cards/">카드 도감</a>의 번호·이미지와 공식 카드 DB를 대조하거나, 전문점·감정사를 통해 확인하세요.</p>

<h2>그레이딩 슬라브 위조 확인</h2>
<ol>
  <li>슬라브 라벨의 <strong>인증번호</strong>를 등급사 공식 조회 페이지에 입력해 카드 이름·등급·번호가 라벨과 같은지 봅니다.</li>
  <li>라벨 글씨·로고·홀로그램의 인쇄가 선명한지, 떼어 낸 흔적이 없는지 봅니다.</li>
  <li>슬라브 케이스의 밀봉 상태(테두리 이음새, 흠집·개봉 흔적)를 확인합니다.</li>
  <li>인증번호 조회 결과의 카드가 실제 슬라브 안 카드와 같은 그림·번호인지 대조합니다.</li>
</ol>

<h2>안전 거래 수칙</h2>
<ul>
  <li>☐ 판매자 거래 이력·후기를 확인하고, 직거래라면 공공장소에서 만납니다.</li>
  <li>☐ 고가 카드는 안전결제(에스크로)를 이용하고, 선입금만 요구하면 거래를 멈춥니다.</li>
  <li>☐ 모든 거래는 봉투·박스를 여는 과정부터 영상으로 남깁니다(개봉 전 외관 → 개봉 → 카드 확인).</li>
  <li>☐ 받은 카드의 번호·사양 표기·수량이 광고와 같은지 즉시 대조합니다.</li>
  <li>☐ 박스는 개봉 전에 슈링크 사진을 남겨 두고, 이상이 있으면 그 자리에서 판매자·마켓에 문의합니다.</li>
</ul>

<h2>함께 보는 가이드</h2>
<div class="cards">
<a class="card-link" href="./storage.html"><span class="t">카드 보관법</span><span class="s">슬리브·탑로더·바인더</span></a>
<a class="card-link" href="./secondhand.html"><span class="t">구매 채널 비교</span><span class="s">공식몰·KREAM·중고·eBay</span></a>
<a class="card-link" href="./grading.html"><span class="t">그레이딩 등급사 비교</span><span class="s">PSA·BGS·CGC·BRG</span></a>
<a class="card-link" href="../sets/m6a.html"><span class="t">30th CELEBRATION 도감</span><span class="s">정가·구성·대표 카드</span></a>
</div>
<p><a class="cta ghost" href="../guides/">가이드 전체 보기</a><a class="cta ghost" href="../cards/">카드 도감 보기</a></p>
<p class="note">위 체크리스트는 일반적인 확인 항목이며, 최종 확인은 공식 카드 DB·등급사 공식 조회로 해야 합니다.</p>
""",
    },
    # ------------------------------------------------------------------ 8. 레어도·번호
    {
        "slug": "rarity",
        "nav": "레어도·번호 읽기",
        "title": "포켓몬 카드 레어도·시크릿 번호 읽기 — RR·SR·SAR·AR·UR·MUR·BWR·FUR",
        "short": "약어 8종의 뜻과 세트별 시크릿 번호 구간, 카드 번호로 세트 찾기",
        "h1": "포켓몬 카드 레어도·시크릿 번호 읽기 — RR·SR·SAR·AR·UR·MUR·BWR·FUR",
        "desc": "포켓몬 카드 레어도 약어 RR·SR·SAR·AR·UR·MUR·BWR·FUR의 뜻과 세트별 시크릿 번호 구간을 정리했습니다. 카드 번호(126/103 등)를 읽고 세트와 사양을 구분하는 방법입니다.",
        "body": """<p class="lead">포켓몬 카드 값은 같은 이름이라도 사양에 따라 크게 갈립니다. 카드 오른쪽 아래의 레어도 약어와 아래쪽의 번호(예: 126/103)만 읽을 수 있으면, 검색에서 다른 사양과 헷갈리지 않고 시세를 비교할 수 있습니다. 자주 보이는 약어 8가지와 세트별 번호 규칙을 정리했습니다.</p>

<h2>레어도 약어 8가지</h2>
<div class="table-scroll"><table>
<caption>포켓몬카드모아 도감에 나오는 레어도 표기 · 2026-12-30 기준</caption>
<thead><tr><th>약어</th><th>이름</th><th>어떤 사양인가</th><th>이 도감의 예</th></tr></thead>
<tbody>
<tr><td><strong>RR</strong></td><td>더블 레어</td><td>박스 하나에서 여러 장이 나오는 기본 상위 등급. 덱에 넣는 사양.</td><td><a href="../cards/sv10-rr-mewtwo.html">로켓단의 뮤츠 ex RR</a></td></tr>
<tr><td><strong>SR</strong></td><td>슈퍼 레어</td><td>풀아트 일러스트 사양. 같은 이름의 RR과 그림이 다릅니다.</td><td><a href="../cards/sv9-sr-zoroark.html">N의 조로아크 ex SR</a></td></tr>
<tr><td><strong>SAR</strong></td><td>스페셜 아트 레어</td><td>일반 사양과 다른 그림을 크게 넣은 수집용 사양. 세트 값 상위권을 차지.</td><td><a href="../cards/sv8-sar-pikachu.html">피카츄 ex SAR</a></td></tr>
<tr><td><strong>AR</strong></td><td>아트 레어</td><td>카드 한 장에 일러스트를 크게 넣은 사양. 감상용으로 인기가 많습니다.</td><td><a href="../cards/classic-magikarp.html">잉어킹 (2023 AR) 복각</a></td></tr>
<tr><td><strong>UR</strong></td><td>울트라 레어</td><td>골드·에칭 계열 상위 사양. 세트당 1~3종꼴.</td><td><a href="../cards/sv10-ur-mewtwo.html">로켓단의 뮤츠 ex UR</a></td></tr>
<tr><td><strong>MUR</strong></td><td>메가 시리즈 최상위 등급</td><td>「어비스아이」에서 1종만 쓰인 등급.</td><td><a href="../cards/m5-mur-darkrai.html">메가다크라이 ex MUR</a></td></tr>
<tr><td><strong>BWR</strong></td><td>「블랙볼트」 계열 최상위 등급</td><td>블랙볼트에서 가장 높은 등급. 세트 유일 1종.</td><td><a href="../cards/sv11b-bwr-zekrom.html">제크로무 ex BWR</a></td></tr>
<tr><td><strong>FUR</strong></td><td>30주년 세트에서 처음 쓰인 등급</td><td>30th CELEBRATION에 2종만 수록. 번호 134·135.</td><td><a href="../cards/fur-mew.html">뮤 ex FUR</a></td></tr>
</tbody></table></div>
<p class="note">레어도 기호의 풀네임이 공식 표기로 확인되지 않은 카드는 약어만 적습니다. 「복각」·「에너지」·「피카츄 30종」·「덱」·「RGB」는 등급 약어가 아니라 이 사이트가 카드 성격을 분류한 표기입니다.</p>

<h2>번호 읽는 법 — 126/103이 뜻하는 것</h2>
<p>카드 아래 번호는 <strong>세트 안 순번 / 세트의 기본 번호 수</strong>를 뜻합니다. 126/103은 기본 103종짜리 세트에서 126번째 카드라는 뜻으로, 분모보다 분자가 크면 ‘시크릿 번호대’(기본 목록 뒤에 숨은 카드)입니다. 시크릿 번호대에는 보통 SAR·AR·UR·FUR 같은 상위 사양이 들어갑니다.</p>
<div class="table-scroll"><table>
<caption>세트별 총 수록 종수와 대표 시크릿 번호 예시 · 카드 페이지와 세트 페이지 기준</caption>
<thead><tr><th>세트</th><th class="num">총 수록</th><th>대표 카드 번호</th></tr></thead>
<tbody>
<tr><td><a href="../sets/m6a.html">30th CELEBRATION</a></td><td class="num">176종(기본 103종)</td><td>뮤 ex FUR 135/103 · 지라치 ex SAR 132/103 · 피카츄 ex SAR 126/103</td></tr>
<tr><td><a href="../sets/m5.html">어비스아이</a></td><td class="num">118종(기본 81종)</td><td>메가다크라이 ex MUR 118/081 · 무쿠 SAR 117/081</td></tr>
<tr><td><a href="../sets/sv11b.html">블랙볼트</a></td><td class="num">174종(기본 86종)</td><td>제크로무 ex BWR 174/086 · 게노세크트 ex SAR 172/086</td></tr>
<tr><td><a href="../sets/sv10.html">로켓단의 영광</a></td><td class="num">132종(기본 98종)</td><td>로켓단의 뮤츠 ex SAR 125/098 · UR 130/098</td></tr>
<tr><td><a href="../sets/sv9a.html">열풍의 아레나</a></td><td class="num">92종(기본 63종)</td><td>난천의 한카리아스 ex SAR 087/063 · 심향의 칠색조 ex SAR 086/063</td></tr>
<tr><td><a href="../sets/sv9.html">배틀 파트너즈</a></td><td class="num">132종(기본 100종)</td><td>N의 조로아크 ex SAR 127/100</td></tr>
<tr><td><a href="../sets/sv8a.html">테라스탈 페스타 ex</a></td><td class="num">237종(기본 187종)</td><td>블래키 ex SAR 217/187 · 테라파고스 ex SAR 226/187</td></tr>
<tr><td><a href="../sets/sv8.html">초전 브레이커</a></td><td class="num">138종(기본 106종)</td><td>피카츄 ex SAR 132/106 · 삼삼드래 ex SAR 133/106</td></tr>
</tbody></table></div>

<h2>같은 이름, 다른 사양 — 번호로 구분하는 예</h2>
<ul>
  <li><strong>피카츄 ex</strong> — 30th CELEBRATION SAR은 126/103·127/103 두 종, 초전 브레이커 SAR은 132/106, UR은 136/106, 30th CELEBRATION RR까지 합하면 다섯 장이 섞입니다.</li>
  <li><strong>뮤츠 ex</strong> — 30th CELEBRATION FUR 134/103, 같은 세트 SAR, 로켓단의 영광은 SAR 125/098·UR 130/098·RR 039/098로 세 갈래.</li>
  <li><strong>메가다크라이 ex</strong> — 어비스아이 MUR 118/081과 SAR 114/081.</li>
  <li><strong>제크로무 ex</strong> — 블랙볼트 BWR 174/086과 SAR 169/086.</li>
</ul>
<p>구매 글을 볼 때는 카드 이름을 먼저 보고, 그다음 번호와 사양 표기를 확인하세요. 사진 속 카드 아래 번호가 판매 글과 같은지 대조하는 것만으로 대부분의 혼동을 막을 수 있습니다.</p>

<h2>시크릿 번호와 세트 표기 확인 체크리스트</h2>
<ul>
  <li>☐ 카드 아래 번호의 분모가 세트의 기본 번호 수와 같은지 확인합니다.</li>
  <li>☐ 분자가 분모보다 크면 시크릿 카드(상위 사양)입니다.</li>
  <li>☐ 오른쪽 아래 레어도 약어(RR·SR·SAR·AR·UR·MUR·BWR·FUR)를 확인합니다.</li>
  <li>☐ 같은 이름의 다른 사양이 있는지 카드 도감에서 검색합니다.</li>
  <li>☐ 세트 마크와 발매 연도를 확인합니다(복각·프로모와 구분).</li>
</ul>

<h2>함께 보는 가이드</h2>
<div class="cards">
<a class="card-link" href="./beginner.html"><span class="t">초보 수집 가이드</span><span class="s">첫 팩·박스 고르기와 예산</span></a>
<a class="card-link" href="./pop-report.html"><span class="t">팝 리포트 읽기</span><span class="s">등급별 감정 수량과 시세</span></a>
<a class="card-link" href="../cards/"><span class="t">카드 도감</span><span class="s">대표 카드 120종 번호·레어도</span></a>
<a class="card-link" href="../sets/"><span class="t">확장팩 도감</span><span class="s">9개 세트 정가·시세 비교</span></a>
</div>
<p><a class="cta ghost" href="../cards/">카드 도감 보기</a><a class="cta ghost" href="../sets/">확장팩 도감 보기</a></p>
<p class="note">레어도·번호는 포켓몬 카드 게임 공식 카드 목록이 최종 기준입니다. 이 사이트의 표기가 공식과 다르면 알려 주시면 바로 고칩니다.</p>
""",
    },
]
