"""O `#288` — *onde esta o `<label>` DE FACTO, e nao onde eu acho.*

=============================================================================
O QUE FICOU POR EXPLICAR
=============================================================================
***MEDIDO em 23/10/2026, com `sondas/o-respiro-de-todos-os-campos.py`:***

    #spotify-client-id ..... «Client ID público»       respiro ** -33 **
    #playlist-import-token . «Token de acesso Spotify» respiro **   0 **

> ### ***"E o `#spotify-client-id`: *o `<label>` esta **ANTES** dele no DOM —
> ### *e a medida diz `abaixo: -34`."***
>
> ### ***"E logo o `getBoundingClientRect` do `<label>` esta a apanhar
> ### **outra coisa**."***

=============================================================================
A SUSPEITA, e ela tem nome
=============================================================================
***Um `<label>` com `display: block` e **largura total** tem uma caixa que pode
**englobar** o campo seguinte — *e nesse caso `label.bottom > input.y`.*

> ### ***"E é o `#274` noutra forma: *o rotulo **aponta** e **cobre**."***

=============================================================================
E O QUE ESTA SONDA MEDE, e sao CINCO numeros por campo
=============================================================================
   1. ** o `x`/`y`/`largura`/`altura` do `<label>` **   (*a caixa dele*)
   2. ** o `x`/`y`/`largura`/`altura` do campo **
   3. ** o `display` e a `position` dos dois **
   4. ** a ordem no DOM **  (*quem vem primeiro*)
   5. ** e a distancia VERTICAL entre as duas caixas — *nos dois sentidos* **

> ### ***"E com os cinco, a pergunta «o rotulo esta em cima ou em baixo?» tem
> ### resposta **medida**, *e nao suposta."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  O `#288` — ONDE ESTA O `<label>` DE FACTO", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/home', safe='')}"
req = urllib.request.Request(abrir, method="PUT")
nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
alvo_id = nova.get("id")

ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
c = {"n": 0}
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
    c["n"] += 1
    i = c["n"]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    fim = time.time() + 60
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e2 = res["exceptionDetails"]
        d = ((e2.get("exception") or {}).get("description") or e2.get("text") or "?")
        return "** EXCECAO: " + str(d)[:120]
    if "value" not in (res.get("result") or {}):
        return "** SEM VALOR **"
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

ev("(function(){ var d = document.getElementById('playlist-import-dialog');"
   " if (d && !d.open) d.showModal(); return 'ok'; })()")
time.sleep(1.6)

# ===========================================================================
# A MEDIDA — *cinco numeros por campo*
# ===========================================================================
ANATOMIA = """
(function(){
  var ids = ['spotify-client-id', 'playlist-import-token', 'playlist-import-name',
             'playlist-import-input'];
  var out = [];
  ids.forEach(function(id){
    var e = document.getElementById(id);
    if (!e) { out.push({ id: id, erro: 'nao existe' }); return; }
    var l = document.querySelector('label[for="' + id + '"]');
    if (!l) { out.push({ id: id, erro: 'sem label[for]' }); return; }
    var re = e.getBoundingClientRect();
    var rl = l.getBoundingClientRect();
    var ce = getComputedStyle(e);
    var cl = getComputedStyle(l);
    /** ** A ordem no DOM: *quem vem primeiro. ** **/
    var pos = l.compareDocumentPosition(e);
    var ordem = (pos & Node.DOCUMENT_POSITION_FOLLOWING) ? 'label PRIMEIRO' : 'campo PRIMEIRO';
    out.push({
      id: id,
      ordem: ordem,
      label: {
        caixa: Math.round(rl.width) + 'x' + Math.round(rl.height),
        x: Math.round(rl.x), y: Math.round(rl.y),
        topo: Math.round(rl.top), base: Math.round(rl.bottom),
        display: cl.display, position: cl.position, float: cl.float
      },
      campo: {
        caixa: Math.round(re.width) + 'x' + Math.round(re.height),
        x: Math.round(re.x), y: Math.round(re.y),
        topo: Math.round(re.top), base: Math.round(re.bottom),
        display: ce.display, position: ce.position
      },
      /** ** A distancia vertical, nos dois sentidos. ** **/
      gapLabelAcima: Math.round(re.top - rl.bottom),
      gapLabelAbaixo: Math.round(rl.top - re.bottom),
      /** ** E a SOBREPOSICAO HORIZONTAL: *os dois ocupam a mesma faixa de `x`? ** **/
      mesmaFaixaX: !(rl.right <= re.left || re.right <= rl.left)
    });
  });
  return JSON.stringify(out);
})()
"""

print(f"\n  === a anatomia dos quatro campos do importar ===", flush=True)
r = ev(ANATOMIA)
if r and r.startswith("["):
    for i in json.loads(r):
        if i.get("erro"):
            print(f"    #{i['id']}: {i['erro']}", flush=True)
            continue
        print(f"\n    ** #{i['id']} **   ({i['ordem']})", flush=True)
        print(f"      label .. {i['label']['caixa']:10} x={i['label']['x']:5}"
              f"  topo={i['label']['topo']:5}  base={i['label']['base']:5}"
              f"  `{i['label']['display']}`", flush=True)
        print(f"      campo .. {i['campo']['caixa']:10} x={i['campo']['x']:5}"
              f"  topo={i['campo']['topo']:5}  base={i['campo']['base']:5}"
              f"  `{i['campo']['display']}`", flush=True)
        print(f"      gap(label em cima) = ** {i['gapLabelAcima']:4} **"
              f"   ·   gap(label em baixo) = ** {i['gapLabelAbaixo']:4} **", flush=True)
        print(f"      e a mesma faixa de `x`? ** {i['mesmaFaixaX']} **", flush=True)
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
print("    - o `getBoundingClientRect` mede a CAIXA, e nao o texto dentro dela", flush=True)
print("    - ** e um `<label>` com `display: block` tem a caixa da LARGURA TODA ***", flush=True)
print("    - logo a `base` do label pode ser o FUNDO da linha, e nao o fundo do TEXTO", flush=True)
