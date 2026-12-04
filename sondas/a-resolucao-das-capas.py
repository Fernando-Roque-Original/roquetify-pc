"""*As capas da vitrine — de onde vem a resolucao, e o que se perde no caminho.*

**O `#1545`.**

=============================================================================
A QUEIXA DO OPERADOR, palavra por palavra
=============================================================================
    > ### ***"analise o app pra ver como obtem as capas das musicas na vitrine
    > ### tente melhorar a qualidade das capas as capas estao meio pixeladas
    > ### na vitrine"***

=============================================================================
O QUE ESTA SONDA MEDE — e o que ela NAO mede
=============================================================================
*Para cada `<img>` de capa que esta' no documento, no momento da medicao:*

    (1) o `naturalWidth` x `naturalHeight` ..... ***os pixels que EXISTEM***
    (2) o `clientWidth` x `clientHeight` ....... ***os pixels que se PEDEM***
    (3) a razao entre os dois .................. **`> 1` e' ampliacao**
    (4) o `src`, com o sufixo de tamanho ....... *`/480x480/`, `/150x150/`…*
    (5) o `devicePixelRatio` ................... *o ecra e' `1x` ou `2x`?*

***A conta que responde ao operador:***

    pixelada  <=>  natural < client x devicePixelRatio

*Ou seja: a imagem nao tem os pixels que o ecra pede. **E' isso que se ve'
como serrilhado numa borda redonda.***

***O que ela NAO mede:*** *a qualidade da FONTE. Se o Audius so' tem
`480x480` daquela faixa, isso nao se resolve aqui — e a sonda diz isso.*

USO:
    cd APP && node server.mjs
    cd APP && python sondas/a-resolucao-das-capas.py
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
print("  As CAPAS da vitrine — *a resolucao, medida no `<img>` que esta' no ecra*", flush=True)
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
print(f"  devicePixelRatio .... {ev('window.devicePixelRatio')}", flush=True)

# ===========================================================================
# A ABERTURA DA VITRINE — *sem ela, as capas da vitrine nem existem*
# ===========================================================================
aberta = ev("""(() => {
  const v = document.querySelector('.vitrine');
  if (!v) return 'sem vitrine';
  const b = document.getElementById('vitrine-toggle');
  if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
  return 'ok';
})()""")
time.sleep(1.5)
print(f"  a vitrine ........... {aberta}", flush=True)


def medir(seletor, rotulo):
    """*Le' os `<img>` que casam com o seletor, e devolve as medidas de cada um.*"""
    r = ev(r"""(() => {
      const nos = [...document.querySelectorAll(SELETOR)];
      return JSON.stringify(nos.map((im) => {
        const c = im.getBoundingClientRect();
        return {
          src: String(im.currentSrc || im.src || '').slice(0, 150),
          natural: [im.naturalWidth, im.naturalHeight],
          css: [Math.round(c.width * 10) / 10, Math.round(c.height * 10) / 10],
          visivel: c.width > 0 && c.height > 0,
        };
      }));
    })()""".replace("SELETOR", json.dumps(seletor)))
    return json.loads(r)


def relatar(linhas, rotulo):
    print("\n" + "=" * 100, flush=True)
    print(f"  {rotulo}", flush=True)
    print("=" * 100, flush=True)
    if not linhas:
        print("  *(nenhum `<img>` casou com o seletor)*", flush=True)
        return
    dpr = float(ev("window.devicePixelRatio") or 1)
    print(f"  {'natural':>12}  {'css':>12}  {'dpr':>4}  {'precisa':>8}  {'razao':>7}  veredicto   src", flush=True)
    print("  " + "-" * 96, flush=True)
    for l in linhas:
        nw, nh = l["natural"]
        cw, ch = l["css"]
        if not l["visivel"] or not cw:
            print(f"  {nw:>5}x{nh:<6}  {cw:>5}x{ch:<6}  {'':>4}  {'':>8}  {'':>7}  OCULTA      {l['src'][-60:]}", flush=True)
            continue
        precisa = round(cw * dpr)
        razao = nw / cw if cw else 0
        if razao >= dpr:
            v = "OK"
        elif razao >= 1:
            v = "**AMPLIADA**"
        else:
            v = "***PIXELADA***"
        t = l["src"]
        print(f"  {nw:>5}x{nh:<6}  {cw:>5}x{ch:<6}  {dpr:>4}  {precisa:>8}  {razao:>6.2f}x  {v:<12} …{t[-52:]}", flush=True)


# ***A vitrine primeiro*** — *e' a queixa.*
relatar(medir(".vitrine-capa", "capa da vitrine"), "A CAPA DA VITRINE  (`.vitrine-capa`)")
relatar(medir("#vitrine-fundo img, .vitrine-fundo img", "fundo da vitrine"), "O FUNDO DA VITRINE  (`.vitrine-fundo img`)")

# ***E o resto, como termo de comparacao*** — *se as outras estao bem, o
# problema e' o TAMANHO PEDIDO, e nao a URL.*
relatar(medir(".cover img, .card img, .track-cover img", "capas de cartao"), "AS CAPAS DOS CARTOES  (comparacao)")

# ===========================================================================
# AS URLs — *que tamanho o servidor esta' a PEDIR?*
# ===========================================================================
print("\n" + "=" * 100, flush=True)
print("  AS URLs DAS CAPAS — *o sufixo de tamanho que vem do provedor*", flush=True)
print("=" * 100, flush=True)

urls = ev("""(() => {
  const set = new Set();
  for (const im of document.querySelectorAll('img')) {
    const s = String(im.currentSrc || im.src || '');
    if (s) set.add(s);
  }
  return JSON.stringify([...set].map(s => s.replace(/^https?:\\/\\/[^/]+/, '').slice(0, 110)));
})()""")
lista = json.loads(urls)
print(f"  {len(lista)} URLs distintas de imagem no documento.", flush=True)
print(f"  {'sufixo de tamanho':<24} {'quantas':>8}  exemplo", flush=True)
print("  " + "-" * 96, flush=True)

import re
contagem = {}
for u in lista:
    m = re.search(r"/(\d{2,4}x\d{2,4})(?:/|bb\.|\.)", u)
    chave = m.group(1) if m else "(sem sufixo de tamanho)"
    contagem.setdefault(chave, []).append(u)
for chave, us in sorted(contagem.items(), key=lambda kv: -len(kv[1])):
    print(f"  {chave:<24} {len(us):>8}  …{us[0][-56:]}", flush=True)

print("\n" + "=" * 100, flush=True)
print("  A PROVA NEGATIVA", flush=True)
print("=" * 100, flush=True)
print("  *Esta sonda mede o que ESTA' no documento no momento da leitura. Nao", flush=True)
print("  forca a vitrine a abrir uma faixa, e nao segue a faixa que toca. Se nao", flush=True)
print("  houver capa na vitrine, ela diz isso em vez de dar um numero.*", flush=True)
print("  *E nao julga a qualidade da FONTE: se o provedor so' tem `480x480`", flush=True)
print("  daquela faixa, nenhuma mudanca no app cria pixels que nao existem.*", flush=True)
print("=" * 100, flush=True)

ws.close()
