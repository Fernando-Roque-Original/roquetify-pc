"""O `(3)` — O RESPIRO EM BAIXO. *O que o print mostrou e a medicao nao.*

***O que eu VI no print do dialogo:***

    o dialogo ..... 560x977  numa janela de 1009   -> ** faltam 32px para caber **
    os dois ultimos cartoes de tema ("Ocean", "Wine") ... ** cortados em baixo **
    e o botao "Abrir no player Spotify" ................. ** fixo, sobre eles **

> ***"A correccao do `(3)` esta certa no TOPO, e **em baixo** o conteudo fica
> debaixo do botao - *e e isso que se le como «sem respiro»."***

***Esta sonda mede:***
    - o `padding-bottom` do corpo do dialogo
    - a posicao do ultimo cartao contra a do botao fixo
    - e se o ultimo cartao pode ROLAR ate acima dele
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
  var rd = d.getBoundingClientRect();
  var out = { dialogo: { y: Math.round(rd.y), h: Math.round(rd.height),
                         fundo: Math.round(rd.y + rd.height),
                         janela: window.innerHeight },
              // **1. O corpo, e o `padding-bottom` dele.**
              corpo: null,
              // **2. O botao fixo** - *o "Abrir no player Spotify".*
              botao: null,
              // **3. O ULTIMO cartao** - *e onde ele acaba.*
              ultimoCartao: null,
              // **4. E o que se ve a volta do botao.**
              sobreposicao: null };
  var corpo = d.querySelector('form, .dialog-body, .source-form, #source-form');
  if (corpo) {
    var rc = corpo.getBoundingClientRect();
    var cs = getComputedStyle(corpo);
    out.corpo = { quem: (corpo.id || corpo.className).slice(0, 24),
                  y: Math.round(rc.y), h: Math.round(rc.height),
                  paddingBottom: cs.paddingBottom, paddingTop: cs.paddingTop,
                  scrollHeight: corpo.scrollHeight, clientHeight: corpo.clientHeight,
                  overflow: cs.overflowY };
  }
  // **O ultimo elemento de conteudo dentro do dialogo.**
  var todos = d.querySelectorAll('.theme-card, [class*=card], [class*=preset], button, select');
  var ultimo = null;
  for (var i = todos.length - 1; i >= 0; i--) {
    var e = todos[i];
    var re = e.getBoundingClientRect();
    if (re.height < 20 || re.width < 40) continue;
    // **O botao fixo tem `position: fixed` ou `sticky`** - *e o ultimo CONTEUDO nao.*
    var pos = getComputedStyle(e).position;
    if (pos === 'fixed' || pos === 'sticky') { out.botao = {
      quem: (e.id || e.className || e.tagName).toString().slice(0, 26),
      texto: (e.textContent || '').trim().slice(0, 26),
      pos: pos, y: Math.round(re.y), h: Math.round(re.height) };
      continue; }
    ultimo = { quem: (e.id || e.className || e.tagName).toString().slice(0, 26),
               texto: (e.textContent || '').replace(/\\s+/g,' ').trim().slice(0, 22),
               y: Math.round(re.y), fundoEm: Math.round(re.y + re.height), h: Math.round(re.height) };
    break;
  }
  out.ultimoCartao = ultimo;
  // **E a SOBREPOSICAO: o botao tapa o ultimo conteudo?**
  if (ultimo && out.botao) {
    out.sobreposicao = {
      oBotaoComecaEm: out.botao.y,
      oConteudoAcabaEm: ultimo.fundoEm,
      tapa: ultimo.fundoEm > out.botao.y,
      quantosPx: Math.max(0, ultimo.fundoEm - out.botao.y)
    };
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
print("  O `(3)` — O RESPIRO EM BAIXO", flush=True)
print("=" * 96, flush=True)
try:
    print(str(ev(MEDIR)), flush=True)
except Exception as e:
    print("  ** " + str(e)[:120], flush=True)

print("\n  e agora ROLO o dialogo ate ao fim, e meco outra vez:", flush=True)
try:
    print("     " + str(ev("""(function(){
      var d = document.getElementById('source-dialog');
      var corpo = d.querySelector('form, .dialog-body, #source-form') || d;
      corpo.scrollTop = corpo.scrollHeight;
      return 'rolado a ' + corpo.scrollTop + ' de ' + corpo.scrollHeight;
    })()""")), flush=True)
    time.sleep(1.2)
    print(str(ev(MEDIR)), flush=True)
except Exception as e:
    print("     ** " + str(e)[:110], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o `ultimoCartao` e o primeiro `button`/`select`/cartao que encontro de baixo para cima", flush=True)
print("    - e pode haver conteudo sem ser botao/cartao que eu nao vejo", flush=True)
ws.close()
