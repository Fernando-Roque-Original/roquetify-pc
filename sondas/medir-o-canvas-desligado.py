"""O CANVAS DESLIGADO — *o `display:none` que eu nao vi, e o que ele esconde.*

O QUE ESTA SONDA VAI ESCLARECER
=============================================================================
A sonda `provar-a-correcao-do-464.py` mediu, nos CINCO estados:

    bitmap ** 300x150 **   css ** 0x0 **   `ctx.getTransform()` a=1 d=1

*E eu quase escrevi «a correccao pegou: o bitmap nao oscila».* **Mas `300x150`
e' o tamanho por OMISSAO de um `<canvas>` novo em HTML** — *e um canvas que
nunca foi tocado, em nenhum dos cinco estados.*

**O diagnostico directo mostrou por que:**

    o disco ....... 474,7 x 474,7   `display: grid`    ** visivel **
    o canvas ...... 0 x 0           ** `display: none` **
    `document.visibilityState` .... ** `hidden` **

***E o `styles.css` tem TRES regras que o desligam:***

    L7090  `body:not([data-visualizador="ligado"])`
    L7133  `body[data-disco="capa"][data-estilo-visual="circular"]`
    L7156  `body[data-disco="redondo"][data-estilo-visual="curva"]`

> ### ***"E' por isso que a sonda anterior mediu `curva` com `css 0x0` e
> ### `bitmap 464`: *eu estava a medir um buffer FANTASMA de um canvas
> ### desligado — e a chamar-lhe o desenho do `curva`."***

**E a correccao de hoje expos um defeito NOVO, e e' isto que a sonda testa:**

    ANTES  `Math.round(rect.width) || 464`  ->  com o rect a `0`, o buffer ia
                                                para ** 464 **: quadrado, embora
                                                inventado
    AGORA  `medidasDoDisco()` -> `null`     ->  o canvas ** nao e' tocado ** e
                                                fica em ** 300x150 **, *o default
                                                do HTML — e NAO e' quadrado*

***O `|| 464` fazia um trabalho que eu nao vi.*** *Nao era um bom trabalho, mas
era um trabalho: garantia um buffer com a forma certa.*

A PERGUNTA, e ela tem de ser respondida com medida
=============================================================================
    **ao LIGAR o canvas (sair do `display:none`), o tamanho e' corrigido?**

*Se o `ResizeObserver` disparar quando o elemento ganha layout, sim.*
*Se nao disparar, o desenho corre num `300x150` e o anel sai **eliptico**.*

**A PROVA NEGATIVA:** *se o canvas ficar quadrado e a razao `bitmap/css` for a
escala, o `ResizeObserver` esta' a fazer o trabalho — *e o `null` e' seguro.*
*Se ficar `300x150`, ele NAO esta', e eu tenho de pôr a medida de volta.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

LER = r"""JSON.stringify((() => {
  const c = document.getElementById('vitrine-visualizador');
  if (!c) return { erro: 'sem #vitrine-visualizador' };
  const r = c.getBoundingClientRect();
  const st = getComputedStyle(c);
  const d = document.querySelector('.vitrine-disco');
  const dr = d ? d.getBoundingClientRect() : null;
  let t = null;
  try { const m = c.getContext('2d').getTransform(); t = [m.a, m.d]; }
  catch (e) { t = 'sem getTransform'; }
  return {
    visibilidadeDaPagina: document.visibilityState,
    bodyDataset: Object.assign({}, document.body.dataset),
    bitmap: [c.width, c.height],
    quadrado: c.width === c.height,
    css: [+r.width.toFixed(1), +r.height.toFixed(1)],
    razao: r.width ? +(c.width / r.width).toFixed(4) : null,
    display: st.display,
    disco: dr ? [+dr.width.toFixed(1), +dr.height.toFixed(1)] : null,
    transform: t,
    dpr: window.devicePixelRatio,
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
            print(f"    {rotulo:<34} ** {m['erro']}")
            return m
        alvo = "QUADRADO" if m["quadrado"] else "** NAO QUADRADO **"
        print(f"    {rotulo:<34} bitmap {m['bitmap'][0]:>4}x{m['bitmap'][1]:<4} "
              f"[{alvo:^20}]  css {m['css'][0]:>6}x{m['css'][1]:<6} "
              f"razao {str(m['razao']):>7}  {m['display']}")
        return m


def main():
    print("=" * 100)
    print("  O CANVAS DESLIGADO — *o `display:none` e o que ele esconde*")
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
    time.sleep(1)
    print(f"  a pagina esta' visivel? ** {c.ev('document.visibilityState')} **")
    print("  *(se for `hidden`, o navegador nao da' layout a nada abaixo da"
          " janela — e o `rect` e' `0` sem a vitrine ter culpa.)*")
    print()

    m0 = c.ler()
    print(f"  o estado do `body`: {m0.get('bodyDataset')}")
    print(f"  o disco: {m0.get('disco')}   o canvas: {m0.get('bitmap')}")
    print()

    print("=" * 100)
    print("  A SERIE — *mexo no estado e vejo se o canvas recupera o tamanho*")
    print("=" * 100)
    print()

    print("  --- 1. o estado de PARTIDA ---")
    c.mostrar("partida")

    print()
    print("  --- 2. ligo o visualizador e ponho `circular` + disco redondo ---")
    # *A `circular` exige o disco redondo: e' a combinacao que a L7133 nao esconde.*
    print(f"    escrever: {c.ev('''(function(){
      if (typeof globalThis.definirOEqualizador !== 'function') return 'SEM definirOEqualizador';
      globalThis.definirOEqualizador({ligado:true, estilo:'circular', forma:'barras', modo:'espelhado'});
      if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
      return 'ok';
    })()''')}")
    c.ev('(function(){ var v=document.getElementById("vitrine");'
         ' if (v && v.hidden) document.getElementById("vitrine-toggle").click(); return 1; })()')
    time.sleep(3)
    depoisDeLigar = c.mostrar("depois de ligar + abrir")
    print(f"    o `body`: {depoisDeLigar.get('bodyDataset')}")

    print()
    print("  --- 3. e forco um `resize` da janela, que o app ja' escuta ---")
    c.ev("(function(){ window.dispatchEvent(new Event('resize')); return 1; })()")
    time.sleep(2)
    depoisDoResize = c.mostrar("depois do `resize`")

    print()
    print("  --- 4. e um `ResizeObserver` explica-se so' — *espero 3 s* ---")
    time.sleep(3)
    depoisDaEspera = c.mostrar("depois de esperar")

    # =====================================================================
    # O VEREDITO
    # =====================================================================
    print()
    print("=" * 100)
    print("  O VEREDITO — *e ele e' sobre o `null` que eu introduzi*")
    print("=" * 100)
    print()

    final = depoisDaEspera
    if final.get("erro"):
        print("  ** nao consegui medir o estado final")
        return 1

    if final.get("display") == "none":
        print("  >>> ** O CANVAS CONTINUA EM `display: none` **")
        print("      *Este e' o caso `curva`+redondo OU `capa`+circular — *uma")
        print("      combinacao que o CSS esconde DE PROPOSITO, e esta' documentado")
        print("      no `styles.css`: «o `curva` fica com o disco QUADRADO, onde")
        print("      cabe inteiro. Num anel, quem desenha e' o `circular`.»*")
        print("      ***Logo medir este canvas e' medir um buffer fantasma.***")
    elif final.get("quadrado"):
        print("  >>> ** O CANVAS RECUPEROU UM BUFFER QUADRADO **")
        print(f"      bitmap {final['bitmap']}  css {final['css']}  "
              f"razao {final['razao']}  transform {final['transform']}")
        print("      ***O `ResizeObserver` fez o trabalho: o `null` e' seguro, e o")
        print("      defeito do `300x150` NAO se materializa.***")
    else:
        print(f"  >>> ** O CANVAS FICOU NAO-QUADRADO: {final['bitmap']} **")
        print(f"      css {final['css']}  razao {final['razao']}")
        print("      ***E' o defeito que a minha correccao introduziu:*** *o")
        print("      `|| 464` garantia um buffer quadrado mesmo sem medida, e eu")
        print("      tirei-o sem pôr nada no lugar.*")

    print()
    print("  --- os numeros de cada passo, para a nota ---")
    for rot, m in [("partida", m0), ("ligado", depoisDeLigar),
                   ("resize", depoisDoResize), ("espera", depoisDaEspera)]:
        if m.get("erro"):
            print(f"    {rot:<10} ** {m['erro']}")
        else:
            print(f"    {rot:<10} display={m['display']:<6} bitmap={m['bitmap']} "
                  f"css={m['css']} razao={m['razao']} transform={m['transform']} "
                  f"quadrado={m['quadrado']}")
    print()
    print("=" * 100)
    print("  --- PROVA NEGATIVA ---")
    print("    - o `display` esta' em TODAS as leituras: *um canvas escondido")
    print("      mede o que o CSS quiser, e nao o que o codigo desenhou.*")
    print("    - e `quadrado` e' um campo proprio, porque `300x150` e' o default")
    print("      do HTML — *e um default NAO e' uma medida.*")
    print("=" * 100)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
