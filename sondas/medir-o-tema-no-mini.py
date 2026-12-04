"""O TEMA NO MINI PLAYER - o que o operador ve, e por que some.

O RELATO, literal
=============================================================================
    "porque os botao tao pretao nem da pra ver nada
     lembre da personalizaçao do app atingir tbm o miniplayer"

**MEDIDO no print dele:** *os botoes do topo (Inicio / Buscar / Biblioteca /
Recentes), o coracao e os icones de transporte **quase invisiveis** — *e o fundo
quase preto.*

O QUE ESTA SONDA MEDE
=============================================================================
**1. o tema ATIVO** *(`data-theme`, `data-density`, e o `localStorage`)*
**2. as VARIAVEIS COMPUTADAS** *(`--base`, `--raised`, `--text`, `--subtext`,
   `--muted`, `--line`) — *o valor que o navegador esta usando de verdade*
**3. o CONTRASTE** *do botao e do icone contra o fundo — *a conta que decide se
   da para ver ou nao*
**4. e as CORES FIXAS** — *onde o mini player escreve valor literal em vez de
   usar a variavel.*

**A PROVA NEGATIVA:** *ela calcula a **razao de contraste** (WCAG) entre a cor do
texto e a do fundo.* *Se der menos de `3:1`, ela diz **ILEGIVEL** — *em vez de eu
olhar dois hexadecimais e achar que esta bom.*
"""

import json
import os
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
    "  var r = getComputedStyle(document.documentElement);"
    "  var b = document.body;"
    "  function v(n){ return (r.getPropertyValue(n) || '').trim(); }"
    "  var html = document.documentElement;"
    "  var saida = [];"
    "  saida.push('data-theme=' + JSON.stringify(html.dataset.theme || null));"
    "  saida.push('data-density=' + JSON.stringify(html.dataset.density || null));"
    "  saida.push('storage=' + JSON.stringify(localStorage.getItem('roquetify:appearance:v1')));"
    "  saida.push('--base=' + v('--base'));"
    "  saida.push('--black=' + v('--black'));"
    "  saida.push('--raised=' + v('--raised'));"
    "  saida.push('--text=' + v('--text'));"
    "  saida.push('--subtext=' + v('--subtext'));"
    "  saida.push('--muted=' + v('--muted'));"
    "  saida.push('--line=' + v('--line'));"
    "  saida.push('--brand=' + v('--brand'));"
    "  var dock = document.querySelector('#player-dock, .player-dock');"
    "  if (dock) {"
    "    var cd = getComputedStyle(dock);"
    "    saida.push('dock.bg=' + cd.backgroundColor);"
    "    saida.push('dock.color=' + cd.color);"
    "  }"
    "  var botao = document.getElementById('mini-player-toggle');"
    "  if (botao) {"
    "    var cb = getComputedStyle(botao);"
    "    saida.push('botao.color=' + cb.color);"
    "    saida.push('botao.bg=' + cb.backgroundColor);"
    "  }"
    "  var icone = document.querySelector('#player-dock .icon-button, .player-dock .icon-button');"
    "  if (icone) saida.push('icone.color=' + getComputedStyle(icone).color);"
    "  var barra = document.querySelector('.topbar');"
    "  if (barra) {"
    "    var cbar = getComputedStyle(barra);"
    "    saida.push('topbar.bg=' + cbar.backgroundColor);"
    "  }"
    "  saida.push('body.bg=' + getComputedStyle(b).backgroundColor);"
    "  return saida.join(' || ');"
    "})()"
)


