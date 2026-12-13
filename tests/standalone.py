"""Launch a loopback-only build and exercise clients without Vite."""
import os
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
host = subprocess.Popen(['node', '.local/host/game.cjs'], cwd=root,
    env={**os.environ, 'BOXHEAD_PORT':'0'}, stdout=subprocess.PIPE, text=True,
    creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
try:
    url = host.stdout.readline().strip()
    assert url.startswith('http://127.0.0.1:'), url
    for test in [['expiry.py'],['touch.py'],['wechat.py','--online'],['wechat.py','--compact','--online'],['weak_network.py'],['online.py']]:
        subprocess.run([sys.executable,'-X','utf8','tests/'+test[0],*test[1:]],
                       cwd=root,env={**os.environ,'REMAKE_URL':url},check=True,timeout=100)
finally:
    host.terminate()
    host.wait(timeout=10)
