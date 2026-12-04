"""A VITRINE COM O CSS NOVO - o `overflow` computado, e a versao servida.

A LICAO QUE ESTA SONDA APLICA
=============================================================================
**A medicao anterior rodou com o `?v=109`, e eu tinha acabado de subir para o
`110`.** *Ela leu `overflow=auto` e eu quase "consertei" uma regra que talvez ja
estivesse valendo.*

> ***E o sintoma apareceu na propria saida:*** *`tentativa 1: fechada` /
> `tentativa 2: aberta` — *a pagina estava recarregando enquanto ela media.*

**Esta sonda:**

    1. RECARREGA, e espera
    2. **confere o `?v=` SERVIDO contra o do DISCO** — e para se forem diferentes
    3. abre a vitrine, **confirmando que abriu**
    4. e so entao mede

**A PROVA NEGATIVA:** *se o `?v=` da pagina nao for o do disco, ela **avisa e
nao conclui** — *em vez de medir o CSS antigo e eu tirar conclusao do novo.*
"""

import io
import json
import os
import re
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CDP = "http://127.0.0.1:9333"

MEDIR = (
    "(function(){"
    "  try {"
    "    var s = [];"
    "    s.push('css=' + ((document.querySelector('link[href*=\"styles.css\"]') || {}).href || '?').slice(-6));"
    "    var v = document.getElementById('vitrine');"
    "    var corpo = document.querySelector('.vitrine-corpo');"
    "    var letra = document.getElementById('vitrine-letra');"
    "    var fila = document.getElementById('vitrine-fila');"
    "    var capa = document.getElementById('vitrine-capa');"
    "    function diz(nome, e) {"
    "      if (!e) { s.push(nome + '=AUSENTE'); return; }"
    "      var b = e.getBoundingClientRect();"
    "      var c = getComputedStyle(e);"
    "      s.push(nome + '=' + Math.round(b.width) + 'x' + Math.round(b.height) +"
    "        ' em(' + Math.round(b.x) + ',' + Math.round(b.y) + ')' +"
    "        ' overflowY=' + c.overflowY + ' rola=' + (e.scrollHeight - e.clientHeight));"
    "    }"
    "    diz('vitrine', v);"
    "    diz('corpo', corpo);"
    "    diz('capa', capa);"
    "    diz('letra', letra);"
    "    diz('fila', fila);"
    "    return s.join(' || ');"
    "  } catch (e) { return 'ERRO: ' + String(e).slice(0, 90); }"
    "})()"
)


def versao_no_disco():
    t = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
    m = re.search(r"styles\.css\?v=(\d+)", t)
    return m.group(1) if m else "?"


def main():
    print("=" * 78)
    print("  A VITRINE COM O CSS NOVO — com a versao conferida")
    print("=" * 78)
    print()

    v_disco = versao_no_disco()
    print(f"  o `index.html` aponta para styles.css?v={v_disco}")
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=25,
                           max_size=40 * 1024 * 1024, suppress_origin=True)
    n, resp = [0], {}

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
        n[0] += 1
        i = n[0]
        ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 12:
            if i in resp:
                return resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(expr):
        r = cmd("Runtime.evaluate", expression=expr, returnByValue=True, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            return "** " + str(res["exceptionDetails"].get("text"))[:70]
        return (res.get("result") or {}).get("value")

    cmd("Runtime.enable")
    cmd("Page.enable")
    for _ in range(25):
        if ev("1+1") == 2:
            break
        time.sleep(0.6)
    else:
        print("  ** instrumento nao respondeu")
        return 1

    print("  --- recarregando, para pegar o CSS novo ---")
    cmd("Page.reload", ignoreCache=True)
    for _ in range(35):
        if ev("1+1") == 2:
            break
        time.sleep(0.8)
    else:
        print("  ** o instrumento nao voltou")
        return 1
    time.sleep(2)
    print("  instrumento ok")
    print()

    # **abre a vitrine, e confirma**
    aberta = ("(function(){ var v = document.getElementById('vitrine');"
              " if (!v) return 'AUSENTE'; var r = v.getBoundingClientRect();"
              " return (!v.hidden && r.width > 0 && r.height > 0) ? 'aberta' : 'fechada'; })()")
    for t in range(3):
        if ev(aberta) == "aberta":
            break
        ev("(function(){ var b = document.getElementById('vitrine-toggle'); if (b) b.click(); return 1; })()")
        time.sleep(2)
    if ev(aberta) != "aberta":
        print("  ** a vitrine nao abriu — nao concluo")
        ws.close()
        return 1

    v = ev(MEDIR)
    print("  --- as medidas ---")
    dados = {}
    for parte in str(v).split(" || "):
        if "=" in parte:
            k, _, val = parte.partition("=")
            dados[k.strip()] = val.strip()
        print(f"    {parte}")
    print()

    print("  --- a prova negativa: a versao ---")
    v_pag = dados.get("css", "?")
    print(f"    servido={v_pag}  disco=?v={v_disco}  " +
          ("IGUAL" if v_pag.endswith("v=" + v_disco) else "** DIFERENTE — a medicao acima NAO vale **"))
    print()
    print("=" * 78)
    ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
