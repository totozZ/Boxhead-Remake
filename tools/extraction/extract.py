"""Local-only FFDec 26.2.1 extraction. Never execute decompiled ActionScript."""
from pathlib import Path
import hashlib, json, re, shutil, subprocess
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / ".local/web/remake-assets"
TMP = ROOT / ".local"
OUT.mkdir(parents=True, exist_ok=True)
TMP.mkdir(exist_ok=True)


def ffdec(*args):
    subprocess.run(["java", "-jar", "tools/ffdec/ffdec-cli.jar", *args],
                   check=True, cwd=ROOT, stdout=subprocess.DEVNULL)


def save(name, data):
    (OUT / (name + ".json")).write_text(json.dumps(data, separators=(",", ":")), encoding="utf8")


ffdec("-swf2xml", "Boxhead_2Play.swf", TMP / "game.xml")
tags = ET.parse(TMP / "game.xml").find("tags")
names = {i.text: n.text for x in tags if x.get("type") == "ExportAssetsTag"
         for i, n in zip(x[0], x[1])}
sprites = {x.get("spriteId"): x[0] for x in tags if x.get("type") == "DefineSpriteTag"}
bounds = {x.get("shapeId"): x.find("shapeBounds") for x in tags if x.get("shapeId")}
images = [100, 102, 105, 106, 108, 140, 142, 144, 146, 148, 631, 614, 67, 69, 70, 72, 76, 78, 116, 118, 121, 123, 129, 131, 135, 137, 594, 595, 596, 597, 598, 645, 675, 677, 692, 694, 696, 698, 701, 703, 705, 707, 709, 710, 711, 712, 720, 722, 723, 725, 729, 731, 733, 735, 736, 738, 740, 716, 717, 718, 719, 749, 750, 751]
# Screen_Main (253): separate local layers omit adverts and the _Size guide.
# LevelIcons_Single: depth 1 is the room, higher layers contain links and labels.
previews = [int(t.get("characterId")) for t in sprites["496"] if t.get("depth") == "1"]
assert len(previews) == 18 and all(str(i) in bounds for i in previews)
menu = [10, 198, 208, 211, 214, 217]
images += [637, 642, 662, 667, 673, 679, 680, 580]
sounds = [539, 540, 542, 543, 544, 545, 546, 548, 549, 550, 551, 552, 553, 554, 555, 557, 558, 559, 560, 561, 562, 563, 564]
ffdec("-selectid", ",".join(map(str, images + sounds + menu + previews + [520, 590, 568, 660])), "-format",
      "sprite:png,shape:png,sound:wav", "-export", "sprite,shape,sound", TMP / "out", "Boxhead_2Play.swf")
for index, shape in enumerate(previews, 1):
    shutil.copyfile(TMP / f"out/shapes/{shape}.png", OUT / f"preview-{index}.png")
for index in range(1, 5):
    shutil.copyfile(TMP / f"out/sprites/DefineSprite_520/{index}.png", OUT / f"portrait-{index}.png")
for symbol in menu:
    shutil.copyfile(TMP / f"out/sprites/DefineSprite_{symbol}/1.png", OUT / f"menu-{symbol}.png")
files = {}
for i in images + sounds:
    ext = "png" if i in images else "wav"
    pattern = f"sprites/DefineSprite_{i}/1.png" if i in images else f"sounds/{i}_*.wav"
    if i in images and str(i) in names:
        pattern = f"sprites/DefineSprite_{i}_*/1.png"
    if str(i) in bounds:
        pattern = f"shapes/{i}.png"
    src, = (TMP / "out").glob(pattern)
    files[str(i)] = f"{i}.{ext}"
    shutil.copyfile(src, OUT / files[str(i)])


for symbol, count in [(580, 6), (637, 2), (642, 2)]:
    for frame in range(2, count + 1):
        key = f"{symbol}-{frame}"
        files[key] = key + ".png"
        src, = (TMP / "out").glob(f"sprites/DefineSprite_{symbol}_*/{frame}.png")
        shutil.copyfile(src, OUT / files[key])


for frame in range(1, 17):
    key = f"fireball-{frame - 1}"
    files[key] = key + ".png"
    shutil.copyfile(TMP / f"out/sprites/DefineSprite_590/{frame}.png", OUT / files[key])


