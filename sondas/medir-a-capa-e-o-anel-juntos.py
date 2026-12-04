"""A CAPA **E** O ANEL, medidos no MESMO instante.

POR QUE ESTA SONDA EXISTE
=============================================================================
A nota `...-o diagnostico medido ... -2026-10-26.md` provou, **no papel**, que a
capa e o anel discordavam em tres eixos:

    espessura  capa/anel ..... 3.33x
    amplitude  capa/anel ..... 2.92x
    ondas      anel/capa ..... 4.84x
    raio (meio) .............. -7.69 px

**E no papel nao chega.** *A correcao foi feita em `caminhoDaCapa`, que passou a
consumir `medidasDoSquiggle`. Esta sonda existe para provar que os DOIS NUMEROS
do app a correr sao agora os MESMOS — ou para mostrar que nao sao.*

OS TRES INSTRUMENTOS, e porque sao precisos os tres
=============================================================================
    1. o modulo, importado na PAGINA     <- o que o codigo DIZ
    2. o `clipPath` do SVG da capa       <- o que o SVG RECEBEU de verdade
    3. a coroa do canvas, por raio       <- o que ficou DESENHADO nos pixels

**O #1 sozinho mente:** *ele diz o que a funcao devolve quando eu a chamo, e nao
o que o desenho usou.* **O #2 e o que o desenho usou.** **O #3 e o unico que ve
o resultado: `clip-path` a cortar nao deixa rasto nos pixels da capa.**

**A PROVA NEGATIVA:** *se o modulo nao carregar, ou o canvas nao tiver contexto,
a sonda DIZ e nao conclui* — *em vez de imprimir zeros que parecem um resultado.*
"""
import json
import os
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

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
CDP = "http://127.0.0.1:9333"


def versao_no_html():
    import io
    h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
    return dict(re.findall(r"(styles\.css|app\.js)\?v=(\d+)", h))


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
        # *O contexto da pagina, e nao um contexto morto de antes do reload.*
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
#  AS TRES MEDICOES
# =====================================================================

# --- 1. O modulo, importado AQUI na pagina -----------------------------
JS_MODULO = """(async () => {
  const out = { erro: null };
  try {
    const m = await import('./src/visualizador.mjs');
    out.temMedidas = typeof m.medidasDoSquiggle === 'function';
    out.temCapa    = typeof m.caminhoDaCapa === 'function';
    if (!out.temMedidas || !out.temCapa) return JSON.stringify(out);
    out.medidas = m.medidasDoSquiggle(475, 475);
    out.capa = m.caminhoDaCapa(475, 475, 0).medidas;
    // **E as duas em 300 e em 800, para nao dar sorte de um so tamanho.**
    out.em300 = { anel: m.medidasDoSquiggle(300, 300), capa: m.caminhoDaCapa(300, 300, 0).medidas };
    out.em800 = { anel: m.medidasDoSquiggle(800, 800), capa: m.caminhoDaCapa(800, 800, 0).medidas };
  } catch (e) { out.erro = String(e).slice(0, 180); }
  return JSON.stringify(out);
})()"""

# --- 2. O `clipPath` que o SVG da capa RECEBEU -------------------------
JS_MASCARA = """JSON.stringify((() => {
  const out = { svg: null, path: null, temClip: false, erro: null };
  const svg = document.querySelector('#vitrine svg, #vitrine .vtr-capa-svg, svg[class*=capa]');
  if (!svg) { out.erro = 'sem svg da capa na vitrine'; }
  else {
    out.svg = svg.getAttribute('viewBox') || '(sem viewBox)';
    out.classe = svg.getAttribute('class') || '(sem class)';
    const p = svg.querySelector('clipPath path, path[clip-path], #vtr-capa-recorte path, path');
    if (p) {
      out.path = (p.getAttribute('d') || '').slice(0, 90) + '...';
      out.nPontos = ((p.getAttribute('d') || '').match(/[ML]/g) || []).length;
    }
    const cp = svg.querySelector('clipPath');
    out.temClip = !!cp;
    out.clipId = cp ? (cp.getAttribute('id') || '(sem id)') : null;
  }
  // **E se o `<defs>`/`clipPath` vive fora do svg, procuro no documento.**
  const global = document.querySelector('clipPath[id*=capa], clipPath[id*=squiggle]');
  out.clipGlobal = global ? (global.getAttribute('id') || '?') : null;
  if (global) {
    const d = (global.querySelector('path') || {}).getAttribute?.('d') || '';
    out.pontosGlobal = (d.match(/[ML]/g) || []).length;
  }
  return out;
})())"""

