export const photoLimit = 24;

export interface Photo {
  id: string;
  name: string;
  image: Blob;
  thumb: Blob;
  accent: string;
}

export interface DisplayPhoto extends Photo {
  url: string;
  thumbUrl: string;
}

function openAlbum(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("folded-christmas-album", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("albums");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadAlbum(): Promise<Photo[]> {
  const db = await openAlbum();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("albums").objectStore("albums").get("personal");
      request.onsuccess = () => resolve(request.result ?? []);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveAlbum(photos: Photo[]): Promise<void> {
  const db = await openAlbum();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("albums", "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore("albums").put(photos, "personal");
    });
  } finally {
    db.close();
  }
}

function resize(source: CanvasImageSource, width: number, height: number, limit: number) {
  const scale = Math.min(1, limit / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function imageBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("无法生成图片")), "image/webp", .88);
  });
}

function accentFor(canvas: HTMLCanvasElement) {
  const sample = resize(canvas, canvas.width, canvas.height, 12);
  const pixels = sample.getContext("2d")!.getImageData(0, 0, sample.width, sample.height).data;
  const totals = [0, 0, 0];
  let weight = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const channels = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const saturation = Math.max(...channels) - Math.min(...channels);
    const emphasis = saturation * pixels[i + 3] / 255;
    totals.forEach((value, channel) => { totals[channel] = value + channels[channel] * emphasis; });
    weight += emphasis;
  }
  if (weight === 0) return "#c4dcef";
  const max = Math.max(...totals);
  const rgb = totals.map((value) => Math.round(50 + 205 * value / max));
  return `rgb(${rgb.join(",")})`;
}

async function makePhoto(source: CanvasImageSource, width: number, height: number, name: string, id: string): Promise<Photo> {
  const full = resize(source, width, height, 2048);
  const thumb = resize(full, full.width, full.height, 576);
  const [image, thumbnail] = await Promise.all([imageBlob(full), imageBlob(thumb)]);
  return { id, name, image, thumb: thumbnail, accent: accentFor(thumb) };
}

export async function importPhoto(file: File): Promise<Photo> {
  if (file.size > 30 * 1024 * 1024) throw new Error("图片超过 30 MB");
  if (file.type && !file.type.startsWith("image/")) throw new Error("请选择图片");
  const bitmap = await createImageBitmap(file);
  try {
    const id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
    return await makePhoto(bitmap, bitmap.width, bitmap.height, file.name, id);
  } finally {
    bitmap.close();
  }
}

export async function loadDemos(): Promise<Photo[]> {
  const sheet = new Image();
  sheet.src = `${import.meta.env.BASE_URL}media/winter-photos.png`;
  await sheet.decode();
  const width = Math.floor(sheet.naturalWidth / 2);
  const height = Math.floor(sheet.naturalHeight / 2);
  return Promise.all(["雪夜木屋", "极光落在湖面", "驶过雪林的列车", "冬夜灯串"].map(async (name, index) => {
    const tile = document.createElement("canvas");
    tile.width = width;
    tile.height = height;
    tile.getContext("2d")!.drawImage(sheet, index % 2 * width, Math.floor(index / 2) * height, width, height, 0, 0, width, height);
    return makePhoto(tile, width, height, name, `demo-${index}`);
  }));
}

export function displayPhoto(photo: Photo): DisplayPhoto {
  return { ...photo, url: URL.createObjectURL(photo.image), thumbUrl: URL.createObjectURL(photo.thumb) };
}
