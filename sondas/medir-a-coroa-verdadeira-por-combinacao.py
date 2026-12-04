"""A COROA VERDADEIRA — sem pressupostos de raio, e sem `Math.round` a colapsar.

POR QUE ESTA SONDA EXISTE
=============================================================================
Duas sondas minhas deram resultados INCOMPATIVEIS sobre o mesmo canvas:

    `medir-a-capa-e-o-anel-juntos-v2` .... tinta de `193` a `206,3`   folga `25,7`
    `medir-a-cor-e-o-brilho` ............. tinta a `231` ate' `237,5`  ** sai **

> ### ***"Duas medidas minhas a discordar: uma esta' errada. E a que eu acreditar
> ### sem testar e' a que me vai enganar."***

**E ha' uma terceira pista que denuncia as duas:** *os `8` pontos da cor deram
TODOS `r=185.3`* — *um unico raio, sempre o mesmo.* **Um `Math.round()` sobre
uma janela de `1` px colapsa-a num pixel so'.** *O instrumento estava cego, e
nao o desenho.*

O QUE ESTA SONDA FAZ DE DIFERENTE
=============================================================================
    1. **NAO arredonda** — varre o canvas pixel a pixel, em passos de 1
    2. **NAO escolhe raio** — conta a tinta em TODA a coroa, de 0 ao canto
    3. **Le as 4 metades** — e nao uma faixa so'
    4. **Separa POR FORMA** — *o `circular` e o `normal` sao desenhos
       diferentes, e medir os dois juntos da' um numero que nao e' de nenhum*

**A PROVA NEGATIVA:** *se a tinta so' aparecer numa metade, a sonda diz qual —
*e nao faz a media, que esconderia exactamente o defeito que o operador viu.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

MEDIR = r"""JSON.stringify((() => {
  const c = document.getElementById('vitrine-visualizador');
  if (!c || c.width < 4) return { erro: 'canvas vazio' };
  const ctx = c.getContext('2d');
  let d;
  try { d = ctx.getImageData(0, 0, c.width, c.height).data; }
  catch (e) { return { erro: 'getImageData: ' + String(e).slice(0, 60) }; }

  const L = c.width, A = c.height;
  const cx = L / 2, cy = A / 2;
  const raioCanto = Math.sqrt(cx*cx + cy*cy);

  // === A COROA, em baldes de 2 px, SEM arredondar nada ===
  const baldes = new Array(Math.ceil(raioCanto) + 2).fill(0);
  const porQuadrante = { SE: 0, SO: 0, NO: 0, NE: 0 };
  let tinta = 0;
  let rMin = Infinity, rMax = -Infinity;
  // **E o maximo raio por DIREICAO** — *e' assim que se ve o corte assimetrico.*
  const rMaxDir = { direita: 0, esquerda: 0, baixo: 0, cima: 0 };
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;

  for (let y = 0; y < A; y++) {
    for (let x = 0; x < L; x++) {
      if (d[(y * L + x) * 4 + 3] <= 8) continue;
      const dx = x - cx, dy = y - cy;
      const r = Math.sqrt(dx*dx + dy*dy);
      tinta++;
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
      if (x < bx0) bx0 = x;  if (y < by0) by0 = y;
      if (x > bx1) bx1 = x;  if (y > by1) by1 = y;
      baldes[Math.floor(r)]++;
      if (dx >= 0 && dy >= 0) porQuadrante.SE++;
      else if (dx < 0 && dy >= 0) porQuadrante.SO++;
      else if (dx < 0 && dy < 0) porQuadrante.NO++;
      else porQuadrante.NE++;
      // *O maior raio visto em cada eixo.*
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx >= 0) { if (r > rMaxDir.direita) rMaxDir.direita = r; }
        else { if (r > rMaxDir.esquerda) rMaxDir.esquerda = r; }
      } else {
        if (dy >= 0) { if (r > rMaxDir.baixo) rMaxDir.baixo = r; }
        else { if (r > rMaxDir.cima) rMaxDir.cima = r; }
      }
    }
  }

  // === A COR: leio o pixel mais opaco de cada quadrante, SEM round ===
  const corDe = (x0, y0, x1, y1) => {
    let melhor = null, melhorA = -1;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * L + x) * 4;
        if (d[i + 3] > melhorA) { melhorA = d[i + 3]; melhor = [d[i], d[i+1], d[i+2], d[i+3]]; }
      }
    }
    return melhor;
  };
  const meia = Math.floor(L / 2), meiaA = Math.floor(A / 2);
  const cores = {
    superiorEsq: corDe(0, 0, meia, meiaA),
    superiorDir: corDe(meia, 0, L, meiaA),
    inferiorEsq: corDe(0, meiaA, meia, A),
    inferiorDir: corDe(meia, meiaA, L, A),
  };

  return {
    bitmap: L + 'x' + A,
    raioAteABorda: +Math.min(cx, cy).toFixed(1),
    raioAteOCanto: +raioCanto.toFixed(1),
    tinta, tintaPct: +(100 * tinta / (L * A)).toFixed(2),
    raioMinComTinta: rMin === Infinity ? null : +rMin.toFixed(2),
    raioMaxComTinta: rMax === -Infinity ? null : +rMax.toFixed(2),
    bbox: [bx0, by0, bx1, by1],
    margens: { esquerda: bx0, topo: by0, direita: L - 1 - bx1, baixo: A - 1 - by1 },
    porQuadrante,
    rMaxDir,
    // *Os raios onde vive 99% da tinta — sem os 1% de antialiasing das pontas.*
    coroa: (() => {
      const total = tinta;
      let acc = 0, r10 = null, r90 = null, r99 = null, pico = 0, picoR = 0;
      for (let r = 0; r < baldes.length; r++) {
        acc += baldes[r];
        if (r10 === null && acc >= total * 0.10) r10 = r;
        if (r90 === null && acc >= total * 0.90) r90 = r;
        if (r99 === null && acc >= total * 0.99) r99 = r;
        if (baldes[r] > pico) { pico = baldes[r]; picoR = r; }
      }
      return { r10, r90, r99, picoEm: picoR, picoPx: pico };
    })(),
    cores,
  };
})())"""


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
        for cid, cc in list(self.ctx.items()):
            if not cc.get("name"):
                p["contextId"] = cid
                break
        r = self.cmd("Runtime.evaluate", **p)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            e = res["exceptionDetails"]
            return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
        return (res.get("result") or {}).get("value")


def preparar(c, estilo, forma):
    """*Poe a combinacao, com som, e devolve se o som esta' a tocar.*"""
    c.ev("(function(){ var v=document.getElementById('vitrine');"
         " if (v && v.hidden) document.getElementById('vitrine-toggle').click(); return 1; })()")
    time.sleep(1.5)
    c.ev("(function(){ var b=document.getElementById('vtr-visual-ligar');"
         " if (b && document.body.dataset.visualizador !== 'ligado') b.click(); return 1; })()")
    time.sleep(1.0)
    # *E a combinacao PEDIDA.*
    c.ev(f"""(function(){{
      var e = document.getElementById('vtr-visual-estilo');
      var f = document.getElementById('vtr-visual-forma');
      if (e) {{ e.value = '{estilo}';
                e.dispatchEvent(new Event('change', {{bubbles:true}})); }}
      if (f) {{ f.value = '{forma}';
                f.dispatchEvent(new Event('change', {{bubbles:true}})); }}
      return 1;
    }})()""")
    time.sleep(2.0)
    c.ev('(function(){ var b=document.querySelector(".track-row .play-button,'
         ' .album-card .play-button, #player-toggle"); if (b) b.click(); return 1; })()')
    time.sleep(3.5)
    c.ev("(function(){ var a=document.querySelector('audio');"
         " if (a) { a.muted=true; var p=a.play(); if(p&&p.catch)p.catch(function(){}); } return 1; })()")
    time.sleep(3.5)


