# Test Log

Automated and manual verification evidence. Allowed results: Blocked, Failed, N/A, NotRun, Passed.

<!-- project-plan-orchestrator:tests:start -->
<!-- Append new test records above the end marker. -->
## TR-20261215-001

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:27:55+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: a518b531ef397367352d905a5d2b81dbee904252 (dirty working tree)
- Work: W-001
- Command: ["python",".project-plan/planctl.py","check","--root","."]
- Exit code: 0
- Procedure: Execute the recorded command from the project root.
- Result: Passed
- Evidence: Recorded command exited with code 0.
- Links: W-001

## TR-20261215-002

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:33:21+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: a518b531ef397367352d905a5d2b81dbee904252 (dirty working tree)
- Work: W-002
- Procedure: npm test, npm run build:remake, npm run replay, npm run bench:routes, node tests/standalone.mjs, python tests/group.py, node tests/rooms-bench.mjs 8 1 4, npm run build:wechat, python tests/standalone.py, Vite 5174 + tests/{slots,coop,duel}.py
- Result: Passed
- Evidence: 145 tests, 18 maps, 2/3/4 Chromium contexts resumed and rematched, 32 loopback clients matched 160 frames each at >=24.97 Hz. Classic modes, WSS, simulated touch and network regressions passed. No WAN or hardware.
- Links: W-002

## TR-20261215-003

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:36:04+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: a21ae8ecdce4888edc3ec825ea85962c264ebad8 (dirty working tree)
- Work: W-003
- Command: ["python","-X","utf8","tests/playtest.py"]
- Exit code: 1
- Procedure: Execute the recorded command from the project root.
- Result: Failed
- Evidence: Recorded command exited with code 1.
- Links: W-003

## TR-20261215-004

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:36:26+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: a21ae8ecdce4888edc3ec825ea85962c264ebad8 (dirty working tree)
- Work: W-003
- Command: ["python","-X","utf8","tests/playtest.py"]
- Exit code: 0
- Procedure: Execute the recorded command from the project root.
- Result: Passed
- Evidence: Recorded command exited with code 0.
- Links: W-003

## TR-20261215-005

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:36:56+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: a21ae8ecdce4888edc3ec825ea85962c264ebad8 (dirty working tree)
- Work: W-003
- Command: ["python","-X","utf8","tests/playtest.py"]
- Exit code: 0
- Procedure: Execute the recorded command from the project root.
- Result: Passed
- Evidence: Recorded command exited with code 0.
- Links: W-003

## TR-20261215-006

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:46:58+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 0b995f492510aaad31ef297b0b2ecec86059f46f (dirty working tree)
- Work: W-005
- Command: ["python","-X","utf8","tests/departure.py"]
- Exit code: 1
- Procedure: Execute the recorded command from the project root.
- Result: Failed
- Evidence: Recorded command exited with code 1.
- Links: W-005

## TR-20261215-007

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:47:46+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 0b995f492510aaad31ef297b0b2ecec86059f46f (dirty working tree)
- Work: W-005
- Command: ["python","-X","utf8","tests/departure.py"]
- Exit code: 0
- Procedure: Execute the recorded command from the project root.
- Result: Passed
- Evidence: Recorded command exited with code 0.
- Links: W-005

## TR-20261215-008

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:51:17+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 7fa68cb7914334bdfc6014750b6c7aa8aa23f9e8 (dirty working tree)
- Work: W-006
- Command: ["python","-X","utf8","tests/loading.py"]
- Exit code: 0
- Procedure: Execute the recorded command from the project root.
- Result: Passed
- Evidence: Recorded command exited with code 0.
- Links: W-006

## TR-20261215-009

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:53:55+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 18958792a79b243ef9c23a14a2d9c101baea6668 (dirty working tree)
- Work: W-007
- Command: ["python","-X","utf8","tests/browsers.py"]
- Exit code: 1
- Procedure: Execute the recorded command from the project root.
- Result: Failed
- Evidence: Recorded command exited with code 1.
- Links: W-007

