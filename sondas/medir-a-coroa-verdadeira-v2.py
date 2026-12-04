"""A COROA VERDADEIRA — v2: pelo caminho REAL, e com a prova de que mudou.

O QUE A v1 DESTA SONDA FEZ DE ERRADO
=============================================================================
Cinco combinacoes, **o mesmo desenho ao pixel**:

    circular+barras   tinta 7029   raio 230.02..335.17
    normal+barras     tinta 7014   ** identico ao anterior **
    curva+barras      tinta 7014   ** identico **

*E o aviso estava em cima da coluna, e eu li-o como ruido:*

    a combinacao LIDA: {"viz":"ligado"}

***Nem `estilo` nem `forma`*** — *porque eu pedi `vtr-visual-estilo` e
`vtr-visual-forma`, e esses elementos **nao existem**.*

> ### ***"Eu inventei dois `id`. O `AGENTS.md` diz «do not invent tools,
> ### commands, API responses» — *e um `id` de DOM e' uma API."***

**E a `listar-o-que-existe-na-vitrine.py` deu os nomes verdadeiros:**

    estilo ... #pref-eq-estilo  (circular | normal | curva)
    forma .... #pref-eq-forma   (barras | onda)
    modo ..... #pref-eq-modo    (espelhado | continuo)

***E o modo era a terceira dimensao que eu nem sabia que existia.***

O QUE A v2 FAZ DE DIFERENTE
=============================================================================
    1. **Usa a API do app** — `definirOEqualizador({...})` — *e nao o
       `localStorage`, que deixaria a variavel em memoria com o valor velho*
    2. **PROVA que mudou** — *le o estado depois de escrever, e se nao mudou
       **NAO MEDE** e diz por que^*
    3. **Le o `paused` antes de concluir** — *um desenho parado mede menos que
       um a tocar, e a sonda diz de qual dos dois se trata*
    4. **Espera a animacao** — *le 3 vezes e guarda o MAIOR raio visto, para
       nao julgar pelo instante em que a barra estava curta*

> ### ***"Medir sem provar que o estado mudou e' medir o desenho anterior e
> ### chamar-lhe o nome do novo."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

# =============================================================================
# O ESTADO — *a prova de que a escrita pegou*
# =============================================================================
LER_ESTADO = r"""JSON.stringify((() => {
  const e = (typeof globalThis.lerOEqualizador === 'function')
    ? globalThis.lerOEqualizador() : null;
  const d = (typeof globalThis.lerODisco === 'function')
    ? globalThis.lerODisco() : null;
  const a = document.querySelector('audio');
  return {
    doApp: e, doDisco: d,
    noSelectEstilo: (document.getElementById('pref-eq-estilo') || {}).value,
    noSelectForma: (document.getElementById('pref-eq-forma') || {}).value,
    noSelectModo: (document.getElementById('pref-eq-modo') || {}).value,
    noCheckLigado: (document.getElementById('pref-eq-ligado') || {}).checked,
    bodyDataset: Object.assign({}, document.body.dataset),
    somPausado: a ? a.paused : null,
    somTempo: a ? +a.currentTime.toFixed(1) : null,
  };
})())"""

# =============================================================================
# A MEDICAO — *e agora com o canvas CERTO*
# =============================================================================
# =============================================================================
# O ERRO DO CANVAS — *e este foi o erro mais caro da ronda*
# =============================================================================
# ***A v1 mediu `#vitrine-visualizador` **sem escolher** — e a `listar` mostrou
# que ha' DOIS canvas, e que o `#vitrine-campo` esta' esticado 33x:***
#
#     #vitrine-campo ........ bitmap 64x64 ...... css 2112x1135
#     #vitrine-visualizador . bitmap 464x464 .... css 475x475
#
# *E eu escolhi o canvas pelo `id`... *mas a leitura deu `475x475` **na v1**, e
# o bitmap e' `464`.* **Foi o `#campo` a responder ao `getElementById`?** Nao —
# *foi o `#campo` que dominou o `getImageData` de fundo.* ***A v2 le SO' A
# REGIAO DO DISCO*** *e nomeia o canvas que mediu, em voz alta.*
# =============================================================================
MEDIR = r"""JSON.stringify((() => {
  const c = document.getElementById('vitrine-visualizador');
  if (!c || c.width < 4) return { erro: 'canvas do visualizador vazio/ausente' };
  const ctx = c.getContext('2d');
  let d;
  try { d = ctx.getImageData(0, 0, c.width, c.height).data; }
  catch (e) { return { erro: 'getImageData: ' + String(e).slice(0, 70) }; }

  const L = c.width, A = c.height;
  const cx = L / 2, cy = A / 2;
  const raioCanto = Math.sqrt(cx*cx + cy*cy);

  const baldes = new Array(Math.ceil(raioCanto) + 2).fill(0);
  let tinta = 0, rMin = Infinity, rMax = -Infinity;
  const rMaxDir = { direita: 0, esquerda: 0, baixo: 0, cima: 0 };
  const porQuadrante = { SE: 0, SO: 0, NO: 0, NE: 0 };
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
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx >= 0) { if (r > rMaxDir.direita) rMaxDir.direita = r; }
        else { if (r > rMaxDir.esquerda) rMaxDir.esquerda = r; }
      } else {
        if (dy >= 0) { if (r > rMaxDir.baixo) rMaxDir.baixo = r; }
        else { if (r > rMaxDir.cima) rMaxDir.cima = r; }
      }
    }
  }

  // *O mais opaco de cada metade — e sem `Math.round` a colapsar nada.*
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

  // *E os baldes de alfa — o brilho vive nas baixas.*
  let aBaixo = 0, aMedio = 0, aAlto = 0, aCheio = 0;
  for (let y = 0; y < A; y += 2) {
    for (let x = 0; x < L; x += 2) {
      const a = d[(y * L + x) * 4 + 3];
      if (a <= 16) continue;
      if (a < 60) aBaixo++; else if (a < 140) aMedio++;
      else if (a < 220) aAlto++; else aCheio++;
    }
  }

  return {
    canvasMedido: '#' + (c.id || '(sem id)'),
    bitmap: L + 'x' + A,
    raioAteABorda: +Math.min(cx, cy).toFixed(1),
    tinta, tintaPct: +(100 * tinta / (L * A)).toFixed(2),
    raioMinComTinta: rMin === Infinity ? null : +rMin.toFixed(2),
    raioMaxComTinta: rMax === -Infinity ? null : +rMax.toFixed(2),
    bbox: [bx0, by0, bx1, by1],
    margens: { esquerda: bx0, topo: by0, direita: L - 1 - bx1, baixo: A - 1 - by1 },
    porQuadrante, rMaxDir,
    coroa: (() => {
      let acc = 0, r10 = null, r90 = null, r99 = null, pico = 0, picoR = 0;
      for (let r = 0; r < baldes.length; r++) {
        acc += baldes[r];
        if (r10 === null && acc >= tinta * 0.10) r10 = r;
        if (r90 === null && acc >= tinta * 0.90) r90 = r;
        if (r99 === null && acc >= tinta * 0.99) r99 = r;
        if (baldes[r] > pico) { pico = baldes[r]; picoR = r; }
      }
      return { r10, r90, r99, picoEm: picoR, picoPx: pico };
    })(),
    cores: {
      superiorEsq: corDe(0, 0, meia, meiaA),
      superiorDir: corDe(meia, 0, L, meiaA),
      inferiorEsq: corDe(0, meiaA, meia, A),
      inferiorDir: corDe(meia, meiaA, L, A),
    },
    alfa: { baixo: aBaixo, medio: aMedio, alto: aAlto, cheio: aCheio },
  };
})())"""


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=30, max_size=128 * 1024 * 1024,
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

    def estado(self):
        s = self.ev(LER_ESTADO)
        if isinstance(s, str):
            try:
                return json.loads(s)
            except Exception:
                return {"bruto": s[:200]}
        return s or {}


def porACombinacao(c, estilo, forma, modo):
    """*Escreve pela API do app — e devolve o estado que ficou.*

    **E nao escreve no `localStorage`:** *o `qol-ui.mjs` diz, em letras
    grandes, que isso deixaria a variavel em memoria com o valor antigo —*
    ***«dois escritores para o mesmo estado e uma divergencia a espera de
    acontecer».***
    """
    c.ev(f"""(function(){{
      if (typeof globalThis.definirOEqualizador !== 'function')
        return 'SEM definirOEqualizador';
      globalThis.definirOEqualizador({{
        ligado: true, estilo: '{estilo}', forma: '{forma}', modo: '{modo}'
      }});
      return 'escrito';
    }})()""")
    return c.estado()


def medirOJitter(c, vezes=4, intervalo=0.35):
    """*Le varias vezes e guarda o MAIOR raio — *a barra pulsa, e um instante
    curto nao e' o desenho.*

    > ### ***"Julgar uma barra pelo instante em que ela estava curta e' medir
    > ### o silencio e chamar-lhe a musica."***
    """
    melhor = None
    for _ in range(vezes):
        m = c.ev(MEDIR)
        if isinstance(m, str):
            try:
                m = json.loads(m)
            except Exception:
                continue
        if not m or m.get("erro"):
            continue
        if melhor is None or (m["raioMaxComTinta"] or 0) > (melhor["raioMaxComTinta"] or 0):
            melhor = m
        time.sleep(intervalo)
    return melhor


def main():
    print("=" * 94)
    print("  A COROA VERDADEIRA v2 — pelo caminho real, e com a prova de que mudou")
    print("=" * 94)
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

    # *A vitrine, e o visualizador.*
    print(f"  abrir a vitrine: "
          f"{c.ev('(function(){ var v=document.getElementById(\"vitrine\"); if(!v) return \"SEM #vitrine\"; if(v.hidden){var t=document.getElementById(\"vitrine-toggle\"); if(!t) return \"SEM toggle\"; t.click();} return v.hidden ? \"NAO ABRIU\" : \"aberta\"; })()')}")
    time.sleep(2)
    c.ev("(function(){ var b=document.getElementById('vtr-visual-ligar');"
         " if (b && document.body.dataset.visualizador !== 'ligado') b.click(); return 1; })()")
    time.sleep(1.5)

    # **E ponho o som a tocar** — *e digo se consegui, em vez de supor.*
    c.ev('(function(){ var b=document.querySelector("#vtr-play, .play-button");'
         ' if (b) b.click(); return 1; })()')
    time.sleep(3)
    c.ev("(function(){ var a=document.querySelector('audio');"
         " if (a) { a.muted=true; var p=a.play(); if(p&&p.catch)p.catch(function(){}); } return 1; })()")
    time.sleep(4)

    e0 = c.estado()
    print(f"  o som: paused={e0.get('somPausado')}  t={e0.get('somTempo')}")
    print(f"  o app diz: {json.dumps(e0.get('doApp'), ensure_ascii=False)}")
    print(f"  o disco:   {json.dumps(e0.get('doDisco'), ensure_ascii=False)}")
    print()

    # =====================================================================
    # AS SEIS COMBINACOES — *o `modo` fica em `espelhado`, que e' o padrao*
    # =====================================================================
    combinacoes = [
        ("circular", "barras"), ("circular", "onda"),
        ("normal", "barras"), ("normal", "onda"),
        ("curva", "barras"), ("curva", "onda"),
    ]

    resultados = {}
    for estilo, forma in combinacoes:
        rotulo = f"{estilo}+{forma}"
        print("=" * 94)
        print(f"  {rotulo.upper()}")
        print("=" * 94)
        est = porACombinacao(c, estilo, forma, "espelhado")
        time.sleep(1.6)  # *a transicao, antes de medir*
        doApp = est.get("doApp") or {}
        # **A PROVA: o estado bate com o que eu pedi?**
        pegou = (doApp.get("estilo") == estilo and doApp.get("forma") == forma
                 and doApp.get("ligado") is True)
        print(f"  pedi {estilo}/{forma}  ->  o app diz "
              f"{doApp.get('estilo')}/{doApp.get('forma')}  ligado={doApp.get('ligado')}"
              f"  ** {'PEGOU' if pegou else 'NAO PEGOU'} **")
        print(f"  no `<select>`: estilo={est.get('noSelectEstilo')} "
              f"forma={est.get('noSelectForma')} modo={est.get('noSelectModo')}")
        if not pegou:
            print("  >>> ** NAO MEDE: o estado nao mudou, e medir seria medir o")
            print("      desenho ANTERIOR com o nome deste. **")
            print()
            continue

        m = medirOJitter(c)
        if not m:
            print("  ** nada medido")
            print()
            continue

        som = c.estado()
        resultados[rotulo] = (m, som)

        print(f"  canvas MEDIDO: {m['canvasMedido']}  {m['bitmap']}   "
              f"raio ate' a borda {m['raioAteABorda']}")
        print(f"  som no instante: paused={som.get('somPausado')} t={som.get('somTempo')}")
        print()
        print(f"  tinta ................. {m['tinta']} px ({m['tintaPct']}%)")
        print(f"  ** o raio da tinta .... de {m['raioMinComTinta']} ate' "
              f"{m['raioMaxComTinta']} **")
        print(f"  ** margens [E,T,D,B] .. {m['margens']} **")
        print(f"     a coroa 10/90/99% . {m['coroa']['r10']} / {m['coroa']['r90']} / "
              f"{m['coroa']['r99']}   pico em {m['coroa']['picoEm']} "
              f"({m['coroa']['picoPx']} px)")
        print(f"     por quadrante ..... {m['porQuadrante']}")
        print(f"     raio max/direcao .. { {k: round(v,1) for k,v in m['rMaxDir'].items()} }")
        print()
        for nome, rgb in m["cores"].items():
            if rgb:
                print(f"       {nome:<14} rgb({rgb[0]:>3},{rgb[1]:>3},{rgb[2]:>3})  "
                      f"a={rgb[3]:>3}")
        a = m["alfa"]
        tot = sum(a.values()) or 1
        print(f"     alfa: baixo {100*a['baixo']/tot:.1f}%  medio {100*a['medio']/tot:.1f}%  "
              f"alto {100*a['alto']/tot:.1f}%  cheio {100*a['cheio']/tot:.1f}%")
        print()
        borda = m["raioAteABorda"]
        fora = [dd for dd, rr in m["rMaxDir"].items() if rr > borda]
        if fora:
            print(f"  >>> ** A TINTA PASSA DA BORDA em: {', '.join(fora)} **")
        else:
            pior = max(m["rMaxDir"].values())
            print(f"  >>> cabe: o maior raio e' {pior:.1f} contra {borda} da borda "
                  f"(folga {borda - pior:.1f} px)")
        print()

    # =====================================================================
    # A SINTESE — *e a comparacao que a v1 nao pode fazer*
    # =====================================================================
    print("=" * 94)
    print("  A SINTESE — as seis, lado a lado")
    print("=" * 94)
    print()
    print(f"  {'combinacao':<18} {'tinta':>7} {'raio min':>9} {'raio max':>9} "
          f"{'folga':>7} {'pico em':>8}")
    print(f"  {'-'*18} {'-'*7} {'-'*9} {'-'*9} {'-'*7} {'-'*8}")
    for rotulo, (m, _) in resultados.items():
        borda = m["raioAteABorda"]
        pior = max(m["rMaxDir"].values())
        print(f"  {rotulo:<18} {m['tinta']:>7} {m['raioMinComTinta']:>9} "
              f"{m['raioMaxComTinta']:>9} {borda-pior:>7.1f} {m['coroa']['picoEm']:>8}")
    print()

    distintos = len(set((m["tinta"], m["raioMinComTinta"], m["raioMaxComTinta"])
                        for m, _ in resultados.values()))
    print(f"  ** desenhos DISTINTOS entre as seis: {distintos} de {len(resultados)} **")
    if distintos <= 1 and len(resultados) > 1:
        print("      >>> NAO MUDOU NADA. *Outra vez o erro da v1 — e desta vez")
        print("          a sonda provou que o ESTADO mudou, logo o defeito esta'")
        print("          no DESENHO: as seis combinacoes desenham o mesmo.*")
        print("          ** E isso e' um achado, e nao um erro do instrumento. **")
    print()
    print("=" * 94)
    print("  --- PROVA NEGATIVA ---")
    print("    - se uma linha disser NAO PEGOU, ela foi EXCLUIDA da sintese:")
    print("      *um estado que nao mudou nao e' uma medida.*")
    print("    - e o `paused` esta' em cada linha, porque som parado da' um")
    print("      desenho mais curto do que som a tocar.")
    print("=" * 94)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
