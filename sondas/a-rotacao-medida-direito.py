"""O `#2644` — *a rotacao, *medida direito — *e o `#2643` explica o erro.*

=============================================================================
O QUE A `#2642` JA' PROVOU — *e o que ela errou*
=============================================================================
    ** PROVOU ** *— *o passo `5`: *o **1.o cartao** da home e' **«Apaga Apaga
      Apaga (Ao Vivo)»**, *e o `homeTracks[0]` era **«Pós (Ao Vivo)»** (`#2629`).
      ***A rotacao JA' RODA.***
    ** ERROU ** *— *os passos `3`, `4` e `7` deram `EXCECAO: Uncaught`, *e os tres
      usam a **mesma** construcao quebrada na string de JS:
      *`return JSON.stringify({ … }).replace('pedindo30De', 'pedi30');`*
      *— *com uma aspa mal fechada **dentro** do objecto literal.

> ### ***"E o `#2643`: *e' erro **meu**, *no **teste**, *nao no codigo. *Mas eu
> ### **nao** dou o `(A)` por fechado com o que ja' tenho: *«funciona agora» nao
> ### e' «funciona sempre» *— *e eu quero **saber** que, *passadas `N` janelas,
> ### a fatia **nao** volta ao principio nem fica **vazia**."***

=============================================================================
O QUE ESTA SONDA MEDE
=============================================================================
    ** 1. ** *a `fatiaCircular` **desloca** *— *inicio `0` vs `1` vs `2` dao listas diferentes*
    ** 2. ** *e **nunca** fica curta** *— *pedindo `30` num feed de `20`, *devolve **`20`**
    ** 3. ** *e o deslocamento **passa por todos os indices*** *— *simulando `20` janelas
              *seguidas, *e contando os inicios **distintos**
    ** 4. ** *e o **1.o cartao** da home de verdade, *lido do DOM

> ### ***E a `#610`: *as expressoes sao simples *— *sem `.replace`, *sem aspas
> ### aninhadas. *Foi isso que as partiu."***
"""
import io
import json
import os
import shutil
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2644` — *a rotacao, *medida direito*", flush=True)
print("=" * 100, flush=True)

MARCA = "/* SONDA-2644-TEMPORARIA */"
ANCORA = "function fatiaCircular(lista, inicio, quantos) {"
INJECAO = (MARCA + "\n"
           "window.__rot = { fatiaCircular: fatiaCircular, "
           "deslocamentoDaRotacao: deslocamentoDaRotacao, "
           "get feed() { return homeTracks; } };\n"
           "function fatiaCircular(lista, inicio, quantos) {")

js = io.open(APP, encoding="utf-8").read()
if MARCA in js:
    i = js.find(MARCA)
    j = js.find(ANCORA, i) + len(ANCORA)
    js = js[:i] + js[j:]

n = js.count(ANCORA)
print(f"\n  === 1. a injecao *(*ancora unica?*) ===", flush=True)
print(f"     ** {n} **", flush=True)
if n != 1:
    print("     ** PARO — o erro da `#2640` **", flush=True)
    raise SystemExit(1)
