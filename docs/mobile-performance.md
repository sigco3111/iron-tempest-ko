# 手机性能说明 · Mobile performance

## v1.0.2 · 加载与恢复 · Loading and recovery

两种浏览器的加载回调最大间隔都缩短了。Chrome 首次进场快了 37.1 毫秒，**WebKit 首次进场慢了 52.5 毫秒**。稳态帧间隔均未变化。

Both browsers had shorter peak gaps between loading callbacks. First entry was 37.1 ms faster in Chrome and **52.5 ms slower in WebKit**. Steady frame intervals were unchanged.

在 Apple M2 Pro Mac 上用 `tests/mobile-perf.mjs` 模拟首关竖屏，均衡画质，视口 390 × 844、设备像素比 3、画布 780 × 1688。每个浏览器交错运行两个版本各四次，取中位数。重开合并每版每浏览器的 12 次结果取中位数。进场不含下载，白热计时止于同步读回一个像素。

On an Apple M2 Pro Mac, `tests/mobile-perf.mjs` ran level 1 in portrait at balanced quality with a 390 × 844 viewport, DPR 3 and a 780 × 1688 canvas. Values are medians of four interleaved runs per version and browser, pooling 12 retries for each combination. Entry excludes downloads. Thermal timing ends at a synchronous one-pixel readback.

| 毫秒 · ms | Chrome 159 · v1.0.1 → v1.0.2 | WebKit 26.4 · v1.0.1 → v1.0.2 |
| --- | ---: | ---: |
| 进场总耗时 · First entry | 896.7 → 859.6 | 903 → 955.5 |
| 加载回调最大间隔 · Longest loading callback gap | 220.75 → 121.7 | 236.5 → 131.5 |
| 同关重开 · Retry | 30.95 → 23.4 | 23 → 17 |
| 首次白热回调至读回 · First thermal callback to readback | 15.15 → 13.05 | 14.5 → 10.5 |
| 稳态帧间隔 · Steady frame interval | 16.7 → 16.7 | 17 → 17 |

独立 Chrome GPU 测量沿用八帧分组计时，横竖屏各测七个战区的首关，每版 462 组。组内每帧平均 GPU 耗时的中位数为 1.788 → 1.795 毫秒，基本持平。这些结果不能推算实体手机表现或证明帧率提高十倍。

A separate Chrome GPU benchmark covered the first mission in all seven sectors in both orientations, with 462 groups of eight frames per version. The median of the group means was essentially flat at 1.788 → 1.795 ms per frame. These results cannot predict phone performance or establish a tenfold frame rate increase.

纹理解码后逐张上传，驾驶舱与白热画面分开预热。进场或试听时仅为所选战区生成一次混响。浏览器临时中断 3D 绘图后可继续原局。模型几何属性和索引缓冲去重后合计从 14,186,304 降至 11,631,104 字节，减少约 18.0%，不含纹理，也不代表显存总量。52 份媒体与上版完全相同，装甲贴图的 4,194,304 个 RGBA 字节逐一一致。

Textures upload as each image decodes. Cockpit and thermal rendering warm up separately. Each mission start or audio preview generates reverb once for the selected sector. Play can resume after a temporary graphics interruption. Unique geometry attribute and index buffers fell from 14,186,304 to 11,631,104 bytes, about 18.0%. This excludes textures and does not measure total GPU memory. All 52 media assets and all 4,194,304 RGBA bytes of the armor texture matched the previous version.

## 加载与重开 · Loading and retries

从暂停或结算页重开同一关且画质未变时，手机版复用场景、几何、材质、纹理和渲染目标。重开会恢复受损墙体和地标，清除残骸、补给、弹痕与粒子，重置天气、镜头和战斗状态，并重新启动声音。首次进入、换关、改变画质或从主菜单出战仍完整加载。桌面版始终完整加载。

