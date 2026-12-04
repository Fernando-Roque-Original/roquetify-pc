"""O `(19)` — O FILTRO CERTO (`#offline-filter`) e a LINHA, com informacao.

***O erro `#44`, e ja e a SEXTA vez hoje:***

    eu medi o `#library-filter` e li `texto: ''`
    -> mas o `#library-filter` e o campo de BUSCA da Biblioteca (um `<label>` com lupa)
    -> e o filtro de verdade e o ** `#offline-filter` ** - *que o `app.js L2698` escreve

> ***"Medi o elemento errado e escrevi «o filtro esta vazio». *O filtro nunca
> esteve vazio - *eu e que olhei para o campo de busca."***

***Esta sonda mede o filtro CERTO, e a linha de uma faixa BAIXADA.***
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
  var out = {};
  // **1. O FILTRO CERTO** - *o `#offline-filter`, e nao o #library-filter (que e a busca).*
  var f = document.getElementById('offline-filter');
  out.filtro = f ? {
    id: f.id,
    texto: (f.textContent || '').trim(),
    title: f.getAttribute('title') || '(sem)',
    aria: f.getAttribute('aria-label') || '(sem)',
    pressed: f.getAttribute('aria-pressed'),
    rect: (function(){ var r = f.getBoundingClientRect();
                       return Math.round(r.width) + 'x' + Math.round(r.height); })()
  } : '(nao existe)';
  // **2. E o campo de BUSCA** - *o que eu medi por engano.*
  var busca = document.getElementById('library-filter');
  out.busca = busca ? { tag: busca.tagName, tipo: busca.type || '(sem)',
                        placeholder: busca.placeholder || '(sem)' } : '(nao existe)';
  // **3. O resumo.**
  var r = document.getElementById('offline-summary');
  out.resumo = r ? (r.textContent || '').trim() : '(sem)';
  // **4. E as LINHAS da Biblioteca, com o que cada uma diz.**
  out.linhas = [];
  var vista = document.getElementById('library-view');
  if (vista) {
    vista.querySelectorAll('.library-row, [class*=library-row]').forEach(function(e, i){
      if (i > 3) return;
      var rr = e.getBoundingClientRect();
      var t = (e.textContent || '').replace(/\\s+/g, ' ').trim();
      out.linhas.push({
        altura: Math.round(rr.height),
        texto: t.slice(0, 130),
        // **O que a LINHA diz sobre o ficheiro:**
        botoes: Array.prototype.slice.call(e.querySelectorAll('button'))
          .map(function(b){ return (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 22); }),
        icones: Array.prototype.slice.call(e.querySelectorAll('[data-icon]'))
          .map(function(x){ return x.getAttribute('data-icon'); }),
        temTamanho: /\\d+([.,]\\d+)?\\s*(MB|KB|GB)/i.test(t),
        temData: /\\d{1,2}\\/\\d{1,2}|hoje|ontem/i.test(t)
      });
    });
  }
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
ev("(function(){ location.hash = '#/library'; return 1; })()")
time.sleep(3)

print("=" * 98, flush=True)
print("  O `(19)` — O FILTRO CERTO, E A LINHA", flush=True)
print("=" * 98, flush=True)
try:
    o = ev(MEDIR)
    if not isinstance(o, dict):
        o = json.loads(o)
    print(f"\n  o FILTRO (`#offline-filter`): {json.dumps(o.get('filtro'))}", flush=True)
    print(f"  o que eu medi antes (a BUSCA): {json.dumps(o.get('busca'))}", flush=True)
    print(f"  o RESUMO: {o.get('resumo')!r}", flush=True)
    print(f"\n  e as LINHAS ({len(o.get('linhas') or [])}):", flush=True)
    for l in o.get("linhas") or []:
        print(f"    h={l['altura']}  botoes={l['botoes']}", flush=True)
        print(f"      icones={l['icones']}   temTamanho={l['temTamanho']}  temData={l['temData']}", flush=True)
        print(f"      texto={l['texto']!r}", flush=True)
except Exception as e:
    print("  ** " + str(e)[:130], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - so leio `.library-row`: uma linha com outra classe escapa", flush=True)
print("    - e o `temTamanho` procura MB/KB/GB no TEXTO da linha", flush=True)
ws.close()
