#!/usr/bin/env python3
"""
A SONDA DA VITRINE ATUALIZADA — 2026-10-25

POR QUE ELA EXISTE
==================
O operador disse TRES vezes «ainda nao tem botao ajustes dentro da vitrine».
As tres vezes o botao existia — e as tres vezes eu medi um **documento em cache**.

O `Page.navigate` para `http://127.0.0.1:41730/?v=X#/home` NAO recarrega um
documento que ja' esteja aberto quando so' o HASH muda: *o browser considera a
URL base igual.* **E o `index.html` nao tem `?v=` proprio para forcar.**

> *"Eu declarei «nao existe» tres vezes. O defeito era do instrumento."*

O QUE ELA FAZ
=============
1. Desregistra os Service Workers e apaga os caches — *para nao haver duvida.*
2. Navega para uma URL **NUNCA VISTA** (`?v=<epoch>`), que forca o documento novo.
3. **AFIRMA** que os ids e as classes da vitrine existem no documento carregado.
4. Abre a vitrine e mede o que o operador pediu:
   - o botao «Ajustar» no canto superior direito
   - o centro do anel == centro do disco
   - o anel sem corte
   - a razao anel/disco == 1.22

COMO CORRER
===========
    $env:ROQUETIFY_DEBUG = "1" ; npm run desktop      # CDP na 9333
    python sondas/a-vitrine-esta-atualizada.py

    # o navegador e' opcional (porta 9222, filtro 4173)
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

# **Os ids e as classes que a vitrine TEM de ter no documento carregado.**
# *Se um faltar, o documento e' antigo — e nao o codigo.*
ESPERADOS_ID = ["vtr-visual-painel", "vtr-visual-ligar", "vtr-visual-ajustes"]
ESPERADOS_CLASSE = [".vitrine-disco", ".vitrine-acoes"]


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


def ids_presentes(c):
    expr = "(() => { const out = {};"
    for i in ESPERADOS_ID:
        expr += f" out['{i}'] = !!document.getElementById('{i}');"
    for s in ESPERADOS_CLASSE:
        expr += f" out['{s}'] = !!document.querySelector('{s}');"
    expr += " return out; })()"
    return c.js(expr)


MEDIR = """(() => {
  const disco = document.querySelector('.vitrine-disco');
  const capa = document.getElementById('vitrine-capa');
  const viz = document.getElementById('vitrine-visualizador');
  const b = document.getElementById('vtr-visual-painel');
  if (!disco || !capa || !viz) return { erro: 'faltam elementos do disco' };
  const rd = disco.getBoundingClientRect(), rc = capa.getBoundingClientRect(), rv = viz.getBoundingClientRect();
  const out = {
    DX: Math.round((rv.x + rv.width/2) - (rc.x + rc.width/2)),
    DY: Math.round((rv.y + rv.height/2) - (rc.y + rc.height/2)),
    corte_topo: Math.round(Math.max(0, rd.y - rv.y)),
    corte_baixo: Math.round(Math.max(0, (rv.y + rv.height) - (rd.y + rd.height))),
    razao_anel_disco: Number((rv.width / rc.width).toFixed(3)),
    buffer: viz.width + 'x' + viz.height,
    // **2026-10-25** — *`false` quando o canvas esta' escondido: nesse caso o
    // `rect` e' `0x0` e comparar posicoes mede o VAZIO, nao o anel.*
    visivel: rv.width > 0 && rv.height > 0,
  };
  if (b) {
    const rb = b.getBoundingClientRect();
    out.botao = Math.round(rb.x) + ',' + Math.round(rb.y) + ' ' + Math.round(rb.width) + 'x' + Math.round(rb.height);
    out.botao_no_topo_direito = Math.round(rb.x + rb.width) >= innerWidth - 30 && rb.y < 120;
  } else {
    out.botao = 'AUSENTE';
    out.botao_no_topo_direito = None
  }
  return out;
})()"""

falhas = 0
for rotulo, porta, filtro in AMBIENTES:
    print("=" * 64)
    print(rotulo + f"  (CDP {porta})")
    a = alvo(porta, filtro)
    if not a:
        print("  nao esta a correr — saltado")
        print()
        continue
    c = CDP(a["webSocketDebuggerUrl"])
    try:
        # 1. caches fora
        c.js("""(async () => {
          if (navigator.serviceWorker) {
            const regs = await navigator.serviceWorker.getRegistrations();
            for (const r of regs) await r.unregister();
          }
          const nomes = await caches.keys();
          for (const n of nomes) await caches.delete(n);
          return 'ok';
        })()""")
        # 2. URL NUNCA VISTA
        base = a.get("url", "").split("?")[0].split("#")[0]
        novo = f"{base}?v={int(time.time())}#/home"
        c.cmd("Page.navigate", {"url": novo})
        time.sleep(8)
        print("  documento: " + novo)

        # 3. os ids existem?
        ids = ids_presentes(c)
        print("  ids/classe: " + json.dumps(ids, ensure_ascii=False))
        if isinstance(ids, dict):
            faltam = [k for k, v in ids.items() if not v]
            if faltam:
                print("  FALHA: o documento NAO tem " + ", ".join(faltam))
                falhas += 1
                continue

        # 4. abrir a vitrine e medir
        c.js("(() => { const v=document.getElementById('vitrine'); if (v && v.hidden) document.getElementById('vitrine-toggle')?.click(); })()")
        time.sleep(5)
        # =====================================================================
        # 2026-10-25 — MEDIR UMA COMBINACAO QUE DESENHE, E NAO A GUARDADA
        # =====================================================================
        # ***A sonda compara o `rect` do CANVAS com o `rect` da CAPA.*** *E com o
        # estilo guardado em `curva` + disco `redondo` — **a combinacao que por
        # desenho nao tem anel** (`body[data-disco="redondo"][data-estilo-visual=
        # "curva"] .vitrine-visualizador { display: none }`) — o canvas mede
        # `0x0`.*
        #
        # MEDIDO antes desta correcao:
        #     `DX: -72 · DY: -72 · corte_topo: 96`
        # *e a sonda dizia «o anel nao esta centrado» e «o anel e' cortado».*
        #
        # > ### ***"A sonda estava a medir o VAZIO — e a chamar-lhe «o anel nao
        # > ### esta centrado». A combinacao sem anel nao tem anel para centrar."***
        #
        # **Agora a sonda poe `barras`/`normal` (que desenha em qualquer disco)
        # antes de medir** — *e o que ela sempre quis medir: o anel em volta do
        # disco, nao o estilo que o utilizador deixou guardado.*
        c.js("""(() => {
          const p = document.getElementById('vtr-visual-ajustes');
          if (p && p.hidden) document.getElementById('vtr-visual-painel')?.click();
          const sel = document.getElementById('pref-eq-estilo');
          if (sel) { sel.value = 'normal'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
          const fsel = document.getElementById('pref-eq-forma');
          if (fsel) { fsel.value = 'barras'; fsel.dispatchEvent(new Event('change', { bubbles: true })); }
          return 'ok';
        })()""")
        time.sleep(2.5)
        m = c.js(MEDIR)
        print("  medido: " + json.dumps(m, ensure_ascii=False))
        if isinstance(m, dict):
            # **E se o canvas estiver escondido, diz-se — em vez de medir `0x0`.**
            if m.get("visivel") is False:
                falhas += 1
                print("  FALHA: o canvas do visualizador esta' escondido (display: none)")
            elif m.get("DX") != 0 or m.get("DY") != 0:
                falhas += 1
                print("  FALHA: o anel nao esta centrado no disco")
            if m.get("visivel") is not False and (m.get("corte_topo") or m.get("corte_baixo")):
                falhas += 1
                print("  FALHA: o anel e' cortado pelas bordas")
            if not m.get("botao_no_topo_direito"):
                falhas += 1
                print("  FALHA: o botao «Ajustar» nao esta no canto superior direito")
    finally:
        c.close()
    print()

print("=" * 64)
if falhas:
    print(f"  FALHA: {falhas} problema(s).")
    sys.exit(1)
print("  OK: a vitrine esta' atualizada, o anel centrado e o botao no topo direito.")
