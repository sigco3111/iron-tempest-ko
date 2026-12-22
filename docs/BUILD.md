# Build / 构建

Use Node.js 22+ and npm in the project root. For the mobile build, add `cwebp` (WebP tools) and FFmpeg with `libmp3lame` to your PATH. The initial install needs access to npm or a populated local cache.

在项目根目录使用 Node.js 22 或以上版本及 npm。手机版还需在 PATH 中提供 WebP 工具 `cwebp` 和带 `libmp3lame` 的 FFmpeg。首次安装需要 npm 网络访问或完整的本地缓存。

```sh
npm ci
npm test
npm run build
npm run build:mobile
```

Each build writes a standalone HTML file at the project root. The mobile build fails at 10,000,000 bytes or more. Encoder versions may affect size and checksums. The reference build used Node.js 26.8.1, npm 11.19.0, cwebp 1.6.0 and FFmpeg 8.1.

桌面版输出 `钢铁雷雨.html`，手机版输出 `钢铁雷雨-手机版.html`。两份文件均可独立运行。手机版达到 10,000,000 字节时构建会失败。编码器版本可能影响文件大小和校验值。参考构建使用 Node.js 26.8.1、npm 11.19.0、cwebp 1.6.0 和 FFmpeg 8.1。

## Optional checks / 可选检查

The campaign simulation uses Node.js. Browser and sound checks use installed Google Chrome. The mobile check starts a temporary loopback server. For WebKit, install the matching Playwright browser and pass `--webkit` to the mobile check.

战役模拟使用 Node.js。浏览器和声学检查需要已安装的 Google Chrome。手机检查会临时启动本机回环服务。可选的 WebKit 检查需要先安装对应版本的 Playwright 浏览器。

```sh
node tests/campaign.mjs
node tests/browser.mjs
node tests/acoustics.mjs
node tools/mobile-check.mjs
npx playwright-core install webkit
node tools/mobile-check.mjs --webkit
```

Temporary files use the system temp directory. The audio notes in `sound.md` describe the original recordings. Use `IRON_ACOUSTICS_DIR` to choose an output folder for `node tests/acoustics.mjs --wav`.

临时文件放在系统临时目录。原录音说明见 `sound.md`。可用环境变量 `IRON_ACOUSTICS_DIR` 指定 `node tests/acoustics.mjs --wav` 的输出目录。
