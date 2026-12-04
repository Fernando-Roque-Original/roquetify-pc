"""O `setTransform` CORRE MESMO? — *a prova que o `dpr = 1` esconde.*

O PROBLEMA COM A PROVA ANTERIOR
=============================================================================
A sonda do canvas desligado mediu, e bem:

    ligado     bitmap 475x475   css 474.7x474.7   razao ** 1.0006 **   transform [1, 1]

**O `transform [1, 1]` e' o valor certo nesta maquina — *porque o `dpr` e' `1`,
e a escala e' `min(2, 1) = 1`.***

> ### ***"Mas `setTransform(1,0,0,1,0,0)` e' exactamente o que o canvas tem de
> ### fabrica. *Ou seja: a leitura `[1,1]` NAO distingue «o `setTransform`
> ### correu» de «o `setTransform` nao existe»."***

***E essa distincao e' o trabalho todo.*** *O `setTransform` esta' a corrigir um
defeito que **so' aparece com `dpr > 1`** — numa tela retina, em que o bitmap vai
a `950` e o CSS mostra `474,7`. **Nesta maquina o defeito esta' adormecido, e
uma prova que nao o acorda nao prova nada.**

COMO SE ACORDA O DEFEITO — *sem trocar de monitor*
=============================================================================
    `window.devicePixelRatio` **nao e' configuravel** por `Object.defineProperty`
    num contexto ja' criado... *mas o `app.js` le-o em dois sitios, e um deles
    passa por `globalThis.devicePixelRatio`.*

**A sonda faz o seguinte, e diz o que conseguiu:**

    1. tenta sobrepor `devicePixelRatio` com `2` por `defineProperty`
    2. dispara o `ResizeObserver` (o `resize` da janela)
    3. **le o `bitmap`, o `css`, a RAZAO, e o `getTransform()`**
    4. e compara com o que estava antes

**A PROVA, em uma linha:**

    se a razao `bitmap/css` for ** 2 ** e o `getTransform()` der `[2,2]`
        -> o `setTransform` CORRE, e o desenho esta' em unidades logicas
    se a razao for ** 2 ** e o `getTransform()` der `[1,1]`
        -> ** o `setTransform` NAO corre ** — *o bitmap duplicou e o desenho
           continua em pixels do bitmap: o anel sairia com METADE do tamanho.*

**A PROVA NEGATIVA:** *se eu nao conseguir sobrepor o `dpr`, a sonda **diz
isso e nao conclui** — *em vez de apresentar o `[1,1]` do `dpr 1` como se fosse
uma prova.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

# =============================================================================
# A TENTATIVA DE ACORDAR O DEFEITO
# =============================================================================
ACORDAR = r"""JSON.stringify((() => {
  const out = { consegui: false, como: null, dprAntes: window.devicePixelRatio };

  // ***1. Por `Object.defineProperty` no proprio `window`.***
  try {
    Object.defineProperty(window, 'devicePixelRatio', {
      configurable: true, get: () => 2,
    });
    if (window.devicePixelRatio === 2) {
      out.consegui = true; out.como = 'defineProperty no window';
      return out;
    }
  } catch (e) { out.erro1 = String(e).slice(0, 80); }

  // ***2. Por `globalThis` — *que e' como o `app.js` o le' em um dos sitios.***
  try {
    Object.defineProperty(globalThis, 'devicePixelRatio', {
      configurable: true, get: () => 2,
    });
    if (globalThis.devicePixelRatio === 2) {
      out.consegui = true; out.como = 'defineProperty no globalThis';
      return out;
    }
  } catch (e) { out.erro2 = String(e).slice(0, 80); }

  out.dprDepois = window.devicePixelRatio;
  return out;
})())"""

LER = r"""JSON.stringify((() => {
  const c = document.getElementById('vitrine-visualizador');
  if (!c) return { erro: 'sem #vitrine-visualizador' };
  const r = c.getBoundingClientRect();
  const st = getComputedStyle(c);
  let t = null;
  try { const m = c.getContext('2d').getTransform(); t = [m.a, m.d, m.e, m.f]; }
  catch (e) { t = 'sem getTransform'; }
  return {
    dprLido: window.devicePixelRatio,
    dprGlobal: globalThis.devicePixelRatio,
    bitmap: [c.width, c.height],
    css: [+r.width.toFixed(1), +r.height.toFixed(1)],
    razao: r.width ? +(c.width / r.width).toFixed(4) : null,
    escalaEsperada: Math.min(2, globalThis.devicePixelRatio || 1),
    transform: t,
    display: st.display,
    bodyDataset: Object.assign({}, document.body.dataset),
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
            return "** " + str((e.get("exception") or {}).get("description", ""))[:250]
        return (res.get("result") or {}).get("value")

    def ler(self):
        s = self.ev(LER)
        if isinstance(s, str):
            try:
                return json.loads(s)
            except Exception:
                return {"erro": s[:200]}
        return s or {}

    def mostrar(self, rotulo):
        m = self.ler()
        if m.get("erro"):
            print(f"    {rotulo:<20} ** {m['erro']}")
            return m
        print(f"    {rotulo:<20} dpr={m['dprLido']}  bitmap {m['bitmap'][0]:>4}  "
              f"css {m['css'][0]:>7}  ** razao {str(m['razao']):>7} **  "
              f"(esperada {m['escalaEsperada']})  transform {m['transform']}  "
              f"{m['display']}")
        return m


def main():
    print("=" * 100)
    print("  O `setTransform` CORRE MESMO? — *a prova que o `dpr = 1` esconde*")
    print("=" * 100)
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

    # *Garanto a combinacao que DESENHA: `circular` exige o disco redondo.*
    c.ev('''(function(){
      if (typeof globalThis.definirOEqualizador !== 'function') return 'SEM API';
      globalThis.definirOEqualizador({ligado:true, estilo:'circular', forma:'barras', modo:'espelhado'});
      if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
      var v=document.getElementById('vitrine');
      if (v && v.hidden) { var t=document.getElementById('vitrine-toggle'); if(t) t.click(); }
      return 'ok';
    })()''')
    time.sleep(3)

    print("=" * 100)
    print("  1. O ESTADO DE BASE, com o `dpr` real desta maquina")
    print("=" * 100)
    print()
    base = c.mostrar("base (dpr real)")

    print()
    print("=" * 100)
    print("  2. ACORDAR O DEFEITO — *tento forcar `dpr = 2`*")
    print("=" * 100)
    print()
    r = c.ev(ACORDAR)
    if isinstance(r, str):
        try:
            r = json.loads(r)
        except Exception:
            print(f"    (nao-JSON) {r[:200]}")
            r = {}
    print(f"    consegui sobrepor? ** {r.get('consegui')} **"
          f"   ({r.get('como')})")
    if r.get("erro1"):
        print(f"      *erro no `window`: {r['erro1']}")
    if r.get("erro2"):
        print(f"      *erro no `globalThis`: {r['erro2']}")
    print()

    if not r.get("consegui"):
        print("  >>> ** NAO CONSEGUI FORCAR O `dpr`. E NAO CONCLUO. **")
        print()
        print("      *O `devicePixelRatio` e' uma propriedade so' de leitura do")
        print("      `window`, e o Chromium nao deixa sobrepô-la num contexto vivo.*")
        print()
        print("      ***E sem `dpr > 1` o defeito nao se acorda: com `dpr = 1` a")
        print("      escala e' `1`, e um `setTransform(1,...)` e' indistinguivel")
        print("      de nao haver `setTransform` nenhum.***")
        print()
        print("      **O que fica PROVADO nesta ronda, e o que NAO fica:**")
        print("        PROVADO ....... o `bitmap` bate com o `rect` (razao "
              f"{base.get('razao')}),")
        print("                        e o `setTransform` esta' no caminho "
              "(`app.js:8687`)")
        print("        NAO PROVADO ... que ele produz a escala certa — *isso exige")
        print("                        um `dpr > 1`, e esta maquina nao o da'.*")
        print()
        print("      **A alternativa honesta:** *um teste de unidade sobre")
        print("      `medidasDoDisco()`/`aplicarAsMedidasDoDisco()` com um `dpr`")
        print("      injectado — *que e' onde a escala pode ser afirmada sem")
        print("      depender da tela.*")
        c.ws.close()
        return 0

    print("=" * 100)
    print("  3. COM O `dpr` FORCADO — *a prova*")
    print("=" * 100)
    print()
    c.ev("(function(){ window.dispatchEvent(new Event('resize')); return 1; })()")
    time.sleep(3)
    m = c.mostrar("dpr forcado")

    print()
    print("=" * 100)
    print("  O VEREDITO")
    print("=" * 100)
    print()
    if m.get("erro"):
        print("  ** nao consegui medir")
        return 1

    razao = m.get("razao")
    t = m.get("transform")
    print(f"  a razao `bitmap/css` ......... {razao}")
    print(f"  o `ctx.getTransform()` ....... {t}")
    print(f"  a escala esperada ............ {m.get('escalaEsperada')}")
    print()
    if razao and razao > 1.5 and isinstance(t, list) and t[0] > 1.5:
        print("  >>> ** O `setTransform` CORRE, E COM A ESCALA CERTA **")
        print(f"      *o bitmap duplicou para {m['bitmap'][0]}, e o desenho passou a")
        print(f"      correr em unidades logicas (transform {t[0]}) — *logo o anel")
        print("      tem o mesmo tamanho aparente, e o bitmap e' so' a resolucao.*")
        print("      ***E' exactamente o defeito do `ArtworkImage.qml` que o")
        print("      comentario cita, e esta' curado.***")
    elif razao and razao > 1.5 and isinstance(t, list) and t[0] <= 1.5:
        print("  >>> ** O `setTransform` NAO CORRE — e o defeito esta' VIVO **")
        print(f"      *o bitmap foi a {m['bitmap'][0]} e o desenho continua em")
        print(f"      pixels do bitmap (transform {t[0]}):* ***o anel sairia com")
        print("      METADE do tamanho numa tela retina.***")
    else:
        print(f"  >>> a sobreposicao nao chegou ao `app.js`: *a razao ficou {razao}.*")
        print("      *(o `app.js` le `globalThis.devicePixelRatio` e o override")
        print("      pode nao ter atravessado o escopo do modulo — *e eu digo-o em")
        print("      vez de apresentar o numero como prova.*)")
    print()
    print("=" * 100)
    print("  --- PROVA NEGATIVA ---")
    print("    - o `transform` e' lido do PROPRIO contexto: *se ele nao for a")
    print("      escala, nao ha' `setTransform` — *mesmo que o bitmap esteja certo.*")
    print("    - e se a sobreposicao do `dpr` falhar, esta sonda **nao conclui**:")
    print("      *um `[1,1]` com `dpr 1` nao prova nada sobre um `dpr 2`.*")
    print("=" * 100)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
