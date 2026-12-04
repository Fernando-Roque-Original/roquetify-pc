"""O `#1525` — *as tres camadas do fundo da vitrine, e de onde vem cada cor.*

=============================================================================
A INTUICAO DO OPERADOR, palavra por palavra
=============================================================================
    > ### ***"tem o thema que muda o app que e' o outro nao o dos botoes e se
    > ### nao me engano o fundo da vitrine e' uma mistura desse com a capa da
    > ### musica algo assim"***

***E ele esta' certo nas TRES partes.*** *Vou medir cada uma:*

    «tem o thema que muda o app que e' o outro nao o dos botoes»
        -> o tema (`data-theme`) e o destaque (`--brand`) sao DOIS controlos
        -> este e' o `--base` / `--raised` / `--highlight`

    «o fundo da vitrine e' uma mistura desse com a capa»
        -> sao **TRES** camadas, e nao duas

=============================================================================
AS TRES CAMADAS — *lidas do CSS e do `vitrine.mjs`*
=============================================================================
    1. `.vitrine-fundo`        `background: var(--base)`     <- O TEMA
       `.vitrine-fundo img`    a capa, `blur(60px) brightness(.55)`
                                                        <- A CAPA DA MUSICA
    2. `.vitrine::before`      um gradiente de `--base` a transparente
                                                        <- O TEMA, outra vez
    3. `.vitrine-campo`        um `<canvas>` de `64x64` esticado,
                               `blur(48px) saturate(1.6)`, `opacity .55`
                                                        <- A PALETA DA CAPA,
                                                           *animada pelo audio*

> ### ***"Ele disse «uma mistura desse com a capa». *Sao tres, e duas delas
> ### sao a capa — *uma estatica e uma a mexer-se."***

=============================================================================
E A VARIAVEL MORTA — *o achado que isto foi procurar*
=============================================================================
`src/vitrine.mjs:150-154`

    const cor = typeof item?.tone === 'string' && /^#[0-9a-f]{3,8}$/i.test(item.tone)
      ? item.tone : '';
    if (cor) raiz.style.setProperty('--vitrine-tom', cor);
    else raiz.style.removeProperty('--vitrine-tom');

***E `--vitrine-tom` NAO E' LIDO POR NINGUEM.*** *Medido:*

    `grep -oh '\\-\\-vitrine-[a-z-]*' styles.css src/*.mjs | sort -u`
    ->  ** `--vitrine-tom` **   *uma linha, e e' a que a ESCREVE.*

***Nem o `styles.css` nem nenhum `.mjs` a le'.*** *O comentario acima dela diz
«A cor da fonte entra como variavel — o CSS usa no gradiente» — *e o CSS **nao
a usa**.*

> ### ***"E' uma cor calculada, escrita no `style` do elemento, e deitada fora.
> ### *O `#192` ao contrario: *o valor chega ao destino e o destino nao o le'."***

=============================================================================
O QUE ESTA SONDA MEDE
=============================================================================
*Para cada uma das tres camadas, e para varios temas e destaques:*

    (1) a cor COMPUTADA de cada camada — *o que se ve', e nao o que se declara*
    (2) o `--vitrine-tom` que o `vitrine.mjs` escreveu — *e se ele aparece em
        algum sitio do desenho*
    (3) o `tone` da faixa — *a cor de onde o `--vitrine-tom` veio*

***E a pergunta que responde ao operador:*** *«que cor e' esta, e quem manda
nela?» — *camada por camada, com numero.*

USO:
    cd APP && node server.mjs
    cd APP && python sondas/as-tres-camadas-do-fundo.py
"""

import json
import os
import sys
import threading
import time
import urllib.request

from websocket import create_connection

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")