## TR-20261215-010

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:54:45+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 18958792a79b243ef9c23a14a2d9c101baea6668 (dirty working tree)
- Work: W-007
- Command: ["python","-X","utf8","tests/browsers.py"]
- Exit code: 1
- Procedure: Execute the recorded command from the project root.
- Result: Failed
- Evidence: Recorded command exited with code 1.
- Links: W-007

## TR-20261215-011

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:55:34+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 18958792a79b243ef9c23a14a2d9c101baea6668 (dirty working tree)
- Work: W-007
- Command: ["python","-X","utf8","tests/browsers.py"]
- Exit code: 0
- Procedure: Execute the recorded command from the project root.
- Result: Passed
- Evidence: Recorded command exited with code 0.
- Links: W-007

## TR-20261215-012

- Date: 2026-12-15
- Timestamp: 2026-12-15T11:57:37+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 870491e49e89e440d13e381e37249e90d57a1920 (dirty working tree)
- Work: W-008
- Command: ["python","-X","utf8","tests/playtest.py"]
- Exit code: 0
- Procedure: Execute the recorded command from the project root.
- Result: Passed
- Evidence: Recorded command exited with code 0.
- Links: W-008

## TR-20261215-013

- Date: 2026-12-15
- Timestamp: 2026-12-15T12:14:08+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 2f86a2de6eb54e48414ab4364a7fb41c2efb7f63 (dirty working tree)
- Work: W-004
- Procedure: Windows, cloudflared 2026.12.0, node .local/host/game.cjs --playtest --public --no-browser, OPEN, Chromium 同机四上下文通过公网 HTTPS 邀请入房，暂停刷新 P4，续局、退出、回车停服
- Result: Passed
- Evidence: 未带访问码 403，入口 200；WSS 四席同房，P1 样本 214 ms、25 Hz、缺帧 0。关服后原入口 /health 响应 530。仅验证公网路径，未测异地设备。
- Links: W-004

## TR-20261215-014

- Date: 2026-12-15
- Timestamp: 2026-12-15T12:53:13+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: b7229d050d68198a6c3c95406e2459fa4dab2b75 (dirty working tree)
- Work: W-009
- Command: ["python","-X","utf8","tests/latency.py"]
- Exit code: 0
- Procedure: Execute the recorded command from the project root.
- Result: Passed
- Evidence: Recorded command exited with code 0.
- Links: W-009

## TR-20261215-015

- Date: 2026-12-15
- Timestamp: 2026-12-15T12:56:12+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: b7229d050d68198a6c3c95406e2459fa4dab2b75 (dirty working tree)
- Work: W-009
- Command: ["python","-X","utf8","tests/browsers.py"]
- Exit code: 0
- Procedure: Execute the recorded command from the project root.
- Result: Passed
- Evidence: Recorded command exited with code 0.
- Links: W-009

## TR-20261215-016

- Date: 2026-12-15
- Timestamp: 2026-12-15T12:58:40+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: f1bae498001c6bdf628b2996c9b7035b7b39452b (dirty working tree)
- Work: W-004
- Command: ["python","-X","utf8","tests/host_direct.py"]
- Exit code: 0
- Procedure: Execute the recorded command from the project root.
- Result: Passed
- Evidence: Recorded command exited with code 0.
- Links: W-004

## TR-20261215-017

- Date: 2026-12-15
- Timestamp: 2026-12-15T18:01:52+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: eab7a31f0333a2037076402111a925f66a391b18 (dirty working tree)
- Work: W-010
- Procedure: npm test、npm run build:remake、python tests/latency.py、weak_network.py、browsers.py、playtest.py
- Result: Passed
- Evidence: 152 项通过，模拟往返 502 ms 首动 26.4 ms，暂停一致。变向 67 和 71 次有效移动，弱网重连、三引擎四席及内测入口通过。
- Links: W-010

## TR-20261215-018

