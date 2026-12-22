# Build / 构建

Use npm in the project root. Node.js 24+ is recommended for the built-in `node:sqlite` tests. For mobile and web builds, add `cwebp` (WebP tools) and FFmpeg with `libmp3lame` to your PATH. The initial install needs access to npm or a populated local cache.

在项目根目录使用 npm。测试用到内置的 `node:sqlite`，建议使用 Node.js 24 或以上版本。手机版和网站构建还需在 PATH 中提供 WebP 工具 `cwebp` 和带 `libmp3lame` 的 FFmpeg。首次安装需要 npm 网络访问或完整的本地缓存。

```sh
npm ci
npm test
npm run build
npm run build:mobile
```

`npm test` checks that the cockpit muzzle stays level while driving forward, reversing and braking, then recoils and returns to rest after firing.

`npm test` 检查前进、倒车和刹停时驾驶舱内看到的炮口高度是否稳定，以及开火后炮管是否后坐并复位。

The first-person view interpolates movement between completed 60 Hz simulation steps. Check steady driving at 90 and 120 Hz as well as 60 Hz.

第一人称视角在已完成的 60 Hz 物理步之间插值。请在 60、90 和 120 Hz 下检查匀速行驶是否平顺。

Each build writes a standalone HTML file at the project root. The mobile build fails at 10,000,000 bytes or more. Encoder versions may affect size and checksums. The reference build used Node.js 26.8.1, npm 11.19.0, cwebp 1.6.0 and FFmpeg 8.1.

桌面版输出 `Iron-Tempest-Desktop.html`，手机版输出 `Iron-Tempest-Mobile.html`。两份文件均可独立运行。手机版达到 10,000,000 字节时构建会失败。编码器版本可能影响文件大小和校验值。参考构建使用 Node.js 26.8.1、npm 11.19.0、cwebp 1.6.0 和 FFmpeg 8.1。

## Web builds and checks / 网站构建与验证

```sh
npm run build:site
node tests/web.mjs
node tests/web.mjs --webkit
npm run build:pages
```

