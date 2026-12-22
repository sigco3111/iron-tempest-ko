# 《钢铁雷雨》声音

推荐用 AirPods 或其他立体声耳机，选择「耳机」并关闭系统额外的空间化处理，以免重复定位。游戏使用浏览器 Web Audio 的 HRTF，没有读取耳机姿态，也没有 Dolby 认证。音箱模式使用等功率声像。夜间模式保留 HRTF，降低总增益并加强动态压缩。

## 播放与空间

首次交互调用 `createAudio().unlock()`，允许反复唤醒。浏览器禁止播放或还未解锁时，游戏可继续运行。设置独立控制总音量、音乐与音效。主炮发射和结算时短暂降低配乐，战斗压力影响音乐电平。暂停或进入摄影时同时暂停配乐与 AudioContext 的时钟，保留正在传播的声音和卷积尾声。恢复时继续播放，切关则关闭旧上下文。胜负提示触发时立即淡出车辆声，停止附近敌车的循环音源，保留炮声尾响、风雨与配乐。试听使用独立音频上下文，试听期间暂停原声，切关时释放旧上下文。

战斗开始时调用 `scene(name, {grid, blocks, seed})`，保留当前地图与砖块状态的引用。独立试听只传战区名。每帧传入模拟时间 time、位置、朝向、驾驶状态和遮挡查询。零航向朝 −Z，正角朝右。远处炮声和命中根据发声时距离按 343 m/s 延迟，再根据相对方向、距离和遮挡调整声像、增益和低通滤波。地图外另有稀疏的远方炮火。每帧的 enemies 和 shells 数组用于跟随近处敌车及来袭炮弹。敌车在 45 米内开启独立的发动机与履带声，驶出 51 米或被击毁后淡出并停止音源。敌车循环中加入随负荷变速的实录引擎。敌方来弹接近至 11 米内时播放一次随弹体移动的掠过声。预计从侧面 1.9–7 米擦过时，在最接近时刻追加短促的空气冲击。4.6 米以内的装甲命中会叠加车内传导低声与定向金属反弹声。自己的主炮使用固定的录音、噪声爆发、炮管共振、低频压力、尾声和机械装填组合，带轻微变化。弹着区分钢材、坦克、砖块、土、水和爆炸。

七种地图分别使用雨滴与港笛、街区警报、风沙、雪谷风啸、林鸟、钢厂锤击、拱廊滴水。混响使用实时生成的双声道脉冲响应，按场景改变衰减时间和混合量。隧道、街区和雪谷等战区在卷积混响之外还根据声源方位和距离加入不同长短的多次反射。反射路径按场景近似。同一门炮的起始冲击保持一致，开火 145 毫秒后叠加战区共鸣。隧道用 61 Hz 的长尾，钢厂用 113 Hz 的短硬回声，沙漠的 68 Hz 共鸣较轻且短。夜间模式把新增共鸣振幅降至 52%。设置里可任选战区，依次试听左侧约 120 米远炮、右近炮和自身炮击。

自车开炮时向东、西、南、北各查至多七个 4.5 米半格。每个方向只取第一处实墙，按材质和距离保留最多两路反射。镜像声源位于墙距两倍处，按往返路程延迟并随炮塔转动定位。钢墙较亮，砖墙较暗，残砖更弱。查询使用开火时的四分块掩码，打通的缺口允许声音继续到后墙。此近似只处理正交方向的一次反射，独立试听保留战区混响和预设回声。

### 与战区事件同步

实战按 `atmosphere(theme, seed, time)` 读取事件的世界坐标、发生时间和强度。周期开始前不发声，同一周期只触发一次，试听缺少地图种子时跳过。用距离除以 343，再减去画面已过去的事件时间，得到剩余传播等待时间。声像随炮塔转动，遮挡随墙体破坏更新。户外大范围声音保留一部分越过遮蔽物的声能，隧道跳电使用完整遮挡。户外事件以更缓的距离衰减混入，两侧在直达声后 19 和 33 毫秒加入经遮挡滤波的弱反射。天气声抵达时，独立增益节点用 72 毫秒的时间常数将配乐降低约 5.2 dB，2.08 秒后开始恢复。场外远炮到达时将音乐降低约 1.2 dB，0.72 秒后开始恢复。两路与主炮、结算让位串联，各自保留自己的恢复时间。

