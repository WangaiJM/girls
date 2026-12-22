// Passport photos: cropping and shrinking in the browser, and uploading.
import { API_BASE, ApiRequestError, uploadFile } from "../../api/client";
import type { User } from "../../auth/authContext";

export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";

// Passport shape (35 × 45 mm). Small enough to stay around 30–60 KB.
const PHOTO_WIDTH = 420;
const PHOTO_HEIGHT = 540;

// The address of a passport photo. The backend checks who may see it.
export function profilePhotoUrl(id: string) {
  return `${API_BASE}/profile/photos/${id}`;
}

// "Jane Wanjiru" → "JW", shown when there is no photo.
export function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Cuts the middle of the picture to passport shape (taking a little more from the bottom
// than the top, where a face usually is) and saves it as a small JPG.
// createImageBitmap turns phone photos the right way up.
export async function makePassportPhoto(file: File) {
  if (!PHOTO_TYPES.split(",").includes(file.type)) {
    throw new ApiRequestError(400, "Choose a JPG, PNG or WebP photo.");
  }
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new ApiRequestError(400, "This photo can't be opened.");
  });

  const target = PHOTO_WIDTH / PHOTO_HEIGHT;
  let cropWidth = bitmap.width;
  let cropHeight = bitmap.height;
  if (bitmap.width / bitmap.height > target) cropWidth = Math.round(bitmap.height * target);
  else cropHeight = Math.round(bitmap.width / target);
  const left = Math.round((bitmap.width - cropWidth) / 2);
  const top = Math.round((bitmap.height - cropHeight) * 0.35); // keep the head in the picture

  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_WIDTH;
  canvas.height = PHOTO_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't prepare photos for upload.");
  context.fillStyle = "#fff"; // see-through parts of a PNG become white
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, left, top, cropWidth, cropHeight, 0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("This browser can't prepare photos for upload.");
  return blob;
}

// My own photo. Returns my account with the new photo.
export async function uploadMyPhoto(file: File) {
  const data = await uploadFile<{ user: User }>("/profile/photo", await makePassportPhoto(file));
  return data.user;
}

// A student's photo (admins, her parents, herself). Returns the new photo's id.
export async function uploadStudentPhoto(studentId: string, file: File) {
  const data = await uploadFile<{ photo: string }>(`/profile/students/${studentId}/photo`, await makePassportPhoto(file));
  return data.photo;
}