def luminancia(cor):
    """A luminancia relativa do WCAG — e ela ACEITA `hex` E `rgb()`.

    =========================================================================
    POR QUE A VERSAO ANTERIOR PULAVA METADE DAS MEDICOES
    =========================================================================
    **A primeira versao so lia `rgb(r, g, b)` com `re.findall(r"[\\d.]+")`** — *e
    as **variaveis** do tema vem em **hex** (`#141d2a`).*

    > *O regex pegava `141` e `2` de `#141d2a` como se fossem canais de cor.*
    > ***A conta dava errado, e o codigo dizia "nao medivel" em vez de mentir —
    > que foi o certo. Mas medir menos nao e medir.***

    **Agora ela normaliza os dois formatos** — *e `#rgb`, `#rrggbb` e `rgb()`
    viram a mesma coisa.*
    """
    import re
    c = (cor or "").strip().lower()
    if not c or c in ("transparent", "none"):
        return None
    m = re.match(r"^#([0-9a-f]{3})$", c)
    if m:
        canais = [int(x * 2, 16) for x in m.group(1)]
    else:
        m = re.match(r"^#([0-9a-f]{6})$", c)
        if m:
            h = m.group(1)
            canais = [int(h[i:i + 2], 16) for i in (0, 2, 4)]
        else:
            m = re.findall(r"[\d.]+", c)
            if len(m) < 3:
                return None
            canais = [float(x) for x in m[:3]]
    partes = []
    for v in canais:
        s = float(v) / 255
        partes.append(s / 12.92 if s <= .03928 else ((s + .055) / 1.055) ** 2.4)
    return .2126 * partes[0] + .7152 * partes[1] + .0722 * partes[2]


def contraste(frente, fundo):
    l1 = luminancia(frente)
    l2 = luminancia(fundo)
    if l1 is None or l2 is None:
        return None
    claro, escuro = max(l1, l2), min(l1, l2)
    return round((claro + .05) / (escuro + .05), 2)


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=25, max_size=60 * 1024 * 1024,
                                    suppress_origin=True)
        self.n, self.resp = 0, {}
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m

    def cmd(self, metodo, **params):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 12:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr, await_p=False):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     awaitPromise=await_p, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            return "** " + str(res["exceptionDetails"].get("text"))[:70]
        return (res.get("result") or {}).get("value")

    def ok(self, tent=25):
        for _ in range(tent):
            if self.ev("1+1") == 2:
                return True
            time.sleep(0.6)
        return False


def main():
    print("=" * 78)
    print("  O TEMA NO MINI PLAYER - o contraste, medido")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    if not c.ok():
        print("  ** instrumento nao respondeu")
        return 1
    print("  instrumento ok")
    print()

    print("  --- o que o app tem AGORA ---")
    v = c.ev(EXPR)
    dados = {}
    for parte in str(v).split(" || "):
        if "=" in parte:
            k, _, val = parte.partition("=")
            dados[k.strip()] = val.strip()
        print(f"    {parte}")
    print()

    print("  --- O CONTRASTE (WCAG: 4.5:1 bom, 3:1 o minimo) ---")
    # **Agora com TODAS as combinacoes que o olho ve — inclusive as do print
    # dele, que e a janela NORMAL e nao o mini player.**
    pares = [
        ("icone de transporte no dock", dados.get("icone.color"), dados.get("dock.bg")),
        ("botao de saida no dock", dados.get("botao.color"), dados.get("dock.bg")),
        ("texto do dock", dados.get("dock.color"), dados.get("dock.bg")),
        ("--subtext sobre --base", dados.get("--subtext"), dados.get("--base")),
        ("--muted sobre --base", dados.get("--muted"), dados.get("--base")),
        ("--muted sobre --black", dados.get("--muted"), dados.get("--black")),
        ("--subtext sobre --black", dados.get("--subtext"), dados.get("--black")),
        ("--text sobre --base", dados.get("--text"), dados.get("--base")),
        ("--line sobre --base", dados.get("--line"), dados.get("--base")),
    ]
    for rotulo, frente, fundo in pares:
        r = contraste(frente, fundo)
        if r is None:
            print(f"    {rotulo:34} ** nao medivel ({frente} sobre {fundo})")
            continue
        juizo = "OK" if r >= 4.5 else ("LIMITE" if r >= 3 else "** ILEGIVEL **")
        print(f"    {rotulo:34} {r:>5}:1  {juizo}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
