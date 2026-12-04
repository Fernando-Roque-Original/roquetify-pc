"""OS DOZE TEMAS — o formato das variaveis, ANTES de as medir.

***O erro `#27`, e o pior de todos:***

    os doze deram `None` em TODOS os contrastes
    e o meu veredito escreveu ** «nenhum tema falhou» **

> ***"A sonda nao mediu NADA, e o resultado diz que esta tudo bem. *Se eu
> tivesse fechado ali, teria escrito «os doze passam» pela SEGUNDA vez."***

***E o erro `#28` esta a caminho: *assumir o formato.***

***Esta sonda le as variaveis CRUAS, e diz o formato de cada uma.***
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

CRU = """(function(){
  var cs = getComputedStyle(document.documentElement);
  var nomes = ['--text','--base','--raised','--highlight','--subtext','--muted','--line','--brand'];
  var out = { tema: document.documentElement.getAttribute('data-theme'), vars: {} };
  nomes.forEach(function(n){
    var v = cs.getPropertyValue(n);
    out.vars[n] = JSON.stringify(v);
  });
  // **E a cor RESOLVIDA de um elemento real, que e o que o olho ve.**
  var corpo = getComputedStyle(document.body);
  var h1 = document.querySelector('h1, h2, .topbar');
  out.resolvidas = {
    corpo_fundo: corpo.backgroundColor,
    corpo_cor: corpo.color,
    h1_cor: h1 ? getComputedStyle(h1).color : '(sem h1)'
  };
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
    while time.time() - t0 < 90:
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
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(8)

print("=" * 96)
print("  O FORMATO DAS VARIAVEIS — antes de as medir")
print("=" * 96)
print()
print(str(ev(CRU)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - leio so as variaveis que declaro: um tema pode ter outras em falta")
print("    - e o `getComputedStyle` no `documentElement` pode nao resolver heranca")
ws.close()