def medir(c, titulo, estilo, forma):
    print("=" * 92)
    print(f"  {titulo}")
    print("=" * 92)
    preparar(c, estilo, forma)
    est = c.ev("JSON.stringify({estilo: (document.getElementById('vtr-visual-estilo')||{}).value,"
               " forma: (document.getElementById('vtr-visual-forma')||{}).value,"
               " viz: document.body.dataset.visualizador})")
    print(f"  a combinacao LIDA: {est}")
    m = c.ev(MEDIR)
    if isinstance(m, str):
        try:
            m = json.loads(m)
        except Exception:
            print(f"  (nao-JSON) {m[:200]}")
            return
    if m.get("erro"):
        print(f"  ** {m['erro']}")
        return
    print(f"  canvas {m['bitmap']}   raio ate' a borda {m['raioAteABorda']}   "
          f"ate' o canto {m['raioAteOCanto']}")
    print(f"  tinta {m['tinta']} px ({m['tintaPct']}%)")
    print()
    print(f"  ** o raio da tinta ....... de {m['raioMinComTinta']} ate' "
          f"{m['raioMaxComTinta']} **")
    print(f"  ** margens [E,T,D,B] ..... {m['margens']} **")
    print(f"     bbox .................. {m['bbox']}")
    c_ = m["coroa"]
    print(f"     a coroa (10/90/99%) ... {c_['r10']} / {c_['r90']} / {c_['r99']}"
          f"   pico em {c_['picoEm']} ({c_['picoPx']} px)")
    print()
    print(f"     por quadrante .......... {m['porQuadrante']}")
    print(f"     raio max por direcao ... {m['rMaxDir']}")
    print()
    print(f"     cores (o mais opaco de cada canto):")
    for nome, rgb in m["cores"].items():
        if rgb:
            print(f"       {nome:<14} rgb({rgb[0]:>3},{rgb[1]:>3},{rgb[2]:>3})  a={rgb[3]:>3}")
    print()
    # **O veredito do corte, e ele e' por direcao.**
    borda = m["raioAteABorda"]
    fora = [d for d, r in m["rMaxDir"].items() if r > borda]
    if fora:
        print(f"  >>> ** A TINTA PASSA DA BORDA em: {', '.join(fora)} **")
    else:
        pior = max(m["rMaxDir"].values())
        print(f"  >>> a tinta cabe: o maior raio e' {pior:.1f} contra {borda} da borda "
              f"(folga {borda - pior:.1f} px)")
    print()


