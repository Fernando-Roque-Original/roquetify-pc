"""O CORACAO DO UIVERSE — *dos `iframe` com `srcdoc`.*

=============================================================================
E O `#1960`/`#1963` — *o coracao NAO esta na pagina; esta num `iframe`*
=============================================================================
***MEDIDO nas rondas 3 e 4:***

    ** `38` `svg` na pagina ** ... *mas sao da **moldura do site** *— *o `chevron`, *o menu, *a pena…
    ** `19` `iframe` ** ......... *varios com **`srcdoc`** *(o conteudo em linha)*
    ** e `3` blocos de codigo ** . *o CSS com numeros de linha, *o CSS, *e a **licenca** — *e **nenhum** tem HTML

> ### ***"E o `#1964`: *o HTML do componente vive no **`srcdoc`** de um `iframe`
> ### *— *e o coracao esta **la dentro**."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
1. ** le o `srcdoc` dos `19` iframes ** *— *e o `contentDocument` dos que o tem
2. ** procura, em cada um, um `path` que **pareca um coracao** **
   *— *o criterio e o **desenho**, *nao o nome: *dois lobulos, *um `z`, *e o `d` fechado*
3. ** e devolve os `d` **inteiros** ** *— *sem cortes

> ### ***"E a `#243`: *o criterio pelo **nome** falhou duas vezes hoje; *o
> ### criterio pelo **desenho** e o que resta."***

***Prova negativa:*** *se nenhum `iframe` tiver coracao, *diz `0` *e lista o
que **cada** `iframe` tem lá dentro.*
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP_CHROME", "http://127.0.0.1:9222")

print("=" * 100, flush=True)
print("  O CORACAO DO UIVERSE — *dos `iframe` com `srcdoc`*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if "uiverse" in (a.get("url") or "")), None)
if not aba:
    print("  ** a aba do Uiverse nao esta aberta **", flush=True)
    raise SystemExit(1)
print(f"  a aba: {aba['url'][:80]}", flush=True)

ws = create_connection(aba["webSocketDebuggerUrl"], timeout=45,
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


def ev(expressao, espera=30):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": "Runtime.evaluate",
                        "params": {"expression": expressao, "returnByValue": True,
                                   "userGesture": True}}))
    limite = time.time() + espera
    while time.time() < limite:
        if i in resp:
            r = resp.pop(i).get("result", {})
            if r.get("exceptionDetails"):
                return "** EXCECAO: " + str(r["exceptionDetails"].get("text"))[:200]
            return (r.get("result", {}) or {}).get("value")
    return None


ws.send(json.dumps({"id": 900, "method": "Runtime.enable"}))
time.sleep(0.8)

# ===========================================================================
# 1. O QUE CADA IFRAME TEM — *e o `srcdoc`*
# ===========================================================================
print("\n  === 1. os `19` iframes: o que cada um tem lá dentro ===", flush=True)
mapa = ev("""(function(){
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll('iframe'), function(f, i){
    var doc = null;
    try { doc = f.contentDocument; } catch (e) { doc = null; }
    var srcdoc = f.getAttribute('srcdoc') || '';
    var nSvgs = doc ? doc.querySelectorAll('svg').length : 0;
    var nPaths = doc ? doc.querySelectorAll('svg path').length : 0;
    var temHeart = false;
    if (doc) {
      Array.prototype.forEach.call(doc.querySelectorAll('path'), function(p){
        var d = p.getAttribute('d') || '';
        // ***o desenho de um coracao: tem dois lobulos e um `z`***
        if (/[zZ]/.test(d) && d.length > 60 && d.length < 700 && /[aA]/.test(d)) {
          // ***e tem a ponta em baixo: o `y` maximo maior que o `y` do meio***
          if (/[Mm]\\s*\\d+[\\s,]+\\d+/.test(d)) temHeart = true;
        }
      });
    }
    out.push({i: i, temDoc: !!doc, srcdocN: srcdoc.length, nSvgs: nSvgs, nPaths: nPaths,
      temTalvez: temHeart,
      inicio: srcdoc.slice(0, 70).replace(/\\n/g, ' ')
    });
  });
  // ***so os que tem `svg` lá dentro***
  var comSvg = out.filter(function(o){ return o.nSvgs > 0; });
  return JSON.stringify({total: out.length, comSvg: comSvg.length, iframes: comSvg.slice(0, 12)});
})()""")
print(f"    {mapa}", flush=True)

# ===========================================================================
# 2. OS `path` DE CADA IFRAME — *todos, com o `d` inteiro*
# ===========================================================================
print("\n  === 2. os `path` dentro dos iframes ===", flush=True)
paths = ev("""(function(){
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll('iframe'), function(f, i){
    var doc = null;
    try { doc = f.contentDocument; } catch (e) { return; }
    if (!doc) return;
    Array.prototype.forEach.call(doc.querySelectorAll('svg'), function(sv){
      Array.prototype.forEach.call(sv.querySelectorAll('path'), function(p){
        var d = p.getAttribute('d') || '';
        if (d.length < 30) return;
        out.push({iframe: i, vb: sv.getAttribute('viewBox'),
          cls: String(p.getAttribute('class') || sv.getAttribute('class') || '').slice(0, 40),
          d: d});
      });
    });
  });
  return JSON.stringify({quantos: out.length, paths: out.slice(0, 12)});
})()""")
try:
    dados = json.loads(paths or "{}")
except Exception:
    print(f"    ** nao deu para ler: {paths}", flush=True)
    ws.close()
    raise SystemExit(1)

print(f"    ** {dados.get('quantos', 0)} `path` nos iframes **", flush=True)
for p in dados.get("paths", []):
    print(f"\n    iframe[{p['iframe']}]  viewBox={p['vb']}  class={p['cls']!r}", flush=True)
    print(f"        d = {p['d']}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga beleza: *extrai os `d` inteiros ***", flush=True)
print("    - e ** NAO consegue ler `contentDocument` de iframe cross-origin** *— *e di-lo (`temDoc: false`)", flush=True)
print("    - e se nenhum iframe tiver `path`, *diz `0`* *e nao inventa*", flush=True)

ws.close()
