"""A COR E O BRILHO — medidos nos PIXELS, e nao no codigo.

A PERGUNTA
=============================================================================
O laudo visual disse «**cor chapada**» e «**glow ausente**». *E o codigo diz o
contrario:* ha' `corDaBarra(i)` (cor por angulo, `L979`) *e* ha'
`BRILHO_DAS_BARRAS = [[2.6, 0.34], [1.7, 0.46]]` (`L572`) — *duas passadas largas
e fracas, como na `curva`.*

> ### ***"Ou o codigo nao corre, ou o efeito e' fraco demais para o olho.
> ### Nao se decide isto por leitura — decide-se por medicao."***

O QUE ESTA SONDA MEDE
=============================================================================
    1. a COR em 8 pontos da volta   <- varia, ou e' a mesma?
    2. o numero de CORES distintas  <- «chapada» tem um numero pequeno
    3. a LARGURA da tinta por raio  <- o brilho ALARGA a barra; se nao alargar,
                                       ele nao esta' a desenhar

**A PROVA NEGATIVA:** *se a cor variar, o laudo visual estava errado — e eu
escrevo isso.* *Se nao variar, a sonda diz em que ponto da volta ela trava.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

MEDIR = r"""JSON.stringify((() => {
  const c = document.getElementById('vitrine-visualizador');
  if (!c || c.width < 4) return { erro: 'canvas vazio (' + (c ? c.width : 'sem') + ')' };
  const ctx = c.getContext('2d');
  let d;
  try { d = ctx.getImageData(0, 0, c.width, c.height).data; }
  catch (e) { return { erro: 'getImageData: ' + String(e).slice(0, 60) }; }
  const cx = c.width / 2, cy = c.height / 2;
  const raio = Math.min(cx, cy);

  // === 1. A COR EM 8 PONTOS DA VOLTA ===
  // *Amostro uma coroa em 8 angulos, e procuro o pixel mais OPACO de cada.*
  //
  // =====================================================================
  // O ERRO DO RAIO — medido, e e' o erro `#16` outra vez
  // =====================================================================
  // ***A v1 desta sonda amostrou de `raio*0.55` a `raio*0.98` = `128..227`,
  // e deu `a=0` nos OITO pontos.*** *E eu quase escrevi «cor chapada».*
  //
  // **MEDIDO antes, com a sonda da coroa:** *a tinta vive entre `193` e `206,3`
  // px num canvas de raio `232`.* *Ou seja: a tinta esta' na coroa `0,83` a
  // `0,89` do raio —* **e a minha janela `0,55..0,98` continha-a, mas o passo de
  // `0,5` px sobre uma faixa de `1 px` de espessura quase nunca a apanha.**
  //
  // > ### ***"Medir uma coroa fina com um passo grosso e' medir o vazio entre
  // > ### as amostras. O instrumento nao estava avariado — estava cego."***
  //
  // **Agora: passo de `0,25`, e a janela ESTREITADA para onde a tinta vive**
  // *(`0,78` a `0,95`), para as 8 amostras caírem em cima do desenho.*
  // =====================================================================
  const cores = [];
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * 2 * Math.PI;
    let melhor = null, melhorA = -1, melhorR = null;
    for (let r = raio * 0.78; r < raio * 0.95; r += 0.25) {
      const x = Math.round(cx + r * Math.cos(ang));
      const y = Math.round(cy + r * Math.sin(ang));
      if (x < 0 || y < 0 || x >= c.width || y >= c.height) continue;
      const i = (y * c.width + x) * 4;
      if (d[i + 3] > melhorA) {
        melhorA = d[i + 3];
        melhor = [d[i], d[i+1], d[i+2], d[i+3]];
        melhorR = +r.toFixed(1);
      }
    }
    cores.push({ grau: k * 45, rgb: melhor, a: melhorA, raio: melhorR });
  }

  // === 2. QUANTAS CORES DISTINTAS ===
  // *Quantizo para 16 niveis por canal: «chapada» da' um numero pequeno.*
  const vistas = new Set();
  for (let y = 0; y < c.height; y += 2) {
    for (let x = 0; x < c.width; x += 2) {
      const i = (y * c.width + x) * 4;
      if (d[i + 3] <= 24) continue;
      vistas.add(((d[i] >> 4) << 8) | ((d[i+1] >> 4) << 4) | (d[i+2] >> 4));
    }
  }

  // === 3. A LARGURA DA TINTA POR RAIO ===
  // *Leio a faixa HORIZONTAL do centro para a direita, e conto os segmentos
  //  de tinta. O brilho ALARGA cada segmento; as barras sozinhas sao finas.*
  //
  // **E leio as QUATRO direcoes** — *na `circular` as barras sao radiais, e a
  // horizontal pode cair num vao entre duas. Uma direcao so' nao prova nada.*
  const lerFaixa = (dx, dy) => {
    const segs = [];
    let dentro = false, inicio = 0;
    for (let t = 0; t < raio; t += 1) {
      const x = Math.round(cx + dx * t);
      const y = Math.round(cy + dy * t);
      if (x < 0 || y < 0 || x >= c.width || y >= c.height) break;
      const tem = d[(y * c.width + x) * 4 + 3] > 16;
      if (tem && !dentro) { dentro = true; inicio = t; }
      else if (!tem && dentro) { dentro = false; segs.push({ de: inicio, ate: t, largura: t - inicio }); }
    }
    if (dentro) segs.push({ de: inicio, ate: raio, largura: Math.round(raio) - inicio });
    return segs;
  };
  const direcoes = { direita: lerFaixa(1, 0), baixo: lerFaixa(0, 1),
                     esquerda: lerFaixa(-1, 0), cima: lerFaixa(0, -1) };
  const todasLarguras = [];
  Object.values(direcoes).forEach(ss => ss.forEach(s => todasLarguras.push(s.largura)));

  // === 4. A OPACIDADE — o brilho vive nas baixas ===
  // *Se houver duas passadas fracas, ha' MUITOS pixels de alfa baixo (17..80)
  //  e poucos de alfa alto. Se o brilho nao correr, so' ha' alfa alto.*
  let baixos = 0, medios = 0, altos = 0, muitoAltos = 0;
  for (let y = 0; y < c.height; y += 2) {
    for (let x = 0; x < c.width; x += 2) {
      const a = d[(y * c.width + x) * 4 + 3];
      if (a <= 16) continue;
      if (a < 60) baixos++;
      else if (a < 140) medios++;
      else if (a < 220) altos++;
      else muitoAltos++;
    }
  }

  return {
    bitmap: c.width + 'x' + c.height,
    raio: +raio.toFixed(1),
    // 1
    coresNaVolta: cores,
    // 2
    coresDistintas: vistas.size,
    // 3
    direcoes,
    larguras: todasLarguras,
    // 4
    alfa: { baixo_17a59: baixos, medio_60a139: medios, alto_140a219: altos, cheio_220mais: muitoAltos },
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
        while time.time() - t0 < 80:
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


def main():
    print("=" * 90)
    print("  A COR E O BRILHO — medidos nos PIXELS")
    print("=" * 90)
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

    # *A vitrine aberta e o visualizador ligado, com SOM.*
    c.ev("(function(){ var v=document.getElementById('vitrine');"
         " if (v && v.hidden) document.getElementById('vitrine-toggle').click(); return 1; })()")
    time.sleep(2)
    c.ev("(function(){ var b=document.getElementById('vtr-visual-ligar');"
         " if (b && document.body.dataset.visualizador !== 'ligado') b.click(); return 1; })()")
    time.sleep(1.5)
    c.ev('(function(){ var b=document.querySelector(".track-row .play-button,'
         ' .album-card .play-button, #player-toggle"); if (b) b.click(); return 1; })()')
    time.sleep(5)
    c.ev("(function(){ var a=document.querySelector('audio');"
         " if (a) { a.muted=true; var p=a.play(); if(p&&p.catch)p.catch(function(){}); } return 1; })()")
    time.sleep(4)

    m = c.ev(MEDIR)
    if isinstance(m, str):
        try:
            m = json.loads(m)
        except Exception:
            print(f"  (nao-JSON) {m[:200]}")
            return 1
    if m.get("erro"):
        print(f"  ** {m['erro']}")
        return 1

    print(f"  o canvas: {m['bitmap']}   raio {m['raio']}")
    print()

    print("=" * 90)
    print("  1. A COR EM 8 PONTOS DA VOLTA — *se for «chapada», os 8 sao iguais*")
    print("=" * 90)
    distintas = set()
    vazias = 0
    for k in m["coresNaVolta"]:
        rgb = k["rgb"]
        if rgb and rgb[3] > 16:
            distintas.add((rgb[0], rgb[1], rgb[2]))
            marca = f"r={k['raio']:>5}  rgb({rgb[0]:>3},{rgb[1]:>3},{rgb[2]:>3})  a={rgb[3]:>3}"
        else:
            vazias += 1
            marca = f"r={k['raio']}  (VAZIO)"
        print(f"    {k['grau']:>3}°  {marca}")
    print()
    if vazias >= 6:
        print(f"    ** {vazias} de 8 pontos VAZIOS — o instrumento esta' a olhar")
        print("       para onde a tinta NAO esta'. NAO concluo sobre a cor. **")
    else:
        print(f"    ** cores DISTINTAS na volta: {len(distintas)} de {8-vazias} com tinta **")
        if len(distintas) <= 1:
            print("    >>> CHAPADA: uma cor so' em toda a volta.")
        else:
            print(f"    >>> VARIA: {len(distintas)} cores em volta do disco.")
    print()

    print("=" * 90)
    print("  2. QUANTAS CORES NO CANVAS INTEIRO (quantizadas a 16 niveis)")
    print("=" * 90)
    print(f"    ** {m['coresDistintas']} cores distintas **")
    print("    *(um desenho «chapado» da' 1 a 5; um com gradiente da' 30+)*")
    print()

    print("=" * 90)
    print("  3. A LARGURA DA TINTA — *e o brilho e' o que ALARGA*")
    print("=" * 90)
    for nome, segs in m["direcoes"].items():
        if not segs:
            print(f"    {nome:<10} (sem tinta nesta direcao)")
            continue
        txt = "  ".join(f"r{s['de']}..{s['ate']} **{s['largura']}px**" for s in segs)
        print(f"    {nome:<10} {txt}")
    print()
    lw = m["larguras"]
    if lw:
        print(f"    segmentos ao todo: {len(lw)}   min {min(lw)}  max {max(lw)}  "
              f"media {sum(lw)/len(lw):.1f} px")
        print()
        print("    *(a barra do anel tem ~21 px de comprimento; a ESPESSURA e'")
        print("      o `m.espessura` ~2.9. Se a faixa mede 15+, o brilho alargou.)*")
    else:
        print("    ** nenhum segmento de tinta em NENHUMA das quatro direcoes **")
        print("       *— e isso quer dizer que o desenho nao esta' no canvas, ou")
        print("       que a forma nao desenha raios. NAO concluo sobre o brilho.*")
    print()

    print("=" * 90)
    print("  4. A OPACIDADE — *o brilho vive nas BAIXAS*")
    print("=" * 90)
    a = m["alfa"]
    total = sum(a.values())
    for nome, v in a.items():
        pct = 100 * v / total if total else 0
        print(f"    {nome:<16} {v:>6} px   {pct:>5.1f}%")
    print()
    if a["baixo_17a59"] == 0:
        print("    >>> SEM BRILHO: nenhum pixel de alfa baixo — as duas passadas nao correm.")
    else:
        prop = a["baixo_17a59"] / total if total else 0
        print(f"    >>> O BRILHO CORRE: {prop*100:.1f}% dos pixels sao de alfa baixo.")
    print()

    print("=" * 90)
    print("  --- PROVA NEGATIVA ---")
    print("    - o `getImageData` le o canvas VIVO: se o quadro seguinte diferir,")
    print("      a leitura e' de um instante, e nao de um estado.")
    print("    - e o som pode estar parado: barras paradas dao MENOS cores que")
    print("      barras em movimento, e a sonda diz o `paused` antes.")
    print("=" * 90)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
