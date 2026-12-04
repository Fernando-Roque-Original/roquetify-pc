"""O `#1523` — *o que e' que a COR DO TEMA muda, de facto, no app.*

=============================================================================
O PEDIDO DO OPERADOR, palavra por palavra
=============================================================================
    > ### ***"se quiser faca testes mude a cor do thema e veja as alteracoes
    > ### para entender como o app muda e reage com cores diferentes"***

***E isto nao e' uma pergunta de curiosidade: e' a PRE-CONDICAO da queixa
anterior.*** *Ele disse, antes:*

    > ### ***"as cores sao comandadas pelo thema aplicado ao app tem um calculo
    > ### por ai"***

    > ### ***"porque o app e' altamente modificavel em themas entao essas coisas
    > ### tem que acompanhar"***

> ### ***"Nao se corrige o que nao se mediu. E nao se sabe o que NAO acompanha
> ### o tema sem primeiro ver o que acompanha."***

=============================================================================
O QUE EU JA' SEI — lido do codigo, e nao suposto
=============================================================================
    `src/theme-bootstrap.js` .....** a UNICA fonte do `--brand` **
        L225  root.style.setProperty("--brand", color)
        L226  root.style.setProperty("--brand-active", active)
        L254  root.style.setProperty("--brand-foreground", ...)

    ***E ele escreve no `document.documentElement`*** *(`<html>`), e nao no
    `<body>`. *Quem le' `--brand` de outro sitio le' o valor errado.*

    os 12 temas .........`dark black midnight soft fluent galaxy hazy
                          retroblur ocean wine paper mint`
    os 3 destaques ......`green #1ED760 · blue #66B3FF · amber #F5BD4F`
    cor personalizada ...um `#rrggbb` que **passe no `serveComoDestaque`**

    e o `data-theme` ......vai no `<html>` (`root.dataset.theme = prefs.theme`)

=============================================================================
PORQUE E' QUE ISTO MEDE PIXELS E NAO VARIAVEIS
=============================================================================
***A queixa e' sobre o que se VE'.*** *Dizer «o `--brand` mudou» nao responde a
«estas coisas acompanham?» — *porque um `--brand` novo pode nao chegar a
desenho nenhum.*

> ### ***"Uma variavel que muda sozinha nao e' uma cor aplicada."***

***Entao para CADA cor eu leio TRES coisas:***

    1. a VARIAVEL ....... `getComputedStyle` do `--brand`, `--brand-active`,
                          `--brand-foreground`, e o `data-theme` nos DOIS sitios
    2. a PINTURA ........ os pixels do `<canvas>` do equalizador (a tinta)
    3. o USO ............ quantos elementos da pagina pintam com aquela cor
                          de facto — *`backgroundColor`, `color`, `borderColor`,
                          `fill`, `stroke`, `boxShadow`*

***E a pergunta que a terceira coluna responde e' a do operador:***
*«o app acompanha?» — *e a resposta e' um NUMERO de sitios, e nao uma impressao.*

USO:
    cd APP && node server.mjs          # numa janela
    cd APP && python sondas/o-que-a-cor-do-tema-muda.py
"""

import base64
import json
import os
import sys
import threading
import time
import urllib.request

from websocket import create_connection

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
PASTA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                     "capturas-tmp")

print("=" * 100, flush=True)
print("  O `#1523` — *a cor do tema, e o que ela muda no app*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
if aba is None:
    print("  NAO HA' ABA. *Suba o app com `node server.mjs`.*", flush=True)
    sys.exit(1)

ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=128 * 1024 * 1024, suppress_origin=True)
n = {"i": 0}
resp = {}


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m


threading.Thread(target=ler, daemon=True).start()


def cmd(metodo, **params):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
    limite = time.time() + 60
    while time.time() < limite:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    raise TimeoutError(f"{metodo} nao respondeu")


def ev(expressao):
    r = cmd("Runtime.evaluate", expression=expressao, returnByValue=True,
            awaitPromise=True)
    if "exceptionDetails" in r.get("result", {}):
        raise RuntimeError(r["result"]["exceptionDetails"])
    return r["result"]["result"].get("value")


# ===========================================================================
# O INSTRUMENTO — *a skill: prove-o antes de medir*
# ===========================================================================
print("\n--- O INSTRUMENTO ---", flush=True)
print(f"  a pagina diz que 1+1 = {ev('1+1')}", flush=True)