- Date: 2026-12-15
- Timestamp: 2026-12-15T18:04:21+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: e1b395117c96baa43b1d6747e1c14b12e563dab4 (dirty working tree)
- Work: W-010
- Procedure: npm test、npm run build:remake、5174 上 python tests/pistol.py、slots.py、audio.py 及 browsers.py
- Result: Passed
- Evidence: 153 项通过，单发 1/1、连发 4/4 自然结束，间隔 316、317、332 ms，录音峰值 0.8424。十槽、静音和三引擎四席通过。
- Links: W-010

## TR-20261215-019

- Date: 2026-12-15
- Timestamp: 2026-12-15T18:07:41+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 4b9de2a0aefd25946bd3f79e727df778b53f8212 (dirty working tree)
- Work: W-010
- Procedure: npm test、npm run build:remake、npm run replay、node tests/standalone.mjs，python tests 下 field_view、touch、browsers、group、coop、duel 和 latency 脚本
- Result: Passed
- Evidence: 153 项、18 图、回环 HTTPS/WSS、三引擎四席、2～4 人重赛、本地合作和对战通过。三端同位置截图 .local/w010-*.png，六尺寸触控、模拟安全区和旋转通过。模拟抖动镜头跳幅 P95 3px。
- Links: W-010

## TR-20261215-020

- Date: 2026-12-15
- Timestamp: 2026-12-15T18:59:51+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 31e2dc19d264ebc9120214a39e4d454b56223827 (dirty working tree)
- Work: W-011
- Procedure: Windows Playwright WebKit 四席独立服务回环，AUDIO_BROWSER=webkit 运行 python tests/mixed_audio.py
- Result: Failed
- Evidence: 该引擎无 AudioContext。1.2 秒混合播放，连续两次暂停前 UZI 自然结束 0 和 8 次，前者未达 7 次。HTML 媒体时间偶尔停在 0，无法确认真机情况。
- Links: W-011

## TR-20261215-021

- Date: 2026-12-15
- Timestamp: 2026-12-15T19:03:14+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 31e2dc19d264ebc9120214a39e4d454b56223827 (dirty working tree)
- Work: W-011
- Procedure: npm test、npm run build:remake、5174 回环 python tests/pistol.py、mixed_audio.py（Chromium 和 Firefox）、slots.py、browsers.py、loading.py，独立服务 Chromium 强制 audio_fallback.py
- Result: Passed
- Evidence: 156 项。Chromium 音频时钟就绪后手枪单发 1/1、连发 4/4，UZI 8/8 和 16/16，自然结束与消耗一致，UZI 峰值 0.599 和 0.637。四席混合播放暂停前 Chromium 和 Firefox 各结束 11 和 23 次，未重启，静音续局通过。Chromium 禁用 Web Audio 冷启动 8/8 和 15/15。三引擎四席操作及十槽通过。
- Links: W-011

## TR-20261216-001

- Date: 2026-12-16
- Timestamp: 2026-12-16T15:26:42+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 038bbffd951d5863b455221f98a02b492b1d39a1 (dirty working tree)
- Work: W-011
- Procedure: Windows Playwright WebKit 独立服务运行 tests/audio_fallback.py，另用 AUDIO_STALL=1 模拟首声时钟不走
- Result: Failed
- Evidence: 中间方案原通道恢复曾有 8 次只结束 7 次。早期切换通道方案一次模拟故障高速档触发 15 次仅结束 12 次，最长 659 ms。并行运行时还出现短至 67 ms 的异常结束。增加时长下限、限制只切换到预热通道并回收失效通道后另测。
- Links: W-011

## TR-20261216-002

- Date: 2026-12-16
- Timestamp: 2026-12-16T15:28:55+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 038bbffd951d5863b455221f98a02b492b1d39a1 (dirty working tree)
- Work: W-011
- Procedure: Windows Playwright WebKit 26.4 本地独立服务，AUDIO_BROWSER=webkit 运行 tests/audio_fallback.py，AUDIO_STALL=1 和 0 交替各三轮，每轮单人冷启动两档
- Result: Passed
- Evidence: 最终版正常 70/70 自然结束，最长 358 ms。模拟首声时钟停住 70/70 自然结束，合计 8 次换通道（含 6 次注入），最长 497 ms，两组均无忙通道重启。仅媒体事件和时钟，未测 Safari 实机。
- Links: W-011

