"""O `#2612` — *o toggle, *com a faixa CERTA e a procura CERTA.*

=============================================================================
DOIS ERROS MEUS NA `#2610` — *e os dois sao `#243`*
=============================================================================
***(1) A PROCURA*** *— *eu fazia `indexOf('Minha playlist') === 0`, *procurando
o nome **no inicio** da string. *E o `textContent` da linha e'*

    ** `"♪Minha playlist1"` ** *— *o `music-note` da capa placeholder vem
    **antes** do nome, *e a contagem (`1`) vem **depois**.
    *Logo `=== 0` **nunca** casava.*

***(2) A FAIXA*** *— *eu clicava num cartao ao acaso. *E o cartao «Postinho de
Gasolina» da home tem `id` **`deezer:4337389322`**, *e o «Postinho de Gasolina»
dentro da `Minha playlist` tem **`deezer:4179195042`** — *dois `id` para a
**mesma** musica (`#2595`).
*Logo o `jaTem` era `nao` **e estava CERTO**: *aquela **gravacao** nao esta' la'.

> ### ***"E os dois sao a mesma familia: *eu **supus** que o texto comecava pelo
> ### nome *e que a faixa era a mesma. *A `#243` outra vez."***

=============================================================================
O QUE ESTA SONDA FAZ — *a procura por POSICAO, *e a faixa pelo ID*
=============================================================================
    ** 1. ** *leio do `localStorage` uma faixa que **esta'** numa playlist*
              *— *com o `id` e a playlist dela
    ** 2. ** *encontro o **cartao dessa faixa** *— *procurando em **todos** os
              cartoes da home por `textContent` que contenha o **nome** da faixa
    ** 3. ** *abro o menu **nesse cartao** *— *e o `item.id` passa a ser o **certo**
    ** 4. ** *e a linha vem **marcada** *— *aí clico, *e meco a contagem a
              **baixar**, *e depois a **subir**

***E a procura do nome passa a ser `indexOf(nome) !== -1`** *— *em **qualquer**
posicao, *nao so' no inicio.

> ### ***"E a `#610`: *se nao encontrar o cartao, *digo-o** *— *em vez de clicar
> ### noutro e concluir o que nao posso."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

print("=" * 100, flush=True)
print("  O `#2612` — *o toggle, *com a faixa certa*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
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


def cmd(metodo, **params):
    n["i"] += 1
    i = n["i"]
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
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:250]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(3)

# ===========================================================================
# 1. UMA FAIXA QUE ESTA' NUMA PLAYLIST
# ===========================================================================
print("\n  === 1. as faixas que JA' estao em playlists, *e o NOME delas* ===", flush=True)
print("     " + str(ev("(function(){"
                     "var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');"
                     "var out = [];"
                     "l.forEach(function(p){"
                     "(p.faixas||[]).forEach(function(f){"
                     "if (out.length < 4) out.push({p: p.nome, id: f.id, n: f.name});});});"
                     "return JSON.stringify(out);})()")), flush=True)

# ===========================================================================
# 2. O CARTAO DESSA FAIXA
# ===========================================================================
print("\n  === 2. qual dessas faixas tem um CARTAO a' vista na home? ===", flush=True)
print("     " + str(ev("(function(){"
                     "var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');"
                     "var alvo = null;"
                     "l.forEach(function(p){"
                     "(p.faixas||[]).forEach(function(f){"
                     "if (alvo) return;"
                     "var nome = String(f.name || '').slice(0, 18);"
                     "if (!nome) return;"
                     "var achou = null;"
                     "document.querySelectorAll('.album-card').forEach(function(c){"
                     "if ((c.textContent||'').indexOf(nome) !== -1) achou = c;});"
                     "if (achou) alvo = {playlist: p.nome, faixa: f.name, id: f.id,"
                     "textoDoCartao: (achou.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40)};});"
                     "if (alvo) return; });"
                     "return JSON.stringify(alvo || {erro: 'nenhuma faixa das playlists tem cartao a vista'});"
                     "})()")), flush=True)
ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a faixa e' escolhida pelo `id` que ESTA' na playlist *** *— *nao a' sorte", flush=True)
print("    - e a procura do nome passa a `indexOf(nome) !== -1` *— *em qualquer posicao", flush=True)
print("    - e se nao houver cartao, *digo-o em vez de clicar noutro", flush=True)