# ===========================================================================
# A MEDICAO — *uma funcao, e ela fica no contexto da pagina*
# ===========================================================================
# ***E ela conta os sitios onde a cor APARECE, e nao os sitios onde ela e'
# declarada.*** *Um `--brand` no `:root` que ninguem usa da' `0` — *e esse `0`
# e' o achado, nao o erro da sonda.*
# ===========================================================================
ev(r"""(() => {
  // ---------------------------------------------------------------- 1. AS VARIAVEIS
  window.__lerCores = () => {
    const raiz = getComputedStyle(document.documentElement);
    const corpo = getComputedStyle(document.body);
    const v = (nome) => raiz.getPropertyValue(nome).trim();
    return {
      brand: v('--brand'),
      brandActive: v('--brand-active'),
      brandForeground: v('--brand-foreground'),
      // **E os DOIS sitios do `data-theme`** - *o app escreve no `<html>`,
      // e eu ja' vi o `<body>` divergir numa sessao anterior.*
      temaNoHtml: document.documentElement.dataset.theme || '(nenhum)',
      temaNoBody: document.body.dataset.theme || '(nenhum)',
      densidade: document.documentElement.dataset.density || '(nenhuma)',
      // O `--base` do tema - *e' ele que diz se o fundo e' claro.*
      base: v('--base'),
    };
  };

  // ---------------------------------------------------------------- 2. A PINTURA
  // *Os pixels do equalizador, e a cor DOMINANTE entre os que tem tinta.
  // **E' esta coluna que responde «o desenho acompanha o tema?»***
  window.__lerTinta = () => {
    const c = document.querySelector('#vitrine-visualizador');
    if (!c || !c.getContext) return null;
    const r = c.getBoundingClientRect();
    if (Math.round(r.width) === 0) return { fechado: true };
    const ctx = c.getContext('2d', { willReadFrequently: true });
    let d;
    try { d = ctx.getImageData(0, 0, c.width, c.height).data; }
    catch (e) { return { erro: String(e).slice(0, 80) }; }
    let tinta = 0, r0 = 0, g0 = 0, b0 = 0;
    const conta = new Map();
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a <= 8) continue;
      tinta++;
      r0 += d[i]; g0 += d[i + 1]; b0 += d[i + 2];
      // *Quantizado a 16 niveis, para a cor dominante nao se dispersar.*
      const k = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
      conta.set(k, (conta.get(k) || 0) + 1);
    }
    if (!tinta) return { tinta: 0 };
    // =======================================================================
    // 2026-10-26 — A COLUNA «dominante» ARREDONDAVA, E MENTIA
    // =======================================================================
    // ***A primeira versao desta sonda quantizou a cor a 16 niveis para a
    // «cor dominante» nao se dispersar — *e depois comparou-a com o `--brand`
    // EXACTO.***
    //
    //     MEDIDO: `#1ED760` (verde) vs dominante `#11dd66`  -> ** «NAO» **
    //
    // ***E os dois sao o MESMO verde:*** *o `1` do `11` e' o `1` do `1E`
    // arredondado para baixo, e o `dd` e' o `D7` arredondado para cima.*
    //
    // > ### ***"A coluna que responde a pergunta era a unica que estava a
    // > ### arredondar. *E ela deu `NAO` em cinco cores que o desenho
    // > ### acompanhava em `3/255`."***
    //
    // **A correcao sao DUAS colunas, e cada uma responde a sua pergunta:**
    //
    //     `media` ..... a cor REAL, sem quantizar -> *«que cor e' esta?»*
    //     `espalhamento` a distancia maxima `media -> pixel` -> *«e' uma cor
    //                    chapada ou um gradiente?»*
    //
    // *E a comparacao com o `--brand` passa a ser por DISTANCIA, e nao por
    // igualdade de texto* — *porque duas cores iguais escritas de duas maneiras
    // sao a mesma cor, e o `===` nao sabe disso.*
    // =======================================================================
    const media = '#' + [r0, g0, b0]
      .map((s) => Math.round(s / tinta).toString(16).padStart(2, '0')).join('');
    let melhor = 0, melhorN = 0;
    for (const [k, q] of conta) if (q > melhorN) { melhorN = q; melhor = k; }
    const dominante = '#' + [ (melhor >> 8) & 15, (melhor >> 4) & 15, melhor & 15 ]
      .map((x) => (x * 17).toString(16).padStart(2, '0')).join('');
    // O espalhamento — *a distancia entre a media e o pixel mais longe dela.*
    const mr = Math.round(r0 / tinta), mg = Math.round(g0 / tinta),
          mb = Math.round(b0 / tinta);
    let longe = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] <= 8) continue;
      const dd = Math.abs(d[i] - mr) + Math.abs(d[i + 1] - mg) + Math.abs(d[i + 2] - mb);
      if (dd > longe) longe = dd;
    }
    return {
      tinta, media, dominante, dominantePct: +(100 * melhorN / tinta).toFixed(1),
      espalhamento: longe,
      w: c.width, h: c.height, cssW: Math.round(r.width),
    };
  };

  // ---------------------------------------------------------------- 3. O USO
  // ***A pergunta do operador — «o app acompanha?» — e' este numero.***
  // *Conto os elementos cuja cor pintada e' exactamente a marca, e agrupo
  // por propriedade — *para se ver ONDE ela entra.*
  window.__ondeUsa = (alvo) => {
    const hex = String(alvo).toLowerCase();
    const paraHex = (s) => {
      const m = String(s).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) return null;
      return '#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('');
    };
    const onde = {};
    let total = 0;
    for (const el of document.querySelectorAll('*')) {
      // *O `<canvas>` do equalizador sai desta conta* — *ele ja' tem a coluna 2,
      // e os seus pixels nao sao `backgroundColor` nenhum.*
      if (el.tagName === 'CANVAS') continue;
      let s;
      try { s = getComputedStyle(el); } catch (e) { continue; }
      for (const prop of ['backgroundColor', 'color', 'borderTopColor', 'fill', 'stroke', 'outlineColor']) {
        if (s[prop] && paraHex(s[prop]) === hex) {
          const chave = prop;
          onde[chave] = (onde[chave] || 0) + 1;
          total++;
        }
      }
      if (s.boxShadow && s.boxShadow.includes('rgb') && paraHex(s.boxShadow) === hex) {
        onde.boxShadow = (onde.boxShadow || 0) + 1;
        total++;
      }
    }
    return { total, porPropriedade: onde };
  };

  return 'instrumento montado';
})()""")

