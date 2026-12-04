"""Os `(3)` `(4)` `(8)` — O DIALOGO DO IMPORTAR, medido por dentro.

***As palavras do operador:***

    (3) "outra coisa ainda sem respiro as coisas do importar playlist"
    (4) "o botao superior esta mal aparecendo na tela"     <<< o PRINT 3: um `^` CORTADO
    (8) "as caixas e opçoes nao estao premium tao bem feias"

***E os tres vivem no MESMO dialogo*** - *o `#source-dialog`, que abre com o `#source-settings`.*

***Esta sonda mede:***
    1. o dialogo: onde comeca e acaba, e se o TOPO esta cortado
    2. cada filho dele: o `y`, a altura, e o respiro (a distancia entre eles)
    3. as caixas: os `<select>`, os `<input>`, e os `<button>`
"""
import io
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
import re
doDisco = dict(re.findall(r"(styles\.css|app\.js)\?v=(\d+)", h))
print("  o DISCO pede: " + json.dumps(doDisco))

MEDIR = """(function(){
  var d = document.getElementById('source-dialog');
  if (!d) return JSON.stringify({ erro: 'nao ha #source-dialog' });
  if (d.hidden || !d.open) return JSON.stringify({ erro: 'o dialogo esta FECHADO' });

  var rd = d.getBoundingClientRect();
  var cs = getComputedStyle(d);
  var out = {
    dialogo: {
      rect: Math.round(rd.width) + 'x' + Math.round(rd.height),
      y: Math.round(rd.y), fim: Math.round(rd.bottom),
      topoVisivel: rd.y >= 0 ? 'SIM (' + Math.round(rd.y) + ')' :
                   '** CORTADO em ' + Math.round(rd.y) + ' **',
      padding: cs.padding, gap: cs.gap, display: cs.display,
      overflowY: cs.overflowY, maxHeight: cs.maxHeight
    },
    filhos: []
  };
  var ant = null;
  Array.prototype.forEach.call(d.children, function(f, i){
    var r = f.getBoundingClientRect();
    var c = getComputedStyle(f);
    var respiro = ant === null ? null : Math.round(r.top - ant);
    out.filhos.push({
      i: i, quem: (f.id || f.className || f.tagName).toString().slice(0, 30),
      y: Math.round(r.top), h: Math.round(r.height),
      respiroAntes: respiro,
      margem: c.marginTop + ' / ' + c.marginBottom
    });
    ant = r.bottom;
  });
  // **E as caixas: os select, os input, e os botoes.**
  out.caixas = [];
  d.querySelectorAll('select, input, button').forEach(function(e, i){
    if (i > 14) return;
    var r = e.getBoundingClientRect();
    var c = getComputedStyle(e);
    out.caixas.push({
      quem: (e.id || e.className || e.tagName).toString().slice(0, 26),
      tipo: e.tagName + (e.type ? ':' + e.type : ''),
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      y: Math.round(r.y),
      raio: c.borderRadius, fundo: c.backgroundColor,
      borda: c.border, fonte: c.fontSize, padding: c.padding,
      foco: c.outlineWidth + ' ' + c.outlineStyle
    });
  });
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
time.sleep(15)

print("  a PAGINA carregou: " + str(ev("JSON.stringify(Array.from(document.styleSheets)"
                                            ".map(function(s){return String(s.href).split('/').pop()})"
                                            ".filter(Boolean))")))

# **Abrir o dialogo, pelo botao que o operador usa.**
print("\n  a abrir o `#source-settings`:")
print("    " + str(ev("(function(){ var b = document.getElementById('source-settings'); "
                        "if (!b) return '** nao ha botao'; b.click(); return 'cliquei'; })()")))
time.sleep(1.2)

print()
print("=" * 88)
print("  OS (3) (4) (8) — O DIALOGO DO IMPORTAR, POR DENTRO")
print("=" * 88)
print()
print(str(ev(MEDIR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so o `#source-dialog`: a Galeria e os outros dialogos nao entraram")
print("    - e nao testei o `:focus` de verdade (so o valor declarado)")
ws.close()
