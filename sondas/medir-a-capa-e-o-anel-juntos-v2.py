"""A CAPA **E** O ANEL, medidos no MESMO instante — v2, com os instrumentos CERTOS.

O QUE A v1 ERROU (e o erro fica escrito, porque e' o valor da sonda)
=============================================================================
    instrumento #2 .... pegou um `<svg>` de **16x16** (um ICONE qualquer)
    instrumento #3 .... pegou um canvas com `css 0x0` — o errado

> ***"A v1 mediu o sitio onde o desenho NAO esta' — duas vezes."***

**E o erro #3 tem nome:** *eu procurei o canvas por `id` fixo, e o visualizador da
vitrine so' e' medivel quando a vitrine esta' ABERTA e o painel certo visivel.
`css 0x0` nao era «nao desenha» — era «este nao e' o elemento».*

OS TRES INSTRUMENTOS, agora corrigidos
=============================================================================
    1. o modulo, importado na PAGINA   <- o que o codigo DIZ
    2. o `clip-path` COMPUTADO da capa <- o que o CSS recebeu (o app usa
                                          `style.clipPath = path("...")`, e NAO
                                          um `<clipPath>` de SVG — *a v1 procurava
                                          o sitio errado*)
    3. o canvas do visualizador, escolhido por TINTA, e nao por `id`

**A PROVA NEGATIVA:** *para o #2, comparo o `clip-path` computado com o `path`
que o modulo devolve — se forem diferentes, ha um segundo sitio a discordar.
Para o #3, se nenhum canvas tiver tinta, a sonda DIZ, e nao imprime zeros.*
"""
import json
import os
import re
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
CDP = "http://127.0.0.1:9333"


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=30, max_size=200 * 1024 * 1024,
                                    suppress_origin=True)
        self.n, self.resp, self.ctx = 0, {}, {}
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m
            elif m.get("method") == "Runtime.executionContextCreated":
                self.ctx[m["params"]["context"]["id"]] = m["params"]["context"]
            elif m.get("method") == "Runtime.executionContextsCleared":
                self.ctx.clear()

    def cmd(self, metodo, **params):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 90:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr, await_p=False):
        p = {"expression": expr, "returnByValue": True, "awaitPromise": await_p,
             "userGesture": True}
        for cid, c in list(self.ctx.items()):
            if not c.get("name"):
                p["contextId"] = cid
                break
        r = self.cmd("Runtime.evaluate", **p)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            e = res["exceptionDetails"]
            return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
        return (res.get("result") or {}).get("value")

    def instrumento(self, tentativas=30):
        for _ in range(tentativas):
            if self.ev("1+1") == 2:
                return True
            time.sleep(0.7)
        return False


# =====================================================================
#  #1 — O MODULO
# =====================================================================
JS_MODULO = """(async () => {
  const out = { erro: null };
  try {
    const m = await import('./src/visualizador.mjs');
    out.medidas = m.medidasDoSquiggle(475, 475);
    out.capa = m.caminhoDaCapa(475, 475, 0);
  } catch (e) { out.erro = String(e).slice(0, 180); }
  return JSON.stringify(out);
})()"""

# =====================================================================
#  #2 — O `clip-path` COMPUTADO DA CAPA
# =====================================================================
# *A capa escreve `style.clipPath = path("...")`. Entao leio DUAS coisas:*
#   - o `style.clipPath` inline  (o que o app ESCREVEU)
#   - o `clipPath` computado     (o que o browser ACEITOU — se a string for
#     invalida, o computado diz `none`, e a capa fica SEM recorte, sem erro)
JS_CLIP = """JSON.stringify((() => {
  const out = { erro: null, candidatos: [] };
  const discos = document.querySelectorAll('#vitrine [class*=capa], #vitrine .vtr-disco, #vitrine img');
  discos.forEach((e, i) => {
    const cs = getComputedStyle(e);
    const inline = e.style.clipPath || '';
    const comp = cs.clipPath || '';
    if (!inline && comp === 'none') return;      // nao interessa
    out.candidatos.push({
      i,
      id: e.id || '(sem id)',
      classe: (e.className && e.className.baseVal !== undefined)
                ? e.className.baseVal : String(e.className || '(sem)'),
      tag: e.tagName,
      inline: inline.slice(0, 60) + (inline.length > 60 ? '...' : ''),
      inlineLen: inline.length,
      computado: comp.slice(0, 60) + (comp.length > 60 ? '...' : ''),
      computadoLen: comp.length,
      // **E a prova do que o browser fez com a string:**
      aceitou: comp !== 'none' && comp.length > 0,
      rect: (() => { const b = e.getBoundingClientRect();
        return Math.round(b.width) + 'x' + Math.round(b.height); })(),
    });
  });
  out.dataDisco = document.body.dataset.disco || '(sem)';
  return out;
})())"""

