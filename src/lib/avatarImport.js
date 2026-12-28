// Some mobile browsers skip seeked when the requested frame is already current.
export async function waitForFrame(video, target = null, timeout = 20000) {
  const start = Date.now();
  while (true) {
    if (video.error) {
      const code = video.error.code;
      throw Error(
        code === 3 || code === 4
          ? "瀏覽器無法解碼影片，請改用照片或分身檔。"
          : "影片讀取失敗，請先將影片下載到「檔案」再選取。",
      );
    }
    if (
      video.readyState >= 2 &&
      !video.seeking &&
      video.videoWidth &&
      Number.isFinite(video.duration) &&
      (target === null || Math.abs(video.currentTime - target) < 0.05)
    )
      return;
    if (Date.now() - start >= timeout)
      throw Error(
        target === null
          ? "讀取第一個畫面逾時，請先將影片下載到「檔案」再選取。"
          : "影片跳轉逾時，請重新選取影片，或改用分身檔。",
      );
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
}

export async function readAvatar(file, progress) {
  try {
    if (file.size > 32 * 1024 * 1024) throw Error();
    const { format, frames } = JSON.parse(await file.text());
    if (
      format !== "wardrobe-360-v1" ||
      !Array.isArray(frames) ||
      frames.length !== 36
    )
      throw Error();
    const img = new Image();
    for (const [index, src] of frames.entries()) {
      if (
        typeof src !== "string" ||
        src.length > 2000000 ||
        !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(src)
      )
        throw Error();
      img.src = src;
      await img.decode();
      if (
        !img.naturalWidth ||
        !img.naturalHeight ||
        Math.max(img.naturalWidth, img.naturalHeight) > 1200
      )
        throw Error();
      progress(index + 1, frames.length);
    }
    return frames;
  } catch {
    throw Error("無法讀取分身檔，請選擇含 36 個視角的完整 JSON 檔。");
  }
}