CORES = [
    ("verde (o padrao)", "green"),
    ("azul", "blue"),
    ("ambar", "amber"),
    ("roxo personalizado", "#7C3AED"),
    ("vermelho personalizado", "#E5484D"),
]

# ===========================================================================
# A TROCA — *pela API REAL, e nao escrevendo a variavel a mao*
# ===========================================================================
# ***Escrever `--brand` directamente media a minha escrita, e nao o app.***
# *O `applyThemePreferences` faz mais do que isso:*
#
#     (1) normaliza a preferencia   (2) escreve as TRES variaveis
#     (3) GRAVA no `localStorage`   (4) decide o `--brand-foreground`
#
# > ***"Se eu salto o app e escrevo a variavel, meco o meu dedo."***
#
# ***E o `RoquetifyAppearance` esta' no `globalThis`*** *— e' a porta que o
# `theme-bootstrap.js` deixa aberta, e e' a mesma que o painel usa.*
# ===========================================================================
print("\n  O `RoquetifyAppearance` existe? .... "
      f"{ev('typeof globalThis.RoquetifyAppearance')}", flush=True)

# *E a chave do storage, para provar que a troca PERSISTIU.*
CHAVE = ev("globalThis.RoquetifyAppearance?.THEME_STORAGE_KEY || '(sem chave)'")
print(f"  a chave do storage ................. {CHAVE}", flush=True)