七区事件依次是雨港的连续低雷、城区远爆与落砖、沙丘强风卷沙、雪谷碎冰和崩落、林冠多层叶响、钢厂浇注的低吼和蒸汽、隧道跳电的短促放电与变压器余响。

## 效果录音与处理

四段战车与瓦砾录音按来源标注的 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 使用。它们为游戏声音设计提供素材，不代表具体型号战车的原声。环境实录另列于环境录音一节，合成层由 `src/audio.js` 实时生成。时间从原录音开头算起。

| 文件及来源 | 取段、处理与用途 |
| --- | --- |
| `cannon.pcm` · qubodup [Military Tank Cannon Blast](https://sfxfree.com/sound/fs-239135-military-tank-cannon-blast) | 0–0.86 秒，43 Hz 高通，增益 0.38，淡入 2 毫秒，后 630 毫秒淡出。用于自车与所有地图内坦克的直达声。 |
| `distant.pcm` · qubodup [Distant Tank Cannon Fire](https://sfxfree.com/sound/fs-184275-distant-tank-cannon-fire) | 6.036–7.896 秒，32 Hz 高通，增益 0.54，淡入 4 毫秒，后 600 毫秒淡出。用于 75 米外敌炮的尾响及远方战线。 |
| `bricks.pcm` · iwanPlays [Falling Bricks and Rubble](https://sfxfree.com/sound/fs-567249-falling-bricks-and-rubble) | 0–1.65 秒，73 Hz 高通，增益 0.73，淡入 5 毫秒，后 430 毫秒淡出。命中砖块时叠加落石细节。 |
| `engine.pcm` · ReadeOnly [Tank Engine Loop](https://sfxfree.com/sound/fs-186934-tank-engine-loop) | 2–5.2 秒，35 Hz 高通。首尾用 200 毫秒等功率交叉淡化拼为 3 秒循环，播放速率随驾驶负荷从 0.76 到 1.22 倍变化。 |

本地 FFmpeg 在浮点域混为单声道、滤除直流和低频漂移，输出 32 kHz 有符号 16 位小端 PCM。四个片段共 471,680 字节，保存在 `src/audio-assets/`。构建器通过 esbuild 的 `.pcm=binary` 同步嵌入，首次解锁时直接写入 AudioBuffer。地图内的近炮和远炮共用同一段起音，与合成爆发同时开始。近炮的录音混合系数为 0.97，乘以预处理增益后约为 0.369。该数值是增益，实际 PCM 峰值约 0.944。超过 75 米时，起音混合系数降至 0.71，远炮录音跳过前 85 毫秒的冲击，至 240 毫秒渐入尾响。地图外的零星炮火直接用远炮录音。

### 金属与机构录音

以下五份素材的 SFX Free 页面均标注 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。采用下节相同的 FFmpeg 处理流程，均不加限幅器，输出合计 233,216 字节。

| 文件、作者及来源 | 起点 / 时长（秒） | 高通 Hz | 淡入 / 淡出（秒） | 文件增益 |
| --- | --- | --- | --- | --- |
| `ricochet.pcm` · RyanKingArt [Heavy Metal Ricochet Impact](https://sfxfree.com/sound/fs-620077-heavy-metal-ricochet-impact) | 0.668 / 0.43 | 175 | 0.003 / 0.105 | 0.82 |
| `clang.pcm` · BlenderDiplom [Deep Metal Clang](https://sfxfree.com/sound/fs-201094-deep-metal-clang) | 0 / 1.09 | 115 | 0.004 / 0.31 | 0.9 |
| `plate.pcm` · Nox_Sound [Heavy Metal Plate Strikes](https://sfxfree.com/sound/fs-569555-heavy-metal-plate-strikes) | 0 / 0.94 | 105 | 0.003 / 0.26 | 1.13 |
| `lever.pcm` · BMacZero [Spring Lever Mechanical Clank](https://sfxfree.com/sound/fs-94127-spring-lever-mechanical-clank) | 0.017 / 0.624 | 104 | 0.004 / 0.135 | 0.83 |
| `slide.pcm` · BMacZero [Mechanical Lever Scrape](https://sfxfree.com/sound/fs-94121-mechanical-lever-scrape) | 0.031 / 0.56 | 154 | 0.005 / 0.086 | 2.45 |

钢墙用第二次擦响和第一下钢板振动，远处装甲用钢板和沉重金属余响。近身中弹按三种组合交替播放，主冲击跟随方位，车内传导声经过低通处理。受击提示缩为单次轻音。主炮起音保持一致，开火后约 0.28–0.34 秒出现滑轨声，随后错开 0.33–0.42 秒播放闭锁声。

### 环境录音

下列五段录音的 SFX Free 页面均标注 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。表中时间从原始 MP3 起点算起。录音与合成声共用事件的方向、延时和遮挡。雪谷用落石表现山体崩落，钢厂用蒸汽表现浇注时的喷气。低频震动、飞沙、树叶细响和金属声另由合成器补足。城区复用远炮和碎砖，隧道跳电由合成器产生。

| 文件、作者及来源 | 起点 / 时长（秒） | 高通 Hz | 淡入 / 淡出（秒） | 文件增益 / 播放增益 |
| --- | --- | --- | --- | --- |
| `thunder.pcm` · netaj [Rolling Distant Thunderclap](https://sfxfree.com/sound/fs-193170-rolling-distant-thunderclap) | 0.746 / 4.75 | 29 | 0.016 / 1.09 | 1.1 / 1.42 |
| `snow.pcm` · blaukreuz [Rockfall and Stone Avalanche](https://sfxfree.com/sound/fs-162668-rockfall-and-stone-avalanche) | 0.024 / 4.40 | 64 | 0.023 / 0.76 | 1.75 / 1.28 |
| `leaves.pcm` · NomadApe [Forest Canopy Wind Gusts Loop](https://sfxfree.com/sound/fs-444921-forest-canopy-wind-gusts-loop) | 21.62 / 4.80 | 97 | 0.69 / 1.13 | 11.5 / 0.62 |
| `gust.pcm` · lextrack [Cold Wind Gusts](https://sfxfree.com/sound/fs-344887-cold-wind-gusts) | 9.64 / 4.60 | 51 | 0.72 / 1.05 | 0.65 / 0.64 |
| `steam.pcm` · pengo_au [Pressurized Steam Release Burst](https://sfxfree.com/sound/fs-90143-pressurized-steam-release-burst) | 0 / 0.965 | 160 | 0.003 / 0.29 | 1.2 / 1.36 |

FFmpeg 先用 `-ss` 选取起点，用 `-t` 指定时长。依次使用 `aformat=sample_fmts=fltp:channel_layouts=mono`、`highpass`、两段线性 `afade` 和 `volume`，淡出起点为时长减淡出秒数。仅落石在增益后使用 `alimiter=limit=0.86:attack=3:release=85:level=false:latency=true` 控制石块尖峰。全部输出 `-ar 32000 -f s16le`，共 1,248,960 字节。进入实战时只把当前地图所需的一段环境录音写入 AudioBuffer。

## 配乐与来源

`src/audio-assets/storm.mp3` 是本游戏原创 96 小节 D 小调配乐，112 BPM，约 3 分 26 秒。三个主题由圆号、长号、小号、长笛、弦乐和打击乐交替演奏。使用本地采样变调、分声部编排、力度和时差变化、立体声混响及软限幅，最终以 32 kHz、160 kbps 立体声导出。构建时使用 esbuild 的 `--loader:.mp3=dataurl` 嵌入单文件，游戏无需联网。

每个战区从不同的八小节乐句起拍，之后顺序播放，曲终循环。雨中港口从圆号、小号与打击乐进入的第 25 小节开始。城区从第 17 小节、沙漠从第 57 小节、雪谷从第 41 小节、树林从第 49 小节、钢厂从第 73 小节、半地下拱廊从第 65 小节开始。暂停后继续原进度，调整音量不重新定位。

独立乐器单音来自 [Versilian Studios Chamber Orchestra 2 Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e)，含同仓库的 VSCO 1 Percussion。录音 Sam Gossner、Simon Dalzell，采样剪辑 Elan Hickler / Soundemote。原采样采用 [CC0 1.0 Universal](https://github.com/sgossner/VSCO-2-CE/blob/440300901dfe9275fd84e0b7763af1f8443ae62e/LICENSE)。配乐部分只打包混好的原创曲目。

动态压缩器与最终总音量之间设有双声道软饱和保护。绝对样本值在 0.80 以内保持单位增益，超过后平滑趋近 0.94。两侧声道分别通过同一曲线，保留声道分离。该保护限制数字样本峰值，不保证编码后的重建真峰值。

配乐的附加鼓声按播放器当前位置对齐 112 BPM 的八分音符，最多提前 103 毫秒调度，乐句切换和循环后按新位置跟随。低压力下不加鼓，压力升高或基地受威胁时，以两小节为单位逐步加入低鼓和轻击。鼓声与原曲共用音乐音量和炮击闪避，音乐静音时不触发。

## 行驶混音与验收

满速履带用不等间隔、不同强度和音高的短促敲击叠加低层摩擦声。自车开炮时，车内发动机与履带声会短暂降低，约半秒后逐步恢复。主炮降低合成爆裂与纯音的比重，保留 62 Hz 附近的压力冲击。炮闩共振随环境衰减，滑动与归位的间隔略有变化，闭锁录音经过 2150 Hz 低通。风声的高频底层降至原增益的 57%，低频层随车速和两种缓慢起伏变化。隧道的侧向早反射、空气尾响和低频金属共鸣较长，城区突出两侧墙面回声，雪谷的反射到达更迟，沙漠保留微弱短回声。城区头两次回声在直达声后约 122 和 239 毫秒返回，保留录音中较明亮的冲击。雪谷的两次山体回声分别约迟 300 和 574 毫秒，经过 760 Hz 低通，随后只保留更远的扩散声。中远距离炮声增加缓慢衰减的低频尾部，仍受距离、方向和遮挡影响。

在项目根目录运行以下命令。脚本使用已安装的 esbuild 和 Playwright，在本机 Chrome 的隔离空白页中运行 OfflineAudioContext，无需打开成品、网络、麦克风或系统录音。去掉 `--wav` 只打印测量结果。可选的立体声文件写入 `/private/tmp/iron-acoustics/`。

```sh
node --check src/audio.js
node --check src/main.js
node --check tools/build.mjs
node --check tests/acoustics.mjs
node tests/acoustics.mjs --wav
```

基础 17 组之外，脚本另渲染七个战区的事件。城区对照组让画面在 0.5 秒时触发，右侧 68.6 米处的爆炸声预计从 0.7 秒起到达，允许滤波、声像与压缩器延时。脚本同时检查新增声源数量、暂停去重及恢复调用。离线测试用代理记录暂停调用，不模拟浏览器休眠。节拍测试用偏移 0.33 秒的无声播放器时钟，检查压力鼓点的真实输出起音。它不测量 MP3 解码延迟。带 `--wav` 时会额外写入战区事件与独立鼓声片段。可设 `IRON_ACOUSTICS_DIR` 指定输出目录。七个战区各输出 6.5 秒、44.1 kHz、16 位双声道 WAV。用相同随机种子的无事件输出相减，去掉底噪，保留事件声像、混响和动态处理造成的差值。文件依次为 `port-thunder.wav`、`city-blast.wav`、`dunes-gust.wav`、`snow-avalanche.wav`、`forest-canopy.wav`、`foundry-pour.wav`、`tunnel-power.wav`。另用 400 Hz 参考音检测天气、同时开炮和场外远炮抵达前后配乐的相对变化。`armor.wav` 包含右、左、右三次近身装甲撞击，`volley.wav` 包含三次短间隔主炮与不同材质的命中。

固定随机种子，以 30 Hz 预排更新，用实际音效总线和动态压缩器渲染 44.1 kHz 双声道样本。自车保持满速负载且位置固定，排除运动距离变化。配乐单独静音，避免各战区乐句干扰比较。输出的 attack 和 tail 分别为声波到达后 0–120 毫秒和 400–1400 毫秒的双声道 RMS（dBFS），left 和 right 为前 400 毫秒各声道 RMS，peak 为全段绝对峰值。验收比较隧道和沙漠的起音与尾声，同时检查左右 24 米、右侧 120 米的敌炮和夜间模式。雨港另将两次相同的主炮信号对齐叠加，沿用单炮的峰值小于 1 验收标准。另比较右侧 24 米敌炮的无遮挡和全遮挡起音。沙漠自车组比较右侧 4.5 米处钢墙、整砖、残砖及射线穿过缺口的情形。按 24 个采样点的间隔取起音后 25–280 毫秒右声道波形，计算与空地之差的 RMS，要求依次减弱，缺口组接近空地。该测试不代表实机耳机听感。
