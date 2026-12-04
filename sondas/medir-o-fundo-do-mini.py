"""O FUNDO DO MINI PLAYER - o `#0b0b0b` virou `var(--black)`?

A PERGUNTA, e ela e de uma linha
=============================================================================
**Antes:** *`body.is-mini-player .transport { background: #0b0b0b; }`* — *preto
puro, e **o tema `soft` nao o alcancava.***

**Depois:** *`background: var(--black, #0b0b0b)`.*

**E o que decide e o VALOR COMPUTADO:** *no tema `soft`, o `--black` e `#0b1018`
— *entao o fundo tem de virar `rgb(11, 16, 24)`, e nao `rgb(11, 11, 11)`.*

> ***`rgb(11,11,11)` e `rgb(11,16,24)` diferem em 13 no canal verde.*** *Parece
> pouco, e e a diferenca entre "preto chapado" e "o azul do tema".*

**A PROVA NEGATIVA:** *ela imprime os dois valores lado a lado e compara com o
`--black` do tema.* *Se o fundo ainda for `rgb(11,11,11)`, ela diz **NAO
PEGOU** — *em vez de eu achar que funcionou.*
"""

import json
import re
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"

EXPR = (
    "(function(){"
    "  document.body.classList.add('is-mini-player');"
    "  window.dispatchEvent(new Event('resize'));"
    "  var d = window.roquetifyDesktop;"
    "  if (d && typeof d.setMiniPlayer === 'function') { try { d.setMiniPlayer(true); } catch(e){} }"
    "  return true;"
    "})()"
)

LER = (
    "(function(){"
    "  var r = getComputedStyle(document.documentElement);"
    "  var t = document.querySelector('#player-dock .transport, .player-dock .transport');"
    "  var tt = document.querySelector('#player-dock .player-tools, .player-dock .player-tools');"
    "  var s = [];"
    "  s.push('--black=' + (r.getPropertyValue('--black') || '').trim());"
    "  s.push('--base=' + (r.getPropertyValue('--base') || '').trim());"
    "  s.push('--text=' + (r.getPropertyValue('--text') || '').trim());"
    "  s.push('theme=' + document.documentElement.dataset.theme);"
    "  s.push('transport.bg=' + (t ? getComputedStyle(t).backgroundColor : 'AUSENTE'));"
    "  s.push('playerTools.bg=' + (tt ? getComputedStyle(tt).backgroundColor : 'AUSENTE'));"
    "  s.push('mini=' + document.body.classList.contains('is-mini-player'));"
    "  return s.join(' || ');"
    "})()"
)


def main():
    print("=" * 78)
    print("  O FUNDO DO MINI PLAYER - o `#0b0b0b` virou `var(--black)`?")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=25,
                           max_size=40 * 1024 * 1024, suppress_origin=True)
    n, resp = [0], {}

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
        n[0] += 1
        i = n[0]
        ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 12:
            if i in resp:
                return resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(expr):
        r = cmd("Runtime.evaluate", expression=expr, returnByValue=True, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            return "** " + str(res["exceptionDetails"].get("text"))[:70]
        return (res.get("result") or {}).get("value")

    cmd("Runtime.enable")
    cmd("Page.enable")
    ok = None
    for _ in range(25):
        ok = ev("1+1")
        if ok == 2:
            break
        time.sleep(0.6)
    if ok != 2:
        print(f"  ** o instrumento nao respondeu (1+1 = {ok!r})")
        return 1
    print("  instrumento ok")

    # **recarrega para pegar o CSS novo, e espera o instrumento VOLTAR**
    cmd("Page.reload", ignoreCache=True)
    ok = None
    for _ in range(35):
        ok = ev("1+1")
        if ok == 2:
            break
        time.sleep(0.8)
    if ok != 2:
        print("  ** o instrumento nao voltou apos o reload")
        return 1
    print("  instrumento ok apos o reload")
    print()

    ev(EXPR)
    time.sleep(3)

    v = ev(LER)
    dados = {}
    for parte in str(v).split(" || "):
        if "=" in parte:
            k, _, val = parte.partition("=")
            dados[k.strip()] = val.strip()
        print(f"    {parte}")
    print()

    print("  --- o veredito ---")
    fundo = dados.get("transport.bg", "")
    cores = re.findall(r"\d+", fundo)
    preto_puro = cores[:3] == ["11", "11", "11"]
    if preto_puro:
        print("    ** O FUNDO AINDA E `rgb(11,11,11)` — o tema NAO pegou **")
    elif cores[:3] == ["11", "16", "24"]:
        print("    ** O FUNDO E `rgb(11,16,24)` — e o `--black` do tema `soft` **")
        print("       o mini player agora acompanha o tema")
    else:
        print(f"    o fundo e {fundo} — confira contra o `--black` acima")
    print()
    print("=" * 78)
    ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
