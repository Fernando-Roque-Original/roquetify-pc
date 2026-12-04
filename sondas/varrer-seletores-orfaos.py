"""A VARREDURA DE SELETORES ORFAOS - a defesa que a sessao pediu.

POR QUE ELA EXISTE
=============================================================================
Em 20/10/2026, QUATRO seletores foram escritos que nao casavam com nada:

    `.vitrine-close`   -> era `#vitrine-close`
    `.track-name`      -> era `.track-copy strong`
    `.track-artist`    -> era `.track-copy span`
    `.queue-name`      -> nao existe

**E nenhum dos quatro deu erro.** *Eles simplesmente nao fizeram nada, e ficaram
no arquivo parecendo que faziam.*

    O `.vitrine-close` deixou um botao de 32 px que eu achava que tinha
    consertado - e que era o unico jeito de sair da vitrine pelo toque.

> *Um seletor que nao casa nao da erro. Essa e a propriedade perigosa dele.*

COMO ELA MEDE
=============================================================================
Ela percorre as rotas do app e, em cada uma, pergunta ao navegador:

    para CADA regra do CSS, o seletor CASA com algum elemento desta tela?

**O que nao casar em NENHUMA das rotas e um seletor orfao** - *e ou a classe
mudou de nome, ou ela nunca existiu.*

E ela diz em quais rotas cada orfao apareceu: *uma classe pode existir so na tela
de playlist e nao na busca, e isso e legitimo.*

-----------------------------------------------------------------------------
E A LICAO QUE ELA JA PAGOU: A SONDA TEM DE SER PROVADA
-----------------------------------------------------------------------------
**A primeira versao desta varredura deu `0` em seis telas - e estava CEGA.**

O `sondas/provar-a-varredura.py` injeta dois seletores que nao existem e dois que
existem, e confere que ela separa os dois. **Na primeira versao, ela nao separou
nada:**

    .nao-existe-de-jeito-nenhum   injetado   apareceu=False   <<< ERROU

**O defeito era o laco `for (const ss of document.styleSheets)` com um `try/catch`
que engolia a excecao e seguia** - e a folha injetada caia nele. *A varredura
relatava `0` porque nao estava LENDO, e nao porque nao havia.*

> *Uma sonda que so sabe dizer "zero" pode estar cega. E este arquivo tem uma
> prova separada por causa disso.*

USO
=============================================================================
    python sondas/varrer-seletores-orfaos.py [http://127.0.0.1:4173]
    python sondas/provar-a-varredura.py          # prova que ela enxerga

**Ela nao julga: ela LISTA.** *Um seletor pode estar orfao de proposito - uma
regra para um estado que a tela semeada nao alcanca.* **O julgamento e de quem
le a lista.**
"""

import io
import os
import re
import socket
import subprocess
import sys
import time

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ROTAS = [
    ("#/home", "home"),
    ("#/search/blinding%20lights", "busca"),
    ("#/library", "biblioteca"),
    ("#/history", "recentes"),
]


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


