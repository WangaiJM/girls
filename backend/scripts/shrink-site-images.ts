// Shrinks the big photos the public pages use (frontend/src/assets/images) to a size that
// suits a website. The full-size photo is first copied to assets/images/originals, and the
// small one is always made from that copy, so running this again never loses quality.
// Run after adding a new photo to a page's defaults: npm run images:shrink
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../frontend/src");
const IMAGES = path.join(FRONTEND, "assets/images");
const ORIGINALS = path.join(IMAGES, "originals");
const PAGES = path.join(FRONTEND, "siteContent/pages");

const MAX_WIDTH = 1920;
const QUALITY = 75;

// The photos the pages import, e.g. "agri_3.jpg".
const names = new Set<string>();
for (const page of fs.readdirSync(PAGES)) {
  const code = fs.readFileSync(path.join(PAGES, page), "utf8");
  for (const match of code.matchAll(/assets\/images\/([\w-]+\.jpe?g)"/g)) names.add(match[1]);
}

fs.mkdirSync(ORIGINALS, { recursive: true });
const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;

for (const name of [...names].sort()) {
  const file = path.join(IMAGES, name);
  const original = path.join(ORIGINALS, name);

  const { width } = await sharp(fs.readFileSync(file)).metadata();
  if (width > MAX_WIDTH) {
    // A full-size photo here is new (or was replaced), so it becomes the original.
    fs.copyFileSync(file, original);
  } else if (!fs.existsSync(original)) {
    console.log(`${name}: already small (${width} px), left alone`);
    continue;
  }

  // .rotate() turns phone photos the right way up. Saving also drops the camera details,
  // which can include where the photo was taken.
  const small = await sharp(fs.readFileSync(original))
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: QUALITY, mozjpeg: true })
    .toBuffer();
  fs.writeFileSync(file, small);
  console.log(`${name}: ${kb(fs.statSync(original).size)} -> ${kb(small.length)}`);
}
