# 仓库审计 · 2026-12-12

## 输入与证据

初始 Git 索引中 decompiled_src 和 decompiled_clean 各有 184 个 AS 文件，路径一一对应，仅 15 个字节一致。清理版有 5 个空脚本，含根时间轴第 40、60 帧。decompiled_texts 共 145 个文本文件。src 有 7 个文件，tests 有 2 个测试文件，public 有 13 个文件，tools 有 79 个文件。保留 decompressed.swf，实际提取使用根目录 Boxhead_2Play.swf，与 public 副本 SHA-256 同为 34FF145D96891DDEA20278700C8B1FB6FD6273CA0E71B73D8BDF0DF183FDBECE。

FFDec 26.2.1 的 swf2xml 确认 SWF 8、ZLIB、640×480、63 帧、50 FPS。顶层包括 374 个 DefineSprite、141 个 DoInitAction、31 个 DefineSound、160 个 UnknownTag。AS2 类、DoAction、MovieClip 和 registerClass 指向 AVM1。未知标签未定性。

用 FFDec 再导出脚本时出现 Invalid property index（PopItem、ToIntegerActionItem）。Screen_Debrief_Winner.as 从原始 2707987 字节变为清理版 78 字节。清理过程和动态属性不可仅凭文件数认定完整。角色数据 755 的新导出与清理版 SHA-256 同为 EFC101C78C4AF50F8D18EE12042B8831C3EAC753E7CD027AD66581C2E236FC3D。

## 执行路径

1. 根时间轴 frame_1 设置产品信息，10、21、50 帧处理加载和过渡，frame_62 停止。Main 绑定 CMain，onEnterFrame 调用 Process。CScreen_Collection 管理介绍、菜单、单人/合作/对战选图、加载和结算。CMain 动态挂载 World。
2. CMain.ProcessFrames 以 getTimer 累积毫秒，默认 CSaveData._GameSpeed 为 1，世界帧率为 25 × 速度，零值走 0.5 分支。原版每次回调最多推进一帧。CWorld.Process 先处理暂停，再更新实体、升级、HUD 和 tick。CThing_Collection 先清理删除队列，再枚举实体和重启导航。AVM1 枚举顺序未实测。
3. 18 个 ROOM_Single_* 链接包含 _Size、地面、Piece、World_Init 标记。CWorld_Init 将局部点转换到世界，玩家和僵尸取格心。CMap_Cell 每格 32 像素。CWorld_Init_Piece 将地面、贴花遮罩与 _Cover 分离。地图 125 的尺寸由 98 号实例缩放得到。碰撞来自 124 内的 74，不能按图片轮廓猜测。
4. CThing_Creature_Player 每轴按键乘 0.16，半径 0.45，玩家地图碰撞使用半径的 0.85。CMap_Collide 分别处理 Mapwho 和地图修正。僵尸寻找最近玩家，CMap_Cell.Nav_Direction 结合相邻标记、距离及转向选格。攻击动画结束作用于相邻格，再休眠 10 帧。
5. CThing_Weapon.Update 分按下、释放、持续三类。Pistol 初始非自动，冷却 8 帧、伤害 26。Shot_Bullet 在初始化时用 Collide_Line 判定，查询半径 0.04、步长 1、射程 8 格，视觉寿命 2 帧。Affect_Bullet 扣血。CUpgrades 从首波 10 只、生成计数 25 起步，后缀递减判断，等级提升改变数量、速度与间隔。AS random 和 CRandom 的调用序列尚未复原。
6. 755 的 DoAction 存储 XSI 多朝向模型与帧序列。CDrawPrimitive_XSI_DI 组合伙伴模型、材质矩阵、轮廓、明暗和阴影，缓存位图。CSound 管理声音，开火及受伤等由实体触发。脚本中的多种 Hit 后缀与导出音频不完全同名，需要实测映射。
7. 原版 CInput 和 CSaveData 分离两组按键，合作与死亡竞赛共用世界。现有 src/main.ts 协调 RuffleHost、UIManager、KeyMappingManager、NetworkManager，PeerJS 通过 WebRTC 传输画面和控制消息。既有测试只覆盖映射和协议。保留参考入口、键位资料、Vite 和 Vitest，独立运行时不导入旧网络或 Ruffle。
8. 授权与自动部署风险见 [COPYRIGHT.md](COPYRIGHT.md)。未执行推送或发布。
