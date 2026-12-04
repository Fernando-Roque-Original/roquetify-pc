"""A DISCREPANCIA `464` vs `475` — dois numeros para o MESMO disco.

A PERGUNTA
=============================================================================
O desenho corre com `largura = visualizadorCanvas.width` (**o bitmap**), e o
recorte da capa corre com `rect.width` (**o CSS**). *Se os dois numeros forem
diferentes, a capa e o anel sao desenhados em escalas diferentes* — *e isso e'
o serrilhado que o operador viu: um traco de `21.3 px` a cair a meio pixel.*

**Esta sonda mede os dois no MESMO instante, e diz de quanto e' a diferenca.**

A PROVA NEGATIVA
=============================================================================
*Se os dois numeros forem IGUAIS, nao ha' defeito — e eu escrevo isso, em vez de
inventar um.* *E se o `dpr` for `1`, a diferenca de `11 px` nao pode vir do
`devicePixelRatio`: tem de vir de outra coisa, e a sonda procura-a.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

MEDIR = """JSON.stringify((() => {
  const out = { erro: null };
  const c = document.getElementById('vitrine-visualizador');
  const capa = document.getElementById('vitrine-capa');
  if (!c) return { erro: 'sem canvas' };
  out.canvas = {
    bitmap: c.width,
    css: Math.round(c.getBoundingClientRect().width),
    styleW: c.style.width || '(sem)',
    attrW: c.getAttribute('width') || '(sem)',
  };
  out.dpr = window.devicePixelRatio;
  out.canvas.cssDeBitmap = +(c.width / c.getBoundingClientRect().width).toFixed(4);
  if (capa) {
    const r = capa.getBoundingClientRect();
    out.capa = {
      css: Math.round(r.width),
      cssH: Math.round(r.height),
      // **E o que o `app.js` le:** `Math.round(Math.max(r.width, r.height))`
      ladoQueORecorteUsa: Math.round(Math.max(r.width, r.height)),
    };
    // *O `clip-path` — se a capa tem recorte, o `path()` tem os numeros la'.*
    const cp = capa.style.clipPath || '';
    out.capa.clipPathLen = cp.length;
    // **E os primeiros pontos do `path()` — para eu ler o RAIO que ele usou.**
    const m = cp.match(/M([\\d.]+) ([\\d.]+)/);
    out.capa.primeiroPonto = m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
  }
  // **A resposta direta: os dois numeros batem?**
  out.ladoQueODesenhoUsa = c.width;
  out.ladoQueORecorteUsa = capa ? Math.round(Math.max(
    capa.getBoundingClientRect().width, capa.getBoundingClientRect().height)) : null;
  out.discordam = out.ladoQueODesenhoUsa !== out.ladoQueORecorteUsa;
  out.diferencaPx = out.ladoQueORecorteUsa !== null
    ? out.ladoQueORecorteUsa - out.ladoQueODesenhoUsa : null;
  return out;
})())"""


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=30, max_size=80 * 1024 * 1024,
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
            return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
        return (res.get("result") or {}).get("value")


def main():
    print("=" * 88)
    print("  A DISCREPANCIA — o lado do DESENHO contra o lado do RECORTE")
    print("=" * 88)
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

    # **Abro a vitrine e ligo o visualizador** — *sem isto o canvas mede `0x0`.*
    c.ev("(function(){ var v=document.getElementById('vitrine');"
         " if (v && v.hidden) document.getElementById('vitrine-toggle').click(); return 1; })()")
    time.sleep(2)
    c.ev("(function(){ var b=document.getElementById('vtr-visual-ligar');"
         " if (b && document.body.dataset.visualizador !== 'ligado') b.click(); return 1; })()")
    time.sleep(2)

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

    cv = m["canvas"]
    print(f"  devicePixelRatio ............ {m['dpr']}")
    print()
    print("  --- O CANVAS ---")
    print(f"    o BITMAP (width) .......... {cv['bitmap']}")
    print(f"    o CSS (rect.width) ........ {cv['css']}")
    print(f"    o `style.width` ........... {cv['styleW']}")
    print(f"    o atributo `width` ........ {cv['attrW']}")
    print(f"    bitmap / css .............. {cv['cssDeBitmap']}")
    print()
    if m.get("capa"):
        cp = m["capa"]
        print("  --- A CAPA ---")
        print(f"    o CSS (rect) .............. {cp['css']}x{cp['cssH']}")
        print(f"    o lado que o RECORTE usa .. {cp['ladoQueORecorteUsa']}")
        print(f"    o `clip-path` tem ......... {cp['clipPathLen']} chars")
        print(f"    o primeiro ponto do `M` ... {cp['primeiroPonto']}")
        if cp["primeiroPonto"]:
            x, y = cp["primeiroPonto"]
            print(f"    *e o raio que ele implica (a=0) ... {y:.2f}*")
    print()
    print("  " + "=" * 84)
    print("  A RESPOSTA, em dois numeros:")
    print(f"    o lado que o DESENHO usa ...... {m['ladoQueODesenhoUsa']}")
    print(f"    o lado que o RECORTE usa ...... {m['ladoQueORecorteUsa']}")
    print(f"    ** discordam? ................. {m['discordam']}**")
    if m.get("diferencaPx") is not None:
        print(f"    ** a diferenca ................ {m['diferencaPx']:+d} px**")
    print("  " + "=" * 84)
    print()
    print("  --- PROVA NEGATIVA ---")
    print("    - se `discordam` for False, NAO HA' defeito de escala: e eu digo-o.")
    print("    - e o `dpr` explica ou nao a diferenca: com `dpr=1` nao pode explicar.")
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
