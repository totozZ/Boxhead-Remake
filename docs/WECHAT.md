# 微信小游戏本地工程

本地研究用。无需 WebView，入口为打包后的 game.js。运行 npm ci、npm run extract，再按方向构建。

| 命令 | 微信开发者工具导入目录 |
| --- | --- |
| npm run build:wechat | .local/wechat-portrait |
| npm run build:wechat -- --landscape | .local/wechat-landscape |

每个目录独立包含 game.json、project.config.json、脚本和本地资源。项目配置使用 touristappid 占位，未登录、上传或提交审核。构建会重写生成的项目配置，需保留的个人配置请另存。若本机工具要求正式身份或 AppID，需要由项目方提供授权后再验证。不要将输出目录提交到 Git。

## 当前功能

联机大厅及暂停页左上角的“音效 / 静音”切换本机声音，右上角百分比按钮依次切换 100%、75%、50%、25%，再回到 100%。静音时也能调整档位，取消静音后按所选音量播放。音量与静音分别保存在小游戏本机存储中，单机和联机共用，不随邀请或联机快照发送。

单人模式共用网页端 TypeScript 核心、角色渲染器和多点触控输入。左右箭头切换地图并重置当前局，开始后左摇杆控制移动和朝向，右侧切换和射击。切后台清空输入，返回后需点继续。本地记住地图与静音。选图为简化界面。联机入口见下节。

