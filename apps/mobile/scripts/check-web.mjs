import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const read = (path) => readFileSync(join(dist, path));
const html = read("index.html").toString();
const manifest = JSON.parse(read("manifest.webmanifest"));
assert.equal(manifest.display, "standalone");
assert.equal(manifest.start_url, "/");
assert.equal(manifest.name, "OutRN");
assert.match(html, /rel="manifest" href="\/manifest.webmanifest"/);
assert.match(html, /rel="apple-touch-icon"[^>]+href="\/apple-touch-icon.png"/);
assert.match(html, /viewport-fit=cover/);

for (const size of [180, 192, 512]) {
  const src = size === 180 ? "/apple-touch-icon.png" :
    manifest.icons.find((icon) => icon.sizes === size + "x" + size)?.src;
  assert.ok(src, "Missing " + size + "px icon");
  const bytes = read(src);
  assert.equal(bytes.readUInt32BE(0), 0x89504e47);
  assert.equal(bytes.readUInt32BE(16), size);
  assert.equal(bytes.readUInt32BE(20), size);
}

const scripts = Array.from(html.matchAll(/<script[^>]+src="([^"]+)"/g), (match) => match[1]);
assert.ok(scripts.length, "Missing Expo entry point");
for (const src of scripts) assert.ok(read(src).length);
const api = process.env.EXPO_PUBLIC_API_URL;
if (api) {
  const folder = "_expo/static/js/web";
  assert.ok(readdirSync(join(dist, folder)).some((file) =>
    file.endsWith(".js") && read(join(folder, file)).includes(api)),
  "Export does not point to the configured API");
}
console.log("Verified Home Screen manifest, icons, Expo scripts and web configuration.");
