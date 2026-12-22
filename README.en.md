# Iron Tempest · 钢铁雷雨

**[简体中文](README.zh-CN.md)** · First-person tank defense for one player. **The game interface is in Simplified Chinese.**

**[Play at tank.willyang.me](https://tank.willyang.me/)** · [Show QR code](media/play-qr.png) · [Cloudflare mirror](https://iron-tempest.pages.dev/) · [GitHub mirror](https://williamyangcn.github.io/iron-tempest/)

Share the main link with anyone. Phones and touchscreen tablets open `/mobile`, while desktop computers open `/desktop`. You can start playing as soon as the menu appears.

Download a single HTML file for offline play · [Mobile · 9.69 MB](https://github.com/williamyangcn/iron-tempest/releases/latest/download/Iron-Tempest-Mobile.html) · [Desktop · about 31 MB](https://github.com/williamyangcn/iron-tempest/releases/latest/download/Iron-Tempest-Desktop.html)

![A rainstorm over the harbor in Iron Tempest](media/harbor.webp)

Rain lashes the breakwater. Through the downpour, you make out the barrel of a T-72B3M pointed straight at you. Bring up the sight and take the shot. While the gun reloads, check the minimap. The next tank may be slipping down a side street toward the base behind you.

Take command of an M1E3 and clear every wave while protecting your base and keeping your tank in the fight. Choose **开始战斗** to start, or **选择关卡** to jump straight to any mission.

## Every breach works both ways

Blast a firing slit through a brick wall and you can catch a tank as it crosses the next intersection. You may have just given it a clean shot at your base, too. Steel walls stop shells cold. Before you round a corner, listen for tracks on the other side.

**35 original missions across seven sectors** take you from a rain-soaked port through city streets, desert dunes, a snowy valley and dense woods, then into a steelworks and a maze of underground passages. A T-14 leads the charge in each sector’s fifth mission. Select **终局 7** to see all seven finales.

<p align="center">
  <a href="media/portrait.png"><img src="media/portrait.png" width="17%" alt="Portrait view from the tank with touch controls"></a>
  <a href="media/landscape.png"><img src="media/landscape.png" width="80%" alt="The first enemy tank goes up in flames in landscape view"></a>
</p>

The reticle stays in the center of the screen and turns red over an unobstructed enemy tank. Shells take time to travel, so aim ahead of a moving target. Zooming in keeps the same viewpoint and slows your aim for finer adjustments. The gunner’s sight shows the tank model, range and remaining armor. White-hot thermal imaging makes tanks stand out against a dark background. Walls still block your view.

With stereo headphones on, choose **作战设置** (Settings) and **耳机** (Headphones). The sound preview plays a distant gun on your left, a closer one on your right, then your own cannon. HRTF spatial audio follows the turret as you turn. A shot rings out along the tunnel walls, while the echo off the valley comes back a beat later. Each sector opens on a different phrase of the original orchestral score. Extra percussion kicks in as the pressure mounts.

## At the controls

On a phone, play in portrait or landscape. Retry the same mission from the pause or results screen at the same quality setting to jump straight back into battle. While the battlefield loads, drag the sight onto the red target and tap **试射** to practice. The mission starts automatically. On desktop, allow the browser to capture your mouse for continuous turret rotation. If the pointer is free, hold Shift to move it back to the center of the screen, then release Shift to resume aiming.

| Action | Mobile | Desktop |
| --- | --- | --- |
| Drive and steer | Hold and drag in the lower-left area | W / S to drive, A / D to turn |
| Aim | Swipe left or right to turn, up to raise the gun or down to lower it | Move the mouse or use all four arrow keys |
| Face forward and restore the starting elevation | Tap 回正 | Q |
| Fire | Tap 开火, hold to keep firing, drag to adjust aim | Left click or Space |
| Gunner’s sight and thermal view | Tap 开镜 for the sight or 白热 for thermal | Hold the right mouse button to zoom, T to switch modes |
| Tactical map | Tap the minimap to expand or close it | Hold Tab |
| Pause | Tap the pause button | Esc or P |
| Photo mode | Pause and choose 战地摄影 | F to enter or leave |

On mobile, drag up or down to drive and left or right to steer. You can start outside the circle in the lower-left area and keep steering past the rim. Lift your thumb to center the stick. Brief focus changes and address bar resizing won’t pause a battle. Switching apps or losing focus for longer will.

On mobile, **点按瞄准** (Tap to aim) is on by default. Tap a visible enemy once to aim, drag to fine-tune, then press fire. The gun won’t track or fire automatically. Turn this off in **作战设置** (Settings).

Keep the stick pushed while you aim. The gun holds its bearing as you lift your thumb to tap **开火**. Center the stick to restore turret follow the next time you steer one-handed. A slip of up to 4 pixels when tapping fire won’t shift your aim.

The first shot takes its direction when you press fire. Adjust scoped sensitivity separately in **作战设置** (Settings). It defaults to 75% on mobile and 100% on desktop.

The center of the sight stays steady as you drive and turn. You can still feel the shake from firing, hits and near misses without it throwing off your aim. Turn off **镜头震动** in settings to disable the effect.

Photo mode freezes the action. Drag to orbit the tank, pinch or use the mouse wheel to move closer, then choose **保存 PNG** to save the shot.

## Offline play and saves

Once **可离线游玩** (Ready for offline play) appears in the top right, you can reopen the same URL offline in the same browser. Each edition caches separately. Stick to one site because the main site and each mirror have separate caches and saves. Private browsing, cleared site data, storage eviction or lack of browser support can prevent offline access. Download a standalone HTML file to keep a separate copy.

If a game asset fails to load or verify on the main site, the game tries the Cloudflare mirror once and caches the file only if its SHA-256 hash matches. A cache hit needs no mirror request.

Use a browser with **WebGL 2 and Web Audio**. Your first tap or click enables sound. For offline play, download either HTML file and open it in a browser that allows local pages to run scripts. Some phone file viewers only show a preview. If that happens, use the play links above.

If your browser temporarily loses 3D rendering, the game pauses even in photo mode. Once rendering returns, choose **继续战斗** (Resume) to pick up where you left off, or follow the prompt to restart from the main menu if loading was interrupted.

Your browser stores cleared missions, the selected mission and settings locally. Mobile and desktop have separate saves. Switching browsers, moving between online and offline play, or clearing site data can leave your previous save unavailable.

## Online statistics

Cloudflare Pages hosts the game outside mainland China. The main site and the GitHub mirror report to the same D1 database in the EU. Daily totals follow Beijing time and cover page views (including repeat visits), battle starts, mission clears, active battle time and the share of page views from phones. Loading and pauses are excluded. The browser estimates phone use locally, independently of the edition you open.

Turn off **匿名统计** under **作战设置** to opt out. The game also honors Do Not Track and Global Privacy Control. Game statistics store no client identifiers or individual event records. The CDN still receives IP addresses when handling online requests. Failed reports are discarded without interrupting play. Standalone HTML files send no statistics. Only an authorized operator can generate the local report with `node tools/stats.mjs`. Players cannot view the data on the site.

Lead Game Architect · GPT-6.3 Astra Persistent (OpenAI Codex, AI assistant)

[Build from source](docs/BUILD.md) · [Credits and licenses](CREDITS.md)