- [Canvas 创建](https://developers.weixin.qq.com/minigame/dev/api/render/canvas/wx.createCanvas.html)规定第一次调用创建屏幕画布，其后用于离屏绘制。小游戏自行注入画布工厂。
- [窗口信息](https://developers.weixin.qq.com/minigame/dev/api/base/system/wx.getWindowInfo.html)用于计算安全区域和像素比，当前代码要求支持该方法的基础库。顶部另预留 44 个逻辑像素，待真机校准。
- 通过[本地文件读取](https://developers.weixin.qq.com/minigame/dev/api/file/FileSystemManager.readFileSync.html)读取压缩后的地图与动画，使用 [wx.createImage](https://developers.weixin.qq.com/minigame/dev/api/render/image/wx.createImage.html) 和[音频上下文](https://developers.weixin.qq.com/minigame/dev/api/media/audio/wx.createInnerAudioContext.html)加载本地素材。
- 使用[触摸事件](https://developers.weixin.qq.com/minigame/dev/api/device/touch-event/wx.onTouchStart.html)中的 changedTouches 标识多指输入。

## 微信与网页合作联机

在初始选图界面点“难度”依次切换新手、进阶、专家、噩梦，分别从第 1、10、20、35 波开始。单机和建房共用本机保存的难度，首次进入默认新手。点“建房”使用当前地图和难度，或点“加入”输入网页显示的九位房间号。加入好友房间时遵循房间难度，保留本机偏好。准备前可在房间号上方核对地图、难度和起始波次。

在“加入”输入框中可以粘贴网页邀请链接、微信邀请标题或分组房号。确认后只使用提取出的九位房号，局域网玩家仍需事先选择相同主机。格式错误时显示“房号无效”，不会连接。

联机时从新分享卡片返回，先核对目标房号。点“取消”留在原房间，若已暂停，双方重新准备后继续。点“换房”先退出原房，再向当前服务申请加入目标房。房主换房会关闭原房，即使目标房已满或失效也无法撤回。同房邀请和无效房号不会触发换房。确认期间原房若已关闭，取消后可在结束页建新房或手动换房。

在选图页点“角色”切换 BON、BIND、BERT、BAMBO。进入联机大厅后，点蓝色的本人席位切换，另一侧显示队友。小游戏保存最近一次主动选择，单机和新加入的房间共用。恢复旧房间时优先使用服务端保留的角色。

在等待队友时，点中央的“取消准备”可撤回自己的准备并留在房间。开局前和结算后撤回可重新选角。暂停后等待续局时也能撤回，本局角色保持不变。队友断线时，仍在线的一方会看到服务器报告的保留倒计时。队友回来后双方重新准备。

双方准备后，小游戏只上传本机触摸输入，使用服务端快照绘制。暂停、退房与重连复用网页会话。网络连接失败时可点“重试”连接原主机。要改选局域网主机，先点“退出”。主动退出已连接的房间会结束双方对局。

小游戏进程重启后，选图界面的“回房”可恢复最近一次联机席位。核对房号和原主机，在同一个可信网络内点“确认”。恢复后双方重新准备。点“放弃”只清除本机记录。切换 Wi-Fi 后同一个私网地址可能指向另一台电脑，无法核实时请放弃恢复。

本机缓存房号、随机席位标识、原服务地址和保存时间，联机期间约每 10 秒更新一次。启动时丢弃超过 40 秒或地址校验不通过的记录。只有玩家确认后才连接原服务。服务端断线保留期仍为 30 秒，入口可见时座位也可能已过期。退出或会话结束会清除记录。缓存不可用时仍可在原进程内重连。

- [wx.connectSocket](https://developers.weixin.qq.com/minigame/dev/api/network/websocket/wx.connectSocket.html) 使用 SocketTask 和 boxhead-v1 子协议。默认地址 ws://127.0.0.1:5174/play 仅用于电脑本地模拟，手机回环地址不能连接电脑。构建时可通过 WECHAT_SOCKET 环境变量指定同一服务的 wss 地址，路径为 /play。真实环境的服务域名、证书、平台权限和网络可达性均未验证。勿将开发服务器直接暴露到公网。
- 点击“邀请”才调用 [wx.shareAppMessage](https://developers.weixin.qq.com/minigame/dev/api/share/wx.shareAppMessage.html)，携带 room 查询参数。通过 [启动参数](https://developers.weixin.qq.com/minigame/dev/api/base/app/life-cycle/wx.getLaunchOptionsSync.html) 和 [回到前台事件](https://developers.weixin.qq.com/minigame/dev/api/base/app/life-cycle/wx.onShow.html) 读取房间号，点“受邀”确认加入。邀请不能更改服务器地址。模拟测试仅记录分享参数，不发给联系人。
- 本地运行 npm run remake，再运行 python tests/wechat.py --online。测试用 wx 接口模拟层将两份构建分别接入真实本机房间服务，覆盖网页和小游戏互为房主、准备、操作、掉线恢复、切后台、退出以及邀请参数入房。模拟冷启动会销毁页面与连接，仅保留模拟存储，再验证确认回房、原席位弹药、继续对局与退出清理。

## 局域网选服

按 [本地联机说明](ONLINE.md) 启动电脑服务。手机和电脑接入可信的同一局域网，小游戏初始页点“局域网”，核对发现的电脑地址后点“使用”。若搜索超时或结果不符，点“输入”填写电脑的私网 IPv4 地址，再点“使用”。返回初始页后建房或加入。切换回构建时的服务器可用“默认”。选择只在本次运行有效，房间分享仅传房号，好友需要先选同一台电脑。

- [小游戏网络说明](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/network.html)和[局域网通信说明](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/mDNS.html)描述了同网段、非本机 IP 的连接条件。此处用局域网 WS 连接电脑 TCP 4174，不使用公网中转。
- [UDP 发送](https://developers.weixin.qq.com/minigame/dev/api/network/udp/UDPSocket.send.html)支持广播，[接收事件](https://developers.weixin.qq.com/minigame/dev/api/network/udp/UDPSocket.onMessage.html)提供来源地址。只在打开选服时广播带随机标识的短请求，最多两次，3 秒结束，收到匹配响应后只展示来源私网地址。没有向网络广播房间号或重连标识。
- [TCP 连接接口](https://developers.weixin.qq.com/minigame/dev/api/network/tcp/TCPSocket.connect.html)描述客户端连接，不能据此确认小游戏能作为 TCP 监听端。未验证小游戏 mDNS、两台手机无电脑直连、Android 和 iOS 的广播接收及权限差异。当前需要电脑运行本地服务。
- 通过回环地址实测 UDP、HTTP、WS。微信模拟测试使用合成的发现应答，将选定地址映射到本机测试服务。未向真实网络广播，未做跨设备测试。

## 验证边界

跨端模拟还会让一个连接继续接收心跳和大厅消息，同时丢弃二进制对局快照。检查客户端能提示同步中断，恢复原席位，再与网页玩家共同继续。实际 Wi-Fi 和移动网络切换仍需真机验证。

切后台时立即停止声音、清空摇杆和按键，并忽略后台新触摸。返回前台会按已收到的状态重绘场景，不补播后台音效。跨端测试模拟同时按住摇杆与射击后立即隐藏，再注入一次后台触摸，检查停止音频调用、弹药读数和暂停画布。

横竖屏构建后运行 python tests/wechat.py --compact 及 python tests/wechat.py --compact --online，使用 320×568 和 568×320 模拟非零安全边距与二倍像素密度。短屏菜单按上下状态栏之间的可用高度缩放，触点按同一比例换算。测试从实际画布变换计算按钮位置，检查文字边界并点击，覆盖选图、选角和联机恢复。具体屏幕缺口与微信右上角胶囊位置仍需真机校准。

连续游玩至少一秒后暂停，面板上方显示最近一轮的绘制 FPS、逻辑 Hz、帧间隔 P95 和平均绘制耗时。单机还显示每次逻辑更新耗时，联机在下方列出延迟、快照频率、缺帧、旧输入和重连次数。联机绘制由新快照触发，采样触控时不再重复绘制。没有高精度时钟时会退回毫秒级系统时钟，短操作测量精度有限。详见[帧率和耗时](ONLINE.md#帧率和耗时)。

两个版本都构建后运行 python tests/wechat.py。测试使用 Chromium Canvas2D 和模拟 wx 对象执行工程中的 game.js，检查两种尺寸、十八图、输入、音频调用、存储及前后台。未验证开发者工具导入、包体审核、真机纹理兼容性、音效听感、持续内存占用、微信真机联网或真实分享。脚本与资源字节数是本地统计，不代表平台最终包体。