print("=" * 100, flush=True)
print("  O `#1525` — *as tres camadas do fundo da vitrine*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
if aba is None:
    print("  NAO HA' ABA.", flush=True)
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


print("\n--- O INSTRUMENTO ---", flush=True)
print(f"  a pagina diz que 1+1 = {ev('1+1')}", flush=True)

# ===========================================================================
# A ABERTURA DA VITRINE — *sem ela, as tres camadas medem `0`*
# ===========================================================================
# ***E o `0` de uma vitrine fechada le-se como «nao pinta nada».***
# *Ja' me enganou uma vez nesta sessao.*
# ===========================================================================
aberta = ev("""(() => {
  const v = document.querySelector('.vitrine');
  if (!v) return 'sem vitrine';
  const b = document.getElementById('vitrine-toggle');
  if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
  return 'ok';
})()""")
time.sleep(1.5)
largura = ev("(() => { const v = document.querySelector('.vitrine'); return v ? Math.round(v.getBoundingClientRect().width) : 0; })()")
print(f"  a vitrine ....... {largura} px de largura", flush=True)
if not largura:
    print("  ***A VITRINE NAO ABRIU.*** *Nada disto mede nada.*", flush=True)
    sys.exit(1)

# ===========================================================================
# A LEITURA DAS TRES CAMADAS
# ===========================================================================
ev(r"""(() => {
  window.__lerCamadas = () => {
    const raiz = document.documentElement;
    const v = (nome) => getComputedStyle(raiz).getPropertyValue(nome).trim();
    const vitrine = document.querySelector('.vitrine');
    const fundo = document.querySelector('.vitrine-fundo');
    const img = document.querySelector('.vitrine-fundo img');
    const campo = document.querySelector('.vitrine-campo');
    const s = (el) => { try { return el ? getComputedStyle(el) : null; } catch (e) { return null; } };
    const sf = s(fundo), si = s(img), sc = s(campo), sv = s(vitrine);

    // ***O `--vitrine-tom` — e ele e' escrito no `.vitrine` ou num antepassado?***
    // *Procuro-o em TODA a cadeia, e nao so' na raiz.*
    let donoDoTom = '(ninguem)';
    let el = vitrine;
    while (el) {
      const t = el.style && el.style.getPropertyValue('--vitrine-tom');
      if (t) { donoDoTom = (el.className || el.tagName) + ' -> ' + t.trim(); break; }
      el = el.parentElement;
    }

    return {
      // As variaveis do TEMA
      base: v('--base'), raised: v('--raised'), highlight: v('--highlight'),
      brand: v('--brand'),
      tema: raiz.dataset.theme || '(nenhum)',
      campoLigado: document.body.dataset.campo || '(nenhum)',
      // *** A CAMADA 1 *** — o tema + a capa
      c1_fundo_bg: sf ? sf.backgroundColor : null,
      c1_capa_filtro: si ? si.filter : null,
      c1_capa_opacidade: si ? si.opacity : null,
      c1_capa_visivel: img ? !img.hidden : null,
      // *** A CAMADA 2 *** — o gradiente do tema
      c2_gradiente: sv ? sv.backgroundImage.slice(0, 200) : null,
      // *** A CAMADA 3 *** — o campo fluido (a paleta da capa, a mexer)
      c3_opacidade: sc ? sc.opacity : null,
      c3_filtro: sc ? sc.filter : null,
      c3_w: campo ? campo.width : null,
      c3_css_w: campo ? Math.round(campo.getBoundingClientRect().width) : null,
      // A VARIAVEL MORTA
      vitrineTom: donoDoTom,
      vitrineTomNaRaiz: v('--vitrine-tom') || '(vazio)',
    };
  };
  return 'ok';
})()""")

# ===========================================================================
# A VARREdura — *o tema muda a camada 1 e 2, e a capa muda a camada 3*
# ===========================================================================
TEMAS = ["dark", "black", "hazy", "paper", "galaxy", "wine"]

print("\n" + "=" * 100, flush=True)
print("  AS TRES CAMADAS, tema por tema", flush=True)
print("=" * 100, flush=True)
print(f"  {'tema':<10} {'--base':<9} {'C1 fundo':<20} {'--vitrine-tom':<22} "
      f"{'C3 largura':>10}", flush=True)
print("  " + "-" * 94, flush=True)

linhas = []
for tema in TEMAS:
    ev(f"""(() => {{
      const A = globalThis.RoquetifyAppearance;
      const prefs = A.normalizeThemePreferences(
        Object.assign(A.loadThemePreferences(localStorage), {{ theme: '{tema}' }}));
      A.saveThemePreferences(localStorage, prefs);
      A.applyThemePreferences(prefs, document);
      return 'ok';
    }})()""")
    time.sleep(0.9)
    c = json.loads(ev("JSON.stringify(window.__lerCamadas())"))
    linhas.append((tema, c))
    tom = c["vitrineTom"]
    print(f"  {c['tema']:<10} {c['base']:<9} {str(c['c1_fundo_bg']):<20} "
          f"{tom[:21]:<22} {str(c['c3_css_w']):>10}", flush=True)

# ===========================================================================
# A PROVA DA VARIAVEL MORTA
# ===========================================================================
print("\n" + "=" * 100, flush=True)
print("  A VARIAVEL MORTA — *o `--vitrine-tom`*", flush=True)
print("=" * 100, flush=True)
c = linhas[-1][1]
print(f"  o que o `vitrine.mjs` escreveu ...... {c['vitrineTom']}", flush=True)
print(f"  o que se le' na raiz ................ {c['vitrineTomNaRaiz']}", flush=True)
noCss = ev("""(() => {
  let usa = 0;
  for (const s of document.styleSheets) {
    let regras; try { regras = s.cssRules; } catch (e) { continue; }
    for (const r of regras) {
      if (r.cssText && r.cssText.includes('--vitrine-tom')) usa++;
    }
  }
  return usa;
})()""")
print(f"  regras de CSS que a mencionam ....... {noCss}", flush=True)
if noCss == 0:
    print("  >>> ***ZERO regras.*** *A variavel e' escrita e nunca lida —", flush=True)
    print("      *a cor que ela carrega nao chega a pixel nenhum.*", flush=True)

# ===========================================================================
# E A COR COMPUTADA POR CAMADA — *o que se ve', ao fim das tres*
# ===========================================================================
print("\n" + "=" * 100, flush=True)
print("  AS CAMADAS, uma por uma — *no ultimo tema medido*", flush=True)
print("=" * 100, flush=True)
c = linhas[-1][1]
print(f"  CAMADA 1  `.vitrine-fundo`", flush=True)
print(f"      fundo (do TEMA) .......... {c['c1_fundo_bg']}   <- `var(--base)`", flush=True)
print(f"      a capa, filtro ........... {c['c1_capa_filtro']}", flush=True)
print(f"      a capa, opacidade ........ {c['c1_capa_opacidade']}", flush=True)
print(f"      a capa esta' visivel? .... {c['c1_capa_visivel']}", flush=True)
print(f"\n  CAMADA 2  `.vitrine::before`", flush=True)
print(f"      {c['c2_gradiente']}", flush=True)
print(f"\n  CAMADA 3  `.vitrine-campo`  (o canvas fluido)", flush=True)
print(f"      opacidade ................ {c['c3_opacidade']}", flush=True)
print(f"      filtro ................... {c['c3_filtro']}", flush=True)
print(f"      buffer ................... {c['c3_w']}x{c['c3_w']} esticado para {c['c3_css_w']}", flush=True)

print("\n" + "=" * 100, flush=True)
print("  RESUMO — *a que o operador chamou «uma mistura desse com a capa»*", flush=True)
print("=" * 100, flush=True)
print("  camada              quem manda na cor          muda com o tema?", flush=True)
print("  ------------------------------------------------------------------", flush=True)
print("  1 `.vitrine-fundo`  o TEMA (`--base`)          SIM", flush=True)
print("                      + a CAPA (blur 60px)", flush=True)
print("  2 `.vitrine::before` o TEMA (`--base`)         SIM", flush=True)
print("  3 `.vitrine-campo`   a PALETA DA CAPA          NAO — so' com a faixa", flush=True)
print("                      (`lerAsCoresDaCapa`)", flush=True)
print("  ------------------------------------------------------------------", flush=True)
print("  ***E o `--vitrine-tom` nao manda em nenhuma delas.***", flush=True)
print("=" * 100, flush=True)

ws.close()
