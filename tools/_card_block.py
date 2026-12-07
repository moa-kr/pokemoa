# ------------------------------------------------------------------ 카드 페이지
# 카드 한 장 단위 정적 페이지(cards/{id}.html).
#
# 심사 대응의 핵심은 "크롤러가 첫 응답에서 읽을 수 있는, 페이지마다 다른 설명"이다.
# 그래서 문장을 통째로 복사하지 않고 카드 자신의 속성(이름·레어도·번호·일러스트·
# 수록 세트·정가·세트 내 위치)에서 조합한다. 레어도 풀네임이 확인되지 않은 표기는
# 확장자를 지어내지 않고 "표기"로만 설명한다.
RARITY_GLOSS = {
    "RR": ("더블 레어", "ex 카드에 주로 붙는 기본 하이 레어도입니다. 박스 하나에서 여러 장이 나오는 편이라, 원하는 카드 1장은 싱글로 구하는 쪽이 빠를 때가 많습니다."),
    "SR": ("슈퍼 레어", "풀아트 사양의 상위 레어도입니다. 같은 이름의 카드라도 RR 사양과 가격대가 크게 갈리므로, 살 때는 사양 표기를 먼저 확인해야 합니다."),
    "SAR": ("스페셜 아트 레어", "일러스트를 크게 그린 스페셜 아트 사양으로, 세트에서 수집 수요가 가장 큰 등급에 속합니다."),
    "AR": ("아트 레어", "일반 카드에 일러스트를 입힌 아트 레어입니다. 전투 성능보다 그림 자체를 모으는 목적이 커서, 세트를 완성할 때 마지막까지 남는 경우가 많습니다."),
    "UR": ("울트라 레어", "골드·에칭 계열의 상위 사양입니다. 이 사이트가 정리한 대표 카드 기준으로도 세트당 1~3종만 실려 있습니다."),
    "MUR": ("메가 시리즈 최상위 표기", "「어비스아이」에서 1종만 쓰인 최상위 레어도 표기입니다. 세트에서 시세가 가장 높은 카드가 이 등급에서 나옵니다."),
    "BWR": ("「블랙볼트」 최상위 표기", "「블랙볼트」 계열에서 쓰인 상위 레어도 표기입니다. 이 세트에서는 최고가 카드가 BWR로 꼽힙니다."),
    "FUR": ("30주년 신규 표기", "「30th CELEBRATION」에서 처음 쓰인 레어도로 2종만 수록됩니다. 크롬처럼 빛나는 질감이 특징으로 알려져 있습니다."),
    "RGB": ("30주년 세트 표기", "「30th CELEBRATION」에서 쓰인 표기입니다. 카드 구성이 다양한 세트라 표기별 수록 수를 함께 보는 편이 좋습니다."),
    "복각": ("복각", "이전 세트의 카드를 30주년 기념으로 다시 넣은 복각 카드입니다. 원본 세트를 구하지 못했을 때 대안이 되지만, 원판과 가격은 다릅니다."),
    "에너지": ("기본 에너지", "덱을 돌리는 데 필요한 기본 에너지 카드입니다. 30주년 팩에는 기본 에너지 1장이 확정 봉입됩니다."),
    "피카츄 30종": ("피카츄 30종", "30명의 일러스트레이터가 각각 그린 피카츄 카드입니다. 1박스가 20팩이라 한 박스로 30종을 다 모으기는 어렵습니다."),
    "덱": ("구축덱 고정 구성", "구축덱에 정해진 구성으로 들어 있는 카드입니다. 팩에서 랜덤으로 나오는 카드가 아니라 덱을 사면 함께 오는 카드입니다."),
}

