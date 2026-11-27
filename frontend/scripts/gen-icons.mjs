/**
 * Rasterises src/app/icon.svg (the Guardian KYA mark) into the other icon files Next.js serves:
 *   src/app/favicon.ico     16/32/48 px, PNG-in-ICO (for browsers and crawlers that only ask for /favicon.ico)
 *   src/app/apple-icon.png  180 px (iOS home screen)
 * The outputs are committed, so every build ships the logo without needing an image toolchain.
 * Run `npm run gen-icons` after changing icon.svg.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const appDir = fileURLToPath(new URL("../src/app/", import.meta.url));
const svg = readFileSync(appDir + "icon.svg");

const png = (size) => sharp(svg, { density: 72 * (size / 40) * 4 }).resize(size, size).png().toBuffer();

const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(png));

// ICONDIR (6 bytes) + one ICONDIRENTRY (16 bytes) per image, then the PNG payloads.
const header = Buffer.alloc(6 + 16 * images.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);
let offset = header.length;
images.forEach((img, i) => {
  const e = 6 + i * 16;
  header.writeUInt8(sizes[i] % 256, e);
  header.writeUInt8(sizes[i] % 256, e + 1);
  header.writeUInt8(0, e + 2);
  header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4);
  header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(img.length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += img.length;
});
writeFileSync(appDir + "favicon.ico", Buffer.concat([header, ...images]));

// Apple touch icons are shown without transparency, so flatten onto the ground colour.
const apple = await sharp(svg, { density: 72 * (180 / 40) * 2 })
  .resize(180, 180)
  .flatten({ background: "#0C100E" })
  .png()
  .toBuffer();
writeFileSync(appDir + "apple-icon.png", apple);

console.log(`icons: favicon.ico (${sizes.join("/")} px), apple-icon.png (180 px) from icon.svg`);
