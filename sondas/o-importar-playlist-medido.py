"""O `(2)` — O IMPORTAR PLAYLIST. *E a pergunta: e o MESMO dialogo que eu corrigi?*

***As palavras dele:***
    "a guia importar playlista ainda esta sem espaco as letras estao estranguladas"

***E eu ja mexi nisto DUAS vezes:***
    1. no `#source-dialog` (o "Fontes e aparencia") - `padding: 24px`, `gap: 16px`
    2. no `.text-button` - `inline-flex` + `gap: 8px`

> ***"Mas o `#playlist-import-open` abre o `#source-dialog` OU outro? *E o que eu
> vou medir ANTES de tocar em mais nada. *Ja perdi duas vezes por nao o fazer."***

***Esta sonda:***
    1. abre o importar playlist pelo `#playlist-import-open`
    2. diz QUAL dialogo abriu
    3. ** mede o `padding`, o `gap`, o `line-height` e o `letter-spacing` de CADA
       elemento dentro dele **
    4. e tira um PRINT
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
print("  O `(2)` — O IMPORTAR PLAYLIST", flush=True)
print("=" * 100, flush=True)

# **1. Ir para a Biblioteca, onde vive o botao.**
ev("(function(){ location.hash = '#/library'; return 1; })()")
time.sleep(2.5)
print("\n  1. clico no `#playlist-import-open`:", flush=True)
print("     " + str(ev("""(function(){
  var b = document.getElementById('playlist-import-open');
  if (!b) return '** nao ha botao';
  b.click();
  return 'cliquei';
})()""")), flush=True)
time.sleep(2)

# **2. QUAL dialogo abriu?**
print("\n  2. e QUE DIALOGO abriu:", flush=True)
print(str(ev("""JSON.stringify((function(){
  var abertos = [];
  document.querySelectorAll('dialog').forEach(function(d){
    if (d.open) abertos.push({ id: d.id, classes: d.className,
                               y: Math.round(d.getBoundingClientRect().y),
                               h: Math.round(d.getBoundingClientRect().height) });
  });
  return { abertos: abertos,
           foco: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : '(nenhum)' };
})())""")), flush=True)

# **3. As medidas de CADA elemento dentro dele.**
print("\n  3. e o espaco e a letra, POR ELEMENTO:", flush=True)
print(str(ev("""JSON.stringify((function(){
  var d = Array.prototype.slice.call(document.querySelectorAll('dialog')).filter(function(x){ return x.open; })[0];
  if (!d) return { erro: 'nenhum dialogo aberto' };
  var out = [];
  var todos = [d].concat(Array.prototype.slice.call(d.querySelectorAll('*')));
  todos.forEach(function(e){
    var r = e.getBoundingClientRect();
    if (r.height < 6 || r.width < 20) return;
    var cs = getComputedStyle(e);
    var texto = (e.textContent || '').replace(/\\s+/g,' ').trim();
    out.push({ quem: (e.id || e.className || e.tagName).toString().slice(0, 28),
               h: Math.round(r.height),
               padding: cs.padding, gap: cs.gap,
               fonte: cs.fontSize, linha: cs.lineHeight,
               espaco: cs.letterSpacing,
               display: cs.display,
               texto: texto.slice(0, 26) });
  });
  return { dialogo: d.id, itens: out.slice(0, 24) };
})())""")), flush=True)

guarda("o-2-o-importar-playlist.png")

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - leio os elementos com mais de 6px de altura: um texto fino escapa", flush=True)
print("    - e o 'linha' (line-height) e o valor CRU: 'normal' nao diz o numero", flush=True)
ws.close()
