"""COMO O APP TROCA DE TEMA A SERIO — e porque a minha sonda dos 12 nao valeu.

***O ERRO DE INSTRUMENTO `#8` DESTA RONDA:***

    eu fiz:   document.documentElement.setAttribute('data-theme', 'dark')
    e as variaveis ........ continuaram as do ** mint **

> ***"Se o `data-theme` sozinho nao muda as variaveis, entao eu medi 12 vezes o
> MESMO tema, com etiquetas diferentes. *E o `9.96` do `hazy` era o `mint` outra vez."***

***Esta sonda:***
    1. le o `theme.css` e diz QUAL selector ele usa
    2. mede as variaveis ANTES e DEPOIS de trocar o atributo
    3. e descobre o caminho CERTO - *o que o app faz quando o operador clica*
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

# =========================================================================
# 1. O SELECTOR DO `theme.css` — a resposta esta no ficheiro
# =========================================================================
t = io.open(os.path.join(APP, "src", "theme.css"), encoding="utf-8", errors="replace").read()
print("  --- os selectores do `theme.css` ---")
for m in re.finditer(r'^([^\n{]*(?:dark|black|midnight|soft|fluent|galaxy|hazy|retroblur|ocean|wine|paper|mint)[^\n{]*)\{', t, re.M | re.I):
    sel = m.group(1).strip()
    ln = t[:m.start()].count(chr(10)) + 1
    print(f"    L{ln}: {sel[:90]}")

h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
print("\n  e o `index.html` pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))))

VAR = """JSON.stringify({
  attr: document.documentElement.getAttribute('data-theme'),
  classe: document.documentElement.className,
  corpoClasse: document.body.className,
  text: getComputedStyle(document.documentElement).getPropertyValue('--text').trim(),
  base: getComputedStyle(document.documentElement).getPropertyValue('--base').trim(),
  subtext: getComputedStyle(document.documentElement).getPropertyValue('--subtext').trim(),
  navCor: (function(){ var a = document.querySelector('.primary-nav a'); return a ? getComputedStyle(a).color : '(sem)'; })()
})"""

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
        return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
cmd("Page.reload", ignoreCache=True)
time.sleep(15)

print()
print("=" * 96)
print("  COMO O APP TROCA DE TEMA A SERIO")
print("=" * 96)

print("\n  1. como esta agora:")
print("     " + str(ev(VAR)))

print("\n  2. e depois de `setAttribute('data-theme', 'dark')`:")
ev("document.documentElement.setAttribute('data-theme', 'dark')")
time.sleep(0.5)
print("     " + str(ev(VAR)))

print("\n  3. e depois de CLICAR num cartao de tema, como o operador faz:")
ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(1.2)
print("     " + str(ev("""(function(){
  var p = Array.from(document.querySelectorAll('.tema-peca'));
  var alvo = p.find(function(x){ return /escuro|dark/i.test(x.textContent || ''); }) || p[0];
  if (!alvo) return '(sem cartoes)';
  alvo.click();
  return 'cliquei em: ' + (alvo.textContent || '').trim().slice(0, 30);
})()""")))
time.sleep(1.0)
print("     " + str(ev(VAR)))

print("\n  --- PROVA NEGATIVA ---")
print("    - nao voltei a por o tema que estava")
print("    - e so medi as variaveis do `:root`: as dos componentes podem diferir")
ws.close()
