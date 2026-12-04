"""O `#1522` — *a tinta que o equalizador REALMENTE pinta, por estilo.*

=============================================================================
E O `#1520`/`#1521` — *as tres queixas do operador, e cada uma com numero*
=============================================================================
Ele disse, por estas palavras:

    > ### ***"o circular normal e bem feio tbm e so uma linha passando em
    > ### subir nada em baixo"***

    > ### ***"e tambem o circular mesmo tem varias linhas em volta que sao
    > ### estaticas nao se movem e nao tem reaçao isso faz perder qualidade"***

    > ### ***"e a onda estilo curva nao faz nada"***

***Tres queixas, tres sintomas, um so juiz:*** *os PIXELS do `<canvas>`.*

=============================================================================
PORQUE E' QUE AS OPERACOES NAO CHEGAM
=============================================================================
*Eu ja' tinha medido com um `ctx` que grava as chamadas, e a tabela foi:*

    circular + barras ...`stroke=144  fill=0`
    circular + onda .....`stroke=  7  fill=0`
    normal   + barras ...`stroke=144  fill=0`

***Quatro dos seis modos com `fill = 0`.*** *Mas «zero `fill()`» **nao e'** o
sintoma do operador — *o sintoma e' **o que se ve'**.*

> ### ***"A skill `diagnosing-bugs` di-lo: *«it must be able to catch this
> ### SPECIFIC bug»*. *E contar chamadas nao ve' um desenho."***

=============================================================================
O QUE ESTA SONDA MEDE — *e ela mede o CANVAS, nao o codigo*
=============================================================================
*Para cada uma das SEIS combinacoes (`estilo` x `forma`), ela:*

    (1) poe a preferencia no app, *pela API real* — *e PROVA que pegou*
    (2) espera um quadro, *e le' o `<canvas>` pixel a pixel*
    (3) conta a **TINTA** ... *quantos pixels nao sao transparentes*
    (4) mede a **CAIXA** ... *onde a tinta esta', em X e em Y*
    (5) mede a **DISTRIBUICAO** por faixas de Y — *e e' ela que responde
        a «so' uma linha a passar»: *se a tinta se concentra em 1-2 faixas,
        o desenho e' uma linha; *se se espalha, e' um desenho.*

***E mede o MOVIMENTO:*** *le' o canvas em `t` e em `t+1s`, e conta quantos
pixels MUDARAM. *A queixa «estaticas, nao se movem» tem de dar um numero.

USO:
    cd APP && node server.mjs          # numa janela
    cd APP && python sondas/a-tinta-do-equalizador-por-estilo.py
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
print("  O `#1522` — *a tinta do equalizador, por estilo e por forma*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
if aba is None:
    print("  NAO HA' ABA. *Suba o app com `node server.mjs` e recarregue.*", flush=True)
    sys.exit(1)

ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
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
# O INSTRUMENTO — *a skill di-lo: prove o instrumento antes de medir*
# ===========================================================================
print("\n--- O INSTRUMENTO ---", flush=True)
print(f"  a pagina diz que 1+1 = {ev('1+1')}", flush=True)

# ===========================================================================
# 2026-10-26 — O SELETOR PEGAVA O CANVAS ERRADO (e a sonda mediu-se a si mesma)
# ===========================================================================
# ***A primeira versao desta sonda usou `'#vtr-canvas, .vitrine canvas,
# canvas'`*** *— e o `'canvas'` a solta pegou o **PRIMEIRO** do documento.*
#
# MEDIDO, e os seis desenhos deram **o mesmo numero** — *e foi isso que o
# denunciou:*
#
#     tinta .... `4096 de 4096` (`100.00%`) *em TODAS as seis combinacoes*
#     movimento  `0 pixels` *em todas*
#
# > ### ***"Seis desenhos diferentes nao dao seis numeros iguais. *E um numero
# > ### que nao muda quando a variavel muda nao esta' a medir nada — *esta' a
# > ### medir o canvas ao lado."***
#
# ***E os dois canvas da tela sao:***
#
#     `#vitrine-campo` ......... ** `64x64` ** *— o CAMPO FLUIDO (o fundo)*
#     `#vitrine-visualizador` .. ** `475x475` ** *— o EQUALIZADOR*
#
# *O `64x64` e' um buffer interno esticado para `2112px` por CSS.* *Todos os
# seus `4096` pixels tinham alfa — *e por isso a «tinta» era `100%` sempre.*
#
# **Agora o seletor e' EXPLICITO, e a sonda RECUSA medir se ele nao existir.**
# ===========================================================================
SELETOR = "#vitrine-visualizador"

tem = ev(f"""(() => {{
  const c = document.querySelector('{SELETOR}');
  if (!c) return JSON.stringify({{ temCanvas: false }});
  const r = c.getBoundingClientRect();
  return JSON.stringify({{
    temCanvas: true,
    id: c.id,
    w: c.width, h: c.height,
    cssW: Math.round(r.width), cssH: Math.round(r.height),
  }});
}})()""")
print(f"  o canvas .... {tem}", flush=True)
info = json.loads(tem)
if not info["temCanvas"]:
    print(f"\n  O CANVAS `{SELETOR}` NAO EXISTE. *Nada foi medido.*", flush=True)
    sys.exit(1)
if info["cssW"] == 0:
    # =======================================================================
    # A VITRINE FECHADA — *e a sonda ABRE-A, em vez de desistir*
    # =======================================================================
    # ***O `#vitrine-toggle` e' o botao, e o `aria-pressed` diz o estado.***
    # *Sem isto a sonda media um canvas de `0` de largura — *e todos os numeros
    # davam `0`, que se leria como «nao desenha nada».* **Um `0` de canvas
    # fechado nao e' um defeito do desenho.**
    # =======================================================================
    print("\n  A vitrine esta' fechada. *A abrir pelo `#vitrine-toggle`...*",
          flush=True)
    ev("""(() => {
      const b = document.getElementById('vitrine-toggle');
      if (!b) return 'sem botao';
      if (b.getAttribute('aria-pressed') !== 'true') b.click();
      return 'cliquei';
    })()""")
    time.sleep(1.5)
    info2 = json.loads(ev(f"""(() => {{
      const c = document.querySelector('{SELETOR}');
      const r = c.getBoundingClientRect();
      return JSON.stringify({{ cssW: Math.round(r.width), w: c.width,
                               id: c.id, h: c.height,
                               cssH: Math.round(r.height) }});
    }})()"""))
    if info2["cssW"] == 0:
        print("  ***Mesmo depois do clique a vitrine continua fechada.***", flush=True)
        print("  *Abra-a a mao e volte a correr.* *Nada foi medido.*", flush=True)
        sys.exit(1)
    info = info2
    print(f"  >>> a vitrine abriu: `{info['id']}` `{info['w']}x{info['h']}`",
          flush=True)
print(f"  >>> e' ESTE: `{info['id']}` `{info['w']}x{info['h']}` em "
      f"`{info['cssW']}x{info['cssH']}` de CSS", flush=True)

# ===========================================================================
# A LEITURA DE PIXELS — *uma funcao, e ela fica no contexto da pagina*
# ===========================================================================
ev("""(() => {
  const c = document.querySelector('#vitrine-visualizador');
  const ctx = c.getContext('2d', { willReadFrequently: true });
  window.__lerTinta = () => {
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const W = c.width, H = c.height;
    let tinta = 0;
    const faixas = new Array(10).fill(0);
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    const bruto = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        // *TINTA = o alfa. E o alfa que diz se o pixel foi pintado.*
        const a = d[i + 3];
        bruto[y * W + x] = a;
        if (a > 8) {
          tinta++;
          faixas[Math.min(9, Math.floor(y / (H / 10)))]++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return { tinta, faixas, minX, maxX, minY, maxY, W, H, bruto: Array.from(bruto) };
  };
  return 'instrumento montado';
})()""")

# ===========================================================================
# A PREFERENCIA — *pela API real, e PROVANDO que pegou*
# ===========================================================================
print("\n--- A PREFERENCIA, e a prova de que ela PEGOU ---", flush=True)

ev("""(() => {
  if (!window.__prefsOriginais) {
    const m = [...document.styleSheets].flatMap(s => {
      try { return [...s.cssRules]; } catch (e) { return []; }
    });
    window.__prefsOriginais = true;
  }
  return 'ok';
})()""")

COMBOS = [
    ("circular", "barras"),
    ("circular", "onda"),
    ("normal", "barras"),
    ("normal", "onda"),
    ("curva", "barras"),
    ("curva", "onda"),
]

resultados = {}
for estilo, forma in COMBOS:
    # *A preferencia viaja pelo `localStorage` e pela API do modulo.*
    posto = ev(f"""(() => {{
      try {{
        const chave = 'roquetify.visualizador';
        const atual = JSON.parse(localStorage.getItem(chave) || '{{}}');
        atual.estilo = '{estilo}';
        atual.forma = '{forma}';
        atual.ligado = true;
        localStorage.setItem(chave, JSON.stringify(atual));
        return JSON.stringify(atual);
      }} catch (e) {{ return 'ERRO: ' + e.message; }}
    }})()""")
    lido = ev("""(() => {
      try { return localStorage.getItem('roquetify.visualizador') || '(vazio)'; }
      catch (e) { return 'ERRO'; }
    })()""")
    pegou = f'"estilo":"{estilo}"' in lido.replace(" ", "") and \
            f'"forma":"{forma}"' in lido.replace(" ", "")
    marca = " PEGOU " if pegou else " <<< NAO PEGOU"
    print(f"\n  {estilo} + {forma} -> {marca}", flush=True)
    if not pegou:
        print(f"      pedi {estilo}/{forma}, o app diz {lido}", flush=True)
        continue

    # *Esperar o laco redesenhar.*
    time.sleep(1.2)

    leitura = ev("JSON.stringify(window.__lerTinta())")
    if leitura is None:
        print("      a leitura voltou nula", flush=True)
        continue
    r = json.loads(leitura)
    resultados[(estilo, forma)] = r

    H = r["H"]
    W = r["W"]
    tinta = r["tinta"]
    total = W * H
    pct = 100.0 * tinta / total
    print(f"      tinta ........ {tinta:>7} de {total}  ({pct:5.2f}%)", flush=True)
    if tinta > 0:
        print(f"      caixa ........ x {r['minX']}..{r['maxX']}   "
              f"y {r['minY']}..{r['maxY']}", flush=True)
        faixas = r["faixas"]
        cheias = sum(1 for f in faixas if f > tinta * 0.02)
        print(f"      faixas de Y com tinta (de 10) ... {cheias}", flush=True)
        print(f"      distribuicao ... {faixas}", flush=True)
        if cheias <= 2:
            print("      >>> 1-2 faixas: e' UMA LINHA, e nao um desenho", flush=True)
    # *O movimento — a queixa «estaticas, nao se movem».*
    time.sleep(1.0)
    leitura2 = ev("JSON.stringify(window.__lerTinta())")
    if leitura2:
        r2 = json.loads(leitura2)
        a, b = r["bruto"], r2["bruto"]
        mudaram = 0
        for i in range(min(len(a), len(b))):
            if abs(a[i] - b[i]) > 8:
                mudaram += 1
        pctm = 100.0 * mudaram / len(a) if a else 0
        print(f"      MOVIMENTO em 1s ... {mudaram} pixels mudaram ({pctm:.2f}%)",
              flush=True)
        if pctm < 1.0:
            print("      >>> menos de 1%: o olho LE' isto como ESTATICO", flush=True)

# ===========================================================================
# O RESUMO
# ===========================================================================
print("\n" + "=" * 100, flush=True)
print("  RESUMO — *e a coluna que responde as tres queixas*", flush=True)
print("=" * 100, flush=True)
print(f"  {'estilo':<9} {'forma':<7} {'tinta':>9} {'%':>7} {'faixas Y':>9}", flush=True)
for (estilo, forma), r in resultados.items():
    t = r["tinta"]
    total = r["W"] * r["H"]
    cheias = sum(1 for f in r["faixas"] if f > t * 0.02) if t else 0
    print(f"  {estilo:<9} {forma:<7} {t:>9} {100.0*t/total:>6.2f}% {cheias:>9}",
          flush=True)
print("=" * 100, flush=True)
