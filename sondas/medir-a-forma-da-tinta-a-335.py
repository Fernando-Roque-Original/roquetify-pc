"""A TINTA A `335` — *o que esta' mesmo naquele canvas?*

O NUMERO SUSPEITO
=============================================================================
Na sonda `medir-a-coroa-verdadeira-v2`, as combinacoes `normal` e `curva`
deram, sempre:

    raio da tinta .... de ** 201 ** ate' ** 335,17 **
    margens .......... esquerda 0, ** topo 457 **, direita 0, baixo 0
    raio max/direcao . direita 333,8  esquerda 335,2  baixo 334,5  ** cima 0 **

***O canvas tem raio `237,5` ate' a borda e `335,9` ate' ao CANTO.*** *E a
`335,17` e' `237,5 x 1,411` —* ***a diagonal!***

> ### ***"A tinta nao esta' a `335` de raio. *Esta' no CANTO — *e um canto nao
> ### e' um raio: e' onde a distancia ao centro e' maxima. *Um desenho no canto
> ### inferior reporta `raio 335` porque o canto ESTA' a `335`."***

**E as tres direccoes o confirmam:** *direita, esquerda e baixo todas a `334-335`,
e `cima 0`.* **Isso e' a forma de um RECTANGULO na metade de baixo do canvas.**

E O QUE E' ESSE RECTANGULO?
=============================================================================
***A hipotese, e ela e' testavel:*** *e' o **CONTROLO DE PROGRESSO** — ou a
**barra de transporte** da vitrine — *que fica `position: fixed`/`absolute` por
baixo, e cujo `getImageData` do canvas o apanha se o canvas for **transparente
por cima dele**.*

***Mas nao: o `getImageData` le o CANVAS, e nao a tela.*** *Logo, se a tinta
esta' ali, **algo a DESENHOU no canvas.***

**E ha' uma segunda hipotese, mais provavel:** ***o canvas nao foi limpo.***
*Se o `clearRect` corre em unidades logicas e o canvas foi redimensionado para
`950` (ou `475`), um desenho ANTERIOR — *feito noutra escala ou noutro tamanho —
fica no buffer, e o `getImageData` le-o.*

O QUE ESTA SONDA FAZ
=============================================================================
    **NAO mede o raio.** *Desenha o MAPA: para cada linha `y`, em que faixa de
    `x` ha' tinta.* *Se for um rectangulo, as linhas dizem-no.*
    *Se for um anel, dizem o contrario.*

**A PROVA NEGATIVA:** *se o mapa mostrar um anel — *tinta a uma distancia
constante do centro em todas as direccoes* — **entao o `raio 335` era leitura
minha, e nao do desenho**, e a sonda diz isso.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

MAPA = r"""JSON.stringify((() => {
  const c = document.getElementById('vitrine-visualizador');
  if (!c || c.width < 4) return { erro: 'canvas vazio/ausente' };
  const ctx = c.getContext('2d');
  let d;
  try { d = ctx.getImageData(0, 0, c.width, c.height).data; }
  catch (e) { return { erro: 'getImageData: ' + String(e).slice(0, 70) }; }

  const L = c.width, A = c.height;
  const cx = L / 2, cy = A / 2;

  // =====================================================================
  // O MAPA — *por linha: a faixa de `x` que tem tinta, e quantos pixels*
  // =====================================================================
  // *Um anel da' linhas com DUAS faixas curtas (uma a esquerda e outra a
  // direita do centro). Um rectangulo da' linhas com UMA faixa LARGA.*
  const linhas = [];
  for (let y = 0; y < A; y += 8) {
    let contou = 0, primeiro = -1, ultimo = -1, faixas = 0, dentro = false;
    for (let x = 0; x < L; x++) {
      const tem = d[(y * L + x) * 4 + 3] > 16;
      if (tem) { contou++; if (primeiro < 0) primeiro = x; ultimo = x;
                 if (!dentro) { dentro = true; faixas++; } }
      else dentro = false;
    }
    if (contou) linhas.push({ y, contou, primeiro, ultimo, faixas });
  }

  // =====================================================================
  // E O TESTE DIRECTO: *a tinta esta' a distancia CONSTANTE do centro?*
  // =====================================================================
  // *Um anel tem desvio-padrao de raio ~0. Um rectangulo tem desvio grande.*
  let soma = 0, soma2 = 0, n = 0;
  let rMin = Infinity, rMax = -Infinity;
  for (let y = 0; y < A; y += 2) {
    for (let x = 0; x < L; x += 2) {
      if (d[(y * L + x) * 4 + 3] <= 16) continue;
      const dx = x - cx, dy = y - cy;
      const r = Math.sqrt(dx*dx + dy*dy);
      soma += r; soma2 += r * r; n++;
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
    }
  }
  const media = n ? soma / n : 0;
  const variancia = n ? (soma2 / n) - media * media : 0;
  const desvio = Math.sqrt(Math.max(0, variancia));

  // =====================================================================
  // E A GRADE DE 5x5 — *o que ha' em cada nono do canvas*
  // =====================================================================
  const grade = [];
  for (let gy = 0; gy < 5; gy++) {
    const fila = [];
    for (let gx = 0; gx < 5; gx++) {
      let contou = 0, tot = 0;
      const x0 = Math.floor(gx * L / 5), x1 = Math.floor((gx + 1) * L / 5);
      const y0 = Math.floor(gy * A / 5), y1 = Math.floor((gy + 1) * A / 5);
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          tot++;
          if (d[(y * L + x) * 4 + 3] > 16) contou++;
        }
      }
      fila.push(tot ? Math.round(100 * contou / tot) : 0);
    }
    grade.push(fila);
  }

  const st = getComputedStyle(c);
  return {
    bitmap: L + 'x' + A, raioAteABorda: +Math.min(cx, cy).toFixed(1),
    raioAteOCanto: +Math.sqrt(cx*cx + cy*cy).toFixed(1),
    tinta: n * 4, // *a amostra e' de 2 em 2 px: e' ~4x menos pontos*
    raioMedio: +media.toFixed(2), desvioDoRaio: +desvio.toFixed(2),
    raioMinimo: rMin === Infinity ? null : +rMin.toFixed(2),
    raioMaximo: +rMax.toFixed(2),
    // **O coeficiente: *um anel tem < 0.05; um rectangulo tem > 0.3***
    variacaoRelativa: media ? +(desvio / media).toFixed(4) : null,
    display: st.display,
    linhasComTinta: linhas.length,
    // *As primeiras e as ultimas 6 linhas, para eu ver a FORMA.*
    amostraDeLinhas: linhas.filter((_, i) => i % Math.max(1, Math.floor(linhas.length / 8)) === 0).slice(0, 10),
    grade,
  };
})())"""


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=30, max_size=64 * 1024 * 1024,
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
        while time.time() - t0 < 70:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr):
        p = {"expression": expr, "returnByValue": True, "userGesture": True}
        for cid, cc in list(self.ctx.items()):
            if not cc.get("name"):
                p["contextId"] = cid
                break
        r = self.cmd("Runtime.evaluate", **p)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            e = res["exceptionDetails"]
            return "** " + str((e.get("exception") or {}).get("description", ""))[:250]
        return (res.get("result") or {}).get("value")


def ver(c, titulo, estilo, forma):
    print("=" * 96)
    print(f"  {titulo}")
    print("=" * 96)
    # *A combinacao, pela API — e com o disco redondo, que e' o exigido.*
    c.ev(f"""(function(){{
      if (typeof globalThis.definirOEqualizador !== 'function') return 'SEM API';
      globalThis.definirOEqualizador({{ligado:true, estilo:'{estilo}',
        forma:'{forma}', modo:'espelhado'}});
      if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
      var v=document.getElementById('vitrine');
      if (v && v.hidden) {{ var t=document.getElementById('vitrine-toggle'); if(t) t.click(); }}
      return 'ok';
    }})()""")
    time.sleep(3.5)
    s = c.ev("JSON.stringify(document.body.dataset)")
    print(f"  o `body`: {s}")
    m = c.ev(MAPA)
    if isinstance(m, str):
        try:
            m = json.loads(m)
        except Exception:
            print(f"  (nao-JSON) {m[:200]}")
            return
    if m.get("erro"):
        print(f"  ** {m['erro']}")
        return
    print(f"  canvas {m['bitmap']}   `display` ** {m['display']} **   "
          f"raio borda {m['raioAteABorda']}  canto {m['raioAteOCanto']}")
    print()
    print(f"  raio medio da tinta ... {m['raioMedio']}")
    print(f"  desvio do raio ........ {m['desvioDoRaio']}")
    print(f"  ** variacao relativa .. {m['variacaoRelativa']} **")
    if m["variacaoRelativa"] is not None:
        if m["variacaoRelativa"] < 0.05:
            print("      >>> ** E' UM ANEL: a tinta esta' a distancia constante.")
        elif m["variacaoRelativa"] > 0.25:
            print("      >>> ** NAO E' UM ANEL: os raios variam demasiado.")
            print("          *E' um rectangulo, ou um desenho cheio.*")
        else:
            print("      >>> *ZONA CINZENTA: nem anel nem rectangulo.*")
    print()
    print("  A GRADE 5x5 — *% de tinta em cada nono*")
    for i, fila in enumerate(m["grade"]):
        print(f"      {fila[0]:>4} {fila[1]:>4} {fila[2]:>4} {fila[3]:>4} {fila[4]:>4}")
    print()
    print(f"  linhas com tinta: {m['linhasComTinta']} de "
          f"{'~' + str(int(m['bitmap'].split('x')[0]) // 8)}")
    print("  *as linhas (a faixa de `x` com tinta, e quantas FAIXAS)*")
    for li in m["amostraDeLinhas"]:
        print(f"      y={li['y']:>4}  x de {li['primeiro']:>4} a {li['ultimo']:>4}  "
              f"{li['contou']:>4} px  ** {li['faixas']} faixa(s) **")
    print()


def main():
    print("=" * 96)
    print("  A TINTA A `335` — *o que esta' mesmo naquele canvas?*")
    print("=" * 96)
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
    print(f"  a pagina visivel? {c.ev('document.visibilityState')}")
    print()
    c.ev('(function(){ var b=document.querySelector("#vtr-play, .play-button");'
         ' if (b) b.click(); return 1; })()')
    time.sleep(3)
    c.ev("(function(){ var a=document.querySelector('audio');"
         " if (a) { a.muted=true; var p=a.play(); if(p&&p.catch)p.catch(function(){}); } return 1; })()")
    time.sleep(3)

    # *As tres que deram o numero suspeito, e a que NAO deu.*
    ver(c, "CIRCULAR + BARRAS  — *a que se comporta*", "circular", "barras")
    ver(c, "NORMAL + BARRAS  — *a que da 335*", "normal", "barras")
    ver(c, "CURVA + BARRAS  — *a que o CSS desliga*", "curva", "barras")

    print("=" * 96)
    print("  --- PROVA NEGATIVA ---")
    print("    - a sonda NAO decidiu o que devia ver: *mede o DESVIO dos raios*")
    print("      e a FORMA das linhas, *e sao esses dois numeros que dizem se e'")
    print("      um anel, um rectangulo, ou outra coisa.*")
    print("    - e o `display` vai em cada linha, porque um canvas escondido")
    print("      mostra o buffer que la' ficou — *e nao o que o codigo desenha.*")
    print("=" * 96)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
