"""O `#2498` — *os `11` relogios do uiverse, *lidos ao vivo.*

=============================================================================
O PEDIDO DO OPERADOR
=============================================================================
> ### ***«observe o uiverse o site de seu jeito ai la tem varios clocks maneiros»***

***E ele tem razao:*** *`uiverse.io/elements?search=clock` da' **`24+`**, *e da'
**`11`** componentes distintos.

=============================================================================
O QUE ESTA SONDA FAZ — *e ela NAO escreve no app*
=============================================================================
***Abre cada um dos `11` componentes*** *— *um de cada vez, *pela aba **`HTML`**
*(*com a sequencia completa de rato, *porque o `.click()` sozinho nao chega*) *—
*e le' o **`<svg>`** de cada um.*

*E guarda tudo em JSON, *para eu poder comparar sem voltar a abrir.*

> ### ***"E a `#610`: *o que interessa e' o **`<svg>`** *— *o resto do componente
> ### (o `<div>`, *o CSS, *as animacoes) *so' serve se eu quiser o **relogio
> ### a andar**, *e nao um icone."***
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")

COMPONENTES = [
    "david-mohseni/young-frog-89",
    "Gidarx/moody-falcon-73",
    "imtausef/ugly-wolverine-3",
    "Javierrocadev/massive-eagle-23",
    "vikramsinghnegi/shaggy-pig-17",
    "hayyangovinda/dangerous-bird-41",
    "Javierrocadev/ordinary-catfish-76",
    "Danishrehman786/quick-insect-72",
    "dexter-st/little-deer-49",
    "escannord/great-cheetah-66",
    "Praashoo7/young-turtle-98",
    "NK2552003/fat-goose-73",
]

print("=" * 100, flush=True)
print("  O `#2498` — *os relogios do uiverse*", flush=True)
print("=" * 100, flush=True)
print(f"  componentes a ler: ** {len(COMPONENTES)} **", flush=True)


def abrir(url):
    """Abre uma aba nova e devolve o `targetId`."""
    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
    pg = next((a for a in alvos if a.get("type") == "page"), None)
    ws = create_connection(pg["webSocketDebuggerUrl"], timeout=60,
                           max_size=64 * 1024 * 1024, suppress_origin=True)
    n = {"i": 0}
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

    def cmd(metodo, **p):
        n["i"] += 1
        i = n["i"]
        ws.send(json.dumps({"id": i, "method": metodo, "params": p}))
        t = time.time() + 45
        while time.time() < t:
            if i in resp:
                return resp.pop(i)
            time.sleep(0.05)
        return {}

    r = cmd("Target.createTarget", url=url)
    tid = (r.get("result", {}) or {}).get("targetId")
    ws.close()
    return tid


def ler_componente(tid):
    """Le' o `HTML` e o `CSS` do componente."""
    for _ in range(30):
        time.sleep(1)
        alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
        pg = next((a for a in alvos if a.get("id") == tid), None)
        if pg and (pg.get("title") or "").strip() not in ("", "about:blank"):
            break
    if not pg:
        return None
    ws = create_connection(pg["webSocketDebuggerUrl"], timeout=60,
                           max_size=64 * 1024 * 1024, suppress_origin=True)
    n = {"i": 0}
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

    def cmd(metodo, **p):
        n["i"] += 1
        i = n["i"]
        ws.send(json.dumps({"id": i, "method": metodo, "params": p}))
        t = time.time() + 45
        while time.time() < t:
            if i in resp:
                return resp.pop(i)
            time.sleep(0.05)
        return {}

    def ev(x):
        r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
        res = r.get("result", {})
        if res.get("exceptionDetails"):
            return None
        return (res.get("result", {}) or {}).get("value")

    cmd("Runtime.enable")
    time.sleep(2)

    # ***clique em HTML, *com a sequencia completa de rato***
    ev("""(function(){
      var a=null; document.querySelectorAll('button').forEach(function(b){
        if((b.textContent||'').trim()==='HTML') a=b;
      });
      if(!a) return 0;
      var r=a.getBoundingClientRect();
      ['pointerdown','mousedown','pointerup','mouseup','click'].forEach(function(t){
        a.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,composed:true,
          clientX:r.x+r.width/2, clientY:r.y+r.height/2, view:window}));
      });
      return 1;
    })()""")
    time.sleep(1.5)

    html = ev("""(function(){
      var out = null;
      document.querySelectorAll('pre, textarea').forEach(function(e){
        var t = (e.value || e.textContent || '').trim();
        if (out) return;
        if (t.indexOf('<') === -1) return;
        if (t.length < 25) return;
        out = t;
      });
      return out;
    })()""")

    # ***e o `svg` que o componente DESENHA, *no preview***
    svg = ev("""(function(){
      var svgs = [];
      document.querySelectorAll('svg').forEach(function(s){
        var r = s.getBoundingClientRect();
        if (r.width < 18 || r.width > 300) return;
        var p = s.querySelector('path, circle, rect, line, polyline, polygon');
        if (!p) return;
        svgs.push({viewBox: s.getAttribute('viewBox'), w: Math.round(r.width),
          d: Array.prototype.map.call(s.querySelectorAll('path'), function(x){ return x.getAttribute('d'); }),
          tags: Array.prototype.map.call(s.querySelectorAll('path, circle, rect, line'), function(x){ return x.tagName; })
        });
      });
      return JSON.stringify(svgs.slice(0, 4));
    })()""")

    ws.close()
    return {"html": html, "svgPreview": svg}


tudo = {}
for nome in COMPONENTES:
    url = f"https://uiverse.io/{nome}"
    print(f"\n  === {nome} ===", flush=True)
    try:
        tid = abrir(url)
        d = ler_componente(tid)
        if not d or not d.get("html"):
            print("     ** nao consegui ler **", flush=True)
            continue
        html = d["html"]
        # ***extrai o `<svg>` do HTML***
        svgs = re.findall(r"<svg\b.*?</svg>", html, re.S)
        temAnim = bool(re.search(r"@keyframes|animation\s*:", html))
        temCss = ".{" in html or bool(re.search(r"\.[a-z-]+\s*\{", html))
        print(f"     tamanho do HTML: ** {len(html)} ** caracteres", flush=True)
        print(f"     tem `svg`: ** {len(svgs)} **   tem `@keyframes`/`animation`: ** {temAnim} **", flush=True)
        if svgs:
            s = svgs[0]
            vb = re.search(r'viewBox="([^"]+)"', s)
            ds = re.findall(r'd="([^"]+)"', s)
            print(f"     `viewBox`: `{vb.group(1) if vb else '?'}`   `path`s: ** {len(ds)} **", flush=True)
            for i, dd in enumerate(ds[:3]):
                print(f"        path {i+1}: `{dd[:66]}`", flush=True)
        tudo[nome] = {"html": html, "svg": svgs[0] if svgs else None,
                      "temAnimacao": temAnim}
    except Exception as e:
        print(f"     ** erro: {type(e).__name__} **", flush=True)

with io.open(os.path.join(SAIDA, "uiverse-clocks.json"), "w", encoding="utf-8") as f:
    json.dump(tudo, f, ensure_ascii=False, indent=1)
print(f"\n  guardado em `backups/os-prints/uiverse-clocks.json` *(*{len(tudo)} componentes*)", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO toca no app ***", flush=True)
print("    - e o HTML e' **verbatim** do uiverse ao vivo", flush=True)
print("    - e so' o **`<svg>`** interessa para um icone *— *as animacoes so' se for relogio a andar", flush=True)
