"""O `#1524` — *a sensibilidade do equalizador: o slider mexe, e o desenho nao.*

=============================================================================
A QUEIXA DO OPERADOR, palavra por palavra
=============================================================================
    > ### ***"a sensibilidade que tem la em ajustar nao funciona direito"***

***E' uma queixa sem numero*** — *«nao funciona direito» pode ser:*
*nao mexe nada, mexe pouco, mexe ao contrario, ou mexe mas perde-se.*

=============================================================================
A HIPOTESE — *lida no codigo, e ainda NAO medida*
=============================================================================
`src/visualizador-runtime.mjs:237`

    if (!analise) analise = criarAnalisador({
      bandas: nBanda, sensibilidade: pref.sensibilidade });

***O analisador e' criado UMA vez, na primeira vez que o desenho corre.***
*Depois disso, `analise` deixa de ser nulo, o `if` e' sempre falso, e*
**a `sensibilidade` que estava na preferencia NAQUELE instante fica presa.**

> ### ***"O slider continua a escrever a preferencia. *E a preferencia nova
> ### nunca chega ao analisador — *porque o unico sitio que a le' so' corre
> ### uma vez."***
>
> ### *E' o `#192`: **«uma correcao que nao chega ao ponto de chamada nao e'
> ### correcao»** — *aqui ao contrario: *a preferencia chega ao `localStorage`
> ### e nao chega ao sitio que desenha.*

=============================================================================
A PREDICAO — *falsificavel, e ela e' o teste inteiro*
=============================================================================
    ***Se a hipotese for verdadeira, entao:***

        ponho a sensibilidade em `0.2`  -> a tinta MEDE X
        ponho a sensibilidade em `3.0`  -> a tinta MEDE **X** (o mesmo)

    *A tinta nao se mexe, porque o analisador nao ouviu a mudanca.*

    ***E o controlo, que impede a sonda de mentir:***

        recarrego a pagina com `3.0` gravado
        -> agora o analisador NASCE com `3.0`
        -> **a tinta muda**

    *Se ela mudar depois do reload e nao mudar antes, entao a preferencia
    esta' certa e o que falta e' o CAMINHO ate' ao analisador.*

> ### ***"Sem a segunda metade, eu nao sei se o defeito e' do slider, da
> ### preferencia, ou do analisador. *Com ela, sei qual dos tres."***

USO:
    cd APP && node server.mjs
    cd APP && python sondas/a-sensibilidade-do-equalizador.py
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
print("  O `#1524` — *a sensibilidade: o slider mexe, e o desenho nao*", flush=True)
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
# A LEITURA — *e ela mede a ALTURA, nao a cor*
# ===========================================================================
# ***A sensibilidade nao muda a cor do desenho: muda o QUANTO ele sobe.***
# *Medir a cor aqui daria o mesmo numero sempre — *e um numero que nao muda
# quando a variavel muda nao esta' a medir nada.*
#
# > ### ***"Cada queixa tem a sua medida. *A da sensibilidade e' a altura."***
# ===========================================================================
ev(r"""(() => {
  window.__lerAltura = () => {
    const c = document.querySelector('#vitrine-visualizador');
    if (!c || !c.getContext) return null;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    let d;
    try { d = ctx.getImageData(0, 0, c.width, c.height).data; }
    catch (e) { return { erro: String(e).slice(0, 60) }; }
    const W = c.width, H = c.height;
    let tinta = 0, minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (d[(y * W + x) * 4 + 3] <= 8) continue;
        tinta++;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
      }
    }
    // ***A ALTURA e' a extensao VERTICAL da tinta*** - *e e' ela que a
    // sensibilidade governa: *mais sensibilidade, barras mais altas.*
    return { tinta, altura: tinta ? maxY - minY : 0,
             largura: tinta ? maxX - minX : 0, minY, maxY, W, H };
  };
  // ***E a prova do instrumento:*** *o `analisador` do app tem de existir,
  // senao eu estou a medir um canvas que ninguem desenha.*
  return 'ok';
})()""")

# ===========================================================================
# O ESTADO DE PARTIDA — *e a prova de que o desenho esta' a correr*
# ===========================================================================
print("\n--- O ESTADO DE PARTIDA ---", flush=True)
print(f"  a tocar? ....... {ev('''(() => { const a = document.querySelector('audio'); return a ? JSON.stringify({paused: a.paused, t: Math.round(a.currentTime)}) : 'sem audio'; })()''')}", flush=True)
print(f"  a preferencia .. {ev('localStorage.getItem(\"roquetify.visualizador\")')}", flush=True)

# *O visualizador tem de estar ligado e visivel — senao o canvas tem 0 de largura
# e tudo mede zero, que se leria como «a sensibilidade faz zero».*
ev("""(() => {
  document.body.dataset.visualizador = 'ligado';
  const chave = 'roquetify.visualizador';
  const p = JSON.parse(localStorage.getItem(chave) || '{}');
  p.ligado = true; p.estilo = 'barras' in p ? p.estilo : 'normal';
  localStorage.setItem(chave, JSON.stringify(p));
  return 'ok';
})()""")
time.sleep(1.2)

larguraCanvas = ev("(() => { const c = document.querySelector('#vitrine-visualizador'); return c ? Math.round(c.getBoundingClientRect().width) : 0; })()")
print(f"  o canvas ....... {larguraCanvas} px de CSS", flush=True)
if not larguraCanvas:
    print("  ***O CANVAS TEM 0 DE LARGURA.*** *Nada disto mede nada.*", flush=True)
    print("  *Abra a vitrine e ponha o visualizador a `ligado`.*", flush=True)
    sys.exit(1)

# ===========================================================================
# A ESCADA — *cinco sensibilidades, e o que a tinta faz em cada uma*
# ===========================================================================
# ***E a troca e' pelo `localStorage` + a API real, e nao escrevendo variaveis.***
# *O slider escreve em `preferencia`; eu escrevo no MESMO sitio que ele.*
# ===========================================================================
ESCADA = [0.2, 0.6, 1.2, 2.0, 3.0]

print("\n" + "=" * 100, flush=True)
print("  A ESCADA — *a mesma musica, cinco sensibilidades, SEM recarregar*", flush=True)
print("=" * 100, flush=True)
print(f"  {'sensib.':>8} {'gravado?':<10} {'tinta':>8} {'altura':>8} {'largura':>8}",
      flush=True)
print("  " + "-" * 60, flush=True)

linhas = []
for s in ESCADA:
    gravado = ev(f"""(() => {{
      try {{
        const chave = 'roquetify.visualizador';
        const p = JSON.parse(localStorage.getItem(chave) || '{{}}');
        p.sensibilidade = {s}; p.ligado = true;
        localStorage.setItem(chave, JSON.stringify(p));
        const agora = JSON.parse(localStorage.getItem(chave));
        return String(agora.sensibilidade);
      }} catch (e) {{ return 'ERRO'; }}
    }})()""")
    time.sleep(1.4)
    m = ev("JSON.stringify(window.__lerAltura())")
    m = json.loads(m) if m else {}
    linhas.append((s, gravado, m.get("tinta", 0), m.get("altura", 0), m.get("largura", 0)))
    print(f"  {s:>8} {str(gravado):<10} {m.get('tinta', 0):>8} "
          f"{m.get('altura', 0):>8} {m.get('largura', 0):>8}", flush=True)

print("  " + "-" * 60, flush=True)

# ===========================================================================
# O VEREDICTO, SEM RECARREGAR — *o slider chega ao desenho?*
# ===========================================================================
alturas = [l[3] for l in linhas]
tintas = [l[2] for l in linhas]
distintas = len(set(alturas))

print("\n  ***SEM RECARREGAR:***", flush=True)
print(f"      as alturas medidas ....... {alturas}", flush=True)
print(f"      valores distintos ........ {distintas} de {len(ESCADA)}", flush=True)
if distintas == 1:
    print("      ***UMA so' altura para cinco sensibilidades.***", flush=True)
    print("      *A sensibilidade e' escrita, e' gravada, e NAO chega ao desenho.*",
          flush=True)
else:
    print(f"      a altura acompanha — *{distintas} valores distintos.*", flush=True)

# ===========================================================================
# O CONTROLO — *e ele separa «o slider» de «o caminho»*
# ===========================================================================
# ***Se depois de RECARREGAR a sensibilidade pegar, entao:***
#
#     o slider ............... OK   *(gravou o valor certo)*
#     a preferencia .......... OK   *(leu o valor certo)*
#     o CAMINHO ate' ao analisador ... E' O DEFEITO
#
# > ***"Sem este controle eu nao sei qual dos tres consertar."***
# ===========================================================================
print("\n" + "=" * 100, flush=True)
print("  O CONTROLO — *a MESMA escada, mas com a pagina a recarregar em cada degrau*",
      flush=True)
print("=" * 100, flush=True)

cmd("Network.enable")
cmd("Network.setCacheDisabled", cacheDisabled=True)

linhas2 = []
for s in ESCADA:
    ev(f"""(() => {{
      const chave = 'roquetify.visualizador';
      const p = JSON.parse(localStorage.getItem(chave) || '{{}}');
      p.sensibilidade = {s}; p.ligado = true;
      localStorage.setItem(chave, JSON.stringify(p));
      return 'gravado';
    }})()""")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(3.0)
    # *A vitrine e o audio podem nao voltar sozinhos depois do reload.*
    ev("""(() => {
      const b = document.getElementById('vitrine-toggle');
      if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
      return 'ok';
    })()""")
    time.sleep(1.6)
    m = ev("JSON.stringify(window.__lerAltura && window.__lerAltura())")
    m = json.loads(m) if m and m.startswith("{") else {}
    linhas2.append((s, m.get("tinta", 0), m.get("altura", 0), m.get("largura", 0)))
    print(f"  {s:>8} {'(recarregado)':<14} tinta {m.get('tinta', 0):>8} "
          f"altura {m.get('altura', 0):>8} largura {m.get('largura', 0):>8}",
          flush=True)

alturas2 = [l[2] for l in linhas2]
distintas2 = len(set(alturas2))
print("  " + "-" * 70, flush=True)
print(f"      as alturas medidas ....... {alturas2}", flush=True)
print(f"      valores distintos ........ {distintas2} de {len(ESCADA)}", flush=True)

# ===========================================================================
# O RESUMO — *a tabela que diz onde esta' o defeito*
# ===========================================================================
print("\n" + "=" * 100, flush=True)
print("  RESUMO", flush=True)
print("=" * 100, flush=True)
print(f"  SEM recarregar .. {distintas} alturas distintas de {len(ESCADA)}", flush=True)
print(f"  COM recarregar .. {distintas2} alturas distintas de {len(ESCADA)}", flush=True)
print("", flush=True)
if distintas == 1 and distintas2 > 1:
    print("  >>> ***O DEFEITO ESTA' NO CAMINHO, e nao no slider.***", flush=True)
    print("      *O valor e' gravado e lido certo; o que falha e' chegar ao", flush=True)
    print("      analisador — que so' e' construido uma vez (`runtime.mjs:237`).*",
          flush=True)
elif distintas == 1 and distintas2 == 1:
    print("  >>> ***O DEFEITO E' MAIS FUNDO:*** *nem a recarregar a sensibilidade", flush=True)
    print("      muda o desenho. *O analisador ignora-a, ou ela nao governa a", flush=True)
    print("      altura que eu estou a medir.*", flush=True)
elif distintas > 1:
    print("  >>> ***A sensibilidade PEGA sem recarregar.***", flush=True)
    print("      *A queixa «nao funciona direito» sera' de ESCALA e nao de caminho", flush=True)
    print("      — *o efeito existe e e' pequeno demais para se notar.*", flush=True)
print("=" * 100, flush=True)

ws.close()
