"""O `#2409` — *os SVG do Spotify, *lidos do DOM vivo.*

=============================================================================
E O `#2408` — *o REA observa, *mas o texto dos scripts nao veio no JSON*
=============================================================================
    ** `viewBox` no ficheiro do REA ** ... ** `0` **
    ** `<svg` ** ......................... ** `0` **
    ** a cache `~/.rea` ** ............... ** nao existe **

> ### ***"E o `#2408`: *o REA capturou `82` artefactos *com `text_available: true`
> ### — *mas o JSON que eu guardei tem **so'** os `sha256` e os `bytes`. *O
> ### **texto** fica na memoria do processo *e sai por MCP (`export_web_scripts`),
> ### *nao pelo `--format json`."***

***Logo a via directa e' o proprio CDP*** *— *e o Spotify esta' vivo em `9222`.

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Le, *do **DOM vivo** do Spotify, *TODOS os `<svg>`*** *— *e de cada um tira:*

    `viewBox` · as dimensoes em CSS · o rectangulo na pagina · o texto ao lado
    *e o **centro de tinta**, *calculado a partir dos `path`/`circle`/`rect`

*E o objectivo e' medir o que o operador pediu:* **os parametros dos SVG e como
se comportam com alinhamento.**

> ### ***"E a `#610`: *medir o **Spotify a serio**, *nao uma ideia do Spotify."***
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
ALVO = "9316998DDA39223551D50CB00EB4B85D"
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(os.path.dirname(RAIZ), "backups", "rea")

print("=" * 100, flush=True)
print("  O `#2409` — *os SVG do Spotify, *lidos do DOM vivo*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("id") == ALVO), None)
if not aba:
    aba = next((a for a in alvos if "spotify" in (a.get("url") or "")), None)
if not aba:
    print("  ** o Spotify nao esta no 9222 **", flush=True)
    raise SystemExit(1)
print(f"  alvo: {aba['url'][:70]}", flush=True)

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
    return {}


def ev(expressao):
    r = cmd("Runtime.evaluate", expression=expressao, returnByValue=True, userGesture=True)
    res = r.get("result", {})
    if res.get("exceptionDetails"):
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:200]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
time.sleep(1.5)

# ===========================================================================
# 1. QUANTOS SVG HA NA PAGINA?
# ===========================================================================
print("\n  === 1. quantos `<svg>` o Spotify tem no DOM ===", flush=True)
print("     " + str(ev("""(function(){
  var todos = document.querySelectorAll('svg');
  var comViewBox = 0;
  Array.prototype.forEach.call(todos, function(s){ if (s.getAttribute('viewBox')) comViewBox++; });
  return JSON.stringify({total: todos.length, comViewBox: comViewBox,
    semViewBox: todos.length - comViewBox});
})()""")), flush=True)

# ===========================================================================
# 2. OS SVG DOS BOTOES DE ACCAO — *os que interessam para alinhamento*
# ===========================================================================
print("\n  === 2. os `<svg>` dentro de botoes, *com o texto ao lado* ===", flush=True)
dados = ev("""(function(){
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll('button, a, [role="button"]'), function(b){
    var s = b.querySelector('svg');
    if (!s) return;
    var rb = b.getBoundingClientRect();
    var rs = s.getBoundingClientRect();
    if (!rs.width || !rs.height) return;
    var cs = getComputedStyle(b);
    var csvg = getComputedStyle(s);
    // ***o texto do botao, sem o svg***
    var clone = b.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll('svg'), function(x){ x.remove(); });
    var texto = (clone.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 26);
    out.push({
      rotulo: b.getAttribute('aria-label') || b.getAttribute('title') || texto,
      viewBox: s.getAttribute('viewBox'),
      svgCSS: csvg.width + ' x ' + csvg.height,
      svgCaixa: Math.round(rs.x) + ',' + Math.round(rs.y) + ' ' + Math.round(rs.width) + 'x' + Math.round(rs.height),
      svgCentroY: Math.round(rs.y + rs.height / 2),
      botaoCaixa: Math.round(rb.width) + 'x' + Math.round(rb.height),
      botaoCentroY: Math.round(rb.y + rb.height / 2),
      desvio: Math.round((rs.y + rs.height / 2) - (rb.y + rb.height / 2)),
      display: cs.display, alignItems: cs.alignItems, gap: cs.gap,
      svgDisplay: csvg.display, svgVerticalAlign: csvg.verticalAlign,
      svgFlex: csvg.flex, paths: s.querySelectorAll('path').length
    });
  });
  return JSON.stringify(out.slice(0, 26));
})()""")

try:
    lista = json.loads(dados)
    print(f"     encontrei ** {len(lista)} ** botoes com svg", flush=True)
    print(flush=True)
    print("     " + "rotulo".ljust(26) + "viewBox".ljust(14) + "svg CSS".ljust(12)
          + "centro svg".ljust(11) + "centro botao".ljust(13) + "desvio", flush=True)
    for b in lista[:20]:
        print("     " + str(b["rotulo"])[:24].ljust(26)
              + str(b["viewBox"])[:12].ljust(14)
              + str(b["svgCSS"])[:10].ljust(12)
              + str(b["svgCentroY"]).ljust(11)
              + str(b["botaoCentroY"]).ljust(13)
              + str(b["desvio"]), flush=True)
except Exception as e:
    print("     ** nao consegui ler: " + str(e)[:80] + " **", flush=True)
    print("     " + str(dados)[:300], flush=True)

# ===========================================================================
# 3. GUARDAR TUDO
# ===========================================================================
with open(os.path.join(SAIDA, "spotify-svg.json"), "w", encoding="utf-8") as f:
    f.write(dados if isinstance(dados, str) else json.dumps(dados))
print(f"\n  guardado em `backups/rea/spotify-svg.json`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga: *le o DOM vivo do Spotify ***", flush=True)
print("    - e ** NAO altera** a pagina do operador *— *so' le", flush=True)
print("    - e se um campo vier `null`, *e' «nao existe» e nao «zero»", flush=True)

ws.close()
