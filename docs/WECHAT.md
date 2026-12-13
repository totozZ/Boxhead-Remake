# 微信小游戏本地工程

本地研究用。无需 WebView，入口为打包后的 game.js。运行 npm ci、npm run extract，再按方向构建。

| 命令 | 微信开发者工具导入目录 |
| --- | --- |
| npm run build:wechat | .local/wechat-portrait |
| npm run build:wechat -- --landscape | .local/wechat-landscape |

每个目录独立包含 game.json、project.config.json、脚本和本地资源。项目配置使用 touristappid 占位，未登录、上传或提交审核。构建会重写生成的项目配置，需保留的个人配置请另存。若本机工具要求正式身份或 AppID，需要由项目方提供授权后再验证。不要将输出目录提交到 Git。

## 当前功能

单人模式共用网页端 TypeScript 核心、角色渲染器和多点触控输入。左右箭头切换地图并重置当前局，开始后左摇杆控制移动和朝向，右侧切换和射击。切后台清空输入，返回后需点继续。本地记住地图与静音。选图为简化界面，未接入微信网络、分享和在线邀请。

- [Canvas 创建](https://developers.weixin.qq.com/minigame/dev/api/render/canvas/wx.createCanvas.html)规定第一次调用创建屏幕画布，其后用于离屏绘制。小游戏自行注入画布工厂。
- [窗口信息](https://developers.weixin.qq.com/minigame/dev/api/base/system/wx.getWindowInfo.html)用于计算安全区域和像素比，当前代码要求支持该方法的基础库。顶部另预留 44 个逻辑像素，待真机校准。
- 通过[本地文件读取](https://developers.weixin.qq.com/minigame/dev/api/file/FileSystemManager.readFileSync.html)读取压缩后的地图与动画，使用 [wx.createImage](https://developers.weixin.qq.com/minigame/dev/api/render/image/wx.createImage.html) 和[音频上下文](https://developers.weixin.qq.com/minigame/dev/api/media/audio/wx.createInnerAudioContext.html)加载本地素材。
- 使用[触摸事件](https://developers.weixin.qq.com/minigame/dev/api/device/touch-event/wx.onTouchStart.html)中的 changedTouches 标识多指输入。

## 验证边界

两个版本都构建后运行 python tests/wechat.py。测试使用 Chromium Canvas2D 和模拟 wx 对象执行工程中的 game.js，检查两种尺寸、十八图、输入、音频调用、存储及前后台。未验证开发者工具导入、包体审核、真机纹理兼容性、音效听感、持续内存占用或联网。脚本与资源字节数是本地统计，不代表平台最终包体。
