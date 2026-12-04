"""O `(19)` — BAIXAR UMA FAIXA, e ver o que a linha diz.

***MEDIDO em 22/10/2026, com `sondas/o-que-a-biblioteca-diz-por-faixa.py`:***

    a Biblioteca .... ** 0 faixas ** e ** 0 baixadas **
    as linhas ....... ** 1 ** - e e o cartao "Musicas curtidas · Playlist · 0 faixas"

> ***"Sem uma faixa BAIXADA, o `(19)` e invisivel: *nao ha linha para ler.
> *E eu nao vou inventar uma - *vou baixar uma, pelo botao que existe."***

***Esta sonda:***
    1. poe uma faixa a tocar
    2. clica no `#player-download`
    3. espera o download
    4. vai a Biblioteca e LE A LINHA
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

ESTADO = """(function(){
  var out = {};
  // **1. O botao de baixar** - *e o `data-icon` dele, que diz o estado.*
  var b = document.getElementById('player-download');
  if (b) {
    var ic = b.querySelector('[data-icon]');
    out.botao = { existe: true, title: b.getAttribute('title') || '(sem)',
                  aria: b.getAttribute('aria-label') || '(sem)',
                  icone: ic ? ic.getAttribute('data-icon') : '(sem data-icon)',
                  disabled: b.disabled };
  } else { out.botao = { existe: false }; }
  // **2. O resumo da Biblioteca.**
  var r = document.getElementById('offline-summary');
  out.resumo = r ? (r.textContent || '').trim() : '(sem)';
  // **3. E o filtro** - *um botao que cicla.*
  var f = document.getElementById('library-filter') || document.getElementById('offline-filter');
  out.filtro = f ? { id: f.id, texto: (f.textContent || '').trim(),
                     title: f.getAttribute('title') || '(sem)' } : '(sem filtro)';
  // **4. A faixa actual.**
  var t = document.getElementById('player-title');
  out.faixa = t ? (t.textContent || '').trim().slice(0, 40) : '(sem)';
  return out;
})()"""

LINHA = """(function(){
  var vista = document.getElementById('library-view');
  if (!vista) return { erro: 'sem vista' };
  var out = { resumo: (document.getElementById('offline-summary') || {}).textContent || '(sem)',
              linhas: [] };
  vista.querySelectorAll('[class*=track], [class*=linha], li, article').forEach(function(e, i){
    if (i > 10) return;
    var r = e.getBoundingClientRect();
    if (r.height < 20) return;
    var t = (e.textContent || '').replace(/\\s+/g, ' ').trim();
    if (!t) return;
    out.linhas.push({
      altura: Math.round(r.height), largura: Math.round(r.width),
      classes: (e.className || '').toString().slice(0, 50),
      dataset: JSON.stringify(e.dataset || {}),
      texto: t.slice(0, 120),
      // **O que a linha MOSTRA sobre o ficheiro:**
      icones: Array.prototype.slice.call(e.querySelectorAll('[data-icon]'))
        .map(function(x){ return x.getAttribute('data-icon'); }),
      titulos: Array.prototype.slice.call(e.querySelectorAll('[title]'))
        .map(function(x){ return x.getAttribute('title'); }).slice(0, 6)
    });
  });
  return out;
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

print("=" * 96, flush=True)
print("  O `(19)` — BAIXAR UMA FAIXA", flush=True)
print("=" * 96, flush=True)

print("\n  1. o estado de partida:", flush=True)
try:
    print("     " + json.dumps(ev(ESTADO)), flush=True)
except Exception as e:
    print("     ** " + str(e)[:100], flush=True)

print("\n  2. ponho uma faixa a tocar:", flush=True)
try:
    ev("""(function(){
      var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
      if (b) b.click(); return 1;
    })()""")
    time.sleep(5)
    print("     " + json.dumps(ev(ESTADO)), flush=True)
except Exception as e:
    print("     ** " + str(e)[:100], flush=True)

print("\n  3. e clico no `#player-download`:", flush=True)
try:
    print("     " + str(ev("""(function(){
      var b = document.getElementById('player-download');
      if (!b) return '** nao ha botao';
      if (b.disabled) return '** o botao esta DISABLED';
      b.click();
      return 'cliquei';
    })()""")), flush=True)
except Exception as e:
    print("     ** " + str(e)[:100], flush=True)

for i in (2, 5, 10):
    time.sleep(i if i == 2 else i - (2 if i == 5 else 5))
    try:
        o = ev(ESTADO)
        print(f"     +{i}s: icone={o['botao'].get('icone')!r}  resumo={o['resumo']!r}", flush=True)
    except Exception as e:
        print(f"     +{i}s: ** {str(e)[:80]}", flush=True)

print("\n  4. e vou a Biblioteca, e leio as LINHAS:", flush=True)
try:
    ev("(function(){ location.hash = '#/library'; return 1; })()")
    time.sleep(3)
    o = ev(LINHA)
    if not isinstance(o, dict):
        o = json.loads(o)
    print(f"     o resumo: {o['resumo']!r}", flush=True)
    for l in o["linhas"]:
        print(f"     h={l['altura']}  classes={l['classes']}", flush=True)
        print(f"        icones={l['icones']}  titles={l['titulos']}", flush=True)
        print(f"        dataset={l['dataset']}", flush=True)
        print(f"        texto={l['texto']!r}", flush=True)
except Exception as e:
    print("     ** " + str(e)[:110], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o download precisa de rede: sem rede a linha nunca aparece", flush=True)
print("    - e so leio as classes que contenham `track`/`linha`/`li`/`article`", flush=True)
ws.close()