# --- 3. A COROA: onde esta a tinta, por raio ---------------------------
JS_COROA = """JSON.stringify((() => {
  const c = document.getElementById('vitrine-visualizador');
  if (!c) return { erro: 'sem canvas do visualizador' };
  if (c.width < 2) return { erro: 'bitmap vazio (' + c.width + ')' };
  const ctx = c.getContext('2d');
  if (!ctx) return { erro: 'sem contexto 2d' };
  const dpr = c.width / Math.max(1, c.getBoundingClientRect().width);
  let d;
  try { d = ctx.getImageData(0, 0, c.width, c.height).data; }
  catch (e) { return { erro: 'getImageData: ' + String(e).slice(0, 60) }; }
  const cx = c.width / 2, cy = c.height / 2, raioCanvas = Math.min(cx, cy);
  // **Coroa de 5 em 5 px, guardando o MINIMO e o MAXIMO raio com tinta.**
  const baldes = {};
  let tinta = 0, rMin = Infinity, rMax = -Infinity;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (let y = 0; y < c.height; y += 2) {
    for (let x = 0; x < c.width; x += 2) {
      const a = d[(y * c.width + x) * 4 + 3];
      if (a <= 8) continue;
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
  return {
    bitmap: c.width + 'x' + c.height,
    raioCanvas: +raioCanvas.toFixed(1),
    css: Math.round(c.getBoundingClientRect().width) + 'x' +
         Math.round(c.getBoundingClientRect().height),
    dpr: +dpr.toFixed(2),
    amostras: Math.floor(c.width / 2) * Math.floor(c.height / 2),
    tinta,
    tintaPct: +(100 * tinta / (Math.floor(c.width / 2) * Math.floor(c.height / 2))).toFixed(2),
    raioMinComTinta: rMin === Infinity ? null : +rMin.toFixed(1),
    raioMaxComTinta: rMax === -Infinity ? null : +rMax.toFixed(1),
    // **A folga ate a borda: e este o numero do CORTE.**
    folgaMinPx: rMax === -Infinity ? null : +(raioCanvas - rMax).toFixed(1),
    bbox: [bx0, by0, bx1, by1].map(v => v === Infinity || v === -Infinity ? null : v),
    margens: [bx0, by0, c.width - bx1, c.height - by1].map(
      v => v === Infinity || v === -Infinity ? null : Math.round(v)),
    coroas: Object.keys(baldes).map(Number).sort((a, b) => a - b)
              .filter(k => baldes[k] > 4)
              .map(k => k + ':' + baldes[k]).join('  '),
  };
})())"""


