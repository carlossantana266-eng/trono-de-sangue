#!/usr/bin/env python3
"""Prepara os arquivos em resources/ exigidos pelo @capacitor/assets para o APK Android."""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "resources"
BG_HEX = "#0d111c"
BG_RGB = (13, 17, 28)
GOLD_RGB = (217, 178, 74)
CRIMSON_RGB = (153, 27, 27)

# Prioriza ícone oficial se existir no repo; senão usa o castelo de obsidiana real de assets/
CANDIDATES = [
    ROOT / "resources" / "icon-source.png",
    ROOT / "assets" / "icon-512.png",
    ROOT / "assets" / "icon-192.png",
    ROOT / "assets" / "castle-obsidian.png",
    ROOT / "assets" / "castle-classic.png",
]


def find_source() -> Path:
    for path in CANDIDATES:
        if path.is_file():
            return path
    raise FileNotFoundError(
        "Nenhuma imagem encontrada para o ícone. Adicione assets/icon-512.png ou mantenha assets/castle-obsidian.png."
    )


def make_emblem(src: Image.Image, box_size: int, is_full_icon: bool) -> Image.Image:
    """Enquadra o brasão/castelo em quadrado com borda radial suave no fundo #0d111c."""
    src_rgba = src.convert("RGBA")
    w, h = src_rgba.size

    # Se a imagem já for quadrada (ex: icon-512.png), redimensiona mantendo proporção
    if abs(w - h) <= 4:
        fitted = src_rgba.resize((box_size, box_size), Image.Resampling.LANCZOS)
        return fitted

    # Para imagem retangular (ex: castle-obsidian.png 356x232), centraliza com crop leve e fade nas bordas
    target_ratio = 1.0
    if w / h > target_ratio:
        crop_w = int(h * 1.18)
        crop_w = min(w, crop_w)
        left = (w - crop_w) // 2
        src_rgba = src_rgba.crop((left, 0, left + crop_w, h))
        w, h = src_rgba.size

    scale = (box_size * 1.06) / min(w, h)
    nw, nh = max(1, int(w * scale)), max(1, int(h * scale))
    art = src_rgba.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (box_size, box_size), (*BG_RGB, 255))
    ox = (box_size - nw) // 2
    oy = (box_size - nh) // 2

    # Recorta a arte dentro do círculo interno do brasão para evitar pontas fora da moldura
    r_pad = max(6, box_size // 22)
    outer_w = max(4, box_size // 48)
    inner_w = max(2, box_size // 90)
    r_pad2 = r_pad + outer_w + max(2, box_size // 96)
    inner_box = (r_pad2 + inner_w // 2, r_pad2 + inner_w // 2, box_size - r_pad2 - inner_w // 2, box_size - r_pad2 - inner_w // 2)

    layer = Image.new("RGBA", (box_size, box_size), (0, 0, 0, 0))
    layer.paste(art, (ox, oy))
    clip_mask = Image.new("L", (box_size, box_size), 0)
    ImageDraw.Draw(clip_mask).ellipse(inner_box, fill=255)
    canvas.paste(layer, (0, 0), clip_mask)

    # Moldura medieval sutil (carmesim + dourado) para destacar no launcher Android
    ring = Image.new("RGBA", (box_size, box_size), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rd.ellipse((r_pad, r_pad, box_size - r_pad, box_size - r_pad), outline=(*CRIMSON_RGB, 225), width=outer_w)
    rd.ellipse((r_pad2, r_pad2, box_size - r_pad2, box_size - r_pad2), outline=(*GOLD_RGB, 240), width=inner_w)

    return Image.alpha_composite(canvas, ring)


def build_circular_badge(emblem: Image.Image, canvas_size: int, diameter: int) -> Image.Image:
    """Recorta o emblema em círculo centralizado sobre fundo transparente (foreground adaptativo)."""
    resized = emblem.resize((diameter, diameter), Image.Resampling.LANCZOS).convert("RGBA")
    mask = Image.new("L", (diameter, diameter), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, diameter - 1, diameter - 1), fill=255)

    out = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    pos = (canvas_size - diameter) // 2
    out.paste(resized, (pos, pos), mask)
    return out


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    src_path = find_source()
    print(f"Usando imagem base: {src_path.relative_to(ROOT)}")

    src = Image.open(src_path)
    is_square = abs(src.size[0] - src.size[1]) <= 4

    # 1. Ícone legado opaco 1024x1024 (RGB sem canal alpha)
    icon_only = make_emblem(src, 1024, is_full_icon=True).convert("RGB")
    icon_only.save(OUT_DIR / "icon.png", format="PNG", optimize=True)
    icon_only.save(OUT_DIR / "icon-only.png", format="PNG", optimize=True)

    # 2. Camada background adaptativa 1024x1024 sólida (#0d111c)
    bg = Image.new("RGB", (1024, 1024), BG_RGB)
    bg.save(OUT_DIR / "icon-background.png", format="PNG", optimize=True)

    # 3. Camada foreground adaptativa 1024x1024 (RGBA dentro da safe-zone central do Android)
    if is_square:
        fg = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
        scaled = icon_only.convert("RGBA").resize((760, 760), Image.Resampling.LANCZOS)
        fg.paste(scaled, ((1024 - 760) // 2, (1024 - 760) // 2), scaled)
    else:
        fg = build_circular_badge(icon_only, 1024, 820)
    fg.save(OUT_DIR / "icon-foreground.png", format="PNG", optimize=True)

    # 4. Splash screens 2732x2732 (modo claro e escuro no fundo #0d111c)
    splash = Image.new("RGB", (2732, 2732), BG_RGB)
    splash_badge = build_circular_badge(icon_only, 720, 700)
    pos = (2732 - 720) // 2
    splash.paste(splash_badge, (pos, pos), splash_badge)
    splash.save(OUT_DIR / "splash.png", format="PNG", optimize=True)
    splash.save(OUT_DIR / "splash-dark.png", format="PNG", optimize=True)

    print(f"Recursos gerados em {OUT_DIR.relative_to(ROOT)}/ com fundo {BG_HEX}.")


if __name__ == "__main__":
    main()