for frame in range(1, 19):
    key = f"blast-{frame - 1}"
    files[key] = key + ".png"
    src, = (TMP / "out").glob(f"sprites/DefineSprite_568_*/{frame}.png")
    shutil.copyfile(src, OUT / files[key])


for frame in range(1, 11):
    key = f"wall-{frame - 1}"
    files[key] = key + ".png"
    src, = (TMP / "out").glob(f"sprites/DefineSprite_660_*/{frame}.png")
    shutil.copyfile(src, OUT / files[key])


def placements(symbol):
    for item in sprites[symbol]:
        if item.get("characterId"):
            m = item.find("matrix")
            yield item.get("characterId"), [float(m.get("scaleX", 1)), float(m.get("rotateSkew0", 0)),
                float(m.get("rotateSkew1", 0)), float(m.get("scaleY", 1)),
                int(m.get("translateX")) / 20, int(m.get("translateY")) / 20]


def rect(shape, m):
    b = bounds[shape]
    return [m[4+i] + int(b.get(axis + end)) * m[3*i] / 20
            for end in ("min", "max") for i, axis in enumerate("XY")]


inner, outer_matrix = next(placements("645"))
shape, inner_matrix = next(placements(inner))
assert inner_matrix == [1, 0, 0, 1, 0, 0]
# Base, cover and collision all use the same local registration point.
# 124 has a nested base sprite, while 75 and 79 use a shape directly.
def obstacle(symbol):
    # 138 puts the collision mask before the artwork.
    parts = dict(placements(symbol))
    mm = parts.pop("74")
    (base, bm), (cover, cm) = parts.items()
    shape = base if base in bounds else next(placements(base))[0]
    top = next(placements(cover))[0]
    return dict(base=[int(base), *rect(shape, bm)[:2]],
                cover=[int(cover), *rect(top, cm)[:2]],
                collision=rect("73", mm))


obstacles = {key: obstacle(key) for key in ("75", "79", "103", "109", "149", "119", "124", "132", "138")}
levels = {
    2: ("104", 16), 3: ("113", 67), 4: ("143", 4), 5: ("145", 13),
    6: ("150", 34), 7: ("151", 44), 8: ("152", 49),
    14: ("127", 86), 16: ("133", 165),
    1: ("99", 12), 9: ("114", 20), 10: ("115", 30), 11: ("120", 11), 12: ("125", 48), 13: ("126", 199), 15: ("128", 44), 17: ("134", 85), 18: ("139", 37)}


