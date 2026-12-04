"""O BOTAO DE CURTIR DO SPOTIFY — *os dois estados, lidos do Spotify dele.*

=============================================================================
E O `#1930` — *o que ja foi lido, e o que falta*
=============================================================================
***MEDIDO na ronda 38, contra o Spotify dele na porta `9222`:***

    ** o botao «Adicionar a Musicas curtidas», `0 0 16 16` **
       `M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13` ..... o **miolo**
       `M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8` ................. o **aro**
       `M11.75 8a.75.75 0 0 1-.75.75H8.75V11a.75.75 0 0 1-1.5 0V8.75H5a.75.75 0 0 1 0-1.5h2.25V5a.75.75 0 0 1 1.5 0v2.25H11a.75.75 0 0 1 .75.75` ... o **`+`**

    ** e o NOSSO** *(`#player-favorite`)* *— *um **coracao** *(`M1.69 2A4.582…`)*

> ### ***"E o operador escolheu: *copiar o `+`/`✓` do Spotify de hoje."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
1. ** le o `+` ** *— *da versao `0 0 16 16` (a barra de baixo)
2. ** e procura o `✓` ** *— *o estado **guardado**

> ### ***"E a prova negativa: *se o `✓` nao estiver no DOM (a faixa dele nao
> ### esta guardada), *esta sonda **di-lo** *e nao inventa um."***
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP_SPOTIFY", "http://127.0.0.1:9222")

print("=" * 100, flush=True)
print("  O BOTAO DE CURTIR DO SPOTIFY — *o `+` e o `✓`*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
paginas = [a for a in alvos if a.get("type") == "page"]
if not paginas:
    print("  ** nao ha pagina no Spotify **", flush=True)
    raise SystemExit(1)
ws = create_connection(paginas[0]["webSocketDebuggerUrl"], timeout=45,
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
time.sleep(0.6)

print("\n  === 1. o botao «Musicas curtidas» — TODOS os `path`, com o estado de cada um ===", flush=True)
leitura = ev("""(function(){
  var achados = [];
  Array.prototype.forEach.call(document.querySelectorAll('button'), function(b){
    var l = b.getAttribute('aria-label') || '';
    if (!/M[uú]sicas curtidas/i.test(l)) return;
    var s = b.querySelector('svg');
    if (!s) return;
    var ps = [];
    Array.prototype.forEach.call(s.querySelectorAll('path'), function(p){
      ps.push({d: p.getAttribute('d'),
        hidden: p.hasAttribute('hidden'),
        display: getComputedStyle(p).display});
    });
    achados.push({rotulo: l, checked: b.getAttribute('aria-checked'),
      vb: s.getAttribute('viewBox'), paths: ps});
  });
  return JSON.stringify({quantos: achados.length, botoes: achados});
})()""")
try:
    dados = json.loads(leitura or "{}")
except Exception:
    print(f"    ** nao deu para ler: {leitura}", flush=True)
    ws.close()
    raise SystemExit(1)

for b in dados.get("botoes", []):
    print(f"\n    ** «{b['rotulo']}» **  checked={b['checked']}  viewBox={b['vb']}", flush=True)
    for p in b["paths"]:
        marca = "VISIVEL" if p["display"] != "none" else "escondido"
        print(f"      [{marca}] {p['d'][:110]}", flush=True)

print("\n  === 2. e o `✓` — *algum `path` com um visto?* ===", flush=True)
visto = ev("""(function(){
  var achados = {};
  Array.prototype.forEach.call(document.querySelectorAll('svg path'), function(p){
    var d = p.getAttribute('d') || '';
    if (d.length < 40 || d.length > 220) return;
    // ***o visto do Spotify: tem `l` em diagonal, ou um `-` a descer***
    if (!/[lL]-?[\\d.]/.test(d)) return;
    if (!/[zZ]/.test(d)) return;
    achados[d] = (achados[d] || 0) + 1;
  });
  var lista = Object.keys(achados).slice(0, 10).map(function(d){ return {vezes: achados[d], d: d.slice(0, 150)}; });
  return JSON.stringify({distintos: Object.keys(achados).length, lista: lista});
})()""")
print(f"    {visto}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO inventa o `✓`: *se nao estiver no DOM, *di-lo ***", flush=True)
print("    - e ** NAO guarda nenhuma faixa no Spotify dele ** *— *so le*", flush=True)
print("    - e se nao houver botao «Musicas curtidas» na pagina, *diz `0 botoes`*", flush=True)

ws.close()