def main():
    print("=" * 92)
    print("  A COROA VERDADEIRA — sem arredondar, e por combinacao")
    print("=" * 92)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    r = c.cmd("Browser.getWindowForTarget")
    wid = (r.get("result") or {}).get("windowId")
    if wid:
        c.cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
        time.sleep(2)
    c.cmd("Page.bringToFront")
    c.cmd("Page.reload", ignoreCache=True)
    c.ctx.clear()
    for _ in range(40):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.7)
    time.sleep(6)
    print(f"  instrumento ok.  o som: "
          f"{c.ev('(function(){ var a=document.querySelector(\"audio\"); return a ? (\"paused=\"+a.paused) : \"sem audio\"; })()')}")
    print()

    # *As seis combinacoes, e nao uma: o defeito pode viver numa so'.*
    for estilo, forma in [("circular", "barras"), ("circular", "onda"),
                          ("normal", "barras"), ("normal", "onda"),
                          ("curva", "barras")]:
        medir(c, f"{estilo.upper()} + {forma.upper()}", estilo, forma)

    print("=" * 92)
    print("  --- PROVA NEGATIVA ---")
    print("    - se a tinta so' aparecer numa metade, e' AQUI que se ve: os")
    print("      quadrantes e o `rMaxDir` estao separados de proposito.")
    print("    - e o som pode parar entre combinacoes: uma coroa fina pode ser")
    print("      som parado, e nao desenho curto.")
    print("=" * 92)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