Retrying the same mission from pause or results at the same quality reuses the mobile scene, geometry, materials, textures and render targets. A retry restores walls and landmarks, clears wrecks, supplies, impact marks and particles, and resets weather, camera, simulation and audio. First entry, changing missions or quality, and starting from the main menu still require a full load. Desktop always reloads the mission.

手机完整加载时，进度条和试射画面在各阶段之间有机会刷新。游戏在入场时预热驾驶舱、热成像、残骸和补给的渲染。两版生成地面纹理时都复用相邻采样行的横向插值，保留随机数顺序和原有舍入。

During a full mobile load, the progress bar and practice range can repaint between stages. The game warms up rendering for the cockpit, thermal view, wrecks and supplies before play. Both editions reuse horizontal interpolation across terrain samples while preserving the original random sequence and rounding.

## 战斗画面 · In battle

- **战术地图与准星**　地图保留 504 × 504 分辨率和 65 毫秒检查间隔，展开和收起时立即检查。破墙使地形缓存失效。车辆、炮塔、视野、炮弹、补给和射击脉冲仍动态更新。准星每帧检查开镜、装填、命中、受击、敌车方位和视口变化，画面不变时才复用。
- **实例与光照**　粒子只上传有效实例，墙体、碎块、弹痕和坍塌部件只更新变化的区间。手机着色器跳过照不到当前表面的光源。各档画质、粒子上限和声音设置保持不变。
- **天气**　雨雪等线段的初始顶点保留在 GPU，每帧只传累计位移。密度、速度和风向不变。浮点运算的舍入顺序有变化，运动中的个别像素可能不同。

- **Map and sight** — The 504 × 504 map checks for changes every 65 ms and immediately on expand or collapse. Wall damage invalidates the terrain cache. Vehicles, turrets, the field of view, shells, supplies and shot pulses remain live. Every frame, the sight checks zoom, reload, hits, damage, threat bearings and viewport changes before reusing an unchanged image.
- **Instances and lighting** — Particle uploads cover active instances. Walls, debris, impact marks and collapsing structures update only changed ranges. Mobile shaders skip lights that cannot illuminate the current surface. All quality presets, particle limits and audio settings are unchanged.
- **Weather** — Rain and snow keep their original vertices on the GPU. Only accumulated displacement changes each frame. Density, speed and wind direction are unchanged. A different order of floating-point operations can shift individual pixels during motion.

## 正式包对照 · Release comparison

Mac 上使用 Chrome 和 WebKit 模拟首关竖屏，均衡画质，视口 390 × 844、设备像素比 3、画布 780 × 1688。每个浏览器交错运行两个版本各三次，表中取三次中位数。同关重开每次测三轮，合并九次取中位数。

On a Mac, Chrome and WebKit ran level 1 in portrait at balanced quality with a 390 × 844 viewport, DPR 3 and a 780 × 1688 canvas. Each browser alternated between versions for three runs apiece. Values are medians of three runs, except retries, which pool three retries per run for a median of nine.

| 指标 · Metric | Chrome 159 · v1.0.0 → v1.0.1 | WebKit 26.4 · v1.0.0 → v1.0.1 |
| --- | ---: | ---: |
| 首次进场 · First entry (ms) | 1,082.5 → 963.8 | 1,037 → 1,050 |
| 同关重开 · Retry (ms) | 582.8 → 30.4 | 550 → 22 |
| 首次白热，回调开始至读回 · First thermal frame, callback to readback (ms) | 149.3 → 12 | 205 → 10 |
| 首次白热，按下至读回 · First thermal frame, touch to readback (ms) | 165 → 26.9 | 211 → 12 |
| 开炮段每帧上传，四舍五入 · Firing, `bufferSubData` (rounded bytes/frame) | 258,944 → 18,372 | 257,664 → 19,072 |
| 持续帧间隔 · Steady frame interval (ms) | 16.7 → 16.7 | 17 → 17 |

