"""A PROVA DA CORRECCAO DO `464` — abrir e fechar a vitrine, e medir SEMPRE.

O QUE ESTA SONDA PROVA (ou refuta)
=============================================================================
**A correccao de hoje trocou, no `app.js`:**

    ANTES:  const lado = Math.round(rect.width) || ** 464 **;
            ... e o runtime recebia `canvas.width` (o BITMAP)

    AGORA:  `medidasDoDisco()` -> *uma fonte*, e `null` quando o `rect` e' `0`
            `aplicarAsMedidasDoDisco()` -> *o `setTransform(escala,...)`*
            o runtime recebe o **logico**

**A afirmacao a testar, em uma linha:**

> ### ***"O buffer do canvas para de oscilar entre `464` e `475`, e passa a
> ### seguir o `rect` — *inclusive com a vitrine FECHADA, em que ele NAO e'
> ### tocado."***

O CICLO QUE A SONDA FAZ — *e e' o que reproduz o defeito*
=============================================================================
    ABRIR ... mede    <- o `rect` existe
    FECHAR ... mede   <- **aqui o `|| 464` entrava**
    ABRIR ... mede    <- e aqui o `475` voltava
    FECHAR ... mede
    ABRIR ... mede

*E a cada medicao pergunta tres coisas:*

    `canvas.width` ......... o BITMAP
    `rect.width` ........... o CSS
    `bitmap / rect` ........ a razao entre os dois  <- **a prova do `setTransform`**

**A PROVA NEGATIVA:** *se `bitmap` continuar a dar `464` com a vitrine fechada,
a correccao **nao pegou** — *e eu escrevo isso, em vez de declarar vitoria.*
*E se a razao `bitmap/rect` nao for igual a `media(min(2,dpr))`, o `setTransform`
esta' a contar uma historia que o bitmap nao confirma.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

# *Le os TRES numeros, e a razao entre dois deles.*
LER = r"""JSON.stringify((() => {
  const c = document.getElementById('vitrine-visualizador');
  const v = document.getElementById('vitrine');
  if (!c) return { erro: 'sem #vitrine-visualizador' };
  const r = c.getBoundingClientRect();
  const ctx = c.getContext('2d');
  // *E a transformacao VIVA do contexto — a prova directa do `setTransform`.*
  let t = null;
  try { t = ctx.getTransform(); t = { a: t.a, d: t.d, e: t.e, f: t.f }; }
  catch (err) { t = 'sem getTransform'; }
  return {
    vitrineFechada: v ? v.hidden : null,
    bitmapW: c.width, bitmapH: c.height,
    cssW: +r.width.toFixed(2), cssH: +r.height.toFixed(2),
    razao: r.width ? +(c.width / r.width).toFixed(4) : null,
    dpr: window.devicePixelRatio,
    escalaEsperada: Math.min(2, window.devicePixelRatio || 1),
    transform: t,
    // **E o que o RUNTIME recebe** — *e se ele recebe o logico, isto bate com o CSS.*
    // *Leio pela mesma fonte que o `app.js` usa, se ela estiver exposta.*
    temAMedidasDoDisco: typeof medidasDoDisco === 'function',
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
            return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
        return (res.get("result") or {}).get("value")

    def ler(self):
        s = self.ev(LER)
        if isinstance(s, str):
            try:
                return json.loads(s)
            except Exception:
                return {"erro": s[:160]}
        return s or {}

    def abrirVitrine(self):
        self.ev('(function(){ var v=document.getElementById("vitrine");'
                ' if (v && v.hidden) document.getElementById("vitrine-toggle").click();'
                ' return 1; })()')

    def fecharVitrine(self):
        self.ev('(function(){ var v=document.getElementById("vitrine");'
                ' if (v && !v.hidden) { var b=document.getElementById("vitrine-close");'
                '   if (b) { b.click(); return 1; }'
                '   var t=document.getElementById("vitrine-toggle"); if (t) t.click(); }'
                ' return 1; })()')


def main():
    print("=" * 92)
    print("  A PROVA DO `464` — abrir e fechar a vitrine, e medir SEMPRE")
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

    e0 = c.ler()
    print(f"  o estado do arranque: vitrine fechada? {e0.get('vitrineFechada')}")
    print(f"  `medidasDoDisco` existe no escopo global? "
          f"{e0.get('temAMedidasDoDisco')}  "
          f"*(esperado: false — *ela e' do modulo, e nao do `globalThis`)*")
    print()

    # *O ciclo: abrir, fechar, abrir, fechar, abrir.*
    passos = ["abrir", "fechar", "abrir", "fechar", "abrir"]
    leituras = []
    for i, acao in enumerate(passos, 1):
        if acao == "abrir":
            c.abrirVitrine()
        else:
            c.fecharVitrine()
        time.sleep(2.5)
        m = c.ler()
        leituras.append((i, acao, m))
        print("-" * 92)
        print(f"  {i}. {acao.upper()}  ->  a vitrine fechada? {m.get('vitrineFechada')}")
        if m.get("erro"):
            print(f"     ** {m['erro']}")
            continue
        print(f"     bitmap `canvas.width` ... ** {m['bitmapW']} x {m['bitmapH']} **")
        print(f"     css `rect.width` ........ {m['cssW']} x {m['cssH']}")
        print(f"     ** bitmap / css ......... {m['razao']} **"
              f"   *(esperado: {m['escalaEsperada']})*")
        t = m.get("transform")
        if isinstance(t, dict):
            print(f"     `ctx.getTransform()` .... a={t['a']} d={t['d']} e={t['e']} f={t['f']}")
        else:
            print(f"     `ctx.getTransform()` .... {t}")
        print()

    # =====================================================================
    # O VEREDITO
    # =====================================================================
    print("=" * 92)
    print("  O VEREDITO")
    print("=" * 92)
    print()

    fechados = [m for _, a, m in leituras if a == "fechar" and not m.get("erro")]
    abertos = [m for _, a, m in leituras if a == "abrir" and not m.get("erro")]

    bitmapsFechado = set(m["bitmapW"] for m in fechados)
    bitmapsAberto = set(m["bitmapW"] for m in abertos)
    print(f"  com a vitrine FECHADA, o bitmap foi: {sorted(bitmapsFechado)}")
    print(f"  com a vitrine ABERTA,  o bitmap foi: {sorted(bitmapsAberto)}")
    print()

    # **A prova directa do defeito antigo: `464` com a vitrine fechada.**
    if 464 in bitmapsFechado and 464 not in bitmapsAberto:
        print("  >>> ** O `464` AINDA APARECE COM A VITRINE FECHADA **")
        print("      *a correccao NAO pegou — o `|| 464` ou o seu efeito")
        print("      continua vivo.* ***E eu nao declaro vitoria.***")
    elif bitmapsFechado == bitmapsAberto:
        print("  >>> ** O BITMAP NAO MUDA AO ABRIR E FECHAR A VITRINE **")
        print(f"      *o buffer mantem {sorted(bitmapsAberto)} nos dois estados.*")
        print("      ***E' o que a correccao promete: sem valor fabricado, o")
        print("      canvas nao e' tocado quando nao ha' disco para medir.***")
    else:
        print(f"  >>> o bitmap mudou entre os estados: fechado {sorted(bitmapsFechado)}"
              f" / aberto {sorted(bitmapsAberto)}")
        print("      *(pode ser legitimo — *a janela a acomodar. Mas vejo a razao:)*")

    print()
    razoes = set(m["razao"] for _, _, m in leituras
                 if not m.get("erro") and m.get("razao"))
    print(f"  ** as razoes `bitmap/css` vistas: {sorted(razoes)} **")
    esp = next((m["escalaEsperada"] for _, _, m in leituras
                if not m.get("erro")), 1)
    if razoes and all(abs(rz - esp) < 0.01 for rz in razoes if rz):
        print(f"      >>> ** a razao e' igual a escala esperada ({esp}) em todos os")
        print("          estados — *logo o bitmap acompanha o `rect`, e o")
        print("          `setTransform` faz o desenho correr em unidades logicas.* **")
    else:
        print(f"      *(a escala esperada era {esp}: *onde a razao diferir, o desenho")
        print("      e o CSS estao em espacos diferentes — e e' isso que a sonda")
        print("      existe para apanhar.)*")
    print()
    print("=" * 92)
    print("  --- PROVA NEGATIVA ---")
    print("    - a sonda le `canvas.width` e `rect.width` no MESMO instante, e")
    print("      o `ctx.getTransform()` — *se ele nao for a escala, o `setTransform`")
    print("      nao correu, mesmo que o bitmap pareca certo.*")
    print("    - e com `dpr = 1` nesta maquina a razao e' `1`: ***o defeito que o")
    print("      `setTransform` cura nao aparece aqui.*** *O que se prova nesta")
    print("      ronda e' que a razao esta' CERTA — *e nao que o `dpr 2` funciona:*")
    print("      *para isso seria preciso medir numa tela `dpr 2`, e eu nao tenho.")
    print("=" * 92)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