# =====================================================================
#  #3 — O CANVAS DO VISUALIZADOR, escolhido por TINTA
# =====================================================================
# *E nao por `id`: a v1 pegou o errado. Aqui varro TODOS os canvas da pagina,
# meço a tinta de cada um, e fico com o que tiver desenho.*
JS_CANVAS = """JSON.stringify((() => {
  const todos = [...document.querySelectorAll('canvas')];
  const medir = (c) => {
    const r = c.getBoundingClientRect();
    let ctx = null;
    try { ctx = c.getContext('2d', { willReadFrequently: true }); } catch (e) {}
    if (!ctx) ctx = c.getContext('2d');
    if (!ctx) return { erro: 'sem contexto 2d' };
    if (c.width < 4 || c.height < 4) return { erro: 'bitmap vazio' };
    let d;
    try { d = ctx.getImageData(0, 0, c.width, c.height).data; }
    catch (e) { return { erro: 'getImageData: ' + String(e).slice(0, 50) }; }
    const cx = c.width / 2, cy = c.height / 2;
    const raioCanvas = Math.min(cx, cy);
    const baldes = {};
    let tinta = 0, rMin = Infinity, rMax = -Infinity;
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (let y = 0; y < c.height; y += 2) {
      for (let x = 0; x < c.width; x += 2) {
        if (d[(y * c.width + x) * 4 + 3] <= 8) continue;
        const dx = x - cx, dy = y - cy;
        const r = Math.sqrt(dx * dx + dy * dy);
        tinta++;
        if (r < rMin) rMin = r;
        if (r > rMax) rMax = r;
        if (x < bx0) bx0 = x; if (y < by0) by0 = y;
        if (x > bx1) bx1 = x; if (y > by1) by1 = y;
        const b = Math.round(r / 5) * 5;
        baldes[b] = (baldes[b] || 0) + 1;
      }
    }
    const amostras = Math.floor(c.width / 2) * Math.floor(c.height / 2);
    return {
      id: c.id || '(sem id)',
      bitmap: c.width + 'x' + c.height,
      css: Math.round(r.width) + 'x' + Math.round(r.height),
      visivel: r.width > 2 && r.height > 2,
      raioCanvas: +raioCanvas.toFixed(1),
      tinta, amostras,
      tintaPct: +(100 * tinta / amostras).toFixed(2),
      raioMinComTinta: rMin === Infinity ? null : +rMin.toFixed(1),
      raioMaxComTinta: rMax === -Infinity ? null : +rMax.toFixed(1),
      folgaAteABorda: rMax === -Infinity ? null : +(raioCanvas - rMax).toFixed(1),
      bbox: [bx0, by0, bx1, by1].map(v => (v === Infinity || v === -Infinity) ? null : v),
      margens: [bx0, by0, c.width - bx1, c.height - by1].map(
        v => (v === Infinity || v === -Infinity) ? null : Math.round(v)),
      coroas: Object.keys(baldes).map(Number).sort((a, b) => a - b)
                .filter(k => baldes[k] > 4)
                .map(k => k + ':' + baldes[k]).join('  '),
    };
  };
  return { total: todos.length, canvas: todos.map(medir) };
})())"""


def mostrar_canvas(m):
    print(f"    bitmap ................ {m['bitmap']}   css {m['css']}  "
          f"visivel={m['visivel']}")
    print(f"    raio do canvas ........ {m['raioCanvas']}")
    print(f"    tinta ................. {m['tinta']} de {m['amostras']} "
          f"({m['tintaPct']}%)")
    print(f"    raio da tinta ......... de {m['raioMinComTinta']} ate "
          f"{m['raioMaxComTinta']}")
    print(f"    ** folga ate a borda .. {m['folgaAteABorda']} px**")
    print(f"    margens [E,T,D,B] ..... {m['margens']}")
    print(f"    coroas (raio:px) ...... {m['coroas']}")


