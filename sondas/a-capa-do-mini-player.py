"""O `(5)` — *a capa do mini player, MEDIDA no ecra.*

=============================================================================
O QUE O OPERADOR ESCREVEU
=============================================================================
> ### ***"(5) mini player perdeu a capa da musica ficou minusculo"***

***E o defeito foi corrigido por CSS:*** *a coluna passou de `auto` para `68px`,
*e cada filho ganhou a sua celula.*

***Mas eu nunca o vi no ecra.*** *E o `(1)` e o `(5)` sao os **dois** que ainda
nao tinham passado pelo olho.*

=============================================================================
COMO, SEM O ELECTRON — *pela mesma via que funcionou no cartao*
=============================================================================
***O Chrome do `9222`.*** *Abro a app numa aba, *ponho o `body` em modo mini
player, *e meco a capa.*

> ***"E o modo mini player e uma **classe no `body`** — *logo eu o posso ligar
> sem depender das faixas dele."***

***O que esta sonda mede:***
   1. a capa (`#player-art`) — largura, altura, e a matriz do `transform`
   2. o `grid-template-columns` e o `grid-template-rows` do `.now-playing`
   3. ** o `elementFromPoint` no centro da capa** — *para saber que ela se ve*
"""
import json
import os
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
ALVO_URL = "http://127.0.0.1:4173/#/library"

print("=" * 100, flush=True)
print("  O `(5)` — A CAPA DO MINI PLAYER, MEDIDA NO ECRA", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote(ALVO_URL, safe='')}"
try:
    req = urllib.request.Request(abrir, method="PUT")
    nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
except Exception as e:
    print(f"\n  ** nao consegui abrir a aba: {str(e)[:90]} **", flush=True)
    raise SystemExit(1)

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
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:110]
    v = (res.get("result") or {}).get("value")
    return "** NONE" if v is None else v


cmd("Runtime.enable")
cmd("Page.enable")

for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2.5)
print(f"\n  a pagina ......... ** {ev('document.readyState')} **", flush=True)

MEDIDA = (
    "JSON.stringify((function(){"
    " var np = document.querySelector('.now-playing');"
    " var capa = document.getElementById('player-art');"
    " var copia = document.querySelector('.player-copy');"
    " if (!np || !capa) return { erro: 'sem now-playing ou sem capa' };"
    " var r = np.getBoundingClientRect(), rc = capa.getBoundingClientRect();"
    " var cn = getComputedStyle(np);"
    " function quem(x, y){ var e = document.elementFromPoint(Math.round(x), Math.round(y));"
    "   if (!e) return '(nada)'; return e.id || e.tagName + '.' + String(e.className).split(' ')[0]; }"
    " return {"
    "   eMini: document.body.classList.contains('is-mini-player'),"
    "   colunas: cn.gridTemplateColumns,"
    "   linhas: cn.gridTemplateRows,"
    "   nowPlaying: Math.round(r.width) + 'x' + Math.round(r.height),"
    "   capa: Math.round(rc.width) + 'x' + Math.round(rc.height),"
    "   capaNaTela: rc.top >= 0 && rc.left >= 0 && rc.bottom <= innerHeight,"
    "   quemNaCapa: quem(rc.x + rc.width/2, rc.y + rc.height/2),"
    "   copia: copia ? (function(){ var c2 = getComputedStyle(copia);"
    "     return c2.gridColumn + ' / ' + c2.gridRow; })() : '(sem copia)'"
    " };"
    " })())"
)

print("\n  --- ANTES: no dock normal ---", flush=True)
print(f"    {ev(MEDIDA)}", flush=True)

# ===========================================================================
# E LIGO O MODO MINI PLAYER — *e uma classe no `body`*
# ===========================================================================
# ***E eu confirmo que a classe entrou** — *porque medir sem confirmar o estado
# ja me custou uma tarde (o `#79`, o `#83`).*
print("\n  --- e agora, EM MODO MINI PLAYER ---", flush=True)
LIGA = ("(function(){"
        " document.body.classList.add('is-mini-player');"
        " return document.body.classList.contains('is-mini-player');"
        " })()")
print(f"    a classe entrou? ** {ev(LIGA)} **", flush=True)
time.sleep(1.5)
print(f"    {ev(MEDIDA)}", flush=True)

# **E a tela maior que o mini player** - *para o numero fazer sentido.*
print(f"\n  a janela: ** {ev('innerWidth')}x{ev('innerHeight')} **", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o perfil do Chrome esta VAZIO: nao ha faixa a tocar", flush=True)
print("    - logo a medida e do LAYOUT, e nao do desenho com uma capa real", flush=True)
print("    - e a capa sem `src` pode resolver de outro tamanho: *isso esta dito*", flush=True)