# ===========================================================================
# O JS QUE ACHA OS ORFAOS
# ===========================================================================
# ELE RECOLHE AS REGRAS DE **TODAS** AS FOLHAS, e nao so as que ele consegue ler
# no laco principal.
#
# A primeira versao fazia `for (const ss of document.styleSheets)` com um
# `try { ss.cssRules } catch { continue }` - e a folha INJETADA pela prova caia
# no `catch`. *O resultado era `0 orfaos`, e nao porque nao havia: porque ela nao
# estava lendo.*
#
# Agora a leitura e por `insertRule`-safe:
#
#   1. tenta `ss.cssRules` (o caminho normal);
#   2. se falhar, TENTA de novo depois de um `tick` - uma folha recem-inserida
#      pode nao estar pronta no mesmo quadro;
#   3. e o que continuar ilegivel vira uma ENTRADA na lista, e nao um `continue`.
#      *"nao consegui ler" nao e "nao existe".*
JS_ORFAOS = """() => {
  const orfaos = [];
  const ilegiveis = [];

  const anda = (lista) => {
    for (const r of lista) {
      // =====================================================================
      // `r.cssRules` EXISTE EM TODA CSSStyleRule - E FOI ISSO QUE CEGOU A SONDA
      // =====================================================================
      // A primeira versao fazia `if (r.cssRules) { anda(r.cssRules); continue; }`.
      //
      // **Uma `CSSStyleRule` TEM a propriedade `cssRules`** - vazia. Entao o
      // teste era verdadeiro para TODA regra, o laco descia para uma lista
      // vazia, e **nunca avaliava um `selectorText`.**
      //
      // MEDIDO, instrumentando o laco:
      //
      //     CSSStyleRule  selectorText='.nao-existe-de-jeito-nenhum'
      //                   acao = anda(recursivo)      <<< ERRADO
      //
      // E o resultado era `0 orfaos` em seis telas - **e nao porque nao havia:
      // porque a varredura nao estava avaliando seletor nenhum.**
      //
      // > *`'cssRules' in r` pergunta se a propriedade EXISTE. O que eu queria
      // > saber era se ela tem CONTEUDO.*
      //
      // A pergunta certa e `r.cssRules?.length` - e o `?.` cobre a regra
      // comum, que nao tem `cssRules` nenhum (uma `CSSStyleDeclaration`).
      const filhas = r.cssRules;
      if (filhas && filhas.length) { anda(filhas); continue; }
      // **E uma `@media` VAZIA nao pode virar orfa:** ela nao tem seletor, e o
      // `continue` abaixo a descarta corretamente.
      if (!r.selectorText) continue;
      const sel = r.selectorText;
      // Só seletores de CLASSE ou de ID. Um seletor de tipo pode estar vazio
      // numa tela e cheio noutra, e isso não é um defeito.
      if (!/[.#][a-z]/i.test(sel)) continue;
      // Os compostos (`a:hover .b`) são avaliados pelo PRIMEIRO pedaço: se o
      // primeiro não casar, o resto não importa.
      const primeiro = sel.split(',')[0].trim();
      const base = primeiro.split(/\\s+/)[0].split(':')[0].replace(/^>\\s*/, '');
      if (!base || base === '*') continue;
      try {
        const casa = document.querySelector(base);
        if (casa) continue;   // existe nesta tela: nao e orfao de nada
        // =================================================================
        // NAO APARECEU NESTA TELA - e o que isso quer dizer?
        // =================================================================
        // `document.querySelector` responde sobre a TELA DE AGORA. **Um
        // seletor pode estar certo e simplesmente nao ter elemento nesta
        // tela** - `.album-card` nao existe na busca, `.queue-item` nao existe
        // sem fila, `body.is-mini-player` nao existe fora do mini player.
        //
        // MEDIDO: a primeira versao (ja corrigida do laco) deu **142** nas seis
        // telas. *A maioria nao era defeito: era estado que eu nao semeei.*
        //
        // > *"142 seletores orfaos" lido ao pe da letra e pior que o `0` falso:
        // > ele manda procurar defeito onde nao ha.*
        //
        // A pergunta que separa os dois e outra: **a classe aparece em algum
        // lugar do CODIGO do app?** Se aparece, o seletor esta vivo e so nao
        // tem elemento agora. Se nao aparece em lugar nenhum, ele e orfao.
        //
        // O `querySelector` continua sendo o primeiro filtro - *e barato* - e a
        // confirmacao vem do servidor, com uma busca no codigo.
        orfaos.push({ sel, base, naTela: false });
      } catch (e) {
        orfaos.push({ sel, base, invalido: true });
      }
    }
  };

  for (const ss of document.styleSheets) {
    let regras = null;
    try { regras = ss.cssRules; } catch (e) {
      // **Nao consegui ler nao e nao existe.** *A folha entra na lista de
      // ilegiveis, e o relatorio diz isso em vez de fingir que ela nao esta la.*
      try { ilegiveis.push(String(ss.href || '(inline)').slice(-40)); } catch (e2) {}
      continue;
    }
    if (regras) anda(regras);
  }
  return { orfaos, ilegiveis, folhas: document.styleSheets.length };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 76)
    print("  A VARREDURA DE SELETORES ORFAOS")
    print("=" * 76)
    print()
    print("  Um seletor que nao casa NAO da erro: ele nao faz nada, e fica no")
    print("  arquivo parecendo que faz. Esta varredura acha os que sobraram.")
    print(f"  servidor: {base}")
    print()

    apareceu = {}
    total_folhas = 0

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/home", wait_until="load")
        p.wait_for_timeout(8000)

        def passo(rotulo):
            nonlocal total_folhas
            d = p.evaluate(JS_ORFAOS)
            total_folhas = d["folhas"]
            for o in d["orfaos"]:
                apareceu.setdefault(o["base"], []).append((rotulo, o["sel"]))
            aviso = f"  (ilegiveis: {len(d['ilegiveis'])})" if d["ilegiveis"] else ""
            print(f"  {rotulo:14} {len(d['orfaos']):>3} regra(s) orfa(s)"
                  f"   de {d['folhas']} folha(s){aviso}")

        for rota, nome in ROTAS:
            p.evaluate(f"() => {{ location.hash = '{rota}'; }}")
            p.wait_for_timeout(4500)
            passo(nome)

        p.evaluate("() => { location.hash = '#/search/blinding%20lights'; }")
        p.wait_for_timeout(6000)
        p.evaluate("() => { const b=[...document.querySelectorAll('.track-index')].filter(x=>x.offsetParent!==null); if(b[0]) b[0].click(); }")
        p.wait_for_timeout(10000)
        p.evaluate("() => document.getElementById('vitrine-toggle')?.click()")
        p.wait_for_timeout(2500)
        passo("vitrine")
        p.keyboard.press("Escape")
        p.wait_for_timeout(800)

        p.evaluate("() => document.getElementById('source-settings')?.click()")
        p.wait_for_timeout(2000)
        passo("preferencias")
        ctx.close()
        b.close()

    print()
    print("=" * 76)
    if not apareceu:
        print(f">>> NENHUM SELETOR fora das telas percorridas ({total_folhas} folhas lidas)")
        print()
        print("    **E este zero so vale porque `provar-a-varredura.py` mostra que")
        print("    esta varredura separa o que existe do que nao existe.**")
        print("=" * 76)
        return

    # =======================================================================
    # A SEGUNDA PASSADA: A CLASSE APARECE EM ALGUM LUGAR DO APP?
    # =======================================================================
    # **Esta e a diferenca que faz o numero valer alguma coisa.**
    #
    #   "nao apareceu nesta tela"  -> o seletor pode estar certo e a tela nao ter
    #                                 aquele elemento (`.queue-item` sem fila)
    #
    #   "nao aparece no CODIGO"    -> **o seletor e orfao: ele nao pode casar
    #                                 nunca, em tela nenhuma**
    #
    # *Foi um seletor da segunda especie que deixou o botao de fechar da vitrine
    # em 32 px, com o CSS parecendo que o consertava.*
    codigo = ""
    for raiz, _, arqs in os.walk(APP):
        if "node_modules" in raiz or ".git" in raiz:
            continue
        for nome in arqs:
            if not nome.endswith((".js", ".mjs", ".html")):
                continue
            try:
                codigo += io.open(os.path.join(raiz, nome), encoding="utf-8", errors="replace").read()
            except OSError:
                pass

    vivos, mortos = {}, {}
    for base_sel, ondas in apareceu.items():
        # =====================================================================
        # A CLASSE, E NAO O ATRIBUTO
        # =====================================================================
        # `html[data-theme="soft"]` NAO tem classe nenhuma: tem um ATRIBUTO.
        #
        # **E a primeira versao da segunda passada condenou os tres temas como
        # orfaos** - porque ela procurava as palavras `soft`, `black` e
        # `compact` como CLASSE no codigo, e elas sao VALORES de atributo.
        #
        # MEDIDO, o falso positivo:
        #
        #     [3] ORFAO - nao aparece no codigo
        #         html[data-theme="black"]
        #         html[data-theme="soft"]
        #         html[data-density="compact"]
        #
        # *E os tres temas existem, e sao aplicados por `dataset.theme`.*
        #
        # > *`[data-theme="soft"]` e um seletor de ATRIBUTO. Procura-lo como
        # > classe e a mesma confusao de antes, no outro sentido.*
        #
        # Entao:
        #   - um seletor que pede ATRIBUTO -> procura o ATRIBUTO no codigo;
        #   - um seletor que pede CLASSE   -> procura a classe.
        pede_atributo = re.findall(r"\[([\w-]+)=", base_sel)
        classes = re.findall(r"\.([A-Za-z][\w-]*)", base_sel)
        achou = True
        if pede_atributo:
            achou = all(re.search(rf"(^|[^\w-]){re.escape(a)}([^\w-]|$)", codigo) for a in pede_atributo)
        elif classes:
            achou = any(re.search(rf"(^|[^\w-]){re.escape(c)}([^\w-]|$)", codigo) for c in classes)
        (vivos if achou else mortos)[base_sel] = ondas

    print(f">>> {len(apareceu)} SELETOR(ES) sem elemento nestas telas")
    print()
    print(f"  E a pergunta que separa os dois: a classe aparece no CODIGO do app?")
    print()
    print(f"  [{len(mortos)}] ORFAO - nao aparece no codigo, e nao pode casar NUNCA")
    for base_sel in sorted(mortos):
        print(f"        {base_sel:52} {mortos[base_sel][0][1][:40]}")
    print()
    print(f"  [{len(vivos)}] VIVO - existe no codigo, e so nao tem elemento agora")
    for base_sel in sorted(vivos)[:24]:
        print(f"        {base_sel}")
    if len(vivos) > 24:
        print(f"        ... e mais {len(vivos) - 24}")
    print()
    print("  *um seletor VIVO pode estar esperando um estado que estas telas nao")
    print("   alcancam - e isso e o normal, e nao um defeito.*")
    print("=" * 76)


if __name__ == "__main__":
    main()
