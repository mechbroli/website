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
  if (!file?.type.startsWith("image/")) throw new Error("Choose an image from your device.");
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 128, 128);
    const photo = canvas.toDataURL("image/jpeg", .7);
    if (!photo.startsWith("data:image/jpeg;base64,") || photo.length > 24000) throw new Error();
    return photo;
  } catch {
    throw new Error("That photo couldn’t be opened. Try a JPG, PNG or WebP image.");
  } finally {
    bitmap?.close();
  }
}
