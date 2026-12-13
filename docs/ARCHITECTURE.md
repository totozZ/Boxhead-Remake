# 技术架构

参考入口走根 index.html、src/main.ts 和 public。独立入口走 apps/remake、vite.remake.ts 和 .local/web。两者分别构建，防止混入对方素材。首次启动前运行 npm run extract。

当前选 Canvas 2D。640×480 视口、固定地面和少量方向帧可直接使用变换矩阵、纹理填充和缓存画布，易于逐帧检查。PixiJS 的图集批处理适合后续大量精灵，需实测包体、纹理上传和平台适配成本。Phaser 提供场景和输入管理，现阶段仍需单独实现 AS2 帧序和 XSI 合成。暂不引入完整引擎。没有移动端性能结论。

- core.ts 只接收格坐标、输入和种子，输出状态和当帧音效 ID。默认每步 40 ms，慢速 80 ms，快速 20 ms。合作局 Game.step 同时接收两份输入，按 P1、P2 顺序更新 PlayerState，共享地图与波次。碰撞、距离场、出生和计分暂放在 Game 内。
- render.ts 负责资源解析、按动作方向帧缓存角色、地面预绘与遮挡层排序。浏览器 DOMMatrix、Image 和音频对象仅在适配端使用。
- main.ts 将按键边沿与持续状态分开，失焦清空输入。requestAnimationFrame 每次最多补算 200 ms，和原版丢帧策略不同。结束后继续播死亡动作，再显示结果。
- 资源格式与映射见 ASSET_MANIFEST.md、AS_TO_TS_MAPPING.md。平台层拆分时优先定义图像、声音、时钟和输入接口，保持核心可在 Node 独立回放。
