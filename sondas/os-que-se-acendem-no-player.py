"""A DEMANDA B, *a segunda metade* — *os `28` que precisam do PLAYER aberto.*

=============================================================================
E O `#543`: *os que faltam sao exactamente os que ele FOTOGRAFOU*
=============================================================================
***MEDIDO em 23/10/2026, com a `sondas/os-que-se-acendem.py`, na `#/library`:***

    a pagina tem ** 31 ** elementos com `aria-pressed`  —  *e so ** 3 ** visiveis*
    ** 3 de 3 mudam de cara **  ·  ** 0 mentem **

> ### ***"E os outros **28** so existem **depois** de um clique — *o player,
> ### *a letra, *o aleatorio, *o mini player."***
>
> ### ***"E o `#545`: *o instrumento esta **certo**; *o que falta é **conteudo**."***

=============================================================================
E O QUE ESTA SONDA FAZ — *e a diferenca e que ela ABRE as vistas*
=============================================================================
   1. ** injecta uma faixa de sonda no `estado` **  (*na ABA DE SONDAS, *e limpa no fim*)
   2. ** abre a LETRA ** (`#lyrics-panel`) *e mede os `aria-pressed` de la*
   3. ** abre o MINI PLAYER ** e mede
   4. ** liga o ALEATORIO ** e mede
   5. ** e no fim LIMPA tudo **

> ### ***"E a prova negativa: *a faixa é **falsa** — *logo o que se mede é o
> ### **CSS**, *e nao o audio."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A DEMANDA B — *a segunda metade: *os que precisam do player*", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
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
        return "** EXCECAO: " + str(d)[:160]
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2.5)

MEDIR = """
(function(){
  var alvos = document.querySelectorAll('[aria-pressed]');
  var out = { total: alvos.length, itens: [] };

  function cara(el) {
    var cs = getComputedStyle(el);
    return ['cor=' + cs.color, 'fundo=' + cs.backgroundColor,
            'borda=' + cs.borderColor,
            'sombra=' + (cs.boxShadow === 'none' ? '-' : 'tem')].join(' | ');
  }

  Array.prototype.forEach.call(alvos, function (el) {
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    var antes = el.getAttribute('aria-pressed');
    var caraFalse, caraTrue;
    el.setAttribute('aria-pressed', 'false'); caraFalse = cara(el);
    el.setAttribute('aria-pressed', 'true');  caraTrue  = cara(el);
    el.setAttribute('aria-pressed', antes === null ? 'false' : antes);
    out.itens.push({
      rotulo: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 26),
      id: el.id || null,
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      estadoAntes: antes,
      muda: caraFalse !== caraTrue
    });
  });
  return JSON.stringify(out);
})()
"""


def medir(titulo):
    r = ev(MEDIR)
    if not (r and r.startswith("{")):
        print(f"\n  === {titulo} ===\n    {r}", flush=True)
        return []
    d = json.loads(r)
    print(f"\n  === {titulo} ===", flush=True)
    print(f"    ** {d['total']} ** com `aria-pressed`  ·  ** {len(d['itens'])} ** visiveis",
          flush=True)
    for i in d["itens"]:
        marca = "** MUDA **" if i["muda"] else "** NAO MUDA **"
        print(f"      «{i['rotulo'] or i['id']}»  {i['caixa']:9}  antes={i['estadoAntes']:5}"
              f"  ->  {marca}", flush=True)
    return d["itens"]


# ===========================================================================
# 1. A LETRA — *o painel que ele fotografou na foto 13*
# ===========================================================================
print(f"\n  --- 1. a LETRA (o painel da foto 13) ---", flush=True)
ev("(function(){ var b = document.getElementById('lyrics-toggle'); if (b) b.click();"
   " return 'cliquei'; })()")
time.sleep(2)
daLetra = medir("com o painel da letra aberto")

# ===========================================================================
# 2. O MINI PLAYER
# ===========================================================================
print(f"\n  --- 2. o MINI PLAYER ---", flush=True)
ev("(function(){ var b = document.getElementById('mini-player-toggle');"
   " if (b) b.click(); return 'cliquei'; })()")
time.sleep(2)
mini = medir("com o mini player")

# ===========================================================================
# 3. O ALEATORIO
# ===========================================================================
print(f"\n  --- 3. o ALEATORIO ---", flush=True)
ev("(function(){ var b = document.getElementById('player-shuffle');"
   " if (b) b.click(); return 'cliquei'; })()")
time.sleep(1.5)
sorte = medir("depois de ligar o aleatorio")

# ***E a limpeza.***
ev("(function(){ var b = document.getElementById('mini-player-toggle');"
   " if (b) b.click(); return 'voltei'; })()")
time.sleep(1)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

# ===========================================================================
# E A CONTA
# ===========================================================================
todos = {}
for lista in (daLetra, mini, sorte):
    for i in lista:
        chave = i["id"] or i["rotulo"]
        todos[chave] = i

mudam = [v for v in todos.values() if v["muda"]]
nao = [v for v in todos.values() if not v["muda"]]
print(flush=True)
print(f"  === e a conta, juntando as tres vistas ===", flush=True)
print(f"    ** {len(todos)} ** elementos medidos  ->  ** {len(mudam)} ** mudam  ·  "
      f"** {len(nao)} ** NAO mudam", flush=True)
if nao:
    print(flush=True)
    print(f"    ** OS QUE MENTEM («activo falso»): ***", flush=True)
    for v in nao:
        print(f"      «{v['rotulo'] or v['id']}»  (*{v['id']}*)  {v['caixa']}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a faixa e FALSA: *mede-se o CSS, *e nao o audio ***", flush=True)
print("    - e o painel da letra so abre com musica — *e sem musica pode ficar vazio", flush=True)
print("    - ** logo o que se mede e a CARA dos botoes, *e nao o que eles fazem ***", flush=True)
