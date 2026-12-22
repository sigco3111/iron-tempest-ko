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

## Mobile comparison / 手机版性能对照

[手机性能说明与局部测量 · Mobile performance and isolated measurements](mobile-performance.md)

```sh
node tests/mobile-perf.mjs
node tests/mobile-perf.mjs before.html after.html
node tests/mobile-perf.mjs --webkit before.html after.html
```

With no file argument the test uses the current mobile build. It runs each local file offline in a fresh browser at 390 × 844, DPR 3, balanced quality, level 1. It times the start click and three restarts through the first completed battle animation callback, excluding file transfer. Each phase samples 48 callbacks, first stationary, then firing at the first tank, then turning right. Compare the same browser and device under similar load. Frame intervals include display scheduling. Callback time includes instrumentation, and WebGL `bufferSubData` counts only submitted updates. None of these measures GPU execution time directly.

省略路径时测试当前手机版。每份本地文件单独启动离线浏览器，以 390 × 844、像素比 3、均衡画质进入第一关。计时从点击开始到战斗动画回调首次完成，另报三次同关重开的耗时和中位数，不含文件传输。原地观察、首炮击毁敌车、向右转炮各采样 48 帧。请在同一设备、浏览器和相近负载下对比。帧间隔受刷新调度影响，回调耗时含测量开销，`bufferSubData` 仅统计提交的更新字节和调用次数，均不能直接代表 GPU 渲染耗时。

After the three samples, the test enters optical zoom, waits at least 200 ms of animation time in optical mode, then switches to white-hot twice with an optical interval in between. Each entry in `thermal` times the first white-hot callback through a synchronous one-pixel WebGL readback (`frameSyncMs`) and the same endpoint from pointer down (`pointerSyncMs`). This includes queued rendering work and readback overhead, excludes display presentation, and may be quantized by WebKit timers.

三段采样后开镜，每次在光学模式下等待至少 200 毫秒的动画时间，再切入白热，两次之间切回光学。`thermal` 依次记录首次和第二次切换。终点是白热首帧回调结束后同步读回一个像素，`frameSyncMs` 从回调开始计时，`pointerSyncMs` 从按下按钮计时。结果含排队中的渲染工作与读回开销，未计入屏幕呈现，WebKit 的时钟精度可能导致数值取整。
