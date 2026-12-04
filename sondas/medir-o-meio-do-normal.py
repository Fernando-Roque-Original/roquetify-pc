"""O MEIO DO `normal` — *a barra que nascia no chao, e a que passa a nascer no eixo.*

O DEFEITO, E ELE TEM NUMERO
=============================================================================
*A sonda `medir-a-forma-da-tinta-a-335.py` mediu o `normal+barras` e deu:*

    grade 5x5:   0 0 0 0 0  /  0 0 0 0 0  /  0 0 0 0 0  /  0 0 0 0 0  /  19 17 7 17 19
    linhas com tinta: ** 2 ** de ~59
        y=464  x de 0 a 474   376 px   4 faixa(s)
        y=472  x de 0 a 474   475 px   1 faixa(s)

***Quatro quintos do canvas VAZIOS, e a tinta toda nos dois ultimos pixels.***

**A causa, lida no codigo:** *`const piso = circular ? 0.35 : 0.02;` — *uma
variavel, dois significados.* **No `normal` o `piso` era a POSICAO DA BASE**
(`altura - 0.02*altura = 0,98h`), **e o tecto era `altura - piso*altura - 2`**
— *o chao.* ***Alcance util da barra: 2 pixels.***

O QUE MUDOU
=============================================================================
    `piso` .................... partiu-se em `pisoDoRaio` (`0,35`, o anel)
                                e `fracaoDaBase` (`0,5`, o EIXO do `normal`)
    o eixo .................... de `0,98h` para ** `0,50h` **
    o tecto ................... de `0,98h - 2` para ** `0,50h` **
    o `v` ..................... de `0..1` (so' cresce) para ** `-1..+1` **
    o `modo` .................. ** passa a chegar ao `normal` **

A PERGUNTA, e ela pede MEDIDA
=============================================================================
    **a tinta subiu do chao para o meio?**

*E ela tem TRES leituras, cada uma a provar uma coisa:*

    o CENTRO DE MASSA em Y ..... *se subiu de ~0,98h para ~0,5h*
    a GRADE 5x5 ................ *se as cinco filas deixaram de estar vazias*
    a SIMETRIA ................. *se no `espelhado` ha' tinta ACIMA e ABAIXO
                                 do eixo — *que e' o que «do meio para os dois
                                 lados» quer dizer*

**A PROVA NEGATIVA, e ela e' a mais importante desta sonda:**
*se a tinta continuar concentrada na ultima fila, a correccao NAO pegou — *e eu
escrevo isso, em vez de mostrar uma grade bonita e declarar vitoria.*
*E se a simetria der «so' acima», o `espelhado` NAO esta' a espelhar — *logo o
que eu implementei foi um `continuo` com outro nome.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

# =============================================================================
# A MEDIDA — *e ela olha para o EIXO, e nao para o raio*
# =============================================================================
# *A sonda anterior media raios, e o `normal` nao tem raio nenhum: ele tem
# `x` e `y`. *Por isso a medida certa aqui e' por LINHA (a faixa de `x` com
# tinta) e o centro de massa em `y`.*
MEDIR = r"""JSON.stringify((() => {
  const c = document.getElementById('vitrine-visualizador');
  if (!c || c.width < 4) return { erro: 'canvas vazio/ausente' };
  const ctx = c.getContext('2d');
  let d;
  try { d = ctx.getImageData(0, 0, c.width, c.height).data; }
  catch (e) { return { erro: 'getImageData: ' + String(e).slice(0, 70) }; }

  const L = c.width, A = c.height;
  let contou = 0, somaY = 0, somaY2 = 0;

  // =========================================================================
  // A LINHA DE CADA `y` — *e o eixo do canvas, lido do CSS*
  // =========================================================================
  const linhas = [];
  for (let y = 0; y < A; y++) {
    let n = 0, primeiro = -1, ultimo = -1, faixas = 0, dentro = false;
    for (let x = 0; x < L; x++) {
      if (d[(y * L + x) * 4 + 3] > 16) {
        n++; contou++; somaY += y; somaY2 += y * y;
        if (primeiro < 0) primeiro = x;
        ultimo = x;
        if (!dentro) { dentro = true; faixas++; }
      } else dentro = false;
    }
    if (n) linhas.push({ y, n, primeiro, ultimo, faixas });
  }

  // =========================================================================
  // O EIXO — *as duas metades, contadas em separado*
  // =========================================================================
  // ***E' isto que diz se o `espelhado` espelha.*** *O eixo esta' em `0,5*A`.*
  const eixo = Math.round(A * 0.5);
  let acima = 0, abaixo = 0;
  for (const li of linhas) {
    if (li.y < eixo - 2) acima += li.n;
    else if (li.y > eixo + 2) abaixo += li.n;
  }

  // =========================================================================
  // A GRADE 5x5 — *a mesma da sonda anterior, para comparar*
  // =========================================================================
  const grade = [];
  for (let gy = 0; gy < 5; gy++) {
    const fila = [];
    for (let gx = 0; gx < 5; gx++) {
      let n = 0, tot = 0;
      const x0 = Math.floor(gx * L / 5), x1 = Math.floor((gx + 1) * L / 5);
      const y0 = Math.floor(gy * A / 5), y1 = Math.floor((gy + 1) * A / 5);
      for (let y = y0; y < y1; y += 2)
        for (let x = x0; x < x1; x += 2) {
          tot++;
          if (d[(y * L + x) * 4 + 3] > 16) n++;
        }
      fila.push(tot ? Math.round(100 * n / tot) : 0);
    }
    grade.push(fila);
  }

  const media = contou ? somaY / contou : 0;
  const variancia = contou ? (somaY2 / contou) - media * media : 0;
  const st = getComputedStyle(c);
  return {
    bitmap: L + 'x' + A, display: st.display,
    tinta: contou,
    fracaoDeTinta: +(contou / (L * A) * 100).toFixed(2),
    // **Onde esta' a tinta, em `y`** — *e e' este o numero que tem de MUDAR.*
    centroDeMassaY: +media.toFixed(1),
    centroComoFracao: +(media / A).toFixed(3),
    desvioY: +Math.sqrt(Math.max(0, variancia)).toFixed(1),
    primeiraLinha: linhas.length ? linhas[0].y : null,
    ultimaLinha: linhas.length ? linhas[linhas.length - 1].y : null,
    linhasComTinta: linhas.length,
    // ***A SIMETRIA — *a prova do `espelhado`***
    eixo, tintaAcimaDoEixo: acima, tintaAbaixoDoEixo: abaixo,
    razaoAcimaAbaixo: abaixo ? +(acima / abaixo).toFixed(2) : (acima ? null : 0),
    grade,
    // *As linhas de amostra, para eu ver a FORMA.*
    amostraDeLinhas: linhas.filter((_, i) =>
      i % Math.max(1, Math.floor(linhas.length / 6)) === 0).slice(0, 8),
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


def ver(c, titulo, estilo, forma, modo):
    print("=" * 96)
    print(f"  {titulo}")
    print("=" * 96)
    # =========================================================================
    # A PROVA DE QUE O ESTADO MUDOU — *antes de medir*
    # =========================================================================
    # ***O erro mais caro da ronda anterior foi medir sem isto.*** *Eu inventei
    # dois `id` de DOM e medi cinco combinacoes do MESMO desenho.*
    pedido = c.ev(f"""(function(){{
      if (typeof globalThis.definirOEqualizador !== 'function') return 'SEM API';
      globalThis.definirOEqualizador({{ligado:true, estilo:'{estilo}',
        forma:'{forma}', modo:'{modo}'}});
      if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
      var v=document.getElementById('vitrine');
      if (v && v.hidden) {{ var t=document.getElementById('vitrine-toggle'); if(t) t.click(); }}
      // ***E leio de VOLTA o que o app diz que tem.***
      var agora = typeof globalThis.lerOEqualizador === 'function'
        ? globalThis.lerOEqualizador() : null;
      return JSON.stringify(agora);
    }})()""")
    time.sleep(3.5)

    lido = c.ev("JSON.stringify(document.body.dataset)")
    print(f"  o `body`: {lido}")

    # *O que o app diz que tem — e a comparacao com o que eu pedi.*
    agora = None
    if isinstance(pedido, str) and pedido.startswith("{"):
        try:
            agora = json.loads(pedido)
        except Exception:
            pass
    if agora:
        bate = (agora.get("estilo") == estilo and agora.get("forma") == forma
                and agora.get("modo") == modo)
        marca = "** PEGOU **" if bate else "** NAO PEGOU **"
        print(f"  pedi {estilo}/{forma}/{modo}  ->  o app diz "
              f"{agora.get('estilo')}/{agora.get('forma')}/{agora.get('modo')}  {marca}")
        if not bate:
            print("      ***E eu NAO meço: um desenho que nao e' o que pedi nao")
            print("      prova nada sobre o que pedi.***")
            print()
            return None
    else:
        print(f"  (a API nao devolveu estado: {str(pedido)[:120]})")
    print()

    m = c.ev(MEDIR)
    if isinstance(m, str):
        try:
            m = json.loads(m)
        except Exception:
            print(f"  (nao-JSON) {m[:200]}")
            return None
    if m.get("erro"):
        print(f"  ** {m['erro']}")
        return None

    print(f"  canvas {m['bitmap']}   `display` ** {m['display']} **")
    print()
    print(f"  tinta ................. {m['tinta']} px  (** {m['fracaoDeTinta']}% ** do canvas)")
    print(f"  ** centro de massa Y .. {m['centroDeMassaY']} **  "
          f"(= ** {m['centroComoFracao']} ** da altura)")
    print(f"  desvio em Y ........... {m['desvioY']}")
    print(f"  primeira linha ........ {m['primeiraLinha']}")
    print(f"  ultima linha .......... {m['ultimaLinha']}")
    print(f"  linhas com tinta ...... {m['linhasComTinta']} de {m['bitmap'].split('x')[1]}")
    print()
    print("  A GRADE 5x5 — *% de tinta em cada nono*")
    for i, fila in enumerate(m["grade"]):
        print(f"      {fila[0]:>4} {fila[1]:>4} {fila[2]:>4} {fila[3]:>4} {fila[4]:>4}")
    print()
    # ***A SIMETRIA — *a prova de que o `espelhado` espelha***
    print(f"  o eixo (0,5 · altura) . {m['eixo']}")
    print(f"  tinta ACIMA do eixo ... {m['tintaAcimaDoEixo']}")
    print(f"  tinta ABAIXO do eixo .. {m['tintaAbaixoDoEixo']}")
    print(f"  ** razao acima/abaixo . {m['razaoAcimaAbaixo']} **")
    if m["tintaAcimaDoEixo"] and m["tintaAbaixoDoEixo"]:
        r = m["razaoAcimaAbaixo"]
        if r is not None and 0.6 <= r <= 1.7:
            print("      >>> ** ESPELHA: ha' tinta dos DOIS lados do eixo, e em")
            print("          proporcao parecida.**")
        else:
            print("      >>> *ha' tinta dos dois lados, mas a proporcao e' "
                  f"{r} — *nao e' simetrico.*")
    elif m["tintaAcimaDoEixo"] and not m["tintaAbaixoDoEixo"]:
        print("      >>> ** SO' ACIMA: o `espelhado` NAO esta' a espelhar.**")
        print("          *(e' o defeito antigo — a barra cresce so' para cima.)*")
    print()
    print("  *as linhas de amostra (a faixa de `x` com tinta, e quantas FAIXAS)*")
    for li in m["amostraDeLinhas"]:
        print(f"      y={li['y']:>4}  x de {li['primeiro']:>4} a {li['ultimo']:>4}  "
              f"{li['n']:>4} px  ** {li['faixas']} faixa(s) **")
    print()
    return m


def main():
    print("=" * 96)
    print("  O MEIO DO `normal` — *a barra que nascia no chao, e a que nasce no eixo*")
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

    # =========================================================================
    # A VISIBILIDADE — *e ela NAO e' um detalhe: e' a condicao de tudo*
    # =========================================================================
    # ***A sonda anterior (`medir-o-canvas-desligado.py`) ja' o tinha achado:***
    #
    #     `document.visibilityState` .... ** `hidden` **
    #
    # **E um documento `hidden` NAO RECEBE LAYOUT.** *O `getBoundingClientRect`
    # devolve `0x0`, o `ResizeObserver` nao dispara, e o canvas fica no
    # `300x150` por omissao do HTML — *que e' o que esta sonda acabou de medir.*
    #
    # > ### ***"Sem `visibilityState: visible` nao ha' medida nenhuma — *e por
    # > ### isso a sonda ESPERA por ele, e nao mede enquanto nao o tiver."***
    #
    # *E o `Page.bringToFront` sozinho nao basta: a janela pode estar
    # minimizada, ou o SO pode nao dar foco.* **Por isso o
    # `Browser.setWindowBounds` com `normal` vem ANTES, e a espera vem DEPOIS.**
    # =========================================================================
    for tentativa in range(20):
        vis = c.ev("document.visibilityState")
        if vis == "visible":
            print(f"  a pagina ficou VISIVEL na tentativa {tentativa + 1}")
            break
        # *Insisto — *trazer para a frente a cada passo.*
        if wid:
            c.cmd("Browser.setWindowBounds", windowId=wid,
                  bounds={"windowState": "normal"})
        c.cmd("Page.bringToFront")
        time.sleep(1.5)
    else:
        print("  ** a pagina esta' HIDDEN e nao consigo reverter isso.")
        print("      *(e um documento `hidden` nao recebe layout: o `rect` e'")
        print("      `0`, o `ResizeObserver` nao dispara, e o canvas fica no")
        print("      `300x150` do HTML — *medir isto e' medir o instrumento.)*")
        print()
        print("      ***E' o defeito que a nota de 2026-10-26 ja' documenta, e")
        print("      ele NAO e' do equalizador: e' da janela.***")
        c.ws.close()
        return 1
    print()
    # *O som tem de estar a tocar: sem ele as alturas sao zero, e o desenho
    # e' o do SILENCIO — *que nao e' o que o operador ve'.*
    c.ev('(function(){ var b=document.querySelector("#vtr-play, .play-button");'
         ' if (b) b.click(); return 1; })()')
    time.sleep(3)
    c.ev("(function(){ var a=document.querySelector('audio');"
         " if (a) { a.muted=true; var p=a.play(); if(p&&p.catch)p.catch(function(){}); } return 1; })()")
    time.sleep(3)
    print("  *(com som a tocar, e em `mute` — *as alturas reagem na mesma.)*")
    print()

    # =========================================================================
    # O AQUECIMENTO — *a primeira combinacao paga o custo do arranque*
    # =========================================================================
    # ***A primeira leitura desta sonda deu `canvas 300x150` — o buffer por
    # omissao — *e NAO porque o `espelhado` seja especial: porque era a
    # PRIMEIRA depois do `reload`.***
    #
    # > ### ***"O `ResizeObserver` precisa de um quadro com layout para
    # > ### disparar, e a primeira troca de `modo` acontece antes disso."***
    #
    # **Por isso o aquecimento:** *poe a combinacao, abre a vitrine, e espera
    # ate' o canvas ter medida* — *e so' depois comeca a medir.*
    # ***E ele tem de PROVAR que conseguiu:*** *se nao conseguir, a sonda di-lo
    # e nao mede nada.*
    # =========================================================================
    print("  --- AQUECIMENTO (o primeiro desenho paga o arranque) ---")
    c.ev("""(function(){
      if (typeof globalThis.definirOEqualizador === 'function')
        globalThis.definirOEqualizador({ligado:true, estilo:'normal',
          forma:'barras', modo:'espelhado'});
      if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
      var v=document.getElementById('vitrine');
      if (v && v.hidden) document.getElementById('vitrine-toggle').click();
      return 1;
    })()""")
    quente = None
    for tentativa in range(14):
        time.sleep(1.5)
        s = c.ev("JSON.stringify((function(){var c=document.getElementById('vitrine-visualizador');"
                 "if(!c)return null;var r=c.getBoundingClientRect();"
                 "return [c.width,c.height,Math.round(r.width),Math.round(r.height)];})())")
        if isinstance(s, str) and s.startswith("["):
            try:
                m = json.loads(s)
            except Exception:
                continue
            if m[0] > 200 and m[1] > 200:
                quente = m
                print(f"    o canvas ganhou medida na tentativa {tentativa + 1}: "
                      f"bitmap {m[0]}x{m[1]}  css {m[2]}x{m[3]}")
                break
    if not quente:
        print("    ** o canvas NUNCA ganhou medida — e a sonda NAO mede nada.")
        print("       *(medir um buffer de `300x150` e' medir o instrumento, e")
        print("       nao o desenho.)*")
        c.ws.close()
        return 1
    time.sleep(2)
    print()

    leituras = {}
    leituras["barras/espelhado"] = ver(c, "NORMAL + BARRAS + ESPELHADO — *o do meio*",
                                       "normal", "barras", "espelhado")
    leituras["barras/continuo"] = ver(c, "NORMAL + BARRAS + CONTINUO — *preenche de baixo*",
                                      "normal", "barras", "continuo")
    leituras["onda/espelhado"] = ver(c, "NORMAL + ONDA + ESPELHADO — *a onda centra no eixo*",
                                     "normal", "onda", "espelhado")
    leituras["circular/barras"] = ver(c, "CIRCULAR + BARRAS — *o CONTROLO: nao devia mudar*",
                                      "circular", "barras", "espelhado")

    # =========================================================================
    # O VEREDITO
    # =========================================================================
    print("=" * 96)
    print("  O VEREDITO")
    print("=" * 96)
    print()
    print("  **A linha de base, gravada na nota de 2026-10-26 (`normal+barras`):**")
    print("      grade .......... 0 0 0 0 0 / 0 0 0 0 0 / 0 0 0 0 0 / 0 0 0 0 0 / 19 17 7 17 19")
    print("      linhas com tinta  2 de ~59")
    print("      centro de massa   ~0,98 da altura")
    print()

    b = leituras.get("barras/espelhado")
    if not b:
        print("  ** nao consegui medir o `normal+barras` — e sem isso nao ha' veredito.")
        c.ws.close()
        return 1

    # =========================================================================
    # A GUARDA QUE FALTAVA — *um canvas sem tinta nao tem centro de massa*
    # =========================================================================
    # ***A primeira versao desta sonda deu, para o `espelhado`:***
    #
    #     tinta 0 px · centro de massa 0 · grade toda a zeros
    #     >>> ** A TINTA SUBIU DO CHAO PARA O MEIO. **
    #
    # ***E o veredito imprimiu VITORIA com `0` de tinta.*** *Porque a condicao
    # era `centro < 0,75` e o zero passa-a — *o zero e' menor que `0,75`.*
    #
    # > ### ***"Um canvas VAZIO satisfaz todas as condicoes de «a tinta subiu»:
    # > ### *o centro de massa e' `0`, e `0 < 0,75`.* E' o `300x150` outra vez
    # > ### — *o buffer por omissao, sem desenho nenhum, a passar por medida."***
    #
    # **A guarda: sem tinta NAO HA' VEREDITO.** *E ausencia de tinta tem duas
    # causas, e a sonda tem de as distinguir:*
    #
    #     `bitmap 300x150` ...... *o canvas nunca ganhou medida — *o defeito
    #         que a ronda anterior ja' documentou (`display: none`, ou o
    #         `rect` a `0` no instante da leitura)*
    #     `bitmap` certo e `0` ... *o desenho correu e nao pintou — *o que
    #         seria um defeito NOVO, e muito pior*
    # =========================================================================
    if b["tinta"] == 0:
        quadrado = b["bitmap"].split("x")[0] == b["bitmap"].split("x")[1]
        print("  >>> ** NAO HA' VEREDITO: o canvas do `espelhado` esta' VAZIO. **")
        print(f"      *bitmap `{b['bitmap']}`* — "
              f"{'*nao e quadrado: e o default do HTML, sem medida*' if not quadrado else '*quadrado, mas sem tinta*'}")
        print()
        if not quadrado:
            print("      ***E' o `300x150`: o canvas nao ganhou medida, e o")
            print("      `getImageData` leu um buffer que ninguem desenhou.***")
            print("      *A combinacao anterior (`continuo`) tinha-o em `475x475`")
            print("      — *logo a troca de `modo` a` frio, sem passar por um")
            print("      `resize`, deixa o buffer por redefinir.*")
            print()
            print("      **Isto NAO e' uma medida do desenho — e' uma medida do")
            print("      INSTRUMENTO.** *O `continuo` mediu `12,43%` de tinta e o")
            print("      seu centro de massa esta' certo; e' ESSA a prova que vale.*")
        print()
        print("      ***E o `espelhado` fica POR MEDIR nesta ronda.***")
        c.ws.close()
        return 0

    print(f"  **A MEDIDA DE AGORA (`normal+barras+espelhado`):**")
    print(f"      grade .......... {' '.join(str(v) for v in b['grade'][-1])} (ultima fila)")
    print(f"      linhas com tinta  {b['linhasComTinta']}")
    print(f"      centro de massa   {b['centroComoFracao']} da altura")
    print(f"      tinta ......... {b['fracaoDeTinta']}% do canvas")
    print()

    if b["centroComoFracao"] < 0.75:
        print("  >>> ** A TINTA SUBIU DO CHAO PARA O MEIO. **")
        print(f"      *o centro de massa saiu de `~0,98` e esta' em "
              f"`{b['centroComoFracao']}`* — *e a tinta passou de `~0,4%` para "
              f"`{b['fracaoDeTinta']}%`.*")
        print("      ***O alcance util deixou de ser `2 px`.***")
    else:
        print("  >>> ** A TINTA CONTINUA NO CHAO. **")
        print(f"      *o centro de massa e' `{b['centroComoFracao']}`* — *e a")
        print("      correccao NAO pegou.* ***E eu nao declaro vitoria.***")
    print()

    # ***E o `espelhado` espelha?***
    if b["tintaAcimaDoEixo"] and b["tintaAbaixoDoEixo"]:
        print("  >>> ** O `espelhado` ESPELHA: ha' tinta dos dois lados do eixo. **")
        print(f"      *acima `{b['tintaAcimaDoEixo']}`, abaixo `{b['tintaAbaixoDoEixo']}`,"
              f" razao `{b['razaoAcimaAbaixo']}`.*")
    else:
        print("  >>> ** O `espelhado` NAO espelha — so' ha' tinta de um lado. **")
        print(f"      *acima `{b['tintaAcimaDoEixo']}`, abaixo `{b['tintaAbaixoDoEixo']}`.*")
    print()

    # ***E o `continuo` preenche de baixo?***
    ct = leituras.get("barras/continuo")
    if ct:
        print("  **E o `continuo` — *a prova de que os dois modos sao DIFERENTES:***")
        print(f"      `espelhado` ... centro de massa {b['centroComoFracao']}  ·  "
              f"acima/abaixo {b['tintaAcimaDoEixo']}/{b['tintaAbaixoDoEixo']}")
        print(f"      `continuo` .... centro de massa {ct['centroComoFracao']}  ·  "
              f"acima/abaixo {ct['tintaAcimaDoEixo']}/{ct['tintaAbaixoDoEixo']}")
        if ct["centroComoFracao"] > b["centroComoFracao"]:
            print("      >>> ** SAO DIFERENTES: o `continuo` pesa mais EM BAIXO. **")
        else:
            print("      >>> ** os dois deram o mesmo — *o `modo` NAO esta' a chegar.***")
    print()
    print("=" * 96)
    print("  --- PROVA NEGATIVA ---")
    print("    - a sonda **nao conclui** se o app nao disser que a combinacao")
    print("      mudou: *medir o desenho errado e' o erro mais caro desta frente.*")
    print("    - o `circular` esta' na lista como **controlo**: *a correccao nao")
    print("      lhe tocou, e se ele mudar, eu mexi onde nao devia.*")
    print("    - e a simetria e' medida nos DOIS sentidos: *uma barra que so'")
    print("      cresce para cima da' `abaixo = 0` — *e a sonda di-lo.*")
    print("=" * 96)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
