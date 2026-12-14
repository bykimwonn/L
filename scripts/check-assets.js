const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const webApp = fs.readFileSync(path.join(root, 'web/app.js'), 'utf8');
const native = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/bt/home/MainActivity.java'), 'utf8');
const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

const wallpapers = [
  { id: 'classic', file: 'graphite.jpg' },
  { id: 'chessboard', file: 'chessboard.jpg' },
  { id: 'metallurgy', file: 'metallurgy.jpg' },
];

assert.ok(
  gradle.includes('assets.srcDirs += file("${rootProject.projectDir}/../web")'),
  'Android must package the shared web directory as assets',
);
assert.ok(server.includes("'.jpg': 'image/jpeg'"), 'The preview server must serve JPEG wallpapers with an image MIME type');
assert.ok(server.includes("'.jpeg': 'image/jpeg'"), 'The preview server must serve .jpeg wallpapers with an image MIME type');

for (const wallpaper of wallpapers) {
  const androidAsset = `wallpapers/${wallpaper.file}`;
  const sourceFile = path.join(root, 'web', androidAsset);
  assert.match(
    webApp,
    new RegExp(`id: '${wallpaper.id}',[^\\n]*file: '\\./wallpapers/${wallpaper.file.replace('.', '\\.')}'`),
    `Web wallpaper catalog must include ${wallpaper.id}`,
  );
  assert.ok(
    native.includes(`case "${wallpaper.id}": assetPath = "${androidAsset}";`),
    `Android wallpaper bridge must map ${wallpaper.id} to ${androidAsset}`,
  );
  assert.ok(fs.existsSync(sourceFile), `Missing wallpaper source ${sourceFile}`);
  const image = fs.readFileSync(sourceFile);
  assert.ok(image.length > 10_000, `Wallpaper source looks unexpectedly small: ${sourceFile}`);
  assert.equal(image.readUInt16BE(0), 0xffd8, `Wallpaper source is not a JPEG: ${sourceFile}`);
  console.log(`Wallpaper asset OK: ${androidAsset} (${image.length.toLocaleString()} bytes)`);
}
