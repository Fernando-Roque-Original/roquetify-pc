"""O `(10)` — o `⋮` da capa: tem `svg`? tem `title`?

***As palavras do operador:***
    "botao sem informaçao ao passar o mouse em cima da capa de alguma musica
     nao sei oq faz e sem icone"

***ANTES, medido:***
    <button class="track-more">
      title ....... ** SEM TITLE **
      aria-label .. "Mais opções para ..."
      tem svg? .... ** NAO **        <<< o `•••` era TEXTO
      rect ........ 0x0              <<< so aparece no hover da capa

***DEPOIS da correccao:*** *tem de ter `svg`, e ter `title`.*

> ***"O `aria-label` responde ao leitor de ecra, e o `title` responde ao RATO."***
"""
import io
import json
import os
import re
import subprocess
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

r = subprocess.run(
    ["node", "-e",
     "import('./sondas/js-do-dock.mjs').then(m => process.stdout.write("
     "JSON.stringify({capa: m.A_CAPA})))"],
    cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace")
if r.returncode != 0:
    print("  ** o node falhou: " + (r.stderr or "")[:300])
    raise SystemExit(1)
JS = json.loads(r.stdout)

h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
V_APP = (re.search(r"app\.js\?v=(\d+)", h) or [None, "?"])[1]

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
print(f"  o index.html pede: app.js?v={V_APP}")
cmd("Page.reload", ignoreCache=True)
time.sleep(14)

# =========================================================================
# E PRECISO IR A UMA TELA QUE TENHA FAIXAS
# =========================================================================
# *O `⋮` so existe onde ha faixas* - *e a Inicio pode nao ter nenhuma.*
for rota in ("#/history", "#/library", "#/home"):
    ev(f"(function(){{ location.hash = '{rota}'; return 1; }})()")
    time.sleep(4)
    n_botoes = ev("document.querySelectorAll('.track-more').length")
    if n_botoes:
        print(f"  em {rota}: {n_botoes} botao(oes) `.track-more`")
        break
else:
    print("  ** nao ha `.track-more` em tela nenhuma — a sonda NAO mediu nada")

print()
print("=" * 78)
print("  O `(10)`: o botao da CAPA")
print("=" * 78)
print()
print(str(ev(JS["capa"])))

# **E o texto que sobra dentro do botao** - *para ver se o `•••` saiu.*
print()
print(str(ev("""(function(){
  var b = document.querySelector('.track-more');
  if (!b) return '    ** sem .track-more';
  return '    e o texto dentro dele: ' + JSON.stringify(b.textContent) +
         String.fromCharCode(10) +
         '    e quantos svg: ' + b.querySelectorAll('svg').length;
})()""")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so os 3 primeiros `.track-more` da tela onde eles existem")
print("    - e o `rect=0x0` nao foi resolvido: o botao so aparece no HOVER da capa")
ws.close()
