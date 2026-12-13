# 微信小游戏本地工程

本地研究用。无需 WebView，入口为打包后的 game.js。运行 npm ci、npm run extract，再按方向构建。

| 命令 | 微信开发者工具导入目录 |
| --- | --- |
| npm run build:wechat | .local/wechat-portrait |
| npm run build:wechat -- --landscape | .local/wechat-landscape |

每个目录独立包含 game.json、project.config.json、脚本和本地资源。项目配置使用 touristappid 占位，未登录、上传或提交审核。构建会重写生成的项目配置，需保留的个人配置请另存。若本机工具要求正式身份或 AppID，需要由项目方提供授权后再验证。不要将输出目录提交到 Git。

## 当前功能

单人模式共用网页端 TypeScript 核心、角色渲染器和多点触控输入。左右箭头切换地图并重置当前局，开始后左摇杆控制移动和朝向，右侧切换和射击。切后台清空输入，返回后需点继续。本地记住地图与静音。选图为简化界面。联机入口见下节。

- [Canvas 创建](https://developers.weixin.qq.com/minigame/dev/api/render/canvas/wx.createCanvas.html)规定第一次调用创建屏幕画布，其后用于离屏绘制。小游戏自行注入画布工厂。
- [窗口信息](https://developers.weixin.qq.com/minigame/dev/api/base/system/wx.getWindowInfo.html)用于计算安全区域和像素比，当前代码要求支持该方法的基础库。顶部另预留 44 个逻辑像素，待真机校准。
- 通过[本地文件读取](https://developers.weixin.qq.com/minigame/dev/api/file/FileSystemManager.readFileSync.html)读取压缩后的地图与动画，使用 [wx.createImage](https://developers.weixin.qq.com/minigame/dev/api/render/image/wx.createImage.html) 和[音频上下文](https://developers.weixin.qq.com/minigame/dev/api/media/audio/wx.createInnerAudioContext.html)加载本地素材。
- 使用[触摸事件](https://developers.weixin.qq.com/minigame/dev/api/device/touch-event/wx.onTouchStart.html)中的 changedTouches 标识多指输入。

## 微信与网页合作联机

在初始选图界面点“建房”使用当前地图和新手难度，或点“加入”输入网页显示的九位房间号。双方准备后，小游戏只上传本机触摸输入，使用服务端快照绘制。暂停、退房与重连复用网页会话。主动退出会结束双方对局，断线仅在原进程保留席位。

- [wx.connectSocket](https://developers.weixin.qq.com/minigame/dev/api/network/websocket/wx.connectSocket.html) 使用 SocketTask 和 boxhead-v1 子协议。默认地址 ws://127.0.0.1:5174/play 仅用于电脑本地模拟，手机回环地址不能连接电脑。构建时可通过 WECHAT_SOCKET 环境变量指定同一服务的 wss 地址，路径为 /play。真实环境的服务域名、证书、平台权限和网络可达性均未验证。勿将开发服务器直接暴露到公网。
- 点击“邀请”才调用 [wx.shareAppMessage](https://developers.weixin.qq.com/minigame/dev/api/share/wx.shareAppMessage.html)，携带 room 查询参数。通过 [启动参数](https://developers.weixin.qq.com/minigame/dev/api/base/app/life-cycle/wx.getLaunchOptionsSync.html) 和 [回到前台事件](https://developers.weixin.qq.com/minigame/dev/api/base/app/life-cycle/wx.onShow.html) 读取房间号，点“受邀”确认加入。邀请不能更改服务器地址。模拟测试仅记录分享参数，不发给联系人。
- 本地运行 npm run remake，再运行 python tests/wechat.py --online。测试用 wx 接口模拟层将两份构建分别接入真实本机房间服务，覆盖网页和小游戏互为房主、准备、操作、掉线恢复、切后台、退出以及邀请参数入房。

## 验证边界

两个版本都构建后运行 python tests/wechat.py。测试使用 Chromium Canvas2D 和模拟 wx 对象执行工程中的 game.js，检查两种尺寸、十八图、输入、音频调用、存储及前后台。未验证开发者工具导入、包体审核、真机纹理兼容性、音效听感、持续内存占用、微信真机联网或真实分享。脚本与资源字节数是本地统计，不代表平台最终包体。