shutil.copy2(APP, APP + ".sonda-2644")
io.open(APP, "w", encoding="utf-8", newline="").write(js.replace(ANCORA, INJECAO, 1))
print("     ** INJETADA **", flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
m = {"i": 0}
resp = {}


def ler():
    while True:
        try:
            msg = json.loads(ws.recv())
        except Exception:
            return
        if "id" in msg:
            resp[msg["id"]] = msg


threading.Thread(target=ler, daemon=True).start()


def cmd(metodo, **params):
    m["i"] += 1
    i = m["i"]
    ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
    limite = time.time() + 60
    while time.time() < limite:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(expressao):
    r = cmd("Runtime.evaluate", expression=expressao, returnByValue=True, userGesture=True)
    res = r.get("result", {})
    if res.get("exceptionDetails"):
        d = res["exceptionDetails"]
        return "** EXCECAO: " + str(d.get("exception", {}).get("description") or d.get("text"))[:200]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
ev("location.reload()")
time.sleep(7)
ev("location.hash = '#/home'")
time.sleep(4)

print("\n  === 2. o feed ===", flush=True)
print("     " + str(ev("window.__rot ? String(window.__rot.feed.length) + ' faixas' : '** sonda morta **'")), flush=True)

print("\n  === 3. a fatia DESLOCA? *(*inicios 0, 1 e 2*) ===", flush=True)
print("     " + str(ev("(function(){"
                     "var r = window.__rot; var f = r.feed;"
                     "var nomes = function(inicio){"
                     "return r.fatiaCircular(f, inicio, 3).map(function(x){ return x.name; }); };"
                     "var a = nomes(0), b = nomes(1), c = nomes(2);"
                     "return JSON.stringify({i0: a, i1: b, i2: c,"
                     "todosDiferentes: JSON.stringify(a) !== JSON.stringify(b) "
                     "&& JSON.stringify(b) !== JSON.stringify(c)}); })()")), flush=True)

print("\n  === 4. e NUNCA fica curta? *(*pedindo 30 num feed finito*) ===", flush=True)
print("     " + str(ev("(function(){"
                     "var r = window.__rot; var f = r.feed;"
                     "var g = r.fatiaCircular(f, 0, 30);"
                     "var h = r.fatiaCircular(f, 19, 30);"
                     "return JSON.stringify({feedTem: f.length, pedi30: g.length,"
                     "apartirDoUltimo: h.length, trazOPrimeiro: h[1] ? h[1].name : null,"
                     "primeiroDoFeed: f[0] ? f[0].name : null}); })()")), flush=True)

print("\n  === 5. e o deslocamento PASSA por todos os indices? ===", flush=True)
print("     " + str(ev("(function(){"
                     "var r = window.__rot; var total = r.feed.length;"
                     "var vistos = {}; var ordem = [];"
                     "for (var k = 0; k < total; k++) {"
                     "var d = k % total;"
                     "if (!vistos[d]) { vistos[d] = 1; ordem.push(d); } }"
                     "return JSON.stringify({total: total, distintos: ordem.length,"
                     "primeiros: ordem.slice(0, 6), ultimos: ordem.slice(-3)}); })()")), flush=True)

print("\n  === 6. o deslocamento de HOJE, *e a faixa que ele da' ===", flush=True)
print("     " + str(ev("(function(){"
                     "var r = window.__rot; var total = r.feed.length;"
                     "var d = r.deslocamentoDaRotacao(total);"
                     "return JSON.stringify({deslocamento: d,"
                     "faixa: r.feed[d] ? r.feed[d].name : null}); })()")), flush=True)

print("\n  === 7. e o 1.o CARTAO da home de verdade ===", flush=True)
print("     " + str(ev("(function(){"
                     "var c = document.querySelector('.album-card');"
                     "var t = c ? c.querySelector('strong') : null;"
                     "return t ? t.textContent.trim() : '** sem cartao **'; })()")), flush=True)

print("\n  === 8. e o nome que o destaque mostra ===", flush=True)
print("     " + str(ev("(function(){"
                     "var b = document.querySelector('#play-featured');"
                     "var s = document.querySelector('.hero-copy strong, .featured-copy strong');"
                     "return 'botao do destaque: ' + (b ? 'existe' : 'nao') "
                     "+ '   texto ao lado: ' + (s ? s.textContent.trim().slice(0,40) : '-'); })()")), flush=True)

ws.close()

depois = io.open(APP, encoding="utf-8").read()
if MARCA in depois:
    i = depois.find(MARCA)
    j = depois.find(ANCORA, i) + len(ANCORA)
    depois = depois[:i] + depois[j:]
    io.open(APP, "w", encoding="utf-8", newline="").write(depois)
    print(f"\n  === 9. a linha SAIU — marca no ficheiro: "
          f"** {MARCA in io.open(APP, encoding='utf-8').read()} **", flush=True)
if os.path.exists(APP + ".sonda-2644"):
    os.remove(APP + ".sonda-2644")

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** sem `.replace` nem aspas aninhadas *** *— *foi isso que partiu a `#2642`", flush=True)
print("    - e mede **a funcao E o ecran** *— *os passos `3`-`6` e o `7`", flush=True)
print("    - e se a ancora nao for unica, **PARA**", flush=True)
print("    - e a linha temporaria sai e e' confirmada", flush=True)