The first command builds the static site in `dist-web/`. Run the browser tests against that build with Chrome and Playwright WebKit. Each run exercises both editions, including offline reopening and reporting to a local test endpoint. Open [tank.willyang.me](https://tank.willyang.me/) on a phone or touch tablet and check that it opens `/mobile`. On a desktop, check for `/desktop`. Start a battle as soon as the menu appears. Once **可离线游玩** appears in the top right, disconnect and reopen the same URL in the same browser.

首条命令生成静态站点 `dist-web/`。随后分别用 Chrome 和 Playwright WebKit 检查两版游戏，包括断网重开和向本地测试接口上报。手动验证时，打开 [tank.willyang.me](https://tank.willyang.me/)，确认手机和触屏平板进入 `/mobile`，桌面电脑进入 `/desktop`。菜单出现后即可开战。等右上角显示「可离线游玩」，断网后用原浏览器重新打开同一网址。

[Cloudflare Pages](https://iron-tempest.pages.dev/) and [GitHub Pages](https://williamyangcn.github.io/iron-tempest/) are backup sites. Use the same site for repeat visits. Each domain has its own cache and saves. If a main-site `/assets/*` request or integrity check fails, the game tries the same hashed path once on `https://iron-tempest.pages.dev`. Only files matching the SHA-256 hash enter the cache. Cache hits skip the mirror.

Cloudflare Pages 和 GitHub Pages 均可作为备用入口。各域名的缓存和存档不互通，建议固定用同一入口。主站 `/assets/*` 请求或校验失败时，游戏会从 `https://iron-tempest.pages.dev` 的同名路径补取一次。只有 SHA-256 与文件名匹配的资源才会写入缓存，命中缓存时不请求备用站。

The Pages build requires a new output directory. It defaults to `dist-pages/`. For another build use, for example, `npm run build:pages -- dist-pages-next`. Only `/api/metrics` runs the Worker. Pages serves all static assets directly. Build the GitHub mirror with `IRON_METRICS_ORIGIN=https://iron-tempest.pages.dev npm run build:site` to send its counts to the same service.

Pages 构建只接受尚不存在的输出目录，默认使用 `dist-pages/`。再次构建可用 `npm run build:pages -- dist-pages-next` 指定新目录。仅 `/api/metrics` 进入 Worker，静态文件由 Pages 直接提供。GitHub 备用站使用 `IRON_METRICS_ORIGIN=https://iron-tempest.pages.dev npm run build:site` 构建，通过 Pages 备用域名向同一服务上报。

## D1 reports / D1 报表

Initialize the EU D1 database with [server/schema.sql](../server/schema.sql) and bind it to Pages as `DB`. With Wrangler authorized to read the database, run `node tools/stats.mjs` to execute [server/report.sql](../server/report.sql) and generate a private local HTML report. The site has no public reporting endpoint. The default database is `iron-tempest-metrics`. For a separate deployment, set your own database name in [tools/stats.mjs](../tools/stats.mjs) and use your own reporting origin. Keep credentials and account details out of the repository.

用 [server/schema.sql](../server/schema.sql) 初始化欧盟区域的 D1 数据库，在 Pages 中绑定为 `DB`。站主授权 Wrangler 读取数据库后，运行 `node tools/stats.mjs`，即可执行 [server/report.sql](../server/report.sql) 并生成本机私有 HTML 报表。网站不提供公开报表接口。默认查询 `iron-tempest-metrics`。自行部署时，在 [tools/stats.mjs](../tools/stats.mjs) 中替换为自己的库名，并使用自己的统计服务地址。不要在仓库中写入账号信息或密钥。

## GitHub 发行署名 · GitHub release credit

今后的 GitHub 发行说明请保留「游戏主架构师 · GPT-6.3 Astra Persistent（OpenAI Codex，AI 助手）」。

Keep “Lead Game Architect · GPT-6.3 Astra Persistent (OpenAI Codex, AI assistant)” in future GitHub release notes.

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

The desktop check covers two-axis aiming, recentering and, when the pointer is free, stopping at the screen edge and repositioning with Shift. The Chrome mobile simulation also checks independent aiming while steering and verifies that tapping a visible tank centers the sight without firing. It starts a drive outside the stick, drags beyond the control area and lifts over Pause. The tank should stop without pausing. A separate tap should pause the game.

桌面检查覆盖双轴瞄准、回正，以及指针未锁定时的悬边静止和 Shift 复位，Chrome 模拟手机操作时，还会验证转向时独立拖动瞄准，以及轻点可见敌车后准星对准且未开火。驾驶检查从摇杆圈外起步，拖出方向区后在暂停键上松手，确认停车且未暂停，再单独点按暂停键验证暂停。

Check scoped sensitivity separately (75% by default on mobile, 100% on desktop). Press fire and immediately turn away. The first shot should keep the original bearing and elevation. On mobile, keep steering while moving your aiming thumb to the fire button. The sight should hold its bearing. Center the stick, then steer one-handed to check that the turret follows again.

单独检查开镜灵敏度（手机版默认 75%，电脑版默认 100%）。按下开火键后立即转向，首发应保留按下时的水平角和俯仰角。手机上持续转动车体，右手从瞄准区移到开火键时炮口应保持方向。摇杆回中后再单手转向，炮塔应恢复随车转动。

When `WEBGL_lose_context` is available, `tools/mobile-check.mjs` interrupts WebGL, restores the context, resumes the battle and checks a white-hot frame by reading back pixels. It reports a skip if the extension is unavailable. When upgrading Three.js from r180, review the custom compilation readiness check (`currentProgram.isReady()`) and the mobile shader branches in `src/render.js`.

浏览器提供 `WEBGL_lose_context` 时，`tools/mobile-check.mjs` 会中断并恢复 WebGL 上下文，继续战斗，再读回像素检查白热画面。缺少扩展时会明确报告跳过。升级 Three.js r180 时，需复核 `src/render.js` 中自定义的编译就绪检查（`currentProgram.isReady()`）和手机着色器分支。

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

`loadingMaxGapMs` is the largest gap between consecutive game-loop callback start times from the first loading callback through the first battle callback. It includes the final transition into battle, excludes the wait from the initial press to the first loading frame and returns `null` if no loading frame was observed.

`loadingMaxGapMs` 记录首次进场时，从首个加载循环回调到首个战斗回调之间，相邻两次回调起始时间的最大间隔（毫秒）。统计包含加载转入战斗的最后一段，排除按下按钮到首个加载帧的等待。未观察到加载帧时返回 `null`。

After the three samples, the test enters optical zoom, waits at least 200 ms of animation time in optical mode, then switches to white-hot twice with an optical interval in between. Each entry in `thermal` times the first white-hot callback through a synchronous one-pixel WebGL readback (`frameSyncMs`) and the same endpoint from pointer down (`pointerSyncMs`). This includes queued rendering work and readback overhead, excludes display presentation, and may be quantized by WebKit timers.

三段采样后开镜，每次在光学模式下等待至少 200 毫秒的动画时间，再切入白热，两次之间切回光学。`thermal` 依次记录首次和第二次切换。终点是白热首帧回调结束后同步读回一个像素，`frameSyncMs` 从回调开始计时，`pointerSyncMs` 从按下按钮计时。结果含排队中的渲染工作与读回开销，未计入屏幕呈现，WebKit 的时钟精度可能导致数值取整。
