"""Run the local SWF in Ruffle and sample player control calls, without writing a movie."""
import hashlib
import json
import sys
from pathlib import Path
from struct import pack, unpack_from
import zlib

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
RUFFLE = ROOT / "node_modules/@ruffle-rs/ruffle"
ORIGIN = "http://127.0.0.1/"
# duration in player updates, horizontal and vertical input
ROUTE = [(8, -1, 0), (4, 0, 0), (10, 1, 0), (12, 1, -1), (8, 1, 0),
         (5, 0, 0), (6, -1, 1), (6, 0, 1), (5, -1, -1),
         (30, 0, -1), (30, 0, 1), (2, 1, 1)]


# Minimal AVM1 actions for an extra root timeline script.
def action(code, data):
    return pack("<BH", code, len(data)) + data


def push(value):
    if isinstance(value, str):
        return action(0x96, b"\0" + value.encode() + b"\0")
    return action(0x96, b"\x07" + pack("<i", value))


def get(path):
    first, *keys = path.split(".")
    return push(first) + b"\x1c" + b"".join(push(k) + b"\x4e" for k in keys)


def assign(path, value):
    obj, key = path.rsplit(".", 1)
    return get(obj) + push(key) + value + b"\x4f"


def function(body):
    return action(0x9b, b"\0\0\0" + pack("<H", len(body))) + body


def call(method, *args):
    return b"".join(map(push, reversed(args))) + push(len(args)) + get("this") + push(method) + b"\x52\x17"


def inventory_probe(tick):
    # Exercise the original setter and register/apply methods. The reference
    # session does not attack. Seed a partial inventory to detect implicit refills.
    table = "this.mWorld.mUpgrades"
    code = assign("this.mWorld.mHud.mSilentMessages", push(1))
    code += assign(table + ".mMultiplier", get(tick) + b"\x50")
    code += push("SAMPLE|") + get(table + ".mMultiplier") + b"\x21"
    for index in range(10):
        entry = f"this.mWeaponList.{index}"
        obj = entry + ".mThing"
        partial = assign(obj + ".mAmmo", push(1)) + assign(obj + ".mFireRateCount", push(1))
        apply = partial + get(obj) + push(1) + get(table) + push("ApplyUpgrade_Weapon") + b"\x52\x17"
        code += get(entry + ".mActive") + b"\x12" + action(0x9d, pack("<h", len(apply))) + apply
        for field in ["mActive", "mThing.mAmmo", "mThing.mTotalAmmo", "mThing.mAuto", "mThing.mFireRate",
                      "mThing.mRange", "mThing.mDamage", "mThing.mWideShot",
                      "mThing.mClusterExplode", "mThing.mBiggerBang", "mThing.mFireRateCount"]:
            code += push("|") + b"\x21" + get(entry + "." + field) + b"\x21"
    for name in ("Barrel", "Mine", "ChargePack"):
        for flag in ("ClusterExplode", "BigBang", "BiggerBang"):
            code += push("|") + b"\x21" + get(f"{table}.CThing_Object_{name}.{flag}") + b"\x21"
    return code + b"\x26"


