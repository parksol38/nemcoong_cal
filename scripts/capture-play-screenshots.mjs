import fs from "fs";
import path from "path";
import puppeteer from "puppeteer-core";
import sharp from "sharp";

const URL = "https://shift-calendar-three.vercel.app/";
const CHROME =
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = path.resolve("public/store");
fs.mkdirSync(OUT, { recursive: true });

const PHONE = { width: 1080, height: 1920 };

async function waitText(page, text, timeout = 25000) {
  await page.waitForFunction(
    (t) => document.body?.innerText?.includes(t),
    { timeout },
    text,
  );
}

async function clickText(page, text) {
  await page.evaluate((t) => {
    const nodes = [...document.querySelectorAll("button, p, span, div")];
    const el = nodes.find((n) => n.textContent?.trim() === t);
    if (!el) throw new Error("텍스트를 찾지 못함: " + t);
    el.closest("button")?.click() || el.click();
  }, text);
}

async function savePhone(page, name) {
  const raw = await page.screenshot({ type: "png" });
  const dest = path.join(OUT, name);
  await sharp(raw)
    .resize(PHONE.width, PHONE.height, { fit: "cover", position: "top" })
    .png({ compressionLevel: 9 })
    .toFile(dest);
  const meta = await sharp(dest).metadata();
  console.log(name, meta.width, meta.height, fs.statSync(dest).size);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--hide-scrollbars", "--window-size=1080,1920"],
  defaultViewport: PHONE,
});

try {
  const page = await browser.newPage();
  await page.setViewport({ ...PHONE, deviceScaleFactor: 1 });
  await page.goto(URL, { waitUntil: "networkidle2", timeout: 60000 });
  await waitText(page, "새 근무표 만들기");
  await new Promise((r) => setTimeout(r, 600));

  await savePhone(page, "play-phone-1-onboarding-police.png");

  await clickText(page, "소방");
  await new Promise((r) => setTimeout(r, 400));
  await savePhone(page, "play-phone-2-onboarding-fire.png");

  await clickText(page, "새 근무표 만들기");
  await waitText(page, "교대 유형");
  await new Promise((r) => setTimeout(r, 400));
  await savePhone(page, "play-phone-3-create.png");
} finally {
  await browser.close();
}