def main():
    print("=" * 92)
    print("  A CAPA **E** O ANEL, medidos no MESMO instante")
    print("=" * 92)
    print()
    print(f"  o index.html no disco pede: {versao_no_html()}")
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
    print()

    print("  --- recarregando para pegar o codigo novo ---")
    c.cmd("Page.reload", ignoreCache=True)
    c.ctx.clear()
    if not c.instrumento(40):
        print("  ** apos o reload o instrumento nao voltou. Nao concluo.")
        return 1
    print("  instrumento ok apos o reload")
    print()

    # =============================================================
    #  1. O MODULO
    # =============================================================
    print("=" * 92)
    print("  1. O MODULO, importado na pagina — o que o codigo DIZ")
    print("=" * 92)
    mod = c.ev(JS_MODULO, await_p=True)
    if isinstance(mod, str):
        mod = json.loads(mod)
    if mod.get("erro"):
        print(f"  ** {mod['erro']}")
    else:
        print(f"  medidasDoSquiggle: {mod['temMedidas']}   caminhoDaCapa: {mod['temCapa']}")
        print()
        print("  --- EM 475x475 (o tamanho do app) ---")
        a, k = mod["medidas"], mod["capa"]
        campos = ["espessura", "amplitude", "meio", "ondas"]
        print(f"    {'campo':<12} {'o ANEL':>12} {'a CAPA':>12}   {'razao':>8}   igual?")
        for campo in campos:
            va, vk = a.get(campo), k.get(campo)
            razao = (va / vk) if (vk and vk != 0) else None
            rs = f"{razao:.3f}x" if razao is not None else "—"
            ig = "SIM" if va == vk else "** NAO **"
            print(f"    {campo:<12} {va:>12} {vk:>12}   {rs:>8}   {ig}")
        print()
        # **E nos outros dois tamanhos, para nao dar sorte de um so.**
        for nome, par in (("300x300", mod.get("em300")), ("800x800", mod.get("em800"))):
            if not par:
                continue
            an, cp = par["anel"], par["capa"]
            iguais = all(an.get(f) == cp.get(f) for f in campos)
            print(f"    {nome}: " + ("IDENTICOS" if iguais else "** DIFERENTES **") +
                  f"   (anel ondas={an.get('ondas')}  capa ondas={cp.get('ondas')})")
        print()
        if all(a.get(f) == k.get(f) for f in campos):
            print(">>> O MODULO: a capa e o anel devolvem os MESMOS numeros.")
        else:
            print(">>> O MODULO: AINDA DISCORDAM.")
    print()

    # =============================================================
    #  2. A MASCARA
    # =============================================================
    print("=" * 92)
    print("  2. O `clipPath` da capa — o que o DESENHO recebeu")
    print("=" * 92)
    mas = c.ev(JS_MASCARA)
    if isinstance(mas, str):
        try:
            mas = json.loads(mas)
        except Exception:
            print(f"  (resposta nao-JSON) {mas[:200]}")
            mas = {}
    for k_ in ("svg", "classe", "temClip", "clipId", "clipGlobal", "pontosGlobal", "nPontos"):
        if k_ in mas:
            print(f"    {k_:<14} {mas.get(k_)}")
    if mas.get("path"):
        print(f"    d (inicio) ... {mas['path']}")
    if mas.get("erro"):
        print(f"    ** {mas['erro']}")
    print()
    print("    *Nota: a capa pode nao usar `clipPath` — se o `temClip` for False e o")
    print("     `pontosGlobal` for nulo, e esta sonda que procura no sitio errado.*")
    print()

    # =============================================================
    #  3. A COROA
    # =============================================================
    print("=" * 92)
    print("  3. A COROA do canvas — o que ficou DESENHADO")
    print("=" * 92)
    c.ev("(function(){ var v=document.getElementById('vitrine');"
         " if (v && v.hidden) document.getElementById('vitrine-toggle').click(); return 1; })()")
    time.sleep(1.5)
    estado = c.ev("JSON.stringify({visualizador: document.body.dataset.visualizador,"
                  " disco: document.body.dataset.disco,"
                  " estilo: (document.getElementById('vtr-visual-estilo')||{}).value,"
                  " forma: (document.getElementById('vtr-visual-forma')||{}).value})")
    print(f"  estado LIDO: {estado}")
    # *So clico se estiver desligado — o erro `#16` foi clicar num ja ligado.*
    c.ev("""(function(){
      var b = document.getElementById('vtr-visual-ligar');
      if (!b) return 'sem botao';
      if (document.body.dataset.visualizador !== 'ligado') { b.click(); return 'cliquei'; }
      return 'ja ligado: nao toquei';
    })()""")
    time.sleep(1.5)
    c.ev("""(function(){
      var a = document.querySelector('audio');
      if (!a) return 'sem audio';
      a.muted = true;
      var p = a.play();
      if (p && p.catch) p.catch(function(){});
      return 'paused=' + a.paused;
    })()""")
    time.sleep(3.5)

    cor = c.ev(JS_COROA)
    if isinstance(cor, str):
        try:
            cor = json.loads(cor)
        except Exception:
            print(f"  (resposta nao-JSON) {cor[:200]}")
            cor = {}
    if cor.get("erro"):
        print(f"  ** {cor['erro']}")
    else:
        print(f"    bitmap ................ {cor['bitmap']}   css {cor['css']}   dpr {cor['dpr']}")
        print(f"    raio do canvas ........ {cor['raioCanvas']}")
        print(f"    tinta ................. {cor['tinta']} px de {cor['amostras']} amostras"
              f"  ({cor['tintaPct']}%)")
        print(f"    raio da tinta ......... de {cor['raioMinComTinta']} ate {cor['raioMaxComTinta']}")
        print(f"    ** folga ate a borda .. {cor['folgaMinPx']} px**   <- o numero do CORTE")
        print(f"    bbox da tinta ......... {cor['bbox']}")
        print(f"    margens [E,T,D,B] ..... {cor['margens']}")
        print(f"    coroas (raio:px) ...... {cor['coroas']}")
    print()

    print("=" * 92)
    print("  --- PROVA NEGATIVA ---")
    print("    - o modulo importado e o MESMO que o app carrega? O app importa")
    print("      './src/visualizador.mjs' do disco, e o reload sem cache garante")
    print("      que a versao servida e a de agora.")
    print("    - o `clipPath` pode nao ser como eu o procuro: se o `#2` vier vazio,")
    print("      a conclusao do `#1` NAO fica provada pelo desenho.")
    print("    - o `play()` pode nao ter som: coroa vazia nao quer dizer capa errada.")
    print("=" * 92)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