## TR-20261216-003

- Date: 2026-12-16
- Timestamp: 2026-12-16T15:30:17+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 038bbffd951d5863b455221f98a02b492b1d39a1 (dirty working tree)
- Work: W-011
- Procedure: npm test、npm run build:remake、python tests/pistol.py、独立服务三引擎 tests/mixed_audio.py、Chromium AUDIO_STALL=1 tests/audio_fallback.py。本轮另跑 browsers.py、slots.py、loading.py、latency.py
- Result: Passed
- Evidence: 158 项单测和构建通过。Chromium 录音手枪 1/1、4/4 和 UZI 8/8、16/16，UZI 峰值 0.587、0.602。四席混音暂停前 Chromium 结束 11 次、Firefox 22 次、WebKit 两轮 11 和 10 次，均无播放中重启，静音续局通过。Chromium 注入停顿后 8/8 和 15/15。三引擎四席操作、十槽、加载、模拟 500 ms RTT 和抖动通过。
- Links: W-011

## TR-20261216-004

- Date: 2026-12-16
- Timestamp: 2026-12-16T15:40:42+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 9ed177cc87e72f6cd14de4d6944d76c252ad819c (dirty working tree)
- Work: W-012
- Procedure: npm test，python tests/touch.py 和 tests/wechat.py
- Result: Failed
- Evidence: 初版新增对战单测缺少伙伴出生点，已修正测试地图。六张角色卡在 568×320 横屏造成面板溢出，微信模拟器原四角色轮换不再回到首位。保留历史失败记录，修正后另测。
- Links: W-012

## TR-20261216-005

- Date: 2026-12-16
- Timestamp: 2026-12-16T15:42:19+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 9ed177cc87e72f6cd14de4d6944d76c252ad819c (dirty working tree)
- Work: W-012
- Procedure: npm test、npm run build:remake、npm run build:wechat、npm run test:bundles。运行 tests/mutants.py，ENGINE 分别选择 chromium、firefox、webkit，另跑 characters.py、settings.py、slots.py、touch.py、online.py、browsers.py、wechat.py。
- Result: Passed
- Evidence: 162 项单测通过，包含经典模式隔离、突进预警与受击打断、墙体、破甲和快照。网页和微信构建及资源核对通过。三引擎分别开四席异变回环房，各房在 114、114、115 帧的四份怪物数组相同，含 runner、shell、zombie。六角色渲染不同，六种触控模拟尺寸同排显示。原有四席、双人重连重赛、十槽、设置和微信横竖屏模拟通过。桌面与手机模拟选角截图及人工摆放的怪物对照画面仅存 .local。
- Links: W-012

## TR-20261216-006

- Date: 2026-12-16
- Timestamp: 2026-12-16T15:57:28+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: fbdf749f302b062c5918c88f9ecf9758f75ad3c3 (dirty working tree)
- Work: W-013
- Procedure: npm test、npm run build:remake、build:wechat、test:bundles、node --experimental-transform-types tests/mutant-waves.mjs。tests/mutants.py 默认与 MUTANT_LEVEL=5（ENGINE 分别为 chromium、firefox、webkit），另跑 characters.py、touch.py、settings.py、slots.py、browsers.py、wechat.py、online.py。
- Result: Passed
- Evidence: 164 项单测和双平台构建、资源核对通过。18 图各 1100 帧，四静止保护席均观察到五种怪和 Rally，最多 58 个敌人。异变首波四席第 114 帧一致。第 10 波三引擎各房四席于 151、152、153 帧分别一致，含 herald。八角色画面、六种触控尺寸、十槽、联机重连重赛、微信模拟通过。画面对照使用本地人工摆放场景，未测公网真机。
- Links: W-013

