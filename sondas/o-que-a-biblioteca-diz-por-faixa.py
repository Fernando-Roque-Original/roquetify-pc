"""O `(19)` — OS DOIS TIPOS DE DOWNLOAD, e o que a Biblioteca diz POR FAIXA.

***O que ele pediu:***
    "duas formas de descarregar - uma que fica em cache e outra que fica guardada
     como MP3 - e um sinal na Biblioteca para cada uma"
    "isso somente informaçao claro que nos nao ligamos para lgpd nesse caso"

***E o que eu ja li no codigo:***
    FILTROS_DA_BIBLIOTECA = ["todas", "curtidas", "baixadas"]     <<< tres filtros
    offlineSummary = "N baixadas · X MB"                          <<< o tamanho total
    mostrarIcone(playerDownload, baixada ? "baixada" : "baixar")  <<< e o botao diz

***Logo a pergunta exacta e:*** *cada LINHA da Biblioteca diz o que aquela faixa e?
    - esta em cache?   (stream guardado para tocar offline)
    - esta guardada?   (o MP3 descarregado)
    - ou nenhuma das duas?

***Esta sonda abre a Biblioteca e le as LINHAS, uma a uma.***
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

LINHAS = """(function(){
  var vista = document.getElementById('library-view');
  if (!vista) return { erro: 'sem #library-view' };
  var out = { filtros: [], resumo: null, linhas: [] };
  // **1. Os FILTROS da Biblioteca.**
  document.querySelectorAll('#library-view button, #library-view [role=tab]').forEach(function(b){
    var t = (b.textContent || '').replace(/\\s+/g, ' ').trim();
    if (t && t.length < 20 && /todas|curtidas|baixadas/i.test(t)) {
      out.filtros.push({ texto: t, activo: b.getAttribute('aria-pressed') || b.getAttribute('aria-selected') || '' });
    }
  });
  // **2. O resumo** - *"N baixadas · X MB".*
  var r = document.getElementById('offline-summary');
  out.resumo = r ? (r.textContent || '').trim() : '(sem resumo)';
  // **3. E as LINHAS** - *o que cada uma diz sobre o ficheiro.*
  vista.querySelectorAll('.track-row, [class*=track-row], li').forEach(function(linha, i){
    if (i > 8) return;
    var rr = linha.getBoundingClientRect();
    if (rr.height < 8) return;
    var texto = (linha.textContent || '').replace(/\\s+/g, ' ').trim();
    out.linhas.push({
      altura: Math.round(rr.height),
      texto: texto.slice(0, 90),
      // **E os atributos que a app DEIXA no elemento** - *e que podem dizer o estado.*
      dataset: JSON.stringify(linha.dataset || {}),
      classes: (linha.className || '').toString().slice(0, 60),
      temSvg: linha.querySelectorAll('svg').length,
      // **E os `data-icon`, que e onde a app marca o estado.**
      icones: Array.prototype.slice.call(linha.querySelectorAll('[data-icon]'))
        .map(function(e){ return e.getAttribute('data-icon'); }).slice(0, 8)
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
    while time.time() - t0 < 40:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:100])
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

ev("(function(){ location.hash = '#/library'; return 1; })()")
time.sleep(3)

print("=" * 98, flush=True)
print("  O `(19)` — O QUE A BIBLIOTECA DIZ POR FAIXA", flush=True)
print("=" * 98, flush=True)
try:
    o = ev(LINHAS)
    if not isinstance(o, dict):
        o = json.loads(o)
    if o.get("erro"):
        print("  ** " + o["erro"], flush=True)
    else:
        print(f"\n  os FILTROS: {o['filtros']}", flush=True)
        print(f"  o RESUMO ...: {o['resumo']!r}", flush=True)
        print(f"\n  e as LINHAS ({len(o['linhas'])}):", flush=True)
        for l in o["linhas"]:
            print(f"    h={l['altura']:4}  svg={l['temSvg']}  icones={l['icones']}", flush=True)
            print(f"        dataset={l['dataset']}   classes={l['classes']}", flush=True)
            print(f"        texto={l['texto']!r}", flush=True)
except Exception as e:
    print("  ** " + str(e)[:120], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - se a Biblioteca estiver VAZIA, nao ha linhas para ler: *a sonda nao mede nada*", flush=True)
print("    - e leio `.track-row` e `li`: uma linha com outra classe escapa", flush=True)
ws.close()
