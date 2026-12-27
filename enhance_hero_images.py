
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
from pathlib import Path

source = Path("public/hero-slides")
output = Path("public/hero-slides-enhanced")
output.mkdir(parents=True, exist_ok=True)

files = sorted(
    source.glob("*"),
    key=lambda p: (
        0 if p.name == "00-stadium-current.jpg"
        else int(p.stem) if p.stem.isdigit()
        else 999
    )
)

for path in files:
    if path.suffix.lower() not in [".jpg", ".jpeg", ".png", ".webp"]:
        continue

    try:
        image = Image.open(path)
        image = ImageOps.exif_transpose(image).convert("RGB")

        # Upscale to at least 1920px wide, preserving aspect ratio.
        if image.width < 1920:
            new_height = round(image.height * 1920 / image.width)
            image = image.resize(
                (1920, new_height),
                Image.Resampling.LANCZOS
            )

        # Improve clarity and detail gently.
        image = ImageEnhance.Contrast(image).enhance(1.04)
        image = ImageEnhance.Color(image).enhance(1.05)
        image = image.filter(
            ImageFilter.UnsharpMask(
                radius=1.5,
                percent=125,
                threshold=3
            )
        )

        destination = output / f"{path.stem}.jpg"
        image.save(
            destination,
            "JPEG",
            quality=92,
            optimize=True,
            progressive=True
        )

        print(f"Enhanced: {path.name} -> {destination}")

    except Exception as error:
        print(f"Failed: {path.name}: {error}")

print("\nImage enhancement complete.")
