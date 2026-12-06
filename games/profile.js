export const emojis = ["🙂", "😎", "🐯", "🐼", "🦊", "🐸", "🐱", "🐶", "🦋", "🍓", "🌙", "⭐", "🏸", "🎨", "🎲", "👻"];

export function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

export function playerBubble(name, profile = {}) {
  const bubble = node("span", undefined, "player-bubble");
  if (/^#[0-9a-f]{6}$/i.test(profile.colour ?? "")) {
    bubble.style.setProperty("--bubble-colour", profile.colour);
  }
  const photo = profile.photo;
  if (photo?.startsWith("data:image/jpeg;base64,")) {
    const img = node("img");
    img.src = photo;
    img.alt = "";
    img.draggable = false;
    bubble.append(img);
  } else {
    const avatar = node("span", profile.emoji || "🙂", "avatar-emoji");
    avatar.setAttribute("aria-hidden", "true");
    bubble.append(avatar);
  }
  bubble.append(node("strong", name));
  return bubble;
}

export async function preparePhoto(file) {
  if (!file || (file.type && !file.type.startsWith("image/"))) throw new Error("Choose an image from your device.");
  let bitmap;
  let sourceUrl;
  try {
    if (typeof createImageBitmap === "function") {
      try { bitmap = await createImageBitmap(file); } catch { /* Let the browser’s image element try the format. */ }
    }
    if (!bitmap) {
      sourceUrl = URL.createObjectURL(file);
      bitmap = new Image();
      await new Promise((resolve, reject) => {
        bitmap.onload = resolve;
        bitmap.onerror = reject;
        bitmap.src = sourceUrl;
      });
    }
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 128, 128);
    for (const [dimension, quality] of [[128, .78], [128, .55], [112, .5], [96, .42], [64, .38]]) {
      if (dimension !== canvas.width) {
        canvas.width = canvas.height = dimension;
        canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, dimension, dimension);
      }
      const photo = canvas.toDataURL("image/jpeg", quality);
      if (photo.startsWith("data:image/jpeg;base64,") && photo.length <= 24000) return photo;
    }
    throw new Error();
  } catch {
    throw new Error("That photo couldn’t be opened. Try a JPG, PNG or WebP image.");
  } finally {
    bitmap?.close?.();
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  }
}