TAG_POINT = {
    "fur": "세트를 대표하는 신규 표기라 박스에서 마주치기 어렵고, 같은 포켓몬의 다른 사양과 가격 차이가 크게 벌어지는 카드입니다.",
    "mur": "세트에서 한 종만 나오는 최상위 카드로, 박스를 여러 개 열어도 만나기 어렵습니다.",
    "bwr": "세트 최고가로 꼽히는 카드라, 싱글 시세가 박스 정가를 웃도는 경우가 있습니다.",
    "sar": "같은 포켓몬의 일반 사양과 그림이 달라, 성능과 별개로 수집 수요가 붙습니다.",
    "ar": "그림을 모으는 쪽에서 찾는 카드라, 세트를 완성할 때 마지막에 남는 경우가 많습니다.",
    "sr": "풀아트 사양이라 일반 카드와 가격대가 다릅니다. 같은 이름의 카드라도 사양을 먼저 확인하세요.",
    "ur": "골드·에칭 계열의 상위 사양으로, 세트마다 수록 수가 적습니다.",
    "rr": "덱을 맞출 때 기준이 되는 하이 레어도입니다. 박스에서 여러 장이 나오므로 싱글로 구하는 편이 빠를 수 있습니다.",
    "classic": "복각 카드라 원본 세트를 구하지 못해도 이 세트에서 만날 수 있습니다. 원판과 가격은 따로 봐야 합니다.",
    "pika": "30명의 일러스트레이터가 그린 피카츄 계열로, 30종을 모으는 수집 목표의 한 장입니다.",
    "energy": "덱 구성에 필요한 기본 에너지입니다. 팩에서 확정 봉입되는 카드라 시세는 낮은 편입니다.",
    "deck": "구축덱에 정해진 구성으로 들어 있는 카드입니다. 팩에서 랜덤으로 나오는 카드가 아닙니다.",
}

CARD_PAGE_OPENERS = (
    "이 카드는 {release}에 발매된 {set_name}({code})에 수록된 {rar} 등급 카드입니다. 이 사이트가 정리한 {short} 대표 카드 {rep}종 가운데 {order}번째로 소개합니다.",
    "{short}({code}) 확장팩의 {rar} 등급 카드입니다. 발매일은 {release}이고, 대표 카드 {rep}종 중 {order}번째로 정리했습니다.",
    "{short}에 수록된 카드 가운데 {rar} 등급으로 분류되는 한 장입니다. {release} 발매 세트의 대표 카드 {rep}종에 함께 실어 두었습니다.",
)

CARD_PAGE_BUYERS = (
    "박스 정가를 장수로 나눈 장당 {per}는 카드 1장을 살 때의 기준선으로 쓰기 좋습니다. 시세가 이 값보다 훨씬 높게 형성된 카드라면 박스보다 싱글 구매가 유리할 수 있습니다.",
    "장당 {per}라는 계산은 어디까지나 박스 값를 장수로 나눈 평균입니다. 인기 카드는 이 평균과 무관하게 비싸게 거래되므로, 살 때는 카드 단위 시세를 따로 확인하세요.",
    "정가 기준 장당 {per}와 실제 카드 1장의 시세는 다른 값입니다. 박스를 뜯을지, 원하는 카드만 싱글로 살지는 이 두 값을 견줘 정하는 편이 안전합니다.",
)


def _pick(seed, items):
    """카드 id로 고정된 문장 변형을 고른다(같은 카드는 항상 같은 문장)."""
    return items[sum(map(ord, seed)) % len(items)]