def probe(upgrades):
    # Skip menus only. Keep the game's loading, world and movement functions.
    main = "_global.CMain.prototype"
    player = "_global.Thing.Creature.CThing_Creature_Player.prototype"
    start = (assign("_global.World.CWorld.mGameMode", push("Single"))
             + assign("this.mWorldLibLink", push("ROOM_Single_0012"))
             + call("SetState", "State_LoadWorld"))
    script = assign(main + ".State_Intro", function(start))
    script += assign(player + ".originalControl", get(player + ".State_PlayerControl"))
    tick = "_global.sampleIndex"
    script += assign(tick, push(0))
    body = b""
    for key, axis, sign in [("LEFT", 1, -1), ("RIGHT", 1, 1), ("UP", 2, -1), ("DOWN", 2, 1)]:
        # start <= tick < end, using Less2, Not, And, Or
        active = push(0)
        t = 0
        for segment in ROUTE:
            end = t + segment[0]
            if segment[axis] == sign:
                active += get(tick) + push(t) + b"\x48\x12" + get(tick) + push(end) + b"\x48\x10\x11"
            t = end
        body += assign("this.mControls." + key + ".IsDown", function(active + b"\x3e"))
    body += call("originalControl")
    if upgrades:
        body += inventory_probe(tick)
    else:
        body += assign("this.samplePoint", push(0) + get("this") + push("GetWeaponPosition") + b"\x52")
        body += push("SAMPLE|") + get(tick) + b"\x21"
        for field in ["mPosition.mX", "mPosition.mY", "mAngle.mDirection", "mCurrentAnim",
                      "mXSI_Animation.mCurrentFrameID", "mXSI_Animation.mFrameCount",
                      "samplePoint.mX", "samplePoint.mY"]:
            body += push("|") + b"\x21" + get("this." + field) + b"\x21"
        body += b"\x26"
    body += assign(tick, get(tick) + b"\x50")
    return script + assign(player + ".State_PlayerControl", function(body)) + push("PROBE") + b"\x26\0"


def movie(upgrades):
    raw = (ROOT / "Boxhead_2Play.swf").read_bytes()
    if hashlib.sha256(raw).hexdigest() != "34ff145d96891ddea20278700c8b1fb6fd6273ca0e71b73d8bdf0df183fdbece":
        raise ValueError("Unexpected SWF revision")
    data = zlib.decompress(raw[8:])
    pos = (5 + 4 * (data[0] >> 3) + 7) // 8 + 4
    frame = 1
    while pos < len(data):
        tag, = unpack_from("<H", data, pos)
        if tag >> 6 == 1:
            if frame == 62:
                code = probe(upgrades)
                data = data[:pos] + pack("<HI", 12 * 64 + 63, len(code)) + code + data[pos:]
                return b"FWS" + raw[3:4] + pack("<I", len(data) + 8) + data
            frame += 1
        size = tag & 63
        pos += 2
        if size == 63:
            size, = unpack_from("<I", data, pos)
            pos += 4
        pos += size
    raise ValueError("Missing main timeline frame")


def sample(upgrades=False):
    swf = movie(upgrades)
    html = """<body><script src="/ruffle.js"></script><script>
    const p = RufflePlayer.newest().createPlayer();
    document.body.appendChild(p);
    window.rows = [];
    p.ruffle().load({url:"test.swf", autoplay:"on", unmuteOverlay:"hidden"}).then(()=>{
      p.traceObserver = s => {if(s.startsWith("SAMPLE|")) rows.push(s.split("|").slice(1))};
    });
    </script>"""
    files = {ORIGIN + f.name: f for f in RUFFLE.iterdir() if f.suffix in (".js", ".wasm")}

    def serve(route):
        url = route.request.url
        if url == ORIGIN:
            route.fulfill(body=html, content_type="text/html")
        elif url == ORIGIN + "test.swf":
            route.fulfill(body=swf, content_type="application/x-shockwave-flash")
        elif url in files:
            route.fulfill(path=files[url], content_type="application/wasm" if url.endswith(".wasm") else "text/javascript")
        else:
            route.abort()

    count = sum(n for n, _, _ in ROUTE)
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page()
        page.on("pageerror", lambda e: print(e))
        page.route("**/*", serve)
        page.goto(ORIGIN)
        page.wait_for_function("n => rows.length >= n", arg=count, timeout=60000)
        rows = page.evaluate("n => rows.slice(0,n)", count)
        browser.close()
    out = ROOT / ".local" / ("upgrade-reference.json" if upgrades else "forest-reference.json")
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(dict(route=ROUTE, rows=rows)), encoding="utf8")
    print(out)


if __name__ == "__main__":
    sample("--upgrades" in sys.argv)
