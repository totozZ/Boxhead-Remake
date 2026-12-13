# BOXHEAD REMAKE

本地研究原型。当前可玩的是 **18 张单人地图**的连续波次，第二波开始出现恶魔。开始或暂停时可选择 SWAT、Bond、GIJOE、Bambo。更新第三槽资源后请重新执行 npm run extract。原有网页说明见 [参考版 README](docs/REFERENCE_README.md)。本地生成的资源和构建产物请勿公开分发。

## 启动

已验证 Node 24、Python 3 和 Java 26。FFDec 随仓库提供。在项目根目录运行以下命令。

```sh
npm ci
npm run extract
npm run remake
```

打开 [独立游戏](http://127.0.0.1:5174/)，点击开始或按 Enter。首次启动或提取脚本更新后需要运行 npm run extract。平时只需最后一条命令。另开终端运行 `npm run dev -- --host 127.0.0.1`，在 [原版参考](http://127.0.0.1:5173/) 选择 Solo Play。

- 开局与结算面板可选新手、进阶、专家、噩梦（从第 1、10、20、35 波开始），可切换半速、正常、双倍速及恶魔开关。设置随链接和重开保留。高难度只提供已实现的升级。[试玩噩梦档](http://127.0.0.1:5174/?room=18&difficulty=3)。
- 在开局或暂停面板调节音效音量和静音，浏览器允许本地存储时跨地图、刷新保留。
- 顶部显示总分与连杀倍率，黄条耗尽后倍率下降。底栏显示下一项升级条件。暂停和结束时可查看本局最高倍率、累计击杀和生存时间。
- 开始、暂停或结束时可选图，切图会新开一局。默认 Forest Box，也可直接进入 [Tight 2](http://127.0.0.1:5174/?room=13)、[Thin Line](http://127.0.0.1:5174/?room=15)、[The Strips](http://127.0.0.1:5174/?room=17) 或 [Big One](http://127.0.0.1:5174/?room=18)。R 在当前地图重开。
- 开始或按 P 暂停时可勾选「八方向等速」。默认保留原版斜向加速，同页重开保留选择。
- 默认开启「随机散射」，手枪与 UZI 的偏角影响实际命中。第三槽沿用固定扇形。开始或暂停时可关闭。普通命中只保留枪声，敌人死亡才叫。开发环境可查看[固定散射回放](http://127.0.0.1:5174/?replay=2337&spread=1)。
- 方向键或 WASD 移动，松开保持朝向。空格或 / 点射。开局在狭窄通道内，先留意上、下两端。
- 最高倍率达到 ×3 后手枪可长按，×5 后按 2 切到 UZI，×10 后按 3 切到霰弹枪，按 1 切回。[进阶开局](http://127.0.0.1:5174/?difficulty=1) 已解锁前三槽。解锁 UZI 后，走到补给箱所在格可补充弹药或生命。逗号、句号也可切换。
- P 暂停或继续，R 重新开始。切出窗口自动暂停。首波 10 只，清场后会自动进入下一波。开发服务器可[回放到第二波](http://127.0.0.1:5174/?replay=2436)或[直接接管恶魔交手](http://127.0.0.1:5174/?replay=2716)。

## 验证与继续开发

`npm test` 运行单元测试。`npm run replay` 在提取后重放固定输入，使用 Node 24 的实验性 TypeScript 转换。`npm run build:remake` 生成本地独立版 dist-remake，需先提取资源。`npm run build` 保留参考站点构建。

[开发总指令](docs/PLAN.md) · [进度](docs/PROGRESS.md) · [仓库审计](docs/REPOSITORY_AUDIT.md) · [路线图](docs/ROADMAP.md) · [版权与发布](docs/COPYRIGHT.md)

## 同图逐帧对照

本机完成资源提取后，另装 Python Playwright 和 Chromium（`python -m pip install playwright`、`python -m playwright install chromium`），执行 `npm run test:reference`。脚本在隔离浏览器中以本地 Ruffle 加载内存里的采样副本，拦截页面请求，只提供本地文件。记录保存在 `.local/forest-reference.json`。测试按玩家控制更新次数对齐，检查第 12 图八方向移动、贴墙、转向、动作帧和更新后的手枪定位点，不测墙钟时间、实际开火或画面像素。
