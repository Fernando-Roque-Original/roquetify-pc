"""O `(4)` — O BOTAO DE REDEFINIR QUE ELE **NAO VE**.

***As palavras dele:***
    "nao vejo o botao de redefinir visual para voltar ao original"

***E o botao EXISTE:*** *`#appearance-reset`, com o texto **"Restaurar padrao"** -
 *e eu ja MEDI que ele **funciona** (repoe o tema e limpa as quatro chaves).*

> ***"Mas ele nao o VE. *E um botao que funciona e nao se ve e o mesmo que
> um botao que nao existe -* foi o que eu escrevi no `(7)` da lista anterior."***

***Esta sonda responde a TRES perguntas:***
    1. ONDE ele esta? (o `y`, e se esta dentro do ecra)
    2. Ele esta DENTRO do dialogo, e a que altura do scroll?
    3. ** e o que esta AO LADO dele ** - *porque o problema pode ser o vizinho
"""
import base64
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
SAIDA = os.path.join(APP, "sondas", "prints")
os.makedirs(SAIDA, exist_ok=True)

h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))), flush=True)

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


def guarda(nome):
    cap = cmd("Page.captureScreenshot", format="png")
    d = (cap.get("result") or {}).get("data")
    if not d:
        print(f"     ** {nome}: SEM PRINT", flush=True)
        return
    with open(os.path.join(SAIDA, nome), "wb") as f:
        f.write(base64.b64decode(d))
    print(f"     ** gravado: {nome} ({len(d)//1024} KB)", flush=True)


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

print("=" * 100, flush=True)
print("  O `(4)` — O BOTAO DE REDEFINIR", flush=True)
print("=" * 100, flush=True)

# **1. Sem abrir nada: ele esta VISIVEL na pagina?**
print("\n  1. SEM abrir o dialogo - ele esta na tela?", flush=True)
print(str(ev("""JSON.stringify((function(){
  var b = document.getElementById('appearance-reset');
  if (!b) return { erro: 'nao existe' };
  var r = b.getBoundingClientRect();
  return { existe: true, visivel: b.offsetParent !== null,
           texto: (b.textContent||'').trim(),
           title: b.getAttribute('title'),
           x: Math.round(r.x), y: Math.round(r.y),
           w: Math.round(r.width), h: Math.round(r.height),
           ecra: window.innerWidth + 'x' + window.innerHeight,
           dentroDoEcra: r.y >= 0 && r.y + r.height <= window.innerHeight };
})())""")), flush=True)

# **2. E com o dialogo aberto?**
print("\n  2. e COM o dialogo de Fontes e aparencia aberto:", flush=True)
ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(2.5)
print(str(ev("""JSON.stringify((function(){
  var b = document.getElementById('appearance-reset');
  var d = document.getElementById('source-dialog');
  var r = b.getBoundingClientRect();
  var rd = d.getBoundingClientRect();
  // **E onde ele esta DENTRO do dialogo?** - *a que distancia do topo.*
  return { visivel: b.offsetParent !== null,
           foraDaCaixa: r.y > rd.y + rd.height || r.y + r.height < rd.y,
           yDoBotao: Math.round(r.y), yDoDialogo: Math.round(rd.y),
           alturaDoDialogo: Math.round(rd.height),
           scrollTop: d.scrollTop, scrollHeight: d.scrollHeight,
           podeRolar: d.scrollHeight - d.clientHeight,
           // **E quanto FALTA rolar ate ele aparecer?**
           faltaRolar: Math.round(r.y - rd.y),
           texto: (b.textContent||'').trim(),
           pai: (b.parentElement.id || b.parentElement.className || b.parentElement.tagName).toString().slice(0,26),
           irmaos: Array.prototype.slice.call(b.parentElement.children).map(function(x){
             return ((x.id || x.className || x.tagName) + ':' + (x.textContent||'').trim().slice(0,16)).slice(0,44);
           }) };
})())""")), flush=True)

guarda("o-4-o-botao-de-redefinir.png")

# **3. E o que esta AO LADO dele?**
print("\n  3. e o que esta AO LADO dele, no mesmo contentor:", flush=True)
print(str(ev("""JSON.stringify((function(){
  var b = document.getElementById('appearance-reset');
  var mae = b.parentElement;
  var cs = getComputedStyle(mae);
  var out = [];
  Array.prototype.slice.call(mae.children).forEach(function(x){
    var r = x.getBoundingClientRect();
    out.push({ quem: (x.id || x.className || x.tagName).toString().slice(0,28),
               texto: (x.textContent||'').replace(/\\s+/g,' ').trim().slice(0,30),
               y: Math.round(r.y), h: Math.round(r.height), w: Math.round(r.width),
               visivel: x.offsetParent !== null });
  });
  return { mae: { id: mae.id, classes: mae.className, display: cs.display, gap: cs.gap },
           filhos: out };
})())""")), flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o `offsetParent` e null para `position: fixed`, logo 'visivel' pode mentir", flush=True)
print("    - e o `faltaRolar` compara com o TOPO do dialogo, nao com a janela", flush=True)
ws.close()
