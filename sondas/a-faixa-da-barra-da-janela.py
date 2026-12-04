#!/usr/bin/env python3
"""
A SONDA DA FAIXA DA BARRA DA JANELA — 2026-10-25

POR QUE ELA EXISTE
==================
O operador reportou: «ao abrir a vitrine mal da pra ver o X de fechar» — e
depois: «isso que eu disse e' na versao electron ta».

O defeito nao era cor nem posicao: era o **empilhamento**. A `#janela-barra`
do Electron (`z-index: 200`, `height: 34px`, `pointer-events: auto`) cobria a
faixa de cima da `#vitrine` (`z-index: 60`, `inset: 0`), e o `#vitrine-close`
vivia em `y: 8..52` — **26 dos 52 pixels debaixo da barra**.

E o `elementFromPoint` no centro do X devolvia `DIV#janela-barra`: o botao
existia, estava no ecra, tinha `44x44`, e **nao recebia o clique**.

O QUE ELA MEDE
==============
Duas perguntas, em dois ecras (Home e vitrine aberta) e em dois ambientes
(navegador e Electron):

    1. que elementos tem area na faixa `0..alturaDaBarra` sem ser a barra?
    2. que CONTROLOS tem o centro coberto por outra coisa nessa faixa?

A segunda e' a que responde «da' pra clicar?». A primeira e' a que mostra
ornamento (a capa, o canvas) — que nao conta como defeito.

COMO CORRER
===========
    python sondas/a-faixa-da-barra-da-janela.py

Para o Electron, o app tem de estar aberto com o CDP ligado:

    $env:ROQUETIFY_DEBUG = "1" ; npm run desktop

e a porta e' a `9333` (nao a `9222`, que e' de outro Chrome qualquer —
ver `electron/main.mjs:52-56`).
"""

import json
import sys
import time
import urllib.error
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  falta o `websocket-client`:  pip install websocket-client")
    sys.exit(2)

AMBIENTES = [
    ("ELECTRON", 9333, None),
    ("NAVEGADOR", 9222, "4173"),
]

EXPR = """(() => {
  const barra = document.getElementById('janela-barra');
  let BARRA = 0;
  if (barra) {
    const cs = getComputedStyle(barra);
    if (cs.display !== 'none' && !barra.hasAttribute('hidden')) {
      BARRA = Math.round(barra.getBoundingClientRect().height) || 0;
    }
  }
  const invadem = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.1) continue;
    const rr = el.getBoundingClientRect();
    if (rr.width < 24 || rr.height < 12) continue;
    if (rr.top >= BARRA || rr.bottom <= 0) continue;
    if (el.closest('#janela-barra')) continue;
    invadem.push({
      el: el.tagName + (el.id ? ('#' + el.id) : '') +
          (typeof el.className === 'string' && el.className ? ('.' + el.className.split(' ')[0]) : ''),
      top: Math.round(rr.top), z: cs.zIndex
    });
  }
  const cobertos = [];
  if (BARRA > 0) {
    for (const el of document.querySelectorAll('button, a[href], [role=button], input, select')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.1) continue;
      const rr = el.getBoundingClientRect();
      if (rr.width < 8 || rr.height < 8) continue;
      const cy = rr.y + rr.height / 2;
      if (cy >= BARRA || cy < 0) continue;                 // centro abaixo da barra: nao ha o que medir
      const noPonto = document.elementFromPoint(rr.x + rr.width / 2, cy);
      if (!(noPonto && (noPonto === el || el.contains(noPonto)))) {
        cobertos.push({
          el: el.id || (typeof el.className === 'string' ? el.className.split(' ')[0] : el.tagName),
          rotulo: (el.getAttribute('aria-label') || el.title || el.textContent || '').trim().slice(0, 20),
          cy: Math.round(cy),
          quemEsta: noPonto ? (noPonto.tagName + (noPonto.id ? ('#' + noPonto.id) : '')) : 'nada'
        });
      }
    }
  }
  return {
    alturaDaBarra: BARRA,
    invadem: invadem.length, listaInvadem: invadem.slice(0, 8),
    cobertos: cobertos.length, listaCobertos: cobertos.slice(0, 8)
  };
})()"""


class CDP:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=240, suppress_origin=True)
        self.id = 0
        self.cmd("Runtime.enable")
        self.cmd("Page.enable")

    def cmd(self, m, p=None):
        self.id += 1
        self.ws.send(json.dumps({"id": self.id, "method": m, "params": p or {}}))
        while True:
            r = json.loads(self.ws.recv())
            if r.get("id") == self.id:
                return r

    def js(self, e):
        r = self.cmd("Runtime.evaluate", {"expression": e, "returnByValue": True, "awaitPromise": True})
        res = r.get("result", {})
        if "exceptionDetails" in res:
            return "EXC:" + str(res["exceptionDetails"].get("exceptionText", ""))
        return res.get("result", {}).get("value")

    def close(self):
        try:
            self.ws.close()
        except Exception:
            pass


def alvo(porta, filtro):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{porta}/json/list", timeout=8) as r:
            alvos = json.load(r)
    except Exception:
        return None
    pg = [a for a in alvos if a.get("type") == "page"]
    if filtro:
        pg = [a for a in pg if filtro in a.get("url", "")]
    return pg[0] if pg else None


falhas = 0
for rotulo, porta, filtro in AMBIENTES:
    print("=" * 62)
    print(rotulo + f"  (CDP {porta})")
    a = alvo(porta, filtro)
    if not a:
        print("  nao esta a correr — saltado")
        print()
        continue
    print("  url: " + a.get("url", "?"))
    c = CDP(a["webSocketDebuggerUrl"])
    try:
        c.js("(() => { const v=document.getElementById('vitrine');"
             " if (v && !v.hidden) { const b=document.getElementById('vitrine-close'); if (b) b.click(); } })()")
        time.sleep(3)
        home = c.js(EXPR)
        print("  HOME           : " + json.dumps(home, ensure_ascii=False))
        if isinstance(home, dict) and home.get("cobertos"):
            falhas += 1

        c.js("(() => { const v=document.getElementById('vitrine');"
             " if (v && v.hidden) { const b=document.getElementById('vitrine-toggle'); if (b) b.click(); } })()")
        time.sleep(4)
        vit = c.js(EXPR)
        print("  VITRINE ABERTA : " + json.dumps(vit, ensure_ascii=False))
        if isinstance(vit, dict) and vit.get("cobertos"):
            falhas += 1
    finally:
        c.close()
    print()

print("=" * 62)
if falhas:
    print(f"  FALHA: {falhas} ecra(s) com controlos cobertos pela barra.")
    sys.exit(1)
print("  OK: nenhum controlo coberto pela barra da janela.")