def _clip(text, limit):
    text = (text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    for mark in ("다.", "요.", "."):
        idx = cut.rfind(mark)
        if idx > limit * 0.5:
            return cut[: idx + len(mark)]
    return cut.rstrip() + "…"


def card_page(s, c):
    cid = c["id"]
    name = c["name"]
    rar = (c.get("rarity") or "").strip()
    sid = s["id"]
    short = s["short"]
    code = s["code"]
    path = f"cards/{cid}.html"
    box_cards = s["packsPerBox"] * s["cardsPerPack"]
    rep_total = len(s["cards"])
    order = [x["id"] for x in s["cards"]].index(cid) + 1
    same_rar = [x for x in s["cards"] if (x.get("rarity") or "") == rar]
    rar_label, rar_gloss = RARITY_GLOSS.get(
        rar, ("카드 표기", "이 사이트가 정리한 대표 카드 가운데 한 장입니다.")
    )
    note = (c.get("note") or "").strip()
    num = c.get("num")
    illus = c.get("illus")
    img_id = cid if cid in CARD_IMG_IDS else None
    img_url = f"/assets/cards/{img_id}.webp" if img_id else None
    kream = (s.get("kream") or [None])[0]
    base_price = s["packPrice"] if sid == "starter" else s["boxPrice"]
    per_card = round(base_price / box_cards) if box_cards else 0

    opener = _pick(cid, CARD_PAGE_OPENERS).format(
        release=s["release"], set_name=s["name"], code=code, rar=rar,
        short=short, rep=rep_total, order=order,
    )

    # 카드 번호 — 확인된 카드만 번호를 쓴다(없으면 단정하지 않는다).
    if num:
        num_p = (
            f'카드 번호는 <strong>{e(num)}</strong>입니다. 세트 전체 수록은 {e(s["total"])}이므로, '
            "이 번호로 공식 카드 목록에서 위치를 확인할 수 있습니다."
        )
    else:
        num_p = (
            f'이 카드에는 확인된 카드 번호를 표시하지 않았습니다. 세트 전체 수록은 {e(s["total"])}이고, '
            "번호·레어도는 공식 카드 목록이 최종 기준입니다."
        )

    if len(same_rar) > 1:
        rar_p = (
            f'<strong>{e(rar)}</strong> 표기는 {rar_label}입니다. {rar_gloss} '
            f"이 세트에서 정리한 대표 카드 가운데 {e(rar)} 등급은 {len(same_rar)}종입니다."
        )
    else:
        rar_p = (
            f'<strong>{e(rar)}</strong> 표기는 {rar_label}입니다. {rar_gloss} '
            f"이 세트에서 정리한 대표 카드 가운데 {e(rar)} 등급은 이 한 장입니다."
        )

    if sid == "starter":
        price_p = (
            f"구축덱 상품이라 팩 단가가 아니라 세트 가격으로 봅니다. 정가는 {won(s['packPrice'])}이고, "
            f"카드 60장과 데미지 카운터·동전·플레이매트가 함께 들어 있습니다."
        )
    else:
        price_p = (
            f"{short}의 정가는 1팩 {won(s['packPrice'])}({s['cardsPerPack']}장), "
            f"1박스 {won(s['boxPrice'])}({s['packsPerBox']}팩)입니다. 박스 한 개를 뜯으면 카드 {box_cards}장이 "
            f"나오고, 박스 정가를 장수로 나누면 장당 약 {won(per_card)}입니다."
        )

    if kream:
        kream_p = (
            f'KREAM 한글판 미개봉 박스의 최근 체결가는 {e(kream["label"])} {won(kream["price"])}'
            f"(정가 대비 {pct(base_price, kream['price'])})입니다. 배송비·수수료는 빠진 값이고 확인 시점 기준입니다."
        )
    else:
        kream_p = "이 세트는 아직 정리된 리셀 시세가 없습니다. 가격은 공식 정가를 기준으로 보세요."

    buyer_p = _pick(cid, CARD_PAGE_BUYERS).format(per=won(per_card))
    tag_p = TAG_POINT.get(c.get("tag"), "세트 안에서 한 장씩 확인할 때 함께 보면 좋은 카드입니다.")

    siblings = [x for x in s["cards"] if x["id"] != cid]
    siblings.sort(key=lambda x: ((x.get("rarity") or "") == rar, x.get("num") or ""), reverse=True)
    sib_html = "".join(
        f'<a class="card-link" href="{x["id"]}.html"><span class="t">{e(x["name"])}</span>'
        f'<span class="s">{e(x.get("rarity") or "")} · {(e(x["num"]) + " · ") if x.get("num") else ""}{short}</span></a>'
        for x in siblings[:4]
    )

    facts = [
        ("수록 세트", f'<a href="../sets/{sid}.html">{e(short)}</a> <small>· {e(code)}</small>'),
        ("레어도", f'<span class="chip">{e(rar)}</span>'),
        ("카드 번호", e(num) if num else "공식 표기 미확인"),
        ("발매일", s["release"]),
    ]
    if sid == "starter":
        facts.append(("세트 정가", won(s["packPrice"])))
    else:
        facts.append(("1팩 정가", f'{won(s["packPrice"])} <small>· {s["cardsPerPack"]}장</small>'))
        facts.append(("1박스 정가", f'{won(s["boxPrice"])} <small>· {s["packsPerBox"]}팩</small>'))
    if illus:
        facts.append(("일러스트", e(illus)))
    facts.append(("대표 카드", f"{order} / {rep_total}"))
    fact_html = "".join(
        f'<div><span class="k">{e(k)}</span><span class="v">{v}</span></div>' for k, v in facts
    )

    if img_url:
        hero = (
            '<div class="card-hero has-img">'
            f'<figure class="card-shot"><img src="{img_url}" alt="{e(name)} {e(rar)} 카드 — {e(short)} 수록" '
            'width="245" height="342" loading="lazy" decoding="async">'
            f"<figcaption>{e(short)} 수록 · 카드 이미지는 각 권리자에게 있습니다.</figcaption></figure>"
            f'<div class="facts">{fact_html}</div>'
            "</div>"
        )
    else:
        hero = f'<div class="card-hero"><div class="facts">{fact_html}</div></div>'

    desc = (
        f"{short}에 수록된 {name}({rar}) 카드. {_clip(note, 70)} "
        f"발매 {s['release']} · 1팩 {won(s['packPrice'])}. 레어도와 세트 정가, 세트 안에서의 위치를 정리했습니다."
    )
    title = f"{name} ({rar}) — {short} 수록 카드·레어도·정가 | {SITE_NAME}"

    body = f"""<h1>{e(name)}<span class="code">{e(rar)}</span></h1>
<p class="lead">{e(_clip(note, 90)) if note else f"{e(short)}에 수록된 {e(rar)} 카드입니다."}</p>
{hero}
<div class="panel">
  <h3 style="margin-top:4px">이 카드에 대해</h3>
  <p>{opener}</p>
  <p>{num_p}</p>
  <p>{rar_p}</p>
  <p>{e(note)}</p>
  <p>{tag_p}</p>
</div>
<h2>수록 세트와 정가</h2>
<p>{price_p}</p>
<p>{kream_p}</p>
<p>{buyer_p}</p>
<p><a class="cta ghost" href="../sets/{sid}.html">{e(short)} 세트 정리 보기</a>
<a class="cta ghost" href="../guides/price-channels.html">정가 구매처 비교</a>
<a class="cta ghost" href="../guides/market-pop.html">시세·팝수 읽는 법</a></p>
<h2>세트 안에서의 자리</h2>
<p>{e(short)}에서 이 사이트가 정리한 대표 카드는 {rep_total}종입니다. 그중 {order}번째로 소개하는 카드이고,
레어도 {e(rar)} 등급은 {len(same_rar)}종입니다. 같은 세트 카드를 함께 보면 박스에서 어떤 카드를 노릴지 정하기 쉬워집니다.</p>
<div class="cards">{sib_html}
<a class="card-link" href="./"><span class="t">카드 도감 전체 {len(ALL_CARDS)}종</span><span class="s">확장팩별 대표 카드를 한 페이지에서</span></a></div>
<p class="note">이 페이지의 숫자는 공개 자료를 정리한 값이고, 리셀 시세는 확인 시점 기준입니다. 카드 번호·레어도·수록 정보는 공식 카드 목록이 최종 기준이며, 포켓몬카드모아는 카드를 판매하지 않습니다.</p>
"""

    ld = [
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": BASE + "/"},
                {"@type": "ListItem", "position": 2, "name": "카드 도감", "item": BASE + "/cards/"},
                {"@type": "ListItem", "position": 3, "name": short, "item": f"{BASE}/sets/{sid}.html"},
                {"@type": "ListItem", "position": 4, "name": name, "item": page_url(path)},
            ],
        },
        article_ld(path, f"{name} — {short} {rar} 카드 정리", desc, section="카드 도감"),
        {
            "@context": "https://schema.org",
            "@type": "Product",
            "name": f"{name} ({rar})",
            "description": desc,
            "category": "포켓몬 카드",
            "image": (BASE + img_url) if img_url else OG_IMAGE,
            "isPartOf": {"@type": "Product", "name": s["name"]},
            "additionalProperty": [
                {"@type": "PropertyValue", "name": "레어도", "value": rar},
                {"@type": "PropertyValue", "name": "수록 세트", "value": s["name"]},
                {"@type": "PropertyValue", "name": "발매일", "value": s["release"]},
            ]
            + ([{"@type": "PropertyValue", "name": "카드 번호", "value": num}] if num else [])
            + ([{"@type": "PropertyValue", "name": "일러스트", "value": illus}] if illus else []),
        },
    ]

    return path, page(
        path,
        title,
        desc,
        [
            (SITE_NAME, "../"),
            ("카드 도감", "./"),
            (short, f"../sets/{sid}.html"),
            (name, None),
        ],
        body,
        jsonld=ld,
        og_image=(BASE + img_url) if img_url else None,
        og_image_alt=f"{name} {rar} 카드 — {short} 수록" if img_url else None,
    )


