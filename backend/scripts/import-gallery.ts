// Loads the 15 photos the Gallery showed before it became editable into one published album,
// so the Gallery looks the same on day one. Photos are shrunk as the portal does for uploads.
// Run once: npm run gallery:import  (does nothing if the album already exists)
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import sharp from "sharp";
import { connectDatabase } from "../src/config/db.js";
import { GalleryAlbum, GalleryPhoto } from "../src/modules/gallery/gallery.model.js";

const ALBUM_TITLE = "Life at Petal Girls Senior School";
const IMAGES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../frontend/src/assets/images");

// File name and caption, in the order the old Gallery showed them.
const photos: [string, string][] = [
  ["agri_1.jpg", "Students taking part in agriculture"],
  ["cheers_1.jpg", "Students celebrating together"],
  ["lab_10.jpg", "Students learning in the science laboratory"],
  ["class_10.jpg", "Students learning in a classroom"],
  ["agri_10.jpg", "School agriculture activity"],
  ["cheers_2.jpg", "Petal Girls Senior School community celebration"],
  ["cheers_3.jpg", "Students sharing a joyful moment"],
  ["class_11.jpg", "A classroom at Petal Girls Senior School"],
  ["class_8.jpg", "Students working in class"],
  ["community_1.jpg", "Petal Girls Senior School community gathering"],
  ["community_2.jpg", "School community activity"],
  ["community_3.jpg", "Students and community members together"],
  ["community_4.jpg", "Petal Girls Senior School community event"],
  ["class_6.jpg", "Learning at Petal Girls Senior School"],
  ["cake_logo.jpg", "Petal Girls Senior School celebration cake"],
];

// Same sizes as the portal's upload (frontend/src/portal/site/galleryOptions.ts).
const PHOTO_WIDTH = 1600;
const THUMB_WIDTH = 600;

await connectDatabase();

if (await GalleryAlbum.exists({ title: ALBUM_TITLE })) {
  console.log(`The album "${ALBUM_TITLE}" already exists. Nothing changed.`);
} else {
  const album = await GalleryAlbum.create({
    title: ALBUM_TITLE,
    description: "Moments from learning, school activities and our community.",
    date: new Date().toISOString().slice(0, 10),
  });

  for (const [index, [file, caption]] of photos.entries()) {
    // .rotate() turns phone photos the right way up (from their EXIF orientation).
    const image = sharp(path.join(IMAGES, file)).rotate();
    const { data, info } = await image
      .clone()
      .resize({ width: PHOTO_WIDTH, withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    const thumb = await image.clone().resize({ width: THUMB_WIDTH, withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();

    await GalleryPhoto.create({
      album: album._id,
      caption,
      order: index + 1,
      width: info.width,
      height: info.height,
      mimeType: "image/jpeg",
      size: data.length,
      data,
      thumb,
    });
    console.log(`${index + 1}/${photos.length} ${file}: ${Math.round(data.length / 1024)} KB, thumbnail ${Math.round(thumb.length / 1024)} KB`);
  }

  album.published = true;
  await album.save();
  console.log(`Album "${ALBUM_TITLE}" created and published with ${photos.length} photos.`);
}

await mongoose.disconnect();
