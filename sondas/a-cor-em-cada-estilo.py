"""O `#1523b` — *a cor do tema, estilo por estilo: onde ela chega e onde nao.*

=============================================================================
A PERGUNTA, e porque e' que ela nao se responde de uma vez
=============================================================================
A sonda `o-que-a-cor-do-tema-muda.py` respondeu a PRIMEIRA metade:

    MEDIDO: a tinta do desenho fica a **1..3** de **765** do `--brand`,
    em cinco cores diferentes  ->  **o app acompanha a cor.**

***Mas ela mediu UMA combinacao: `curva` + `onda`*** — *que era a que estava
posta. E o codigo tem `SEIS`.*

=============================================================================
E O DEFEITO QUE ISTO PROCURA — *lido no codigo, e ainda NAO medido*
=============================================================================
`src/visualizador-desenho.mjs:1155`

    const corDaBarra = (indice) => {
      if (!circular) return cor;          // <-- a cor do tema
      ...
      const hue = 340 - 20 * progress;    // <-- ROSA, escrito a mao
      return `hsl(${hue.toFixed(0)} 85% ${...}%)`;
    };

***A primeira linha devolve a cor do tema. A ultima devolve rosa.***
*A condicao e' `circular` — *logo no `circular` a cor do tema **e' deitada
fora**, e entra um rosa que nenhum tema tem.*

> ### ***"Se isto for verdade, entao o `circular` e' o UNICO dos tres estilos
> ### que NAO acompanha o tema — *e os outros dois acompanham."***
>
> ### ***E a prediccao e' falsificavel:*** *troco a cor com o estilo em
> ### `circular`, e a tinta **nao se mexe**; troco com o estilo em `normal`,
> ### e a tinta **segue**.*

=============================================================================
A MATRIZ — *3 estilos x 2 formas x 3 cores = 18 medidas*
=============================================================================
Para cada celula:

    (1) ponho `estilo` e `forma` pela API real do app, *e PROVO que pegou*
    (2) ponho a cor pela API do tema, *e PROVO que pegou*
    (3) espero, e leio a tinta do canvas — *a media, sem quantizar*
    (4) comparo a media com o `--brand` por DISTANCIA (0..765)

***E o veredicto e' por celula, e nao por sonda.*** *Uma media que nao muda
quando a cor muda e' a assinatura de um valor escrito a mao.*

USO:
    cd APP && node server.mjs
    cd APP && python sondas/a-cor-em-cada-estilo.py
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

print("=" * 104, flush=True)
print("  O `#1523b` — *a cor do tema, em cada estilo*", flush=True)
print("=" * 104, flush=True)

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


print("\n--- O INSTRUMENTO ---", flush=True)
print(f"  a pagina diz que 1+1 = {ev('1+1')}", flush=True)

# ===========================================================================
# AS DUAS LEITURAS — *a cor pedida, e a cor pintada*
# ===========================================================================
ev(r"""(() => {
  window.__corPintada = () => {
    const c = document.querySelector('#vitrine-visualizador');
    if (!c || !c.getContext) return null;
    const r = c.getBoundingClientRect();
    if (Math.round(r.width) === 0) return { fechado: true };
    const ctx = c.getContext('2d', { willReadFrequently: true });
    let d;
    try { d = ctx.getImageData(0, 0, c.width, c.height).data; }
    catch (e) { return { erro: String(e).slice(0, 60) }; }
    let tinta = 0, r0 = 0, g0 = 0, b0 = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] <= 8) continue;
      tinta++; r0 += d[i]; g0 += d[i + 1]; b0 += d[i + 2];
    }
    if (!tinta) return { tinta: 0 };
    return {
      tinta,
      media: '#' + [r0, g0, b0].map((s) =>
        Math.round(s / tinta).toString(16).padStart(2, '0')).join(''),
    };
  };
  return 'ok';
})()""")

CORES = [("verde", "green"), ("azul", "blue"), ("ambar", "amber")]
ESTILOS = [("circular", "barras"), ("circular", "onda"),
           ("normal", "barras"), ("normal", "onda"),
           ("curva", "barras"), ("curva", "onda")]


def dist(a, b):
    if not (a and b and a.startswith("#") and b.startswith("#") and len(a) == 7 and len(b) == 7):
        return None
    return sum(abs(int(a.lstrip("#")[i * 2:i * 2 + 2], 16)
                   - int(b.lstrip("#")[i * 2:i * 2 + 2], 16)) for i in range(3))


# ===========================================================================
# A PREFERENCIA DO VISUALIZADOR — *e ela tem a sua propria chave*
# ===========================================================================
# ***A sonda anterior so' mexia na cor, e nao no estilo.*** *Agora mexe nos
# dois — *e a chave do visualizador e' outra, e eu tenho de a achar antes de a
# escrever.* *Escrever numa chave que o app nao le' e' o defeito do «nao pegou»
# que ja' custou uma sessao.*
# ===========================================================================
CHAVES = ev("""JSON.stringify(Object.keys(localStorage)
  .filter((k) => /visual|equaliz|pref/i.test(k)))""")
print(f"\n  as chaves do storage que falam do visualizador: {CHAVES}", flush=True)

matriz = {}
print("\n" + "=" * 104, flush=True)
print("  A MATRIZ — *6 combinacoes x 3 cores*", flush=True)
print("=" * 104, flush=True)

for estilo, forma in ESTILOS:
    print("\n" + "-" * 104, flush=True)
    print(f"  ESTILO `{estilo}` + FORMA `{forma}`", flush=True)
    print("-" * 104, flush=True)

    # *O estado do visualizador, posto e PROVADO.*
    posto = ev(f"""(() => {{
      try {{
        const chave = 'roquetify.visualizador';
        const atual = JSON.parse(localStorage.getItem(chave) || '{{}}');
        atual.estilo = '{estilo}'; atual.forma = '{forma}'; atual.ligado = true;
        localStorage.setItem(chave, JSON.stringify(atual));
        // ***E o `body` tem de acompanhar*** - *e' ele que o CSS e o desenho
        // leem. *Sem isto meco o que la' estava, e nao o que pedi.*
        document.body.dataset.estiloVisual = '{estilo}';
        return JSON.stringify(JSON.parse(localStorage.getItem(chave)));
      }} catch (e) {{ return 'ERRO: ' + e.message; }}
    }})()""")
    print(f"    pedi {estilo}/{forma} -> gravado {posto}", flush=True)

    for rotulo, valor in CORES:
        aceito = ev(f"""(() => {{
          try {{
            const A = globalThis.RoquetifyAppearance;
            const prefs = A.normalizeThemePreferences(
              Object.assign(A.loadThemePreferences(localStorage), {{ accent: '{valor}' }}));
            A.saveThemePreferences(localStorage, prefs);
            A.applyThemePreferences(prefs, document);
            return JSON.stringify(prefs);
          }} catch (e) {{ return 'ERRO: ' + e.message; }}
        }})()""")
        time.sleep(0.9)
        c = json.loads(aceito) if aceito.startswith("{") else {}
        marca = c.get("accent", "?")
        # *O `--brand` a serio, do sitio onde o app o escreve.*
        brand = ev("getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()")
        t = ev("JSON.stringify(window.__corPintada())")
        t = json.loads(t) if t else {}
        med = t.get("media", "-")
        d = dist(med, brand)
        matriz[(estilo, forma, rotulo)] = (med, d, t.get("tinta", 0))
        sinal = ("  OK  " if d is not None and d <= 8 else
                 " >>>>> " if d is not None else "   ?   ")
        print(f"      {rotulo:<6} --brand {brand:<8} tinta {med:<8} "
              f"dist {str(d):>4}  tinta {t.get('tinta', 0):>6}{sinal}", flush=True)

# ===========================================================================
# O RESUMO — *e a coluna que denuncia a cor escrita a mao*
# ===========================================================================
print("\n" + "=" * 104, flush=True)
print("  RESUMO — *a tinta segue o `--brand`, em cada combinacao?*", flush=True)
print("=" * 104, flush=True)
print(f"  {'estilo':<10} {'forma':<8} {'verde':<9} {'azul':<9} {'ambar':<9} "
      f"{'segue?':<10} {'muda com a cor?':<16}", flush=True)
print("  " + "-" * 100, flush=True)

for estilo, forma in ESTILOS:
    meds = [matriz[(estilo, forma, r)][0] for r, _ in CORES]
    dists = [matriz[(estilo, forma, r)][1] for r, _ in CORES]
    segue = all(d is not None and d <= 8 for d in dists)
    # ***A segunda coluna e' a que apanha o valor escrito a mao.***
    # *Se a cor pedida muda e a tinta nao, a tinta nao vem da cor.*
    unicas = len(set(meds))
    muda = "SIM" if unicas == 3 else f"NAO ({unicas} valor)"
    print(f"  {estilo:<10} {forma:<8} {meds[0]:<9} {meds[1]:<9} {meds[2]:<9} "
          f"{'SIM' if segue else 'NAO':<10} {muda:<16}", flush=True)

print("  " + "-" * 100, flush=True)
print("  segue? = a distancia media->--brand e' <=8 nas tres cores", flush=True)
print("  muda com a cor? = as tres tintas sao DIFERENTES entre si", flush=True)
print("  ***Uma linha com `muda com a cor? = NAO` tem uma cor escrita a mao.***", flush=True)
print("=" * 104, flush=True)

ws.close()
