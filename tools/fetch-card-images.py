#!/usr/bin/env python3
"""포켓몬카드모아 — 카드 이미지 받기·압축 (assets/cards/*.webp)

assets/data/card-deep.json 의 image.code(예: MEGA/M6a/M6a_135)를 읽어
포켓몬 카드 게임 공식 카드 DB(pokemoncard.co.kr)의 카드 이미지를 받아
웹용으로 줄여 저장합니다. 원본은 868×1212 WebP·300KB 안팎이라 그대로 쓰면
30장에 10MB가 넘습니다. 폭 420(1.7배)·210(1배) 두 벌로 다시 인코딩하고,
카드마다 출처(공식 카드 DB 상세 URL)는 card-deep.json 에 남깁니다.

    python3 tools/fetch-card-images.py            # 없는 파일만 받기
    python3 tools/fetch-card-images.py --force    # 전부 다시 받기
    python3 tools/fetch-card-images.py --check    # 받지 않고 상태만 확인

받은 파일은 저장소에 함께 커밋합니다(사이트가 직접 서빙).
"""
import argparse
import json
import pathlib
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "assets/data/card-deep.json"
OUT = ROOT / "assets/cards"
BASE = "https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages"
UA = {"User-Agent": "Mozilla/5.0 (compatible; pokemoa image fetch)", "Referer": "https://pokemoa.co.kr/"}
SIZES = (420, 210)


def fetch(code, force=False, check=False, delay=1.0):
    from PIL import Image
    import io

    paths = {w: OUT / f"{code.split('/')[-1].lower()}-{w}.webp" for w in SIZES}
    if not force and all(p.exists() for p in paths.values()):
        return {w: (p, p.stat().st_size) for w, p in paths.items()}, "skip"
    if check:
        return None, "missing"
    req = urllib.request.Request(f"{BASE}/{code}.webp", headers=UA)
    raw = urllib.request.urlopen(req, timeout=40).read()
    im = Image.open(io.BytesIO(raw)).convert("RGBA")
    bg = Image.new("RGB", im.size, (255, 255, 255))
    bg.paste(im, mask=im.split()[-1])
    OUT.mkdir(parents=True, exist_ok=True)
    for w in SIZES:
        h = round(im.height * (w / im.width))
        out = bg.resize((w, h), Image.LANCZOS)
        out.save(paths[w], "WEBP", quality=76, method=6)
    time.sleep(delay)
    return {w: (p, p.stat().st_size) for w, p in paths.items()}, "ok"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    data = json.loads(DATA.read_text(encoding="utf-8"))
    total = 0
    for c in data["cards"]:
        img = c.get("image")
        if not img:
            continue
        res, state = fetch(img["code"], force=args.force, check=args.check)
        if state == "missing" or not res:
            print(f"{c['id']:24s} MISSING")
            continue
        size = res[SIZES[0]][1]
        total += size + res[SIZES[1]][1]
        print(f"{c['id']:24s} {state:4s} 420w {size/1024:5.1f}KB  210w {res[SIZES[1]][1]/1024:5.1f}KB")
    print(f"합계(두 벌) {total/1024/1024:.2f}MB")


if __name__ == "__main__":
    main()
