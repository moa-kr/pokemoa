#!/usr/bin/env python3
"""포켓몬카드모아 — 심층 카드 이미지 웹 압축(같은 파일 이름으로 다시 쓰기).

assets/data/card-deep.json 의 카드가 쓰는 assets/cards/<카드 id>.webp 를
해상도(480×667)는 그대로 두고 품질만 다시 잡아 용량을 줄입니다. 파일 이름·경로가
그대로라 도감·퀴즈·주목 카드 TOP 5 와 카드 페이지가 모두 같은 파일을 계속 씁니다.

    python3 tools/optimize-card-images.py            # 30종 압축(이미 압축된 파일은 건너뜀)
    python3 tools/optimize-card-images.py --force    # 품질 값을 다시 적용
    python3 tools/optimize-card-images.py --dry-run  # 바꾸지 않고 절감량만 계산

원본(공식 카드 DB 배포본)은 868×1212·약 346KB였고, 저장소 파일은 그 절반 크기(480px 폭)입니다.
여기서는 품질 78·method 6으로 다시 인코딩해 한 장에 15~25% 를 더 줄입니다.
"""
import argparse
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
QUALITY = 78


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    from PIL import Image

    data = json.loads((ROOT / "assets/data/card-deep.json").read_text(encoding="utf-8"))
    before = after = 0
    for c in data["cards"]:
        f = (c.get("image") or {}).get("file")
        if not f:
            continue
        p = ROOT / "assets/cards" / f
        if not p.exists():
            print(f"{c['id']:24s} 없음 — 건너뜀")
            continue
        size = p.stat().st_size
        before += size
        if args.dry_run:
            after += size
            continue
        im = Image.open(p).convert("RGB")
        tmp = p.with_suffix(".tmp.webp")
        im.save(tmp, "WEBP", quality=QUALITY, method=6)
        new = tmp.stat().st_size
        if new < size or args.force:
            tmp.replace(p)
            after += new
            print(f"{c['id']:24s} {size/1024:5.1f}KB → {new/1024:5.1f}KB ({im.width}×{im.height})")
        else:
            tmp.unlink()
            after += size
            print(f"{c['id']:24s} {size/1024:5.1f}KB 유지")
    print(f"합계 {before/1024/1024:.2f}MB → {after/1024/1024:.2f}MB")


if __name__ == "__main__":
    main()
