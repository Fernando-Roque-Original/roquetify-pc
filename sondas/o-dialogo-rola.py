"""O `(3)` — O DIALOGO ROLA? *E o erro `#45`: eu medi o FILHO.*

***O que o CSS diz:***

    L3975  .source-dialog { max-height: calc(100dvh - 32px); ** overflow-y: auto ** }
    L3989  .source-dialog form { display: grid; gap: 16px; padding: 24px }

***E o que eu medi antes:*** *`overflow: visible` no **`#source-form`** - *o FILHO.*
***Erro `#45`, e e a SETIMA vez hoje que meco o elemento errado.***

***Esta sonda mede O DIALOGO:***
    - o `overflow-y` dele
    - o `scrollHeight` contra o `clientHeight`
    - ** e ROLA-O de verdade, e confirma que a posicao muda **
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))), flush=True)

MEDIR = """(function(){
  var d = document.getElementById('source-dialog');
  if (!d || d.hidden) return JSON.stringify({ aberto: false });
  var cs = getComputedStyle(d);
  var r = d.getBoundingClientRect();
  var out = {
    // **1. O DIALOGO** - *o rolador, e nao o filho.*
    dialogo: {
      y: Math.round(r.y), h: Math.round(r.height),
      fundo: Math.round(r.y + r.height), janela: window.innerHeight,
      overflowY: cs.overflowY,
      maxHeight: cs.maxHeight,
      scrollHeight: d.scrollHeight,
      clientHeight: d.clientHeight,
      /** ** Da para rolar?** - *a diferenca entre o conteudo e a caixa. */
      quantoFalta: d.scrollHeight - d.clientHeight,
      scrollTop: d.scrollTop
    },
    // **2. E o ULTIMO conteudo dentro dele** - *o que se ve ao rolar.*
    ultimo: null
  };
  // **A ultima coisa com texto que vive dentro do dialogo.**
  var cand = d.querySelectorAll('button, select, input, .theme-card, article, details');
  for (var i = cand.length - 1; i >= 0; i--) {
    var e = cand[i];
    var re = e.getBoundingClientRect();
    if (re.height < 18 || re.width < 40) continue;
    out.ultimo = {
      quem: (e.id || e.className || e.tagName).toString().slice(0, 26),
      texto: (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 26),
      y: Math.round(re.y), fundoEm: Math.round(re.y + re.height)
    };
    break;
  }
  return JSON.stringify(out, null, 1);
})()"""

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
n = [0]
resp = {}


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m


threading.Thread(target=ler, daemon=True).start()


def cmd(met, **p):
    n[0] += 1
    i = n[0]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    t0 = time.time()
    while time.time() - t0 < 60:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:110])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(9)
ev("(function(){ var b = document.getElementById('source-settings'); if (b) b.click(); return 1; })()")
time.sleep(2.5)

print("=" * 96, flush=True)
print("  O `(3)` — O DIALOGO ROLA?", flush=True)
print("=" * 96, flush=True)
try:
    print(str(ev(MEDIR)), flush=True)
except Exception as e:
    print("  ** " + str(e)[:120], flush=True)

print("\n  e agora ROLO O DIALOGO (e nao o filho):", flush=True)
try:
    print("     " + str(ev("""(function(){
      var d = document.getElementById('source-dialog');
      d.scrollTop = d.scrollHeight;
      return 'scrollTop -> ' + d.scrollTop + ' (de ' + d.scrollHeight + ')';
    })()""")), flush=True)
    time.sleep(1.2)
    print(str(ev(MEDIR)), flush=True)
except Exception as e:
    print("     ** " + str(e)[:110], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - se o `quantoFalta` for 0, o dialogo nao tem o que rolar (cabe tudo)", flush=True)
print("    - e o `ultimo` e o primeiro controlo que encontro de baixo para cima", flush=True)
ws.close()
