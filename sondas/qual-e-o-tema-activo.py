"""QUAL E O TEMA ACTIVO — e o `--raised` que ele declara?

***MEDIDO em 22/10/2026, no dialogo aberto:***

    os 12 cartoes de tema ....... fundo ** rgb(241, 248, 246) **
    os 6 `<select>` ............. fundo ** rgb(241, 248, 246) **
    o `<input>` ................. fundo ** rgb(255, 255, 255) **
    e o `#appearance-preset-export` . rgba(0, 0, 0, 0.58)

***E eu achei a cor:***

    theme.css L451  ** --raised: #f1f8f6 **   <<< e o `mint`, que e um tema CLARO

> ***"Se o tema activo for `mint`, as caixas estao CERTAS e o defeito e outro.
> Se o tema activo for `dark`, entao as caixas estao a ler o tema ERRADO."***

***Esta sonda mede o `data-theme`, e o valor computado das 13 variaveis.***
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

MEDIR = """(function(){
  var raiz = document.documentElement;
  var corpo = document.body;
  var cs = getComputedStyle(raiz);
  var cb = getComputedStyle(corpo);
  var vars = ['--black','--base','--raised','--highlight','--soft','--line','--text','--subtext','--muted','--brand'];
  var valores = {};
  vars.forEach(function(v){
    valores[v] = cs.getPropertyValue(v).trim() || ('(vazio no html) -> ' + cb.getPropertyValue(v).trim());
  });
  // **E a prova: o que o cartao de tema usa mesmo.**
  var peca = document.querySelector('.tema-peca');
  var sel = document.getElementById('appearance-accent');
  return JSON.stringify({
    dataThemeNoHtml: raiz.getAttribute('data-theme') || '(sem)',
    dataThemeNoBody: corpo.getAttribute('data-theme') || '(sem)',
    classesDoHtml: raiz.className || '(sem)',
    preferenciaGuardada: (function(){
      try { return localStorage.getItem('roquetify:appearance:v1') || '(nada)'; } catch(e){ return '** sem acesso'; }
    })(),
    temaGuardado: (function(){
      try { return localStorage.getItem('roquetify:tema:v1') || '(nada)'; } catch(e){ return '** sem acesso'; }
    })(),
    variaveis: valores,
    cartaoDeTema: (function(){
      if (!peca) return '(sem cartao)';
      var c = getComputedStyle(peca);
      return { fundo: c.backgroundColor, cor: c.color, textoVisivel: c.color + ' sobre ' + c.backgroundColor };
    })(),
    select: (function(){
      if (!sel) return '(sem select)';
      var c = getComputedStyle(sel);
      return { fundo: c.backgroundColor, cor: c.color };
    })()
  }, null, 1);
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

print("=" * 88)
print("  QUAL E O TEMA ACTIVO, e o `--raised` que ele declara?")
print("=" * 88)
print()
print(str(ev(MEDIR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao mudei de tema: leio o que esta")
print("    - e nao testei em tema claro (o `mint`)")
ws.close()
