"""A GUIA DA VITRINE — *o painel que o operador nomeou, medido a' seria.*

O PEDIDO, nas palavras dele
=============================================================================
> ### ***"alinhe os botoes e textos dentro da guia que abre quando vc abre
> ### esse ajustes dentro da vitrine"***

**E' ESTE painel** — o `#vtr-visual-ajustes`, dentro do `.vitrine`, aberto
pelo `#vtr-visual-painel`. *Nao o `#source-dialog`. Aquele era outro.*

DUAS SONDAS MINHAS ERRARAM ANTES DESTA — *e vale a pena escrever por que^
=============================================================================
*Porque o erro e' o mesmo nos dois, e e' o erro que esta casa documenta:*

    (1) A primeira tirou o `hidden` do FILHO e mediu `rect 0x0`,
        e concluiu «a JANELA nao da' layout». **Falso.**

    (2) A segunda foi mais longe e disse «o `hidden` foi tirado e o
        `display` ficou `block` — logo foi a JANELA». **Tambem falso,
        e pior: ela VIU o `block` no filho e nao olhou para o PAI.**

***O que a terceira medicao revelou:***

    #vtr-visual-ajustes   display: none  ->  block  (depois de tirar o hidden)
      ^ pai  DIV.vitrine  display: none                    <-- ** AQUI **
          ^ BODY          display: block   rect 1920x1066

*O PAI e' que estava desligado.* *O `body` mede 1920x1066 — **o layout esta'
vivo a' altura toda.*** *A vitrine e' que estava fechada, e por isso o filho
nao tinha onde medir.*

> ### ***"Quem mede um FILHO tem de provar que o PAI esta' vivo."***

**E' a regra que as duas sondas anteriores violaram.** *Esta sonda prova-o
primeiro — e se o pai estiver morto, ela ABRE o pai, e di-lo.*
"""
import json
import sys
import threading
import time
import urllib.request

from websocket import create_connection

for _f in (sys.stdout, sys.stderr):
    try:
        _f.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

CDP = "http://127.0.0.1:9333"

