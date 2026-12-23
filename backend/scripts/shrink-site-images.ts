// Makes website-sized copies of the photos the public pages use, in
// frontend/src/assets/images/site/:
//   <name>.jpg        at most 1600 px wide, for computers
//   <name>-phone.jpg  960 px wide, which phones download instead (only for wider photos)
//   favicon.png, apple-touch-icon.png  the logo as square icons for the browser tab and phones
// and in frontend/public/ (served as they are, at fixed addresses; see src/siteContent/seo.ts):
//   og-image.jpg  1200 × 630, the picture in link previews (WhatsApp, Facebook, etc.)
//   logo.png      512 × 512, the logo in Google's school details
// and backend/assets/email-logo.png (128 × 128, the crest inside every email).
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
const PUBLIC = path.resolve(FRONTEND, "../public");
const SHARE_PHOTO = "girls1.jpg"; // students in front of the school, with its name on the wall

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
  const logo = await sharp(fs.readFileSync(logoOriginal))
    .resize({ width: 512, height: 512, fit: "contain", background: "#ffffff" })
    .flatten({ background: "#ffffff" })
    .png({ palette: true }) // fewer colours: a quarter of the size, looks the same
    .toBuffer();
  fs.writeFileSync(path.join(PUBLIC, "logo.png"), logo);
  console.log(`public/logo.png: 512 x 512, ${kb(logo.length)}`);
  // The crest travels inside every email (shown 64 px, 128 px for sharp phone screens), so keep it small.
  const emailLogo = await sharp(fs.readFileSync(logoOriginal))
    .resize({ width: 128, height: 128, fit: "contain", background: "#ffffff" })
    .flatten({ background: "#ffffff" })
    .png({ palette: true })
    .toBuffer();
  const emailLogoFile = path.resolve(FRONTEND, "../../backend/assets/email-logo.png");
  fs.writeFileSync(emailLogoFile, emailLogo);
  console.log(`backend/assets/email-logo.png: 128 x 128, ${kb(emailLogo.length)}`);
}

// The link-preview picture: the share photo cropped to 1200 × 630.
const shareOriginal = path.join(ORIGINALS, SHARE_PHOTO);
if (fs.existsSync(shareOriginal)) {
  const share = await sharp(fs.readFileSync(shareOriginal))
    .rotate()
    .resize({ width: 1200, height: 630, fit: "cover" })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
  fs.writeFileSync(path.join(PUBLIC, "og-image.jpg"), share);
  console.log(`public/og-image.jpg: 1200 x 630, ${kb(share.length)}`);
}
