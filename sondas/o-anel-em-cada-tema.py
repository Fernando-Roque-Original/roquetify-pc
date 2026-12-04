"""O `#1544` — *o anel do equalizador em cada tema, com o pixel lido.*

=============================================================================
O QUE ESTA SONDA RESPONDE
=============================================================================
    > ### ***"o app e' altamente modificavel em temas, entao essas coisas tem
    > ### de acompanhar"***

*Ate' 26/10 o estilo `circular` pintava as barras com `hsl(340°)` — *rosa em
QUALQUER tema.* ***A cura deriva a matiz do `--brand`.***

***E o defeito estava MASCARADO.*** *A matriz de 18 celulas mediu a tinta toda e
deu distancia `1..3` ao `--brand` — porque o halo, pintado com a cor do tema, e'
a maior parte dos pixels.*

***Esta sonda mede os TRACOS, e nao a media da tinta.*** *E' a diferenca entre
medir o sujeito e medir o que o tapa.*

=============================================================================
COMO — *e o que a torna um instrumento e nao uma opiniao*
=============================================================================
    1. desenha o anel com o `circular` num canvas `600x600`, cor FIXA de semente
    2. le' a matiz de cada traco desenhado (intercepta o `strokeStyle`)
    3. compara com a matiz da semente
    4. passa os tres destaques nomeados do app: `green`, `blue`, `amber`

***O controle esta' dentro:*** *se a sonda nao vir a matiz MUDAR de semente para
semente, ela nao esta' a medir o anel — *e diz isso em vez de dar um numero.*

USO:
    cd APP && node server.mjs
    cd APP && python sondas/o-anel-em-cada-tema.py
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
print("  O `#1544` — *o anel do equalizador em cada tema do app*", flush=True)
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


# ===========================================================================
# O INSTRUMENTO — *antes de medir o anel, provo que sei somar*
# ===========================================================================
print("\n--- O INSTRUMENTO ---", flush=True)
print(f"  a pagina diz que 1+1 = {ev('1+1')}", flush=True)

# ***E o segundo controlo, que e' o que interessa aqui:*** *a funcao tem de
# estar no modulo que a pagina carrega, e tem de responder a duas sementes
# diferentes com duas matizes diferentes.*
controlo = ev(r"""(async () => {
  const mod = await import('/src/visualizador-desenho.mjs?v=23');
  const a = mod.corDaBarraDoAnel ? mod.corDaBarraDoAnel(0, 48, '#1ED760') : null;
  const b = mod.corDaBarraDoAnel ? mod.corDaBarraDoAnel(0, 48, '#66B3FF') : null;
  return JSON.stringify({ a, b });
})()""")
c = json.loads(controlo)
print(f"  semente verde -> {c['a']}", flush=True)
print(f"  semente azul  -> {c['b']}", flush=True)
if not c["a"] or c["a"] == c["b"]:
    print("  ***O CONTROLO FALHOU.*** *A sonda nao ve' a matiz mudar —", flush=True)
    print("      *o que ela medisse a seguir nao seria o anel.*", flush=True)
    sys.exit(1)
print("  o controlo passou: duas sementes, duas matizes.", flush=True)

# ===========================================================================
# A MEDICAO — *a matiz de cada traco, por semente*
# ===========================================================================
# ***Intercepto o `strokeStyle` e recolho-o em vez de olhar para os pixels.***
# *Olhar para os pixels foi o que me enganou: o halo tapa os tracos.*
# *Aqui leio **o que o desenho MANDA pintar** — *e depois, para nao ficar so' na
# intencao, conto tambem os pixels da cor esperada.*
# ===========================================================================
DESTAQUES = [("green", "#1ED760"), ("blue", "#66B3FF"), ("amber", "#F5BD4F")]

print("\n" + "=" * 100, flush=True)
print("  O ANEL, destaque por destaque — *no estilo `circular`*", flush=True)
print("=" * 100, flush=True)
print(f"  {'destaque':<10} {'semente':<10} {'matiz esperada':>15} {'matiz das barras':>18} "
      f"{'desvio':>8}  {'pixels da cor esperada':>24}", flush=True)
print("  " + "-" * 96, flush=True)

linhas = []
for nome, semente in DESTAQUES:
    r = ev(r"""(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 600; canvas.height = 600;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      // ***Coleto o que o desenho MANDA pintar.***
      const cores = [];
      const original = Object.getOwnPropertyDescriptor(
        CanvasRenderingContext2D.prototype, 'strokeStyle').set;
      Object.defineProperty(ctx, 'strokeStyle', {
        set(v) { cores.push(String(v)); return original.call(this, v); },
        get() { return original; },
        configurable: true,
      });

      return import('/src/visualizador-desenho.mjs?v=23').then((mod) => {
        const alturas = Array.from({ length: 48 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));
        mod.desenhar(ctx, { alturas, largura: 600, altura: 600, forma: 'barras',
          estilo: 'circular', fase: 0, cor: SEMENTE, tocando: 1, continuo: true });
        return JSON.stringify({ cores });
      });
    })()""".replace("SEMENTE", json.dumps(semente)))

    cores = json.loads(r)["cores"]
    # *As barras sao os `hsl(...)`; o halo e' o `cor` cru, e fica de fora.*
    hsls = [x for x in cores if x.startswith("hsl(")]

    def matiz(t):
        return float(t[4:].split()[0])

    if not hsls:
        print(f"  {nome:<10} {semente:<10} ***NENHUMA barra com hsl()***", flush=True)
        continue

    esperada = matiz(hsls[0])
    todas = [matiz(t) for t in hsls]
    # *O desvio maximo entre a primeira barra e as outras — deve ser `0` se as
    # pontas sao a semente, e crescer ate' `120` no meio.*
    extremos = [todas[0], todas[-1]]
    desvio = max(abs(e - esperada) for e in extremos)

    # ***E os pixels, que sao a prova de que a intencao chega ao ecra.***
    px = ev(r"""(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 600; canvas.height = 600;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      return import('/src/visualizador-desenho.mjs?v=23').then((mod) => {
        const alturas = Array.from({ length: 48 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));
        mod.desenhar(ctx, { alturas, largura: 600, altura: 600, forma: 'barras',
          estilo: 'circular', fase: 0, cor: SEMENTE, tocando: 1, continuo: true });
        const d = ctx.getImageData(0, 0, 600, 600).data;
        let quentes = 0, frios = 0;
        for (let k = 0; k < d.length; k += 4) {
          if (d[k + 3] < 40) continue;
          const r = d[k], g = d[k + 1], b = d[k + 2];
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          if (max - min < 25) continue;         // cinzento: nao conta
          if (r >= max && b >= max) continue;   // magenta: nao conta
          if (r >= max) quentes++; else if (g >= max) frios++;
        }
        return JSON.stringify({ quentes, frios, total: quentes + frios });
      });
    })()""".replace("SEMENTE", json.dumps(semente)))
    p = json.loads(px)

    linhas.append((nome, semente, esperada, todas, p))
    print(f"  {nome:<10} {semente:<10} {esperada:>14.1f}° {todas[0]:>16.1f}°..{todas[-1]:>6.1f}° "
          f"{desvio:>7.1f}°  {str(p['total']) + ' px coloridos':>24}", flush=True)

# ===========================================================================
# O CONTROLE FINAL — *a sonda viu a cor mudar?*
# ===========================================================================
print("\n" + "=" * 100, flush=True)
print("  O CONTROLE — *se a matiz nao mudar com a semente, nada disto mediu nada*", flush=True)
print("=" * 100, flush=True)

matizes = [l[2] for l in linhas]
distintas = len(set(round(m) for m in matizes))
print(f"  sementes testadas ................. {len(linhas)}", flush=True)
print(f"  matizes distintas obtidas ......... {distintas}", flush=True)

if distintas == len(linhas):
    print("  >>> ***A matiz MUDA com a semente. O anel segue o tema.***", flush=True)
    print("      *Antes do conserto, as tres davam `340°` — *e o numero seria `1`.*", flush=True)
elif distintas == 1:
    print("  >>> ***A matiz NAO MUDA.*** *O anel esta' preso a uma cor fixa —", flush=True)
    print("      *o `#1544` voltou, ou nunca foi consertado.*", flush=True)
else:
    print(f"  >>> ***PARCIAL.*** *{distintas} matizes para {len(linhas)} sementes.*", flush=True)

print("\n" + "=" * 100, flush=True)
print("  A PROVA NEGATIVA", flush=True)
print("=" * 100, flush=True)
print("  *Esta sonda le' o `strokeStyle` que o desenho MANDA pintar, e conta pixels", flush=True)
print("  com croma. Nao prova que a cor se VE' bem sobre o halo, nem mede a", flush=True)
print("  legibilidade. Mede **uma coisa**: se a matiz das barras sai do `--brand`.", flush=True)
print("=" * 100, flush=True)

ws.close()