resultados = []
for rotulo, valor in CORES:
    print("\n" + "-" * 100, flush=True)
    print(f"  >>> A COR: {rotulo}  (`{valor}`)", flush=True)
    print("-" * 100, flush=True)

    # *A troca, pela API do app. **E ela devolve o que ACEITOU** — e o que
    # aceitou pode nao ser o que eu pedi, se a validacao recusar.*
    aceito = ev(f"""(() => {{
      try {{
        const A = globalThis.RoquetifyAppearance;
        if (!A) return 'SEM API';
        const prefs = A.normalizeThemePreferences(
          Object.assign(A.loadThemePreferences(localStorage), {{ accent: '{valor}' }}));
        A.saveThemePreferences(localStorage, prefs);
        A.applyThemePreferences(prefs, document);
        return JSON.stringify(prefs);
      }} catch (e) {{ return 'ERRO: ' + e.message; }}
    }})()""")
    print(f"  o app aceitou ...... {aceito}", flush=True)

    pediu = valor.lower()
    pegou = pediu in str(aceito).lower()
    if not pegou:
        print("      ***NAO PEGOU*** — *a cor foi recusada pela validacao, e nao"
              " chegou a desenho nenhum.*", flush=True)

    # *Esperar o laco redesenhar com a cor nova.*
    time.sleep(1.0)

    cores = json.loads(ev("JSON.stringify(window.__lerCores())"))
    tinta = ev("JSON.stringify(window.__lerTinta())")
    tinta = json.loads(tinta) if tinta else None
    marca = cores["brand"].lower()
    uso = json.loads(ev(f"JSON.stringify(window.__ondeUsa('{marca}'))")) if marca else None

    print(f"  --brand ............ {cores['brand']}", flush=True)
    print(f"  --brand-active ..... {cores['brandActive']}", flush=True)
    print(f"  --brand-foreground . {cores['brandForeground']}", flush=True)
    print(f"  --base do tema ..... {cores['base']}", flush=True)
    print(f"  data-theme ......... html `{cores['temaNoHtml']}`  "
          f"body `{cores['temaNoBody']}`", flush=True)

    if tinta and not tinta.get("fechado") and tinta.get("tinta"):
        print(f"  O DESENHO .......... tinta {tinta['tinta']}  "
              f"media {tinta['media']}  espalhamento {tinta['espalhamento']}",
              flush=True)
        # ===================================================================
        # ***A PERGUNTA CENTRAL — e ela e' uma DISTANCIA, nao uma igualdade***
        # ===================================================================
        # *`#1ED760` e `#1fd761` sao a mesma cor escrita duas vezes.* *Um `===`
        # di-lo-ia diferente; *uma distancia de `2/765` di-lo-ia igual.*
        #
        # > ***"Comparar cores por texto e' comparar nomes. *E o que interessa
        # > e' a distancia entre elas."***
        # ===================================================================
        def canal(h, i):
            return int(h.lstrip("#")[i * 2:i * 2 + 2], 16)

        if marca.startswith("#") and len(marca) == 7:
            dist = sum(abs(canal(tinta["media"], i) - canal(marca, i)) for i in range(3))
            veredicto = ("ACOMPANHA" if dist <= 6 else
                         "QUASE" if dist <= 24 else "NAO ACOMPANHA")
            print(f"  >>> distancia media -> --brand ... {dist}/765  -> **{veredicto}**",
                  flush=True)
            # *E o espalhamento diz se a cor e' CHAPADA ou um gradiente.*
            # *Um gradiente de 30 graus de matiz da' um espalhamento alto.*
            print(f"  >>> a cor e' ... "
                  f"{'UM GRADIENTE (varia ao longo da volta)' if tinta['espalhamento'] > 60 else 'CHAPADA (uma cor so)'}"
                  f"  [espalhamento {tinta['espalhamento']}]", flush=True)
    else:
        print(f"  O DESENHO .......... *nao medido* ({tinta})", flush=True)

    if uso:
        props = ", ".join(f"{k}={v}" for k, v in sorted(uso["porPropriedade"].items()))
        print(f"  ONDE A MARCA E' USADA ... {uso['total']} sitios  [{props}]",
              flush=True)
        if uso["total"] == 0:
            print("      ***ZERO sitios: a cor existe na variavel e NAO e' usada"
                  " por elemento nenhum.***", flush=True)

    cap = cmd("Page.captureScreenshot", format="png")
    d = (cap.get("result") or {}).get("data")
    if d:
        nome = "a-cor-" + "".join(c for c in rotulo.split()[0] if c.isalnum())
        caminho = os.path.join(PASTA, f"{nome}.png")
        os.makedirs(PASTA, exist_ok=True)
        open(caminho, "wb").write(base64.b64decode(d))
        print(f"  print .............. {caminho} ({len(d) // 1024} KB)", flush=True)

    resultados.append({
        "rotulo": rotulo, "valor": valor, "aceito": aceito,
        "cores": cores, "tinta": tinta, "uso": uso,
    })

# ===========================================================================
# O RESUMO — *e a coluna que responde ao operador*
# ===========================================================================
print("\n" + "=" * 100, flush=True)
print("  RESUMO — *o app acompanha a cor?*", flush=True)
print("=" * 100, flush=True)
print(f"  {'cor pedida':<22} {'--brand':<9} {'media':<9} {'dist':>5} "
      f"{'espalha':>8} {'tinta':>7} {'sitios':>7}", flush=True)
print("  " + "-" * 84, flush=True)
for r in resultados:
    c = r["cores"]
    t = r["tinta"] or {}
    u = r["uso"] or {}
    tin = t.get("tinta", 0) if not t.get("fechado") else 0
    med = t.get("media", "-") if tin else "-"
    esp = t.get("espalhamento", "-") if tin else "-"
    br = c["brand"]
    # *A distancia, e nao o `===`.*
    if tin and br.startswith("#") and len(br) == 7 and med.startswith("#"):
        d = sum(abs(int(med.lstrip("#")[i * 2:i * 2 + 2], 16)
                    - int(br.lstrip("#")[i * 2:i * 2 + 2], 16)) for i in range(3))
        dst = str(d)
    else:
        dst = "-"
    print(f"  {r['rotulo']:<22} {br:<9} {med:<9} {dst:>5} {esp:>8} "
          f"{tin:>7} {u.get('total', 0):>7}", flush=True)
print("=" * 100, flush=True)
print("  dist = |diferenca| somada nos 3 canais (0..765). *<=6 e' a MESMA cor*", flush=True)
print("  espalha = distancia maxima dentro da tinta. *>60 e' gradiente, nao cor chapada*", flush=True)
print("=" * 100, flush=True)
print("\n  ***A galeria dos doze temas — *a segunda metade da pergunta.*", flush=True)
print("  *Ela troca o FUNDO (`--base`), e a marca e' escolhida a' parte.* ***", flush=True)
print("=" * 100, flush=True)

ws.close()
