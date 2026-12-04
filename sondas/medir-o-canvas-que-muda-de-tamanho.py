"""O CANVAS QUE MUDA DE TAMANHO — 464 e 475 no MESMO elemento.

O QUE A v2 DA COROA MOSTROU
=============================================================================
Seis combinacoes, seis desenhos distintos — *e finalmente mensuraveis.* **Mas:**

    circular+barras ... canvas MEDIDO 475x475   raio max 211.85
    circular+onda ..... canvas MEDIDO 475x475   raio max 237.81  ** passa **
    normal+barras ..... canvas MEDIDO 475x475   raio max 335.17  ** 97 px fora **
    normal+onda ....... canvas MEDIDO 475x475   raio max 335.17  ** 97 px fora **
    curva+barras ...... canvas MEDIDO ** 464x464 **  raio max 198.44
    curva+onda ........ canvas MEDIDO ** 464x464 **  raio max 214.40

***O mesmo `getElementById('vitrine-visualizador')` deu DOIS bitmaps
diferentes.*** *E o `listar-o-que-existe-na-vitrine.py`, parado, leu `464`.*

> ### ***"Um canvas que mede `475` numa combinacao e `464` na seguinte nao tem
> ### um tamanho: tem um HISTORICO. E medir um alvo que se move e' medir o
> ### movimento, nao o alvo."***

**E o `335` tem de vir de algum lado:** *o canvas de `475` da' raio `237`, e
`335` e' maior que a diagonal ate' ao canto menos na vertical.* ***A tinta do
`normal` nao esta' no anel — esta' no FUNDO, e o equalizador nao desenhou.***

O QUE ESTA SONDA MEDE
=============================================================================
    Por combinacao, **a serie temporal do tamanho do canvas**: *le
    `canvas.width`, `canvas.height` e `rect.width` **12 vezes seguidas durante
    4 segundos**, e mostra se eles MUDAM.*

**A PROVA NEGATIVA:** *se os tres numeros forem constantes, nao ha' redimen-
sionamento — *e o `464/475` vem de outra coisa, e a sonda diz que nao sabe.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

SERIE = r"""JSON.stringify((() => {
  const c = document.getElementById('vitrine-visualizador');
  if (!c) return { erro: 'sem #vitrine-visualizador' };
  const r = c.getBoundingClientRect();
  const d = c.getContext('2d');
  // *E a cor do canto superior esquerdo — *se a tinta `normal` vier do fundo,
  // ela aparece AQUI, e nao no anel.*
  let canto = null;
  try {
    const px = d.getImageData(2, 2, 1, 1).data;
    canto = [px[0], px[1], px[2], px[3]];
  } catch (e) { canto = 'erro'; }
  // *E a base do canvas, onde a v1/v2 viram tinta a `335` de raio.*
  let base = null;
  try {
    const px = d.getImageData(Math.floor(c.width/2), c.height - 3, 1, 1).data;
    base = [px[0], px[1], px[2], px[3]];
  } catch (e) { base = 'erro'; }
  return {
    bitmap: c.width + 'x' + c.height,
    width: c.width, height: c.height,
    cssW: +r.width.toFixed(2), cssH: +r.height.toFixed(2),
    attrW: c.getAttribute('width'), attrH: c.getAttribute('height'),
    styleW: c.style.width || '(nenhum)', styleH: c.style.height || '(nenhum)',
    dpr: window.devicePixelRatio,
    pai: c.parentElement ? (c.parentElement.className || c.parentElement.id) : null,
    paiW: c.parentElement ? +c.parentElement.getBoundingClientRect().width.toFixed(2) : null,
    canto, base,
  };
})())"""


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=30, max_size=96 * 1024 * 1024,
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
        while time.time() - t0 < 60:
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
            return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
        return (res.get("result") or {}).get("value")
    def ler(self):
        s = self.ev(SERIE)
        if isinstance(s, str):
            try:
                return json.loads(s)
            except Exception:
                return {"erro": s[:160]}
        return s or {}


def main():
    print("=" * 90)
    print("  O CANVAS QUE MUDA DE TAMANHO — a serie temporal")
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
    c.ev('(function(){ var v=document.getElementById("vitrine");'
         ' if (v && v.hidden) document.getElementById("vitrine-toggle").click(); return 1; })()')
    time.sleep(2)
    c.ev("(function(){ var b=document.getElementById('vtr-visual-ligar');"
         " if (b && document.body.dataset.visualizador !== 'ligado') b.click(); return 1; })()")
    time.sleep(1.5)
    c.ev('(function(){ var b=document.querySelector("#vtr-play, .play-button");'
         ' if (b) b.click(); return 1; })()')
    time.sleep(3)
    c.ev("(function(){ var a=document.querySelector('audio');"
         " if (a) { a.muted=true; var p=a.play(); if(p&&p.catch)p.catch(function(){}); } return 1; })()")
    time.sleep(4)

    for estilo, forma in [("circular", "barras"), ("normal", "barras"),
                          ("curva", "barras")]:
        c.ev(f"""(function(){{ globalThis.definirOEqualizador({{
          ligado:true, estilo:'{estilo}', forma:'{forma}', modo:'espelhado' }}); return 1; }})()""")
        print("=" * 90)
        print(f"  {estilo.upper()} + {forma.upper()}")
        print("=" * 90)
        # *A serie: 12 leituras em 4 s, para ver se o tamanho respira.*
        serie = []
        for _ in range(12):
            m = c.ler()
            if m and not m.get("erro"):
                serie.append(m)
            time.sleep(0.33)
        if not serie:
            print("  ** nada lido")
            print()
            continue
        bitmaps = set(s["bitmap"] for s in serie)
        css = set((s["cssW"], s["cssH"]) for s in serie)
        print(f"  bitmap ao longo de 4 s ..... {sorted(bitmaps)}")
        print(f"  css ao longo de 4 s ........ {sorted(css)}")
        print(f"  ** mudou de tamanho? ....... {'SIM' if len(bitmaps) > 1 or len(css) > 1 else 'NAO'} **")
        print()
        s = serie[-1]
        print(f"  bitmap {s['bitmap']}   css {s['cssW']}x{s['cssH']}   dpr {s['dpr']}")
        print(f"  atributo width={s['attrW']} height={s['attrH']}")
        print(f"  `style.width`={s['styleW']}  `style.height`={s['styleH']}")
        print(f"  pai: {s['pai']}  largura do pai: {s['paiW']}")
        print(f"  ** o pixel (2,2) ............ {s['canto']} **")
        print(f"  ** o pixel da BASE (meio, -3) {s['base']} **")
        print()
        if s["canto"] and s["canto"] != "erro" and s["canto"][3] > 16:
            print("      >>> ** O CANTO SUPERIOR-ESQUERDO TEM TINTA ** — *e o")
            print("          equalizador e' um ANEL, que nao toca no canto.* ***Logo")
            print("          ha' outra coisa desenhada neste canvas.***")
        print()

    print("=" * 90)
    print("  --- PROVA NEGATIVA ---")
    print("    - se `mudou de tamanho` for NAO nas tres, nao ha' redimensionamento")
    print("      durante a medicao — *e o `464` contra `475` tem outra causa, que")
    print("      esta sonda NAO explica: eu escrevo isso em vez de inventar.*")
    print("    - e o pixel do CANTO e' o testemunho: o anel nunca la' chega.")
    print("=" * 90)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