## TR-20261216-007

- Date: 2026-12-16
- Timestamp: 2026-12-16T20:29:18+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: debfa5d3bb3767870362a8adc3c868f12bbed9a4 (dirty working tree)
- Work: W-015
- Procedure: node --experimental-transform-types tests/mutant-waves.mjs
- Result: Failed
- Evidence: 第二个普通名额被替换后第18图1100帧没有观察到鼓舞加速，164项单测通过。
- Links: W-015

## TR-20261216-008

- Date: 2026-12-16
- Timestamp: 2026-12-16T20:31:55+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: debfa5d3bb3767870362a8adc3c868f12bbed9a4 (dirty working tree)
- Work: W-015
- Procedure: python tests/siege.py 和 MUTANT_LEVEL=5 的 tests/mutants.py
- Result: Failed
- Evidence: 初测第1图单人9.2秒阵亡未到暂停，四人恢复后只等6.3秒尚未进入落石判伤。改用第18图单人撤离和延长联机观察。
- Links: W-015

## TR-20261216-009

- Date: 2026-12-16
- Timestamp: 2026-12-16T20:32:14+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: debfa5d3bb3767870362a8adc3c868f12bbed9a4 (dirty working tree)
- Work: W-015
- Procedure: npm test, build:remake, replay, node --experimental-transform-types tests/mutant-waves.mjs, Chromium siege.py, MUTANT_LEVEL=5 mutants.py, coop/slots/touch.py
- Result: Passed
- Evidence: 168单测、18图回放与六类敌人1100帧通过。单人双人第18图截图，四席第1图121帧暂停、P4刷新续局、两招判伤帧同步、团灭重赛、十槽和六尺寸触控通过。
- Links: W-015

## TR-20261216-010

- Date: 2026-12-16
- Timestamp: 2026-12-16T20:42:00+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 1743f5a847fe5d8b6c2d811dd1ed29ecd0960fff (dirty working tree)
- Work: W-014
- Procedure: tests/growth.py 首轮增加自然团灭重赛检查
- Result: Failed
- Evidence: 通过选四席、P4回房再离席与超时三人续局，但静止75秒未等到再来一局。专用测试房改在第二波四只敌人后注入团灭。
- Links: W-014

## TR-20261216-011

- Date: 2026-12-16
- Timestamp: 2026-12-16T20:45:13+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 1743f5a847fe5d8b6c2d811dd1ed29ecd0960fff (dirty working tree)
- Work: W-014
- Procedure: npm test 与 build:remake、build:wechat、test:bundles、replay，node --experimental-transform-types tests/growth-bench.mjs 及 mutant-waves.mjs，standalone.mjs、standalone.py、menu、slots、latency、browsers、growth-live、mutants、growth.py。测试服构建步骤见 W-014
- Result: Passed
- Evidence: 173 项单测，18 图、六类怪、三端资源、WSS、三引擎四席和模拟弱网通过。生产构建四人超级异变开局和暂停，专用测试四席脚本首波清场、点击和键盘、P4 刷新离席、超时、三席第二波与注入团灭重赛通过。本地双倍速单人1008帧和双人1122帧清场，选卡后无移动开火残留。64个定波场景及48局有限帧数模拟，Boxy单人仍止于第二波。
- Links: W-014

## TR-20261216-012

- Date: 2026-12-16
- Timestamp: 2026-12-16T21:04:40+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: e73594fee324b38ed09b9aee679110e1d7567383 (dirty working tree)
- Work: W-016
- Procedure: npm test 初测
- Result: Failed
- Evidence: 170/173。初稿同时降低生命增量，两项生命断言失败，伤害断言仍为旧值。保留原生命、移速、射程单次收益，更新输出预期。
- Links: W-016

## TR-20261216-013