def cards_index_page():
    path = "cards/index.html"
    total = len(ALL_CARDS)
    groups = []
    for s in SETS:
        rows = []
        for c in s["cards"]:
            rows.append(
                "<tr>"
                f'<td><a href="{c["id"]}.html"><strong>{e(c["name"])}</strong></a></td>'
                f'<td><span class="chip">{e(c.get("rarity") or "")}</span></td>'
                f'<td class="num">{e(c.get("num") or "—")}</td>'
                f'<td>{e(c.get("illus") or "—")}</td>'
                f'<td>{e(_clip(c.get("note") or "", 60))}</td>'
                "</tr>"
            )
        groups.append(
            f'<h2>{e(s["short"])} ({e(s["code"])})</h2>\n'
            f'<p class="lead" style="margin-bottom:10px">{s["release"]} 발매 · 대표 카드 {len(s["cards"])}종 · '
            f'{e(s["total"])} · 1팩 {won(s["packPrice"])}'
            f'{" · 1박스 " + won(s["boxPrice"]) if s["id"] != "starter" else ""}</p>\n'
            '<div class="table-scroll"><table>'
            "<caption>카드 이름을 누르면 레어도·수록 세트·정가를 정리한 카드 페이지로 이동합니다</caption>"
            '<thead><tr><th>카드</th><th>레어도</th><th class="num">번호</th><th>일러스트</th><th>한 줄 설명</th></tr></thead><tbody>'
            + "".join(rows)
            + "</tbody></table></div>\n"
            f'<p><a class="cta ghost" href="../sets/{s["id"]}.html">{e(s["short"])} 세트 정리 보기</a></p>'
        )

    desc = (
        f"포켓몬 카드 확장팩 9세트의 대표 카드 {total}종을 한 페이지에 모았습니다. "
        "카드별 레어도·번호·일러스트·수록 세트 정가와 세트 안에서의 위치를 정리했습니다."
    )
    body = f"""<h1>카드 도감 — 대표 카드 {total}종</h1>
<p class="lead">확장팩 9세트에서 수록 카드 목록으로 확인한 대표 카드를 한 장씩 정리했습니다. 카드 이름을 누르면 그 카드의 레어도·수록 세트·정가·같은 세트 카드까지 이어집니다.</p>
<div class="panel">
  <h3 style="margin-top:4px">이 도감을 읽는 법</h3>
  <p>세트마다 전 카드를 싣지는 않았습니다. 공식 카드 목록·TCGHeart·리치몬에서 번호와 레어도를 대조해 확인된 대표 카드만 골라 실었고, 그래서 세트별 수록 수가 세트 전체 수록 수보다 적습니다.</p>
  <p>레어도는 카드 오른쪽 아래에 인쇄된 표기를 그대로 적었습니다. 같은 포켓몬이라도 RR·SR·SAR처럼 사양이 나뉘면 가격이 크게 달라지므로, 카드 이름만 보고 판단하지 말고 표기를 함께 확인하세요.</p>
  <p>정가는 1팩·1박스 공식 가격입니다. 박스 정가를 수록 장수로 나눈 장당 가격은 카드 1장을 살 때의 기준선으로 쓸 수 있지만, 인기 카드의 실제 시세는 이 값과 무관하게 형성됩니다.</p>
</div>
<p><a class="cta ghost" href="../sets/">확장팩 도감 9세트 비교표</a>
<a class="cta ghost" href="../guides/price-channels.html">정가 구매처 비교</a>
<a class="cta ghost" href="../guides/market-pop.html">시세·팝수 읽는 법</a>
<a class="cta ghost" href="../guides/faq.html">자주 묻는 질문</a></p>
{''.join(groups)}
<p class="note">이 사이트는 카드를 판매하지 않습니다. 카드 번호·레어도·수록 정보는 공식 카드 목록이 최종 기준이고, 가격은 공개 자료를 정리한 값입니다.</p>
"""

    items = [
        {
            "@type": "ListItem",
            "position": i,
            "name": f"{c['name']} ({c.get('rarity') or ''} · {s['short']})",
            "url": f"{BASE}/cards/{c['id']}.html",
        }
        for i, (s, c) in enumerate(ALL_CARDS, start=1)
    ]
    ld = [
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": BASE + "/"},
                {"@type": "ListItem", "position": 2, "name": "카드 도감", "item": BASE + "/cards/"},
            ],
        },
        collection_ld(path, f"포켓몬 카드 도감 — 대표 카드 {total}종", desc, items, about_name="포켓몬 카드"),
        article_ld(path, f"포켓몬 카드 도감 — 대표 카드 {total}종 정리", desc, section="카드 도감"),
    ]
    return path, page(
        path,
        f"포켓몬 카드 도감 — 대표 카드 {total}종 레어도·수록 세트 | {SITE_NAME}",
        desc,
        [(SITE_NAME, "../"), ("카드 도감", None)],
        body,
        jsonld=ld,
    )
