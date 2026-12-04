"""O ALINHAMENTO DAS GUIAS — *o operador disse «cheio de desalinhamentos», e isso mede-se.*

O PEDIDO
=============================================================================
***As palavras dele, nesta ronda:***

> ### ***"alinhe os botoes e textos dentro da guia que abre quando vc abre
> ### esse ajustes dentro da vitrine, esse app ta cheio de desalinhamentos de
> ### texto dentro de guias e etc"***

**E' uma queixa SEM NUMERO** — *e a resposta a uma queixa sem numero e' um
numero.* *Nao «vou alinhar»: **medir o desalinhamento, e dizer onde ele esta'.***

O QUE ESTA SONDA MEDE
=============================================================================
*Para cada campo de cada guia, as QUATROÂNCORAS do layout:*

    a BORDA ESQUERDA ....... onde o campo comeca
    a altura do ROTULO ...... *vs a altura do CAMPO*
    a BASELINE do texto ..... *o `y` em que o texto assenta*

***E o desalinhamento tem TRES formas, cada uma com a sua medida:***

    (1) VERTICAL ... *o rotulo e o campo nao partilham a mesma linha de base*
    (2) HORIZONTAL . *dois campos vizinhos comecam em `x` diferentes*
    (3) DE GRADE ... *o `<fieldset>` e' `display: grid`, e um filho cai numa
        celula que nao e' a dele*

**E a sonda NAO julga: ela LISTA.** *O que e' desalinhamento e o que e'
decisao de design e' uma leitura que eu faco depois, com os numeros na mao.*

A MEDIDA, e porque ela funciona com a pagina escondida
=============================================================================
***A sonda anterior desta frente recusou-se a medir*** *— e bem:*
*`document.visibilityState = hidden` impede o `ResizeObserver` e o `rect`
devolve `0x0`.*

> ### ***"Mas um dialogo NAO precisa de layout da janela para ser medido:**
> ### *o `getBoundingClientRect` de um elemento dentro de um `<dialog>` aberto
> ### da' numeros REAIS — *o `hidden` da janela suspende a COMPOSICAO, e nao
> ### o calculo de layout."***

**Por isso esta sonda faz o que a outra nao podia:** *abre as guias por
`showModal()` / removendo o `hidden`, forca um `getBoundingClientRect`, e le'.

**A PROVA NEGATIVA:** *se TODOS os `rect` vierem com `width 0`, entao a janela
esta' mesmo a bloquear o layout — *e a sonda DIZ isso e nao conclui*, em vez de
apresentar zeros como se fossem medidas.*
"""
import json
import sys
import threading
import time
import urllib.request

from websocket import create_connection

# ***O CONSOLE DO WINDOWS E' `cp1252` — *e o `Δ` nao existe nessa tabela.***
# *Eu escrevo com acentos e com `Δ`, porque a lingua e' o portugues; quem cede
# e' o terminal, nao o texto.* *E se nem `utf-8` passar, ele nao derruba a
# sonda no meio de uma medida — *troca o que nao cabe por `?` e segue.*
for _fluxo in (sys.stdout, sys.stderr):
    try:
        _fluxo.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

CDP = "http://127.0.0.1:9333"

