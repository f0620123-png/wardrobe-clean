// Sample the original ring, keeping all four cardinal views exact.
export function frameCounts(length) {
  return [4, 8, 12].filter((n) => n <= length);
}

export function viewAt(length, count, index) {
  return {
    source: Math.round((index * length) / count),
    angle: (index * 360) / count,
  };
}

export async function signature(images) {
  const hashes = [];
  for (const src of images) {
    const data = new TextEncoder().encode(src);
    const digest = await crypto.subtle.digest("SHA-256", data);
    hashes.push(Array.from(new Uint8Array(digest)).join("."));
  }
  return hashes.join("/");
}

export async function jpeg(src, size) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const ratio = Math.min(1, size / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * ratio));
  canvas.height = Math.max(1, Math.round(img.height * ratio));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}