# =============================================================================
# A MEDIDA — *e primeiro a PROVA de que o pai esta' vivo*
# =============================================================================
MEDIR = r"""JSON.stringify((() => {
  // =======================================================================
  // PASSO 0 — *a CADEIA ate' ao `body`. Se um elo estiver `none`, nada mede.*
  // =======================================================================
  const painel = document.querySelector('#vtr-visual-ajustes');
  if (!painel) return { erro: 'sem #vtr-visual-ajustes' };

  const cadeia = [];
  for (let e = painel; e && e !== document.documentElement; e = e.parentElement) {
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    cadeia.push({
      el: e.tagName + (e.className ? '.' + String(e.className).trim().split(/\s+/).join('.') : '')
          + (e.id ? '#' + e.id : ''),
      display: cs.display, hidden: e.hidden || null,
      rect: [+r.width.toFixed(1), +r.height.toFixed(1)],
    });
  }

  // *Quem esta' desligado, e por isso o que eu tenho de abrir.*
  const mortos = cadeia.filter((x) => x.display === 'none');
  const estadoOriginal = [];
  // *Guardo o estado de TODOS os que vou mexer, para devolver tudo no fim.*
  for (const x of mortos) {
    // *Acho o elemento outra vez pelo caminho — o `cadeia` so' tem texto.*
  }
  const aMexer = [];
  for (let e = painel; e && e !== document.documentElement; e = e.parentElement) {
    if (getComputedStyle(e).display === 'none' || e.hidden) {
      aMexer.push({ el: e, eraHidden: e.hidden, eraStyle: e.getAttribute('style') });
    }
  }
  // *E o painel propriamente dito — *ele proprio pode estar `hidden`.*
  for (const m of aMexer) {
    if (m.el.hidden) m.el.hidden = false;
    // *Se for `display:none` por CSS, forco — mas SO' na copia que eu vou
    // medir, e devolvo tudo no fim. Nao deixo a app mexida.*
    if (getComputedStyle(m.el).display === 'none') {
      m.el.style.display = 'block';
      m.forcado = true;
    }
  }
  // *E se o atributo `hidden` estiver no painel, tiro-o tambem.*
  if (painel.hidden) painel.hidden = false;

  // =======================================================================
  // PASSO 1 — *e agora a PROVA: o rect da raiz tem de ser > 0*
  // =======================================================================
  const rp = painel.getBoundingClientRect();
  if (rp.width < 4 && rp.height < 4) {
    // *Devolvo tudo ANTES de sair — *e digo que nao medi.*
    for (const m of aMexer) {
      if (m.eraHidden) m.el.hidden = true;
      if (m.forcado) { if (m.eraStyle === null) m.el.removeAttribute('style');
                       else m.el.setAttribute('style', m.eraStyle); }
    }
    return { bloqueada: true, cadeia, mortos: mortos.map((x) => x.el),
             rect: [+rp.width.toFixed(1), +rp.height.toFixed(1)] };
  }

  // =======================================================================
  // PASSO 2 — *o painel esta' vivo. Agora os campos.*
  // =======================================================================
  const campos = [];
  const vistos = new Set();
  for (const lab of painel.querySelectorAll('label, .pref-liga')) {
    if (vistos.has(lab)) continue;
    vistos.add(lab);
    let cx = lab.querySelector('input, select, textarea, output');
    if (!cx && lab.htmlFor) cx = document.getElementById(lab.htmlFor);
    if (!cx || cx.classList.contains('sr-only')) continue;

    const rl = lab.getBoundingClientRect();
    const rc = cx.getBoundingClientRect();
    if (rl.height < 2) continue;
    // ***O FALSO POSITIVO QUE EU JA' IDENTIFIQUEI:*** *slider vertical dentro
    // de um label alto.* *Descarto-o explicitamente, com o criterio a' vista.*
    if (rc.height > rl.height * 0.9 && rc.height > 60) continue;

    const sl = getComputedStyle(lab);
    const sc = getComputedStyle(cx);
    const pai = lab.parentElement;
    const sp = pai ? getComputedStyle(pai) : null;

    campos.push({
      texto: (lab.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 46),
      tipo: cx.tagName + (cx.type ? '[' + cx.type + ']' : ''),
      // --- ancoras ---
      y: +rl.top.toFixed(1), h: +rl.height.toFixed(1),
      x: +rl.left.toFixed(1), w: +rl.width.toFixed(1),
      cy: +rc.top.toFixed(1), ch: +rc.height.toFixed(1),
      cx2: +rc.left.toFixed(1), cw: +rc.width.toFixed(1),
      deltaY: +(rc.top - rl.top).toFixed(1),
      deltaX: +(rc.left - rl.left).toFixed(1),
      // --- as regras ---
      labDisplay: sl.display, labDir: sl.flexDirection, labAlign: sl.alignItems,
      labGap: sl.gap, labJustify: sl.justifyContent,
      caixaAlignSelf: sc.alignSelf, caixaMargem: sc.marginTop + '/' + sc.marginBottom,
      paiDisplay: sp ? sp.display : null, paiAlign: sp ? sp.alignItems : null,
      paiGap: sp ? sp.gap : null,
      paiClasse: pai ? pai.tagName + '.' + String(pai.className).trim().split(/\s+/).join('.') : null,
      // --- e o veredito do texto ---
      // *Se o rotulo tem MAIS de uma linha de texto, o `Δy` nao e' comparavel
      // com o de um rotulo de uma linha — *e isso tem de ser dito, nao medido
      // como se fosse igual.*
      linhasDeTexto: Math.max(1, Math.round(rl.height /
        (parseFloat(sl.lineHeight) || parseFloat(sl.fontSize) * 1.2 || 16))),
      alturaDoTexto: Math.round(parseFloat(sl.fontSize) || 0),
    });
  }

  // =======================================================================
  // PASSO 3 — *as COLUNAS e as LINHAS reais*
  // =======================================================================
  const xs = [...new Set(campos.map((c) => c.x))].sort((a, b) => a - b);
  const larguras = [...new Set(campos.map((c) => c.cw))].sort((a, b) => a - b);

  // *E os VAOS — *o espaco medido entre o fim de um campo e o inicio do outro.*
  const ord = [...campos].sort((a, b) => a.y - b.y);
  const vaos = [];
  for (let i = 1; i < ord.length; i++) {
    const a = ord[i - 1], b = ord[i];
    vaos.push({ de: a.texto.slice(0, 26), para: b.texto.slice(0, 26),
                vao: +(b.y - (a.y + a.h)).toFixed(1),
                mesmaColuna: Math.abs(a.x - b.x) < 1 });
  }

  // =======================================================================
  // PASSO 4 — *os BOTOES, que ele tambem nomeou* ("alinhe os botoes")
  // =======================================================================
  const botoes = [];
  for (const b of painel.querySelectorAll('button, .extension-actions > *')) {
    const rb = b.getBoundingClientRect();
    if (rb.width < 1) continue;
    const sb = getComputedStyle(b);
    botoes.push({
      texto: (b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30),
      y: +rb.top.toFixed(1), x: +rb.left.toFixed(1),
      w: +rb.width.toFixed(1), h: +rb.height.toFixed(1),
      display: sb.display, align: sb.alignItems, justify: sb.justifyContent,
      // *O que se mede num botao: a altura, e onde o TEXTO assenta.*
      padding: sb.paddingTop + '/' + sb.paddingBottom + ' ' + sb.paddingLeft + '/' + sb.paddingRight,
      lineHeight: sb.lineHeight,
    });
  }
  const alturasDeBotao = [...new Set(botoes.map((b) => b.h))].sort((a, b) => a - b);

  // =======================================================================
  // DEVOLVO O ESTADO AO QUE ERA — *e o painel fica como estava*
  // =======================================================================
  for (const m of aMexer) {
    if (m.eraHidden) m.el.hidden = true;
    if (m.forcado) {
      if (m.eraStyle === null) m.el.removeAttribute('style');
      else m.el.setAttribute('style', m.eraStyle);
    }
  }
  painel.hidden = true;

  return {
    cadeia, mortosAbertos: aMexer.length,
    rect: [+rp.width.toFixed(1), +rp.height.toFixed(1)],
    rectDoCampo: (() => { const r = painel.getBoundingClientRect();
      return [+r.width.toFixed(1), +r.height.toFixed(1)]; })(),
    campos, xs, larguras, vaos, botoes, alturasDeBotao,
    visibilidade: document.visibilityState,
    innerW: innerWidth, innerH: innerHeight,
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


def main():
    print("=" * 100)
    print("  A GUIA DA VITRINE — *o painel que ele nomeou, medido a' seria*")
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
    c.cmd("Page.bringToFront")
    # =========================================================================
    # ***E AQUI ESTA' O DEFEITO QUE ME CUSTOU TRES MEDIDAS IGUAIS:***
    # =========================================================================
    # > ### ***"A sonda media a app sem a recarregar — *e o service worker,
    # > ### que serve o `styles.css?v=263` do CACHE, entregava a folha ANTIGA.
    # > ### *Os numeros vinham identicos porque a app era a mesma."***
    #
    # ***E a prova de que era cache, e nao disco:*** *o `curl` ao servidor
    # devolvia `align-content: start` na linha `3542` — *e o browser, nao.*
    #
    # *Por isso a sonda agora faz tres coisas antes de medir:*
    #   (1) `Page.reload` com `ignoreCache` — *para o browser nao reusar*
    #   (2) **DESREGISTA o service worker** — *senao ele volta a servir do cache*
    #   (3) **E PROVA que a folha nova chegou**, contando a `align-content:
    #       start` nas regras — *se a contagem nao subir, ela nao mede.*
    c.cmd("Page.reload", ignoreCache=True)
    c.ctx.clear()
    for _ in range(40):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.7)
    time.sleep(3)
    # *O service worker: desregistado, e o cache com o nome dele, apagado.*
    # ***E isto tambem tem de disparar sem esperar promessa*** — *o `ev()` nao
    # faz `awaitPromise`, logo eu disparo a limpeza e dou-lhe tempo.*
    c.ev("""(() => {
      if (!navigator.serviceWorker) return 'sem service worker neste alvo';
      navigator.serviceWorker.getRegistrations().then((rs) => {
        for (let i = 0; i < rs.length; i++) { rs[i].unregister(); }
      });
      if (self.caches) { caches.keys().then((ns) => { ns.forEach((n) => caches.delete(n)); }); }
      return 'limpeza disparada';
    })()""")
    time.sleep(4)
    # ***E a prova de que o `controller` se soltou — *isso e' SINCRONO.***
    print("  o service worker ainda controla? ** "
          + str(c.ev("!!(navigator.serviceWorker && navigator.serviceWorker.controller)"))
          + " **")
    c.cmd("Page.reload", ignoreCache=True)
    c.ctx.clear()
    for _ in range(40):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.7)
    time.sleep(5)

    # =========================================================================
    # E A PROVA — *a folha nova chegou? Se nao, nao ha' veredito.*
    # =========================================================================
    # ***E a prova tem de ser SINCRONA.*** *A primeira versao disto devolvia
    # uma `Promise` — *e o `Runtime.evaluate` sem `awaitPromise` devolve o
    # objecto `Promise` vazio, que serializa como `{}`.*
    # **A prova correu e nao me disse nada; era pior que nao a ter.**
    #
    # *Agora e' uma funcao sincrona: le as folhas, conta as regras, devolve
    # um objecto simples. *Nada para esperar, nada para falhar em silencio.*
    prova = c.ev("""JSON.stringify((function () {
      var quantas = 0, onde = null, hrefs = [];
      for (var i = 0; i < document.styleSheets.length; i++) {
        var f = document.styleSheets[i];
        hrefs.push(f.href);
        var rs; try { rs = f.cssRules; } catch (e) { continue; }
        for (var j = 0; j < rs.length; j++) {
          var r = rs[j];
          if (!r.style) continue;
          if (r.style.alignContent === 'start' &&
              /pref-disco-e-eq label/.test(r.selectorText || '')) {
            quantas++; onde = r.selectorText;
          }
        }
      }
      return { quantas: quantas, onde: onde, hrefs: hrefs,
               swControlado: !!navigator.serviceWorker.controller };
    })())""")
    print(f"  ***A PROVA DE QUE A FOLHA NOVA CHEGOU:***")
    if isinstance(prova, str) and prova.startswith("**"):
        print(f"      {prova}")
        print("      ***e sem prova eu nao concluo.***")
        c.ws.close()
        return 1
    try:
        pj = json.loads(prova)
    except Exception:
        print(f"      (nao-JSON) {str(prova)[:200]}")
        c.ws.close()
        return 1
    print(f"      regras com `align-content: start` no label: ** {pj['quantas']} **"
          f"   (seletor: `{pj['onde']}`)")
    print(f"      o service worker ainda controla a pagina? ** {pj['swControlado']} **")
    for h in pj["hrefs"]:
        print(f"        folha: {h}")
    if pj["quantas"] == 0:
        print()
        print("  >>> ** A FOLHA NOVA NAO CHEGOU. ** *Se eu medisse agora, mediria a")
        print("      app antiga e chamar-lhe-ia resultado.* ***E' exactamente o erro")
        print("      que me deu tres medidas iguais.***")
        c.ws.close()
        return 1
    print()

    m = c.ev(MEDIR)
    if isinstance(m, str):
        try:
            m = json.loads(m)
        except Exception:
            print(f"  (nao-JSON) {m[:400]}")
            c.ws.close()
            return 1

    # =======================================================================
    # A CADEIA — *e a prova de que o pai esta' vivo antes de medir o filho*
    # =======================================================================
    print("  A CADEIA DE PAIS — *quem estava desligado*")
    print("-" * 100)
    for i, x in enumerate(m["cadeia"]):
        rec = "  " * i
        marca = "  <<< DESLIGADO" if x["display"] == "none" else ""
        print(f"    {rec}{x['el']:<52} display {x['display']:<8} "
              f"rect {str(x['rect']):<18}{marca}")
    print()
    print(f"  elos que eu ABRI para medir: ** {m['mortosAbertos']} **")
    print(f"  o corpo da janela: ** {m['innerW']}x{m['innerH']} **   "
          f"(visibilidade: `{m['visibilidade']}`)")
    print()

    if m.get("bloqueada"):
        print("  >>> ** BLOQUEADA mesmo depois de abrir os pais. **")
        print(f"      *rect do painel: {m['rect']}*")
        print("      *(e eu nao invento numeros.)*")
        c.ws.close()
        return 1

    print(f"  >>> ** a vitrine abriu, e o painel mede {m['rect']} — *numeros"
          f" REAIS.* **")
    print()

    # =======================================================================
    # OS CAMPOS
    # =======================================================================
    print("=" * 100)
    print("  OS CAMPOS DA GUIA")
    print("=" * 100)
    print()
    if not m["campos"]:
        print("  *(nenhum campo com rotulo + caixa.)*")
    else:
        print(f"  {'ROTULO':<46} {'tipo':<14} {'Δy':>7} {'Δx':>7} {'linhas':>7}")
        for cp in m["campos"]:
            print(f"  {cp['texto'][:45]:<46} {cp['tipo'][:13]:<14} "
                  f"{cp['deltaY']:>7} {cp['deltaX']:>7} {cp['linhasDeTexto']:>7}")
        print()
        for cp in m["campos"]:
            print(f"  « {cp['texto'][:60]} »")
            print(f"     {cp['tipo']}  em `{cp['paiClasse']}`")
            print(f"     label y {cp['y']} h {cp['h']} x {cp['x']} w {cp['w']}")
            print(f"     caixa y {cp['cy']} h {cp['ch']} x {cp['cx2']} w {cp['cw']}")
            print(f"     label: display {cp['labDisplay']} dir {cp['labDir']} "
                  f"align {cp['labAlign']} gap {cp['labGap']} justify {cp['labJustify']}")
            print(f"     pai:   display {cp['paiDisplay']} align {cp['paiAlign']} gap {cp['paiGap']}")
            print(f"     caixa: align-self {cp['caixaAlignSelf']} margem {cp['caixaMargem']}")
            print()

    # =======================================================================
    # AS COLUNAS
    # =======================================================================
    print("=" * 100)
    print("  AS COLUNAS E OS VAOS")
    print("=" * 100)
    print()
    print(f"  os `x` distintos .... {m['xs']}")
    print(f"  as larguras distintas  {m['larguras']}")
    print()
    if m["vaos"]:
        print(f"  {'DE':<28} {'PARA':<28} {'vao':>9}  mesma coluna")
        for v in m["vaos"]:
            print(f"  {v['de']:<28} {v['para']:<28} {v['vao']:>9}"
                  f"  {'sim' if v['mesmaColuna'] else 'NAO'}")
        print()
        # *So' comparo vaos DENTRO da mesma coluna — *dois `x` diferentes
        # nao tem porque ter o mesmo espaco vertical.*
        mesma = [v["vao"] for v in m["vaos"] if v["mesmaColuna"]]
        if len(mesma) >= 2:
            dist = sorted(set(mesma))
            if len(dist) == 1:
                print(f"  >>> ** vao uniforme na coluna: {dist[0]} **")
            else:
                print(f"  >>> ** {len(dist)} vaos distintos NA MESMA COLUNA: {dist} **")
                print(f"      ***amplitude {max(mesma) - min(mesma):.1f} px —"
                      f" *é aqui que o olho vê o degrau.* ***")
        elif mesma:
            print(f"  >>> *so' um vao na mesma coluna ({mesma[0]}) — *nada a comparar.*")
    print()

    # =======================================================================
    # OS BOTOES
    # =======================================================================
    print("=" * 100)
    print("  OS BOTOES — *ele disse «alinhe os botoes»*")
    print("=" * 100)
    print()
    if not m["botoes"]:
        print("  *(nenhum botao dentro do painel.)*")
    else:
        print(f"  {'TEXTO':<30} {'y':>9} {'x':>9} {'w':>8} {'h':>7}  justify")
        for b in m["botoes"]:
            print(f"  {b['texto'][:29]:<30} {b['y']:>9} {b['x']:>9} "
                  f"{b['w']:>8} {b['h']:>7}  {b['justify']}")
        print()
        alt = m["alturasDeBotao"]
        if len(alt) == 1:
            print(f"  >>> ** todos os botoes com a mesma altura ({alt[0]}) ** — *coerente.*")
        else:
            print(f"  >>> ** {len(alt)} alturas de botao distintas: {alt} **")
            print("      ***um `h` diferente = o texto assenta em sitios diferentes.***")

    print()
    print("=" * 100)
    print("  --- PROVA NEGATIVA ---")
    print("    - a CADEIA de pais e' impressa ANTES da medida, e qualquer elo")
    print("      `display: none` fica marcado — *foi o erro das duas sondas")
    print("      anteriores: medir um filho sem provar que o pai estava vivo.*")
    print("    - o slider vertical e' DESCARTADO por criterio explicito")
    print("      (`altura > 0,9 do label` e `> 60`), e nao por sorte.")
    print("    - os `rect` de `0x0` NAO entram como medida: *se a raiz ficasse")
    print("      a zero, a sonda devolvia `bloqueada` e nao concluia.*")
    print("    - e o estado e' REPOSTO no fim: *os pais que abri voltam a fechar,")
    print("      e o painel volta a `hidden` — *uma sonda que deixa a app mexida")
    print("      mente a' proxima.*")
    print("=" * 100)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