# =============================================================================
# A MEDIDA — *cada campo, com as suas quatro ancoras*
# =============================================================================
MEDIR = r"""JSON.stringify((() => {
  // =========================================================================
  // O QUE E' UM «CAMPO» AQUI — *e o que ele tem de ter para ser medido*
  // =========================================================================
  // *Um campo e' um `<label>` que CONTEM um controle, ou que aponta para um
  // por `for`.* *E a medida que interessa e' a relacao entre os DOIS:*
  // *o rotulo e a caixa.*
  const guias = [
    { nome: 'os ajustes da vitrine', seletor: '#vtr-visual-ajustes' },
    { nome: 'fontes e aparencia',    seletor: '#source-dialog' },
    { nome: 'o painel da fila',      seletor: '#queue-panel' },
    { nome: 'o equalizador',         seletor: '#eq-panel' },
    { nome: 'a letra',               seletor: '#lyrics-panel' },
  ];

  // *Cada campo: o rotulo, e a caixa que ele governa.*
  const CAMPOS = 'label, .pref-liga, .compact-select, .queue-ordenar-escopo';

  const saida = [];
  for (const g of guias) {
    const raiz = document.querySelector(g.seletor);
    if (!raiz) { saida.push({ guia: g.nome, seletor: g.seletor, erro: 'nao existe' }); continue; }

    // ***1. Abro a guia — *sem isso o `rect` e' `0x0` por `hidden` ou `display:none`.***
    // **E a razao de ser preciso abrir e' esta:** *`display:none` tira o
    // elemento da arvore de layout — *nao ha' `rect` nenhum.* *Ja' o
    // `visibility: hidden` e o `hidden` da JANELA compoem, mas calculam.*
    // *O que sobra e' o caso desta app: a guia esta' escondida por CSS, e
    // **tem de ser aberta para ser medida** — *nao ha' atalho.*
    const eraEscondida = raiz.hidden;
    const eraDialogo = raiz.tagName === 'DIALOG';
    try {
      if (eraDialogo) { if (!raiz.open) raiz.showModal(); }
      else raiz.hidden = false;
    } catch (e) { /* o `showModal` pode recusar; a medida dira' se sim */ }

    // ***2. E AQUI ESTA' O SEGUNDO DEFEITO POSSIVEL — *e ele mede-se.***
    // *Tirado o `hidden`, se a guia CONTINUA com `display: none`, entao o
    // esconderijo nao e' o atributo — e' o CSS.* *E eu digo QUAL regra.*
    let disfarcada = null;
    {
      const sd = getComputedStyle(raiz).display;
      if (sd === 'none') {
        // *Procuro a regra que a esconde — *sem isso o diagnostico e' so' feio.*
        const regras = [];
        for (const folha of document.styleSheets) {
          let rs;
          try { rs = folha.cssRules; } catch (e) { continue; } // *folha de fora*
          for (const r of rs) {
            if (!r.selectorText) continue;
            let bate = false;
            try { bate = raiz.matches(r.selectorText); } catch (e) { continue; }
            if (!bate) continue;
            if (/(^|[;{\s])display\s*:\s*none/.test(r.cssText)) {
              regras.push(r.selectorText + '  ->  ' + (r.style.display || 'none'));
            }
          }
        }
        disfarcada = regras.length ? regras : ['(nenhuma regra com display:none encontrada)'];
      }
    }

    const corpo = raiz.querySelector('.vitrine-ajustes') || raiz;
    const r0 = raiz.getBoundingClientRect();

    // *Se nem a RAIZ tem largura, a janela esta' a bloquear — e eu nao invento.*
    if (r0.width < 4 && r0.height < 4) {
      saida.push({ guia: g.nome, seletor: g.seletor, bloqueada: true,
                   rectDaRaiz: [+r0.width.toFixed(1), +r0.height.toFixed(1)],
                   displayDepoisDeAbrir: getComputedStyle(raiz).display,
                   disfarcada });
      // *Devolvo o estado ao que era antes de sair.*
      try { if (eraDialogo) { if (raiz.open) raiz.close(); }
            else raiz.hidden = eraEscondida; } catch (e) {}
      continue;
    }

    const campos = [];
    const vistos = new Set();
    for (const lab of raiz.querySelectorAll(CAMPOS)) {
      if (vistos.has(lab)) continue;
      vistos.add(lab);
      // *A caixa: o controle DENTRO do label, ou o que o `for` aponta.*
      let caixa = lab.querySelector('input, select, textarea, output');
      if (!caixa && lab.htmlFor) caixa = document.getElementById(lab.htmlFor);
      if (!caixa) continue;
      if (caixa.classList.contains('sr-only')) continue;

      const rl = lab.getBoundingClientRect();
      const rc = caixa.getBoundingClientRect();
      const sl = getComputedStyle(lab);
      const sc = getComputedStyle(caixa);

      // ***A BASELINE — *o que faz um texto «assentar» na mesma linha que outro.***
      // *Nao ha' API de baseline; a aproximacao e' o FUNDO DA CAIXA DE TEXTO
      // (`line-height` aplicado), que e' o que o olho compara.*
      const lh = parseFloat(sl.lineHeight) || parseFloat(sl.fontSize) * 1.2 || 0;
      const fs = parseFloat(sl.fontSize) || 0;

      campos.push({
        rotulo: (lab.textContent || '').trim().slice(0, 34).replace(/\s+/g, ' '),
        // *As ancoras do LABEL.*
        labelY: +rl.top.toFixed(1), labelX: +rl.left.toFixed(1),
        labelLargura: +rl.width.toFixed(1), labelAltura: +rl.height.toFixed(1),
        // *As ancoras da CAIXA.*
        caixaY: +rc.top.toFixed(1), caixaX: +rc.left.toFixed(1),
        caixaAltura: +rc.height.toFixed(1), caixaLargura: +rc.width.toFixed(1),
        // ***O DESALINHAMENTO VERTICAL, em px.***
        // *Zero = rotulo e caixa comecam no mesmo `y`.*
        // *Positivo = a caixa comeca ABAIXO do rotulo (o caso «rotulo em cima»).*
        deltaY: +(rc.top - rl.top).toFixed(1),
        // ***O DESALINHAMENTO HORIZONTAL.***
        deltaX: +(rc.left - rl.left).toFixed(1),
        // ***E a SOBRA — *quanto espaco ha' entre a base do rotulo e a base da caixa.***
        sobra: +((rc.bottom - rl.bottom)).toFixed(1),
        display: sl.display, alinhamento: sl.alignItems,
        // *E se a CAIXA transborda o LABEL — *o defeito que se ve' a olho.*
        transborda: rc.width > rl.width + 0.5 || rc.bottom > rl.bottom + 0.5,
        fontSize: fs, lineHeight: +lh.toFixed(1),
      });
    }

    // =======================================================================
    // E AS LINHAS DE BASE — *o que alinha uma coluna de campos*
    // =======================================================================
    // ***Se dois campos vizinhos comecam em `x` diferentes, ha' degrau.***
    const xs = [...new Set(campos.map((c) => c.caixaX))].sort((a, b) => a - b);
    const larguras = [...new Set(campos.map((c) => c.caixaLargura))].sort((a, b) => a - b);

    saida.push({
      guia: g.nome, seletor: g.seletor,
      rectDaRaiz: [+r0.width.toFixed(1), +r0.height.toFixed(1)],
      displayDaRaiz: getComputedStyle(raiz).display,
      quantosCampos: campos.length,
      campos,
      // *Os `x` distintos: **um so' e' alinhado; tres sao' um degrau.***
      xsDistintos: xs,
      largurasDistintas: larguras,
      transbordam: campos.filter((c) => c.transborda).length,
    });

    // *Devolvo o estado ao que era.*
    try {
      if (eraDialogo) { if (raiz.open) raiz.close(); }
      else raiz.hidden = eraEscondida;
    } catch (e) {}
  }
  return { guias: saida, visibilidade: document.visibilityState };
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


def mostrarGuia(g, despejar=False):
    print("-" * 100)
    print(f"  A GUIA: ** {g['guia']} **  `{g['seletor']}`")
    print("-" * 100)
    if g.get("erro"):
        print(f"    ** {g['erro']}")
        print()
        return
    if g.get("bloqueada"):
        print(f"    ** BLOQUEADA: o `rect` da raiz e' {g['rectDaRaiz']}")
        print(f"       `display` DEPOIS de tirar o `hidden`: ** {g.get('displayDepoisDeAbrir')} **")
        if g.get("disfarcada"):
            print("       ***e o que a esconde e' o CSS, nao o atributo:***")
            for r in g["disfarcada"]:
                print(f"         {r}")
        elif g.get("displayDepoisDeAbrir") == "none":
            print("       *(o `hidden` foi tirado e continua `none` —"
                  " *mas o CSS nao expos a regra.)*")
        else:
            print("       *(`hidden` tirado, `display` vivo — *logo foi a JANELA"
                  " que nao deu layout.)*")
        print("       *(e eu NAO invento numeros.)*")
        print()
        return
    print(f"    a raiz mede {g['rectDaRaiz']}  `display: {g['displayDaRaiz']}`")
    print(f"    campos medidos: ** {g['quantosCampos']} **")
    print()

    if not g["campos"]:
        print("    *(nenhum campo com rotulo + caixa nesta guia.)*")
        print()
        return

    print(f"    {'ROTULO':<34} {'Δy':>7} {'Δx':>7} {'sobra':>7} {'alt.cx':>7}  transborda")
    for c in g["campos"]:
        marca = " ** SIM **" if c["transborda"] else ""
        print(f"    {c['rotulo'][:33]:<34} {c['deltaY']:>7} {c['deltaX']:>7} "
              f"{c['sobra']:>7} {c['caixaAltura']:>7}{marca}")
    print()

    # =======================================================================
    # AS TRES LEITURAS
    # =======================================================================
    # *1. O degrau horizontal — *quantos `x` distintos.*
    xs = g["xsDistintos"]
    if len(xs) == 1:
        print(f"    (1) HORIZONTAL ... ** um so' `x` ({xs[0]}) ** — a coluna esta' alinhada.")
    else:
        print(f"    (1) HORIZONTAL ... ** {len(xs)} `x` distintos: {xs} **")
        print(f"        ***ha' degrau: {len(xs) - 1} campo(s) fora da coluna.***")
    print()

    # *2. O desalinhamento vertical — *o `deltaY` que nao e' 0 nem o padrao.*
    deltas = {}
    for c in g["campos"]:
        deltas.setdefault(c["deltaY"], []).append(c["rotulo"][:26])
    if len(deltas) == 1:
        d = list(deltas)[0]
        print(f"    (2) VERTICAL ..... ** um so' Δy ({d}) ** em todos — *uniforme.*")
    else:
        print(f"    (2) VERTICAL ..... ** {len(deltas)} Δy distintos: **")
        for d in sorted(deltas, key=lambda v: abs(v)):
            print(f"        Δy {d:>7}  <- {', '.join(deltas[d][:3])}"
                  f"{' ...' if len(deltas[d]) > 3 else ''}")
        print("        ***campos do mesmo tipo com deslocamentos diferentes.***")
    print()

    # *3. As larguras — *e a mesma leitura.*
    lg = g["largurasDistintas"]
    if len(lg) <= 1:
        print(f"    (3) LARGURAS ..... ** uma so' ({lg[0] if lg else '-'}) ** — uniforme.")
    else:
        print(f"    (3) LARGURAS ..... ** {len(lg)} distintas: {lg[:8]}"
              f"{' ...' if len(lg) > 8 else ''} **")
    # *E o transbordo — *a caixa maior que o label que a contem.*
    if g["transbordam"]:
        print(f"    ***E {g['transbordam']} campo(s) TRANSBORDAM o proprio rotulo.***")
    else:
        print("    *nenhum campo transborda o proprio rotulo.*")
    print()


def main():
    print("=" * 100)
    print("  O ALINHAMENTO DAS GUIAS — *«cheio de desalinhamentos» e' uma queixa sem numero*")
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
    c.cmd("Page.reload", ignoreCache=True)
    c.ctx.clear()
    for _ in range(40):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.7)
    time.sleep(6)
    print(f"  a pagina visivel? ** {c.ev('document.visibilityState')} **")
    print("  *(irrelevante aqui: um `<dialog>` aberto calcula layout mesmo com a"
          " janela escondida — *e' isso que esta sonda testa.)*")
    print()

    m = c.ev(MEDIR)
    if isinstance(m, str):
        try:
            m = json.loads(m)
        except Exception:
            print(f"  (nao-JSON) {m[:300]}")
            c.ws.close()
            return 1

    for g in m["guias"]:
        mostrarGuia(g)

    # =======================================================================
    # O VEREDITO
    # =======================================================================
    print("=" * 100)
    print("  O VEREDITO")
    print("=" * 100)
    print()
    medidas = [g for g in m["guias"] if g.get("campos")]
    bloqueadas = [g for g in m["guias"] if g.get("bloqueada")]

    if not medidas:
        print("  >>> ** NAO CONSEGUI MEDIR NENHUMA GUIA. **")
        print("      *E eu digo-o em vez de apresentar zeros como medida.*")
        print("      *(a janela pode estar minimizada ao ponto de o `dialog`")
        print("      tambem nao calcular — *e entao a medida exige a janela a' vista.*)")
        c.ws.close()
        return 1

    print(f"  guias medidas ...... {len(medidas)} de {len(m['guias'])}")
    if bloqueadas:
        print(f"  guias BLOQUEADAS ... {len(bloqueadas)} "
              f"({', '.join(g['guia'] for g in bloqueadas)})")
    print()

    problemas = 0
    for g in medidas:
        if len(g["xsDistintos"]) > 1:
            problemas += 1
            print(f"  ** DEGRAU HORIZONTAL em «{g['guia']}»: "
                  f"{len(g['xsDistintos'])} `x` distintos.")
        ds = set(c2["deltaY"] for c2 in g["campos"])
        if len(ds) > 2:
            problemas += 1
            print(f"  ** VERTICAL irregular em «{g['guia']}»: "
                  f"{len(ds)} Δy distintos.")
        if g["transbordam"]:
            problemas += 1
            print(f"  ** TRANSBORDO em «{g['guia']}»: "
                  f"{g['transbordam']} campo(s).")
    print()
    if problemas == 0:
        print("  >>> ** nenhum dos tres defeitos apareceu — *e isso tambem e' um")
        print("      resultado: a queixa nao se confirma NESTAS guias.***")
    else:
        print(f"  >>> ** {problemas} achado(s) — *e cada um tem numero.***")
    print()
    print("=" * 100)
    print("  --- PROVA NEGATIVA ---")
    print("    - a sonda ABRE cada guia antes de medir, e **devolve-a ao estado**")
    print("      em que estava: *uma sonda que deixa a app mexida mente a' proxima.*")
    print("    - e se a raiz de uma guia vier com `rect 0x0`, ela e' marcada")
    print("      `bloqueada` — *e nao entra no veredito como se tivesse sido medida.*")
    print("    - o `Δy` e' lido, e **nao julgado**: *o que e' defeito e o que e'")
    print("      decisao de design e' leitura minha, com os numeros a' frente.*")
    print("=" * 100)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
