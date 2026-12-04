"""DE QUEM O `.tema-peca` HERDA O `color`? — a cadeia, no a no.

***MEDIDO em 22/10/2026, com o dialogo aberto:***

    o `.tema-peca` ....... fundo ** rgb(241,248,246) ** (o `--raised` do mint, CERTO)
                           cor   ** rgb(245,245,245) ** (** #f5f5f5, uma cor CRAVADA **)

    e o `<select>` ....... fundo rgb(241,248,246)   cor ** rgb(16,34,30) **  (o `--text`, CERTO)

> ***"O `<select>` esta certo e o cartao esta errado - *e o `.tema-peca` NAO declara
> `color`: ele HERDA."***
>
> ***"E eu procurei o `#f5f5f5` em tres sitios e nao o achei no caminho do cartao."***

***Esta sonda sobe o DOM, no a no, e pergunta a CADA um:***
    - o `color` computado
    - e se ele DECLARA `color` (comparando com o pai)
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))))

CADEIA = """(function(){
  var p = document.querySelector('.tema-peca');
  if (!p) return JSON.stringify({ erro: 'nao ha .tema-peca' });
  var out = [];
  var e = p, nivel = 0;
  while (e && nivel < 14) {
    var cs = getComputedStyle(e);
    var pai = e.parentElement;
    var corDoPai = pai ? getComputedStyle(pai).color : null;
    out.push({
      nivel: nivel,
      quem: (e.id ? '#' + e.id : (e.className ? '.' + String(e.className).split(' ')[0] : e.tagName)),
      cor: cs.color,
      fundo: cs.backgroundColor,
      // **Se a cor dele DIFERE do pai, ele DECLARA. Se nao, herda.**
      declara: corDoPai === null ? '(raiz)' : (cs.color === corDoPai ? 'herda' : '** DECLARA **'),
      classeTem: String(e.className).slice(0, 40)
    });
    e = pai;
    nivel++;
  }
  return JSON.stringify(out, null, 1);
})()"""

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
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
    while time.time() - t0 < 75:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(15)

ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(1.2)

print("=" * 96)
print("  DE QUEM O `.tema-peca` HERDA O `color`?")
print("=" * 96)
d = ev(CADEIA)
try:
    for f in json.loads(d):
        print(f"  nivel {f['nivel']:<3} {f['quem'][:34]:36} cor={f['cor']:22} "
              f"fundo={f['fundo'][:22]:24} {f['declara']}")
except Exception as e:
    print("  ** " + str(e)[:100])
    print(str(d)[:900])

print()
print("  --- PROVA NEGATIVA ---")
print("    - a `declara` compara com o PAI directo, e nao com a especificidade do selector")
print("    - e so um cartao: os outros 11 podem ter outro caminho")
ws.close()
