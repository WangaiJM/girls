// Makes website-sized copies of the photos the public pages use, in
// frontend/src/assets/images/site/:
//   <name>.jpg        at most 1600 px wide, for computers
//   <name>-phone.jpg  960 px wide, which phones download instead (only for wider photos)
//   favicon.png, apple-touch-icon.png  the logo as square icons for the browser tab and phones
// The pages import the copies from site/. Each copy is made from the full-size photo in
// assets/images/originals (the photo in assets/images is copied there first if it isn't yet),
// so running this again never loses quality.
// Run after adding or replacing a photo on a page: npm run images:shrink
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../frontend/src");
const IMAGES = path.join(FRONTEND, "assets/images");
const ORIGINALS = path.join(IMAGES, "originals");
const SITE = path.join(IMAGES, "site");

const MAX_WIDTH = 1600;
const PHONE_WIDTH = 960; // sharp enough for a phone screen with 2–3× pixels
const QUALITY = 72;
// The logo shows about 48 px tall, so a small copy is plenty.
const WIDTH_FOR: Record<string, number> = { "logo.jpg": 240 };

// The photos the website code imports, e.g. "agri_3.jpg" from "assets/images/site/agri_3.jpg".
// The letterhead is left alone: printouts need it sharp, and it is small already.
const names = new Set<string>();
function findImports(dir: string) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) findImports(file);
    else if (/\.(ts|tsx)$/.test(entry.name)) {
      const code = fs.readFileSync(file, "utf8");
      for (const match of code.matchAll(/assets\/images\/(?:site\/)?([\w-]+\.jpe?g)"/g)) names.add(match[1]);
    }
  }
}
findImports(FRONTEND);
names.delete("letterhead.jpg");

fs.mkdirSync(ORIGINALS, { recursive: true });
fs.mkdirSync(SITE, { recursive: true });
const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;

// .rotate() turns phone photos the right way up. Saving also drops the camera details,
// which can include where the photo was taken.
const shrink = (input: Buffer, width: number) =>
  sharp(input).rotate().resize({ width, withoutEnlargement: true }).jpeg({ quality: QUALITY, mozjpeg: true, progressive: true }).toBuffer();

for (const name of [...names].sort()) {
  const original = path.join(ORIGINALS, name);
  if (!fs.existsSync(original)) {
    const file = path.join(IMAGES, name);
    if (!fs.existsSync(file)) {
      console.log(`${name}: not found in assets/images or originals, skipped`);
      continue;
    }
    fs.copyFileSync(file, original);
  }

  const input = fs.readFileSync(original);
  const { width = 0 } = await sharp(input).metadata();
  const base = name.replace(/\.jpe?g$/, "");

  const full = await shrink(input, WIDTH_FOR[name] ?? MAX_WIDTH);
  fs.writeFileSync(path.join(SITE, `${base}.jpg`), full);
  let line = `${name}: ${kb(input.length)} -> ${kb(full.length)}`;

  const phoneFile = path.join(SITE, `${base}-phone.jpg`);
  if (!WIDTH_FOR[name] && width > PHONE_WIDTH) {
    const phone = await shrink(input, PHONE_WIDTH);
    fs.writeFileSync(phoneFile, phone);
    line += `, phone ${kb(phone.length)}`;
  } else {
    fs.rmSync(phoneFile, { force: true }); // a photo replaced by a small one has no phone copy
  }
  console.log(line);
}

// The browser tab icon and the phone home-screen icon: the logo centred on a white square.
const logoOriginal = path.join(ORIGINALS, "logo.jpg");
if (fs.existsSync(logoOriginal)) {
  for (const [file, size] of [["favicon.png", 64], ["apple-touch-icon.png", 180]] as const) {
    const icon = await sharp(fs.readFileSync(logoOriginal))
      .resize({ width: size, height: size, fit: "contain", background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
    fs.writeFileSync(path.join(SITE, file), icon);
    console.log(`${file}: ${size} x ${size}, ${kb(icon.length)}`);
  }
}