首次进场不计下载，未清空系统图形缓存。WebKit 进场慢了 13 毫秒，首次编译新着色器可能耗时更长。白热计时止于首帧同步读回一个像素，含渲染排队和读回开销，未计屏幕呈现。静止、开炮、转炮各采样 48 帧，三个阶段的帧间隔中位数均未变化。结果不能推算实体手机表现，也不支持帧率提高十倍的结论。

First entry excludes downloads. System graphics caches were left intact. WebKit took 13 ms longer to enter, and compiling new shaders for the first time may take longer still. Both thermal timings end at a synchronous one-pixel readback, including queued rendering and readback time but excluding display presentation. Median frame intervals held steady across 48 frames each of idle, firing and turning. These results cannot predict phone performance or establish a tenfold increase in frame rate.

**独立 GPU 测量**　在 Apple M2 Pro Mac 的 Chrome 中，以均衡画质横竖屏各测七个战区的首关，模拟步长固定为 1/60 秒，原地、开炮、转炮各 88 帧。WebGL 2 计时器 `EXT_disjoint_timer_query_webgl2` 每 8 帧计一组，每版 462 组。组内每帧平均 GPU 耗时的中位数从 1.991 降至 1.770 毫秒，下降 11.1%。这项独立测量不属于 `tests/mobile-perf.mjs` 的输出，也不能换算为显示帧率。

**Separate GPU benchmark** — Chrome on an Apple M2 Pro Mac ran the first mission of all seven sectors in both orientations at balanced quality. With a fixed 1/60-second simulation step, each run sampled 88 frames each of idle, firing and turning. The WebGL 2 timer `EXT_disjoint_timer_query_webgl2` measured groups of eight frames, 462 groups per version. The median of the per-group mean GPU times fell from 1.991 to 1.770 ms per frame (11.1%). This benchmark runs separately from `tests/mobile-perf.mjs` and does not measure display frame rate.

## 局部对照 · Isolated comparisons

下表来自桌面 Chrome 的独立场景对照，统计采样帧中 WebGL `bufferSubData` 提交的字节数，不含首次分配。局部上传可能增加调用次数。这些数据不能换算成手机帧率、加载时间或最终发行包的整体提速。

These isolated desktop Chrome comparisons count bytes submitted through WebGL `bufferSubData` in sampled frames, excluding initial allocation. Partial uploads can increase the number of calls. These measurements do not establish phone frame rates, load times or an overall speedup for the release build.

| 采样帧 · Sample | 优化前字节 · Bytes before | 优化后字节 · Bytes after |
| --- | ---: | ---: |
| 粒子，开炮 · Particles, firing | 158,208 | 5,512 |
| 粒子，热成像爆炸 · Particles, thermal explosion | 278,016 | 27,020 |
| 钢厂，同帧四处破坏 · Steelworks, four simultaneous impacts | 1,324,416 | 32,176 |
| 钢厂，后续坍塌 · Steelworks, subsequent collapse | 1,030,464 | 17,408 |

粒子对照在 256 × 192 画布上用固定种子回放两档特效，28 帧的 PNG 和有效实例数一致。表中列出高档特效样本。破坏对照使用均衡画质、1688 × 780 和 780 × 1688 绘制缓冲，在天气着色器改动前采集，港口和钢厂共 24 帧颜色缓冲一致。另用 Node 对照 512² 和 1024² 地面纹理各 12 个种子，RGBA 字节与随机数终态均一致。

The particle test replayed fixed-seed events on a 256 × 192 canvas at both effects settings. PNGs and active instance counts matched across 28 frames. The table shows the higher setting. The destruction test used balanced quality at 1688 × 780 and 780 × 1688 before the weather shader change. Color buffers matched across 24 harbor and steelworks frames. A separate Node comparison found identical RGBA bytes and final random generator states for 12 seeds at each terrain size, 512² and 1024².

[整包对照方法 · Comparing complete builds](BUILD.md)
