// Makes the app icons in public/icons from logo.png (run: node scripts/make-icons.mjs)
import sharp from "sharp";

const LOGO = "logo.png";
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };

async function icon(size, file, logoScale = 1) {
  const inner = Math.round(size * logoScale);
  const logo = await sharp(LOGO).resize(inner, inner, { fit: "contain", background: WHITE }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: WHITE } })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toFile(`public/icons/${file}`);
  console.log(`wrote public/icons/${file}`);
}

await icon(192, "icon-192.png");
await icon(512, "icon-512.png");
await icon(512, "icon-maskable-512.png", 0.7);
await icon(180, "apple-touch-icon.png");
