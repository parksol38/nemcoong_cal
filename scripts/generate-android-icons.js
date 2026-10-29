/**
 * 오늘도 출동 아이콘·스플래시를 고해상도로 다시 만듭니다.
 * 실행: node scripts/generate-android-icons.js
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "public", "images", "app-icon.png");
const RES = path.join(ROOT, "android", "app", "src", "main", "res");
const ICONS = path.join(ROOT, "public", "icons");
const STORE = path.join(ROOT, "public", "store");

const MASTER = 1024;
const SPLASH_BG = { r: 242, g: 242, b: 247, alpha: 1 };
const ICON_BLUE = { r: 13, g: 60, b: 140, alpha: 1 };

const FOREGROUND_SIZES = {
  "mipmap-mdpi": 108,
  "mipmap-hdpi": 162,
  "mipmap-xhdpi": 216,
  "mipmap-xxhdpi": 324,
  "mipmap-xxxhdpi": 432,
};

const LAUNCHER_SIZES = {
  "mipmap-mdpi": 48,
  "mipmap-hdpi": 72,
  "mipmap-xhdpi": 96,
  "mipmap-xxhdpi": 144,
  "mipmap-xxxhdpi": 192,
};

const SPLASH_SIZES = {
  drawable: [480, 320],
  "drawable-port-mdpi": [320, 480],
  "drawable-port-hdpi": [480, 800],
  "drawable-port-xhdpi": [720, 1280],
  "drawable-port-xxhdpi": [960, 1600],
  "drawable-port-xxxhdpi": [1280, 1920],
  "drawable-land-mdpi": [480, 320],
  "drawable-land-hdpi": [800, 480],
  "drawable-land-xhdpi": [1280, 720],
  "drawable-land-xxhdpi": [1600, 960],
  "drawable-land-xxxhdpi": [1920, 1280],
};

/** 검정 여백을 투명으로 바꾸고, 아이콘만 남깁니다 */
async function punchBlackAndCrop(srcPath) {
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let minX = info.width;
  let minY = info.height;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 4;
      const lum = data[i] + data[i + 1] + data[i + 2];
      if (lum < 28) {
        data[i + 3] = 0;
      } else {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  const pad = 8;
  const left = Math.max(0, minX - pad);
  const top = Math.max(0, minY - pad);
  const width = Math.min(info.width - left, maxX - minX + 1 + pad * 2);
  const height = Math.min(info.height - top, maxY - minY + 1 + pad * 2);

  return sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .extract({ left, top, width, height })
    .png()
    .toBuffer();
}

async function toSquarePng(inputBuf, size, background) {
  const meta = await sharp(inputBuf).metadata();
  const w = meta.width || size;
  const h = meta.height || size;
  const side = Math.max(w, h);
  return sharp(inputBuf)
    .extend({
      top: Math.floor((side - h) / 2),
      bottom: Math.ceil((side - h) / 2),
      left: Math.floor((side - w) / 2),
      right: Math.ceil((side - w) / 2),
      background,
    })
    .resize(size, size, { kernel: "lanczos3" })
    .png({ compressionLevel: 6, adaptiveFiltering: true })
    .toBuffer();
}

async function flattenOn(srcBuf, size, background) {
  const squared = await sharp(srcBuf)
    .resize(size, size, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: "lanczos3",
    })
    .png()
    .toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background },
  })
    .composite([{ input: squared, gravity: "centre" }])
    .png()
    .toBuffer();
}

async function writeSplash(iconBuf, width, height, outPath) {
  const iconSize = Math.round(Math.min(width, height) * 0.42);
  const icon = await sharp(iconBuf)
    .resize(iconSize, iconSize, { fit: "contain", kernel: "lanczos3" })
    .png()
    .toBuffer();
  await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: SPLASH_BG,
    },
  })
    .composite([{ input: icon, gravity: "centre" }])
    .png()
    .toFile(outPath);
}

function hexOf(color) {
  const h = (n) => n.toString(16).padStart(2, "0");
  return `#${h(color.r)}${h(color.g)}${h(color.b)}`.toUpperCase();
}

async function main() {
  if (!fs.existsSync(SRC)) {
    throw new Error(`소스 아이콘 없음: ${SRC}`);
  }

  const cropped = await punchBlackAndCrop(SRC);
  const webIcon = await sharp(cropped)
    .resize(MASTER, MASTER, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: "lanczos3",
    })
    .png({ compressionLevel: 6, adaptiveFiltering: true })
    .toBuffer();
  const webOut = path.join(ROOT, "public", "images", "app-icon-hd.png");
  fs.writeFileSync(webOut, webIcon);
  console.log("wrote public/images/app-icon-hd.png", MASTER);

  const launcherIcon = await flattenOn(cropped, MASTER, ICON_BLUE);
  const bgXml = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${hexOf(ICON_BLUE)}</color>\n</resources>\n`;
  fs.writeFileSync(path.join(RES, "values", "ic_launcher_background.xml"), bgXml);

  for (const [folder, size] of Object.entries(FOREGROUND_SIZES)) {
    const dir = path.join(RES, folder);
    fs.mkdirSync(dir, { recursive: true });
    await sharp(launcherIcon)
      .resize(size, size, { fit: "cover", kernel: "lanczos3" })
      .png()
      .toFile(path.join(dir, "ic_launcher_foreground.png"));
    console.log("wrote", path.join(folder, "ic_launcher_foreground.png"));
  }

  for (const [folder, size] of Object.entries(LAUNCHER_SIZES)) {
    const dir = path.join(RES, folder);
    fs.mkdirSync(dir, { recursive: true });
    await sharp(launcherIcon)
      .resize(size, size, { fit: "cover", kernel: "lanczos3" })
      .png()
      .toFile(path.join(dir, "ic_launcher.png"));
    await sharp(launcherIcon)
      .resize(size, size, { fit: "cover", kernel: "lanczos3" })
      .png()
      .toFile(path.join(dir, "ic_launcher_round.png"));
    console.log("wrote", path.join(folder, "ic_launcher.png"));
  }

  fs.mkdirSync(ICONS, { recursive: true });
  await sharp(launcherIcon).resize(512, 512).png().toFile(path.join(ICONS, "icon-512.png"));
  await sharp(launcherIcon).resize(192, 192).png().toFile(path.join(ICONS, "icon-192.png"));
  await sharp(launcherIcon).resize(180, 180).png().toFile(path.join(ICONS, "apple-touch-icon.png"));
  console.log("wrote public/icons/*");

  fs.mkdirSync(STORE, { recursive: true });
  await sharp(launcherIcon).resize(512, 512).png().toFile(path.join(STORE, "play-icon-512.png"));

  for (const [folder, [w, h]] of Object.entries(SPLASH_SIZES)) {
    const dir = path.join(RES, folder);
    fs.mkdirSync(dir, { recursive: true });
    await writeSplash(webIcon, w, h, path.join(dir, "splash.png"));
    console.log("wrote", path.join(folder, "splash.png"));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