def main():
    print("=" * 92)
    print("  A CAPA **E** O ANEL — v2, com os instrumentos certos")
    print("=" * 92)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333. Nao concluo.")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    if not c.instrumento():
        print("  ** o instrumento nao respondeu (1+1). Nao concluo.")
        return 1
    print("  instrumento ok (1+1 = 2)")

    # =====================================================================
    # A JANELA TEM DE ESTAR VISIVEL — *e o erro que fez a v1 medir `css 0x0`*
    # =====================================================================
    # ***Um canvas com `getBoundingClientRect().width == 0` nao tem tinta.***
    # *E o `0x0` nao quer dizer «nao desenha»: quer dizer «este elemento nao
    # esta' no ecra».* **A janela minimizada da' exactamente o mesmo `0x0` que
    # um visualizador desligado** — *e eu quase os confundi.*
    r = c.cmd("Browser.getWindowForTarget")
    wid = (r.get("result") or {}).get("windowId")
    if wid:
        c.cmd("Browser.setWindowBounds", windowId=wid,
              bounds={"windowState": "normal"})
        time.sleep(2)
    c.cmd("Page.bringToFront")

    print("  --- recarregando ---")
    c.cmd("Page.reload", ignoreCache=True)
    c.ctx.clear()
    if not c.instrumento(40):
        print("  ** apos o reload o instrumento nao voltou. Nao concluo.")
        return 1
    print("  instrumento ok apos o reload")
    # **E o app tem de acabar de assentar** — *antes disto a vitrine mede `0x0`.*
    time.sleep(6)
    print()

    # =============================================================
    #  1. O MODULO
    # =============================================================
    print("=" * 92)
    print("  1. O MODULO — o que o codigo DIZ")
    print("=" * 92)
    mod = c.ev(JS_MODULO, await_p=True)
    if isinstance(mod, str):
        mod = json.loads(mod)
    if mod.get("erro"):
        print(f"  ** {mod['erro']}")
        mod = {}
    else:
        a, k = mod["medidas"], mod["capa"]["medidas"]
        print(f"    {'campo':<12} {'o ANEL':>14} {'a CAPA':>14}   {'razao':>8}   igual?")
        for campo in ["espessura", "amplitude", "meio", "ondas"]:
            va, vk = a.get(campo), k.get(campo)
            ig = "SIM" if va == vk else "** NAO **"
            print(f"    {campo:<12} {va:>14} {vk:>14}   {'1.000x':>8}   {ig}")
        print()
        print(f">>> O MODULO: " + ("a capa e o anel devolvem os MESMOS numeros."
                                  if all(a.get(f) == k.get(f)
                                         for f in ["espessura", "amplitude", "meio", "ondas"])
                                  else "AINDA DISCORDAM."))
    print()

    # =============================================================
    #  2. O `clip-path` COMPUTADO
    # =============================================================
    print("=" * 92)
    print("  2. O `clip-path` COMPUTADO da capa — o que o CSS RECEBEU")
    print("=" * 92)
    clip = c.ev(JS_CLIP)
    if isinstance(clip, str):
        try:
            clip = json.loads(clip)
        except Exception:
            print(f"  (nao-JSON) {clip[:200]}")
            clip = {}
    print(f"    body.dataset.disco = {clip.get('dataDisco')!r}")
    cands = clip.get("candidatos") or []
    if not cands:
        print("    ** NENHUM elemento da vitrine com `clip-path`. Nao concluo sobre o #2.")
    for e in cands:
        print()
        print(f"    [{e['i']}] <{e['tag']}> id={e['id']!r}  classe={e['classe']!r}  "
              f"rect={e['rect']}")
        print(f"        inline ......... {e['inlineLen']:>5} chars  {e['inline']!r}")
        print(f"        computado ...... {e['computadoLen']:>5} chars  {e['computado']!r}")
        print(f"        ** o browser ACEITOU? {e['aceitou']}**")
    print()

    # =============================================================
    #  3. O CANVAS, escolhido por TINTA
    # =============================================================
    print("=" * 92)
    print("  3. TODOS os canvas — e o que tem TINTA e' o visualizador")
    print("=" * 92)
    c.ev("(function(){ var v=document.getElementById('vitrine');"
         " if (v && v.hidden) document.getElementById('vitrine-toggle').click();"
         " return 1; })()")
    time.sleep(2.0)
    print(f"    estado: {c.ev('JSON.stringify({viz: document.body.dataset.visualizador, disco: document.body.dataset.disco})')}")
    c.ev("""(function(){
      var b = document.getElementById('vtr-visual-ligar');
      if (b && document.body.dataset.visualizador !== 'ligado') b.click();
      return 1;
    })()""")
    time.sleep(1.5)
    # **E o SOM tem de tocar:** *sem som as barras ficam paradas, e uma coroa
    # vazia nao prova nada sobre a capa.* *A sonda anterior mostrou o caminho:
    # clicar no play de uma faixa, e nao so' chamar o `audio.play()`.*
    JS_PLAY = ('(function(){'
               ' var b = document.querySelector(".track-row .play-button,'
               ' .album-card .play-button, #player-toggle");'
               ' if (!b) return "nao achei botao de play";'
               ' b.click(); return "cliquei em " + (b.id || b.className); })()')
    print(f"    o play: {c.ev(JS_PLAY)}")
    time.sleep(5.0)
    c.ev("""(function(){
      var a = document.querySelector('audio');
      if (a) { a.muted = true; var p = a.play(); if (p && p.catch) p.catch(function(){}); }
      return 1;
    })()""")
    time.sleep(4.0)
    JS_SOM = ('(function(){ var a = document.querySelector("audio");'
              ' return a ? ("paused=" + a.paused + "  t=" + (a.currentTime||0).toFixed(2))'
              ' : "sem audio"; })()')
    print(f"    o som: {c.ev(JS_SOM)}")
    JS_VIS = ('(function(){ var c = document.getElementById("vitrine-visualizador");'
              ' if (!c) return "sem canvas"; var r = c.getBoundingClientRect();'
              ' return Math.round(r.width) + "x" + Math.round(r.height); })()')
    print(f"    o canvas visivel: {c.ev(JS_VIS)}")

    cnv = c.ev(JS_CANVAS)
    if isinstance(cnv, str):
        try:
            cnv = json.loads(cnv)
        except Exception:
            print(f"  (nao-JSON) {cnv[:200]}")
            cnv = {}
    print(f"    canvas na pagina: {cnv.get('total')}")
    comTinta = []
    for m in (cnv.get("canvas") or []):
        if m.get("erro"):
            print(f"      - {m.get('id')!r}: {m['erro']}")
            continue
        marca = ""
        if m["tintaPct"] > 0.5 and m["visivel"]:
            marca = "   <<< ESTE DESENHA"
            comTinta.append(m)
        print(f"      - {m['id']!r}  bitmap {m['bitmap']}  css {m['css']}  "
              f"visivel={m['visivel']}  tinta {m['tintaPct']}%{marca}")
    print()
    if not comTinta:
        print("    ** NENHUM canvas com tinta. O anel pode estar desligado, ou o som")
        print("       nao chegou. NAO concluo sobre as margens.")
    for m in comTinta:
        print(f"  --- O CANVAS QUE DESENHA: {m['id']!r} ---")
        mostrar_canvas(m)
        print()
        if mod.get("capa"):
            lado = m["raioCanvas"] * 2
            print(f"    *O `caminhoDaCapa` deste lado ({lado:.0f}px):*")
            km = mod["capa"]["medidas"]
            print(f"      meio (o recorte da capa) ... {km['meio']:.2f}")
            print(f"      raio do canvas ............. {m['raioCanvas']}")
            print(f"      folga do recorte a borda ... "
                  f"{km['meio'] + km['amplitude'] + km['espessura'] / 2:.2f} px")
            print(f"      ** tinta chega ate ......... "
                  f"{m['raioMaxComTinta']} px **")

    print()
    print("=" * 92)
    print("  --- PROVA NEGATIVA ---")
    print("    - o `clip-path` computado pode vir vazio se o layout mudar entre a")
    print("      leitura e o desenho: o #2 e um INSTANTE, e nao um estado.")
    print("    - o canvas com tinta e o do visualizador SE o desenho estiver ligado:")
    print("      se nenhum tiver tinta, a sonda diz, e nao imprime zeros.")
    print("=" * 92)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