def scene(number, symbol, count):
    room = dict(partners=[], walls=[], starts=[], barrels=[], floor=[], blocks=[], spawn=[], devilSpawn=[], solids=[], pickups=[],
                number=number, pickupOrigin=rect(shape, outer_matrix)[:2])
    for key, matrix in placements(symbol):
        x, y = matrix[4:]
        if key in ("105", "140", "144"):
            room["floor"].append([key, matrix, rect(key, [1,0,0,1,0,0])[:2]])
        elif key in ("67", "69", "142"):
            room["floor"].append([key, matrix, rect(str(int(key)-1), [1,0,0,1,0,0])[:2]])
        elif key in obstacles:
            assert matrix[:4] == [1,0,0,1]
            obj = obstacles[key]
            room["blocks"].append([x, y, obj["base"], obj["cover"]])
            room["solids"].append([round((v + (x,y)[i%2])/32) for i,v in enumerate(obj["collision"])])
        elif key in ("85", "88"):
            room["spawn" if key == "85" else "devilSpawn"].append([int(x//32), int(y//32)])
        elif key == "112":
            room["walls"].append([int(x//32)+.5, int(y//32)+.5])
        elif key == "91":
            room["barrels"].append([int(x//32)+.5, int(y//32)+.5])
        elif key == "94":
            room["pickups"].append([int(x//32)+.5, int(y//32)+.5])
        elif key == "82":
            room["starts"].append([int(x//32)+.5, int(y//32)+.5])
            room["start"] = room["starts"][0]
        elif key == "98":
            room["size"] = [round(v/32) for v in rect("97",matrix)[2:]]
        else:
            assert key == "96", (symbol, key)
            room["partners"].append([int(x//32)+.5, int(y//32)+.5])
    # Tight 2's floor and south entrances extend one row past marker 98.
    if number == 13:
        assert room["size"] == [38, 34] and max(y for x, y in room["spawn"]) == 34
        room["size"][1] = 35
    assert len(room["blocks"]) == count and room["spawn"] and room["devilSpawn"]
    return room


room = scene(12, *levels[12])
assert room["size"] == [40,33] and len(room["spawn"]) == 46


# Only parse arrays and object literals. Keep model insertion order for Flash depth.
def literal(value):
    return json.loads(re.sub(r'([{,])([A-Za-z_][\w]*):', r'\1"\2":', value))


source, = (ROOT / "decompiled_clean/scripts").glob("DefineSprite_755_*/frame_1/DoAction.as")
materials, raw, clips = {}, {}, {}
for line in source.read_text(encoding="utf8").splitlines():
    if line.startswith("var mRotations = "):
        rotations = literal(line.split(" = ")[1][:-1])
    elif line.startswith("var mXSIInfo = "):
        tilt = literal(line.split(" = ")[1][:-1])["mTilt"]
        assert tilt == 45, "Recheck XSI projection before using this data"
    elif line.startswith("var mMaterials = "):
        materials.update(literal(line.split(" = ")[1][:-1]))
    elif " = {mRotations:" in line:
        raw[line.split()[1]] = rotations
    elif line.startswith("mItems.push("):
        item = literal(re.sub(r'mXSI:(\w+)', r'mXSI:"\1"', line[12:-2]))
        data = raw[item["mXSI"]]
        clips[item["mGroupID"] + "_" + item["mAnimID"]] = dict(
            frames=data, sequence=item.get("mFrameSquence", list(range(len(data[0])))))
# Project local XSI coordinates to map cells without coupling simulation to Canvas.
def origin(frame):
    v = frame["Models"]["GunPosition_Right"]["XSIInfo"]["vPosition"]
    scale = 0.35 / 32
    return [scale * v["mX"], -scale * v["mY"] * 0.5**0.5]


room["origins"] = {}
for number, group in {1:"Handgun", 2:"UZI", 3:"Shotgun", 8:"Rocket", 10:"Railgun"}.items():
    for action in ["Stand", "Walk"]:
        clip = clips[f"Player_{group}_{action}"]
        directions = clip["frames"]
        room["origins"][f"{number}/{action}"] = [
            [origin(directions[d * len(directions) // 8][i]) for i in clip["sequence"]]
            for d in range(8)
        ]
assert len(room["devilSpawn"]) == 6
room["devilHands"] = []
for frames in clips["Player_Devil_Attack"]["frames"]:
    hands = [frames[3]["Models"]["Hand_" + side]["XSIInfo"]["vPosition"]
             for side in ("Left", "Right")]
    x, y, z = [sum(hand[axis] for hand in hands) * .42 / 64 for axis in ("mX", "mY", "mZ")]
    room["devilHands"].append([x, -y * 0.5**0.5, -z])
save("room", room)
for number, config in levels.items():
    if number != 12:
        save(f"room-{number}", scene(number, *config))

# Both flash clips use the same two local shapes. The AS renderer replaces
# the parent transforms at runtime, preserving these local image origins.
flash = {}
for key, _ in [*placements("678"), *placements("681")]:
    shape, matrix = next(placements(key))
    flash[key] = rect(shape, matrix)[:2]
assert set(flash) == {"675", "677", "679", "680"}
# The four shape replacements in 599 inherit the identity matrix.
splats = [[int(item.get("characterId")), *rect(item.get("characterId"), [1,0,0,1,0,0])[:2]]
          for item in sprites["599"] if item.get("characterId")]
assert [frame[0] for frame in splats] == [595, 596, 597, 598]
save("xsi", dict(clips=clips, materials=materials, flash=flash, splats=splats))
# Only files produced by this run belong to a build. Never enumerate the output
# directory: earlier extractions may have left unrelated media in it.
runtime = [*files.values(), "xsi.json", "room.json",
           *(f"room-{i}.json" for i in range(1, 19) if i != 12)]
web = [*(f"menu-{i}.png" for i in menu), *(f"portrait-{i}.png" for i in range(1, 5)),
       *(f"preview-{i}.png" for i in range(1, 19))]
hashes = {name: hashlib.sha256((OUT / name).read_bytes()).hexdigest() for name in runtime + web}
save("manifest", dict(version=2, hashes=hashes, web=web, symbols=names, files=files, room=125, rooms={n: int(v[0]) for n,v in levels.items()}, xsi=755,
    animations={k: [len(v["frames"]),v["sequence"]] for k,v in clips.items()}))
print(len(names), "symbols,", len(clips), "animations,", len(files), "media files")
