"""A FOTO 3, *medida com o criterio que o PRINT me deu: *o RAIO.*

=============================================================================
E O QUE A SONDA ANTIGA MEDIU, *e o que ela NAO viu*
=============================================================================
***MEDIDO em 23/10/2026, com a `sondas/a-barra-dos-tres.py`:***

    os tres botoes ...... ** spread `0` **  ·  altura ** `32` **
    *e eu escrevi: *«esta corrigido»*

> ### ***"E o `#519`: *o `y` esta **igual** e o olho **mesmo assim** ve desalinho —
> ### *porque o `⋯` é um **circulo** ao lado de **dois retangulos**."***
>
> ### ***"E o olho tem razao: *um circulo de `44` ao lado de retangulos de `40`
> ### *nao parece alinhado, *mesmo com os centros no mesmo `y`."***

=============================================================================
E O QUE ESTA SONDA MEDE, e sao quatro coisas por botao
=============================================================================
   1. ** o `y` e a **altura
   2. ** e o **`border-radius`**   <<< ** o criterio que faltava **
   3. ** e o `padding`, *que decide a altura
   4. ** e a **largura

> ### ***"E o critério: *se um tem `border-radius` de circulo e os outros nao,
> ### *entao as **alturas iguais nao bastam** — *ou os tres ficam redondos,
> ### *ou os tres ficam retangulares."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A FOTO 3 — *o `⋯` e o RAIO*", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/search', safe='')}"
req = urllib.request.Request(abrir, method="PUT")
nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
alvo_id = nova.get("id")

ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
nmsg = {"n": 0}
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
    nmsg["n"] += 1
    i = nmsg["n"]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    fim = time.time() + 90
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True,
            awaitPromise=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e2 = res["exceptionDetails"]
        d = ((e2.get("exception") or {}).get("description") or e2.get("text") or "?")
        return "** EXCECAO: " + str(d)[:150]
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

# ***E a busca, *para a barra dos tres existir.***
ev("""
(function(){
  var caixa = document.getElementById('search-input');
  if (!caixa) return 'sem caixa';
  caixa.value = 'funk brasileiro';
  caixa.dispatchEvent(new Event('input', { bubbles: true }));
  var f = caixa.form;
  if (f) f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  return 'busquei';
})()
""")
time.sleep(8)

MEDIR = """
(function(){
  /** ** O `#517`: *o `y`, a altura, *e o RAIO de cada um dos tres. ** **/
  var alvos = [
    { nome: 'a barra dos tres', seletor: '.result-actions, .track-actions, .search-actions' },
    { nome: 'o hero dos resultados', seletor: '.result-hero, .search-hero, .hero' }
  ];
  var out = { grupos: [] };

  /** ** E procuro os botoes por TEXTO, *que e como o print os mostra. ** **/
  var todos = document.querySelectorAll('button, a');
  var achados = [];
  Array.prototype.forEach.call(todos, function (b) {
    var t = (b.textContent || '').trim().toLowerCase();
    var r = b.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return;
    var rotulo = null;
    if (t.indexOf('ouvir agora') >= 0) rotulo = 'Ouvir agora';
    else if (t.indexOf('fila') >= 0) rotulo = '+ Fila';
    else if (t === '' || t === '⋯' || t === '...' || /^[\\u2026.]+$/.test(t)) rotulo = 'o ⋯';
    if (!rotulo) return;
    var cs = getComputedStyle(b);
    achados.push({
      rotulo: rotulo,
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      x: Math.round(r.x), y: Math.round(r.y),
      raio: cs.borderRadius,
      padding: cs.padding,
      fundo: cs.backgroundColor,
      temTexto: t.length > 0,
      texto: (b.textContent || '').trim().slice(0, 14)
    });
  });

  /** ** E o `y` do CENTRO, *que e o que o olho compara. ** **/
  achados.forEach(function (a) {
    var h = parseInt(a.caixa.split('x')[1], 10);
    a.centro = a.y + Math.round(h / 2);
  });
  out.botoes = achados;
  return JSON.stringify(out);
})()
"""

print(f"\n  === os botoes da barra, *um a um ===", flush=True)
r = ev(MEDIR)
if r and r.startswith("{"):
    d = json.loads(r)
    botoes = d.get("botoes", [])
    if not botoes:
        print(f"    ** nao achei os tres botoes — *e a busca pode nao ter corrido ***", flush=True)
    for b in botoes:
        print(f"\n    «{b['rotulo']}»  ({b['texto'][:12]!r})", flush=True)
        print(f"       caixa ..... ** {b['caixa']} **   x={b['x']}  y={b['y']}  "
              f"** centro={b['centro']} **", flush=True)
        print(f"       raio ...... ** {b['raio']} **", flush=True)
        print(f"       padding ... ** {b['padding']} **", flush=True)
        print(f"       fundo ..... {b['fundo']}", flush=True)

    if len(botoes) >= 2:
        alturas = [int(b["caixa"].split("x")[1]) for b in botoes]
        centros = [b["centro"] for b in botoes]
        raios = set(b["raio"] for b in botoes)
        print(flush=True)
        print(f"    ** as alturas .. {alturas}  ->  diferenca ** {max(alturas)-min(alturas)} ** **",
              flush=True)
        print(f"    ** os centros .. {centros}  ->  diferenca ** {max(centros)-min(centros)} ** **",
              flush=True)
        print(f"    ** e os raios .. ** {sorted(raios)} **  ->  "
              f"** {len(raios)} valor(es) diferente(s) **", flush=True)
        if len(raios) > 1:
            print(flush=True)
            print(f"    ** E AQUI ESTA O `#517`: *ha ** {len(raios)} ** raios diferentes — "
                  f"*e os centros iguais NAO bastam ***", flush=True)
else:
    print(f"    {r}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a barra dos tres so existe com RESULTADOS: *sem busca, *ela nao esta la ***", flush=True)
print("    - e o `⋯` pode nao ter texto — *logo procuro-o pelo **vazio** *— *e isso pode apanhar outros", flush=True)
print("    - ** logo o `raio` so vale para os que eu identifiquei ***", flush=True)
