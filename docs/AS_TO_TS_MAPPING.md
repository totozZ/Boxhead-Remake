# ActionScript 到 TypeScript

路径以 decompiled_clean/scripts/__Packages 与 src/remake 为基准。

|来源|目标|当前差异|
|---|---|---|
|CMain、World/CWorld|main.ts、core.ts Game.step|固定默认速度，补帧策略不同，无多页面流程|
|State_PlayerControl、CDrawPrimitive_XSI_Animation|Game.step、tests/reference.mjs|切换动作从 0 开始，连续动作每次加 0.32 后取余。第 12 图八方向移动及更新后定位点通过 Ruffle 对照，实际开火顺序待测|
|CThing_Object_Barrel、CThing_Effect_Explosion、CThing_Affect_Explosion|Game.detonate、Renderer.stamp|默认伤害分档与范围来自脚本，整格阻挡和同帧连锁为近似|
|CThing_Object_Wall|Game.damageWall、advanceWalls、routes|伤害分帧与淡出已接，隔断时破墙寻路为近似，未接烟尘|
|World/CHud、CUpgrades.mMultiplierTickRatio|Game.awards、comboRatio、ScoreEffects、main.ts|12 位分数、飞分、升级通知。改用逻辑帧计时，结算布局独立实现|
|CSound、CScreen_Debrief、CScreen_SelectWorld|audio.ts、main.ts|音效混音、菜单选择和结算。点击统一用 564，未接空间衰减或音乐|
|CUpgrades.SetDifficulty、CScreen_SelectWorld、CMain.State_InitWorld|GameOptions、Game.beginWave、main.ts|四档初始等级及倍率、恶魔、三档速度。非默认速度的生成时序待原版实测|
|CWorld.Spawn_ValidPosition_Close、KeepDistance、State_Respawn|Game.partnerSpawn、control、fallen|合作同屏距离限制 19×13 格，重生点等距时使用素材顺序，保护期与镜头待对照|
|World/Init、Map/CMap_Cell|tools/extraction/extract.py、Game.wall|已接 18 张单人图与两类敌人。96 号标记供合作出生，13 图南边界待对照|
|Thing/Creature/CThing_Creature_Player|Game.step、move、mapFree|每轴 0.16、200 HP、回血已接入。整体移动优先，X、Y 回退与三轮推开，枚举顺序待对照|
|Thing/Weapon、Shot、Affect|Game.fire、trace|手枪、UZI、霰弹枪，闪光使用发射帧的 XSI 定位和双层贴图，按动画定位出射，格线遍历与圆形相交。原脚本 CThing_Shot_Bullet 在 Collide_Line 后才应用随机位移。本版可选在判定前按发随机偏角，击退采用平面近似|
|CThing_Creature_Zombie、CMap_Navigation|Game.pursue、routes|距离场、目标格预留、攻击与休眠。未逐句复现转向、入场、受击状态|
|CThing_Creature_Player.MimicItem、GetWeaponPosition|render.ts groups、extract.py origins|4、5、6、7、9 复用空手动作，8、0 使用独立 XSI。五套动画共 400 个标记检查|
|CThing_Object_Barrel、Wall、Mine、ChargePack|Game.place、advanceDevices、extraEffects|格心放置、归属、倒计时与地形重建。整格碰撞下允许放置者离开一次，封闭格拒绝放置，属于独立版防卡死规则|
|CThing_Shot_Grenade、ClusterShell、Rocket、Railgun、CThing_Effect_Explosion|Game.advanceFlights、trace、burst、explode|松键计时用逻辑帧替代 getTimer。平面碰撞、反弹、同帧顺序、光束末端漂移和烟迹未逐帧核实。0 键对应内部槽 10|
|CUpgrades、CHud|Game.spawn、setMultiplier、main.ts|普通僵尸连续波次、倍率衰减、计分、×3 自动、×5 UZI、×8 双倍手枪伤害。×10 第三槽和后续第二、三槽升级已接，第四至第十槽及物件升级已接。回放逐项比较 AS 的 58 个倍率节点|
|CWorld._CreatePickup、CThing_Object_Pickup、RandomPickup|Game.recordKill、updatePickups、collect|固定点和限时掉落、格心拾取、补满生命或九个有限库存槽之一。重复实例、随机序列与刷新帧待对照|
|CMap_Decal、CThing_Creature.State_BulletHit|Game.splat、Renderer.stamp|受击姿势与跨波地面贴花。Game.hurt 与 advanceImpact 管理击退、方向恢复和输入锁定|
|CThing_Creature_Devil、CThing_Shot_FireBall、CUpgrades.InitLists|core.ts devilRules、devilAttack、advanceFireballs|独立出生计时、锁定方向、双手中点发射、加速与接触伤害。碰撞使用二维分步近似|
|DrawPrimitive/XSI|render.ts Renderer.sprite|按原帧表、替换部件和矩阵绘制。阴影、轮廓、透明混合待对照|
|CSound、CInput|render.ts load、main.ts|敌人叫声按 CSound 映射到 542–545，原脚本音量 0.4，当前按反馈使用 0.8。按玩家偏好仅死亡播放，独占一个声道。其他混音、双人待验证|

需要原版并排确认的首批问题为斜向速度、贴墙枪口、攻击起拍、原始出生顺序、受击硬直与同帧击杀计分。回放固定的是当前实现。