- Date: 2026-12-16
- Timestamp: 2026-12-16T21:06:13+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: e73594fee324b38ed09b9aee679110e1d7567383 (dirty working tree)
- Work: W-016
- Procedure: npm test，build:remake，build:wechat，test:bundles，replay，tests/slots.py、field-order.py、growth.py，node --experimental-transform-types tests/growth-bench.mjs
- Result: Passed
- Evidence: 177项单测，含十波5次选卡、三种异变入口顺序、58节点。18图回放、三端构建资源检查、Chromium数字键与触控放墙、经典十槽通过。脚本单人1238帧、双人1777帧清首波。四席脚本选卡、暂停、重连、离席、超时、注入团灭重赛通过。64个定波及48局连续模拟。
- Links: W-016

## TR-20261216-014

- Date: 2026-12-16
- Timestamp: 2026-12-16T21:57:39+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 9405c9900445ee2daa5c625dc58439cec7d0048c (dirty working tree)
- Work: W-017
- Procedure: 旧版单次授权临时公网，Chromium 本机房主复制后新上下文 HTTPS 进房，回车停服
- Result: Failed
- Evidence: 房主就绪后访客连续三次 ERR_CONNECTION_CLOSED，未进入页面。回车后隧道已退出，测试管道保持打开时 Node 等待超时。旧邀请另测 TLS 失败和 HTTP 530。
- Links: W-017

## TR-20261216-015

- Date: 2026-12-16
- Timestamp: 2026-12-16T22:09:12+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 9405c9900445ee2daa5c625dc58439cec7d0048c (dirty working tree)
- Work: W-017
- Procedure: 授权临时公网实测，检查隧道注册、HTTPS 自检、失败换域名和退出，另以首查等待 12 秒及 62 秒比较
- Result: Failed
- Evidence: 可注册中转节点，但新域名 HTTPS 多次 ECONNRESET，偶发 ABORT_ERR，换域名仍失败。未到公网 WSS 和入房。未发出错误邀请，复核 cloudflared 及带 --public 的服务均为零。未更改机器网络配置。
- Links: W-017

## TR-20261216-016

- Date: 2026-12-16
- Timestamp: 2026-12-16T22:09:39+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 9405c9900445ee2daa5c625dc58439cec7d0048c (dirty working tree)
- Work: W-017
- Procedure: tests/standalone.py 共享连接层回归
- Result: Failed
- Evidence: 微信模拟器首次握手失败后未出现原有的手动重试，tests/wechat.py:147 超时。将新增自动握手重试改为仅网页主动开启，保留微信行为。
- Links: W-017

## TR-20261216-017

- Date: 2026-12-16
- Timestamp: 2026-12-16T22:11:27+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 9405c9900445ee2daa5c625dc58439cec7d0048c (dirty working tree)
- Work: W-017
- Procedure: npx tsc、npm test、网页与微信双构建、test:bundles、standalone.mjs、loading、host_direct、playtest、latency、browsers、bench:rooms
- Result: Passed
- Evidence: 179 项通过。回环 HTTPS/WSS 与模拟公网故障重试、换域名、错误实例拒绝、短邀请、冷启动重试、停服和三引擎四人通过。大厅 777401 B（注入一次 502）。模拟 500ms RTT 首绘 12.5ms，抖动下 24 次起停发送中位 11.0ms、P95 16.2ms。8 房 16 客户端最慢 24.98Hz，服务端 tick P95 2.53ms。非异地结果。
- Links: W-017

## TR-20261216-018

- Date: 2026-12-16
- Timestamp: 2026-12-16T22:12:44+08:00
- Environment: Windows 11; Python 3.14.5; AMD64
- Revision: 9405c9900445ee2daa5c625dc58439cec7d0048c (dirty working tree)
- Work: W-017
- Procedure: 网页重试独立开关后重跑 python -X utf8 tests/standalone.py
- Result: Passed
- Evidence: 30.12 秒席位过期，六个尺寸触控，微信双构建横竖屏模拟，丢包、重复及延时、重连、闲置流量、网页匹配画面、暂停、刷新、重赛、退出均通过。无真机或异地结论。
- Links: W-017

<!-- project-plan-orchestrator:tests:end -->
