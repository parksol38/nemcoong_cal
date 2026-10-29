"""캐릭터 시트에서 7마리 개별 추출 — 순백 배경 제거 + 구멍 메우기 + halo 제거"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "character-sheet.png"
OUT_DIR = ROOT / "public" / "images" / "characters"


@dataclass(frozen=True)
class CharacterSpec:
    slug: str
    label: str
    crop: tuple[int, int, int, int]
    # largest 외에 붙어 있는 조각(토끼 팔 등) 허용 반경
    attach_radius: int = 0
    defringe_passes: int = 4


# 시트 blob 분석 좌표 + 소폭 패딩 (인접 캐릭터 침범 방지)
CHARACTERS: list[CharacterSpec] = [
    CharacterSpec("cat-police", "경찰 고양이", (0, 62, 325, 458)),
    CharacterSpec("fox-police", "경찰 여우", (392, 67, 675, 462)),
    CharacterSpec("chick-go", "출동 병아리", (709, 70, 1014, 457)),
    CharacterSpec("dog-fire", "소방 강아지", (0, 518, 312, 895), attach_radius=8),
    CharacterSpec("panda-fire", "소방 팬더", (312, 526, 575, 815)),
    CharacterSpec("bunny-cheer", "응원 토끼", (600, 528, 772, 878), attach_radius=22),
    CharacterSpec("bear-hug", "응원 곰", (780, 571, 1005, 885)),
]


def is_neutral_white(r: int, g: int, b: int) -> bool:
    """순백/회색 배경만 — 분홍·크림·노란 캐릭터 색은 유지"""
    if min(r, g, b) < 244:
        return False
    return max(r, g, b) - min(r, g, b) <= 8


def remove_corner_decorations(im: Image.Image, slug: str) -> Image.Image:
    """시트 우하단 장식(하트·소방차) 제거"""
    arr = np.array(im.convert("RGBA"))
    h, w = arr.shape[:2]

    hard_clears: list[tuple[int, int, int, int]] = []
    if slug == "dog-fire":
        hard_clears.append((int(w * 0.84), int(h * 0.74), w, h))
    elif slug == "bear-hug":
        hard_clears.append((int(w * 0.86), int(h * 0.88), w, h))

    for x0, y0, x1, y1 in hard_clears:
        arr[y0:y1, x0:x1, 3] = 0

    # 소방차 붉은/흰색 잔여물 (좁은 우하단만)
    if slug == "dog-fire":
        for y in range(int(h * 0.68), h):
            for x in range(int(w * 0.76), w):
                r, g, b, a = arr[y, x]
                if a == 0:
                    continue
                if (r > 145 and g < 100 and b < 100) or (
                    min(r, g, b) > 215 and max(r, g, b) - min(r, g, b) < 12
                ):
                    arr[y, x, 3] = 0

    return Image.fromarray(arr, "RGBA")


def flood_remove_background(im: Image.Image) -> Image.Image:
    rgba = im.convert("RGBA")
    arr = np.array(rgba)
    h, w = arr.shape[:2]
    bg_mask = np.zeros((h, w), dtype=bool)
    rgb = arr[:, :, :3].astype(np.int16)

    seeds: list[tuple[int, int]] = []
    for x in range(w):
        seeds.extend([(0, x), (h - 1, x)])
    for y in range(h):
        seeds.extend([(y, 0), (y, w - 1)])

    seen = np.zeros((h, w), dtype=bool)
    for sy, sx in seeds:
        if seen[sy, sx]:
            continue
        r, g, b = rgb[sy, sx]
        if not is_neutral_white(int(r), int(g), int(b)):
            continue
        q: deque[tuple[int, int]] = deque([(sy, sx)])
        seen[sy, sx] = True
        bg_mask[sy, sx] = True
        while q:
            y, x = q.popleft()
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and not seen[ny, nx]:
                    pr, pg, pb = rgb[ny, nx]
                    if is_neutral_white(int(pr), int(pg), int(pb)):
                        seen[ny, nx] = True
                        bg_mask[ny, nx] = True
                        q.append((ny, nx))

    arr[:, :, 3] = np.where(bg_mask, 0, 255)
    return Image.fromarray(arr, "RGBA")


def fill_interior_holes(im: Image.Image) -> Image.Image:
    """캐릭터 내부의 투명 구멍(얼굴 등)을 원본 색으로 복원"""
    arr = np.array(im.convert("RGBA"))
    h, w = arr.shape[:2]
    alpha = arr[:, :, 3]
    opaque = alpha > 0

    external = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        if not opaque[0, x]:
            external[0, x] = True
            q.append((0, x))
        if not opaque[h - 1, x]:
            external[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if not opaque[y, 0]:
            external[y, 0] = True
            q.append((y, 0))
        if not opaque[y, w - 1]:
            external[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and not external[ny, nx] and not opaque[ny, nx]:
                external[ny, nx] = True
                q.append((ny, nx))

    holes = (~opaque) & (~external)
    if not holes.any():
        return im

    arr[holes, 3] = 255
    return Image.fromarray(arr, "RGBA")


def peel_fringe_halo(im: Image.Image, passes: int = 4) -> Image.Image:
    """투명 경계의 순백 halo만 제거 (크림·분홍 털 보호)"""
    arr = np.array(im.convert("RGBA"))
    h, w = arr.shape[:2]
    transparent = arr[:, :, 3] == 0

    for _ in range(passes):
        peel = np.zeros((h, w), dtype=bool)
        for y in range(h):
            for x in range(w):
                if transparent[y, x]:
                    continue
                r, g, b = arr[y, x, :3]
                if not is_neutral_white(int(r), int(g), int(b)):
                    continue
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and transparent[ny, nx]:
                        peel[y, x] = True
                        break
        if not peel.any():
            break
        arr[peel, 3] = 0
        transparent = arr[:, :, 3] == 0

    return Image.fromarray(arr, "RGBA")


def erode_mask(mask: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return mask
    out = mask.copy()
    for _ in range(radius):
        padded = np.pad(out, 1, mode="constant", constant_values=False)
        out = (
            padded[1:-1, 1:-1]
            & padded[0:-2, 1:-1]
            & padded[2:, 1:-1]
            & padded[1:-1, 0:-2]
            & padded[1:-1, 2:]
        )
    return out


def close_alpha_gaps(im: Image.Image, radius: int = 3) -> Image.Image:
    """몸통·팔 사이 얇은 틈 메우기"""
    arr = np.array(im.convert("RGBA"))
    alpha = arr[:, :, 3] > 0
    closed = erode_mask(dilate_mask(alpha, radius), radius)
    arr[:, :, 3] = np.where(closed, 255, 0)
    return Image.fromarray(arr, "RGBA")


def dilate_mask(mask: np.ndarray, radius: int) -> np.ndarray:
    """불리언 마스크 팽창"""
    if radius <= 0:
        return mask
    out = mask.copy()
    for _ in range(radius):
        padded = np.pad(out, 1, mode="constant", constant_values=False)
        out = (
            padded[0:-2, 1:-1]
            | padded[2:, 1:-1]
            | padded[1:-1, 0:-2]
            | padded[1:-1, 2:]
            | padded[1:-1, 1:-1]
        )
    return out


def extract_blobs(alpha: np.ndarray) -> list[tuple[int, np.ndarray]]:
    h, w = alpha.shape
    visited = np.zeros((h, w), dtype=bool)
    blobs: list[tuple[int, np.ndarray]] = []

    for y0 in range(h):
        for x0 in range(w):
            if visited[y0, x0] or alpha[y0, x0] == 0:
                continue
            q: deque[tuple[int, int]] = deque([(x0, y0)])
            visited[y0, x0] = True
            coords: list[tuple[int, int]] = [(x0, y0)]
            while q:
                x, y = q.popleft()
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if (
                        0 <= nx < w
                        and 0 <= ny < h
                        and not visited[ny, nx]
                        and alpha[ny, nx] > 0
                    ):
                        visited[ny, nx] = True
                        q.append((nx, ny))
                        coords.append((nx, ny))

            mask = np.zeros((h, w), dtype=bool)
            for x, y in coords:
                mask[y, x] = True
            blobs.append((len(coords), mask))

    blobs.sort(key=lambda item: item[0], reverse=True)
    return blobs


def keep_character_blobs(im: Image.Image, attach_radius: int) -> Image.Image:
    """본체 + 실제로 붙어 있는 조각만 유지 (소방차·하트 아이콘 제외)"""
    arr = np.array(im.convert("RGBA"))
    alpha = arr[:, :, 3] > 0
    blobs = extract_blobs(alpha)
    if not blobs:
        return im

    keep = blobs[0][1].copy()
    if attach_radius > 0 and len(blobs) > 1:
        bridge = dilate_mask(keep, attach_radius)
        for count, mask in blobs[1:]:
            if count < 120:
                continue
            if np.any(mask & bridge):
                keep |= mask

    out = arr.copy()
    out[:, :, 3] = np.where(keep, out[:, :, 3], 0)
    return Image.fromarray(out, "RGBA")


def trim_transparent(im: Image.Image, pad: int = 6) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        return im
    left, top, right, bottom = bbox
    left = max(0, left - pad)
    top = max(0, top - pad)
    right = min(im.width, right + pad)
    bottom = min(im.height, bottom + pad)
    return im.crop((left, top, right, bottom))


def normalize_height(im: Image.Image, target_h: int = 400) -> Image.Image:
    w, h = im.size
    scale = target_h / h
    new_w = max(1, int(round(w * scale)))
    return im.resize((new_w, target_h), Image.Resampling.LANCZOS)


def process_character(sheet: Image.Image, spec: CharacterSpec) -> Image.Image:
    crop = sheet.crop(spec.crop)
    cutout = flood_remove_background(crop)
    cutout = fill_interior_holes(cutout)
    cutout = keep_character_blobs(cutout, spec.attach_radius)
    if spec.attach_radius:
        cutout = close_alpha_gaps(cutout, radius=4 if spec.slug == "bunny-cheer" else 2)
    cutout = peel_fringe_halo(cutout, passes=spec.defringe_passes)
    cutout = fill_interior_holes(cutout)
    if spec.slug in {"dog-fire", "bear-hug"}:
        cutout = remove_corner_decorations(cutout, spec.slug)
        cutout = fill_interior_holes(cutout)
    cutout = trim_transparent(cutout, pad=6)
    return normalize_height(cutout, 400)


def main() -> None:
    if not SRC.exists():
        raise FileNotFoundError(f"시트 없음: {SRC}")

    sheet = Image.open(SRC).convert("RGB")
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for spec in CHARACTERS:
        cutout = process_character(sheet, spec)
        out = OUT_DIR / f"{spec.slug}.png"
        cutout.save(out, compress_level=9)
        print(f"{out.name} ({spec.label}) {cutout.size}")

    print("done")


if __name__ == "__main__":
    main()
