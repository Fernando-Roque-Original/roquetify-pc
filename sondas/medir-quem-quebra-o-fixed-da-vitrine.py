"""O `fixed` DA VITRINE - quem quebra, e por que ela mede 711.

O NUMERO QUE NAO FECHA
=============================================================================
    vitrine = 449x711      <<< e a janela tem 237
    vitrine .............. `position: fixed; inset: 0`

> ***`fixed` com `inset: 0` deveria medir EXATAMENTE a viewport.*** *E mede
> `711` — quase o dobro.*

**E ha uma causa classica, que eu ainda nao verifiquei:**

    um ancestral com `transform`, `filter`, `perspective`, `contain`
    ou `will-change` **quebra o `position: fixed`** — e ele passa a se ancorar
    NESSE ancestral, e nao na viewport.

O QUE ESTA SONDA MEDE
=============================================================================
    1. o `position` COMPUTADO da vitrine — *o que o navegador aplicou*
    2. o `offsetParent` e a cadeia de ancestrais
    3. **e, em cada ancestral: `transform`, `filter`, `perspective`, `contain`,
       `will-change`** — os cinco que quebram o `fixed`
    4. e a altura da viewport, para comparar

**A PROVA NEGATIVA:** *ela mede a `innerHeight` no mesmo instante.* *Se a vitrine
tem `711` e a viewport tem `237`, ela diz **QUAL ancestral** quebrou — em vez de
eu trocar `fixed` por outra coisa e nao entender por que parou de funcionar.*
"""

import json
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"

EXPR = (
    "(function(){"
    "  try {"
    "    var s = [];"
    "    s.push('viewport=' + innerWidth + 'x' + innerHeight);"
    "    var v = document.getElementById('vitrine');"
    "    if (!v) return 'vitrine=AUSENTE';"
    "    var c = getComputedStyle(v);"
    "    var r = v.getBoundingClientRect();"
    "    s.push('vitrine=' + Math.round(r.width) + 'x' + Math.round(r.height) +"
    "           ' position=' + c.position + ' inset=' + c.inset + ' top=' + c.top);"
    "    // **os CINCO que quebram o `fixed`**"
    "    var quebra = ['transform', 'filter', 'perspective', 'contain', 'willChange'];"
    "    var e = v.parentElement;"
    "    var nivel = 0;"
    "    while (e && nivel < 12) {"
    "      var ce = getComputedStyle(e);"
    "      var achou = [];"
    "      for (var i = 0; i < quebra.length; i++) {"
    "        var val = ce[quebra[i]];"
    "        if (val && val !== 'none' && val !== 'normal' && val !== 'auto') {"
    "          achou.push(quebra[i] + '=' + String(val).slice(0, 34));"
    "        }"
    "      }"
    "      if (achou.length) {"
    "        var nome = e.id ? '#' + e.id : (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/)[0] : e.tagName);"
    "        var br = e.getBoundingClientRect();"
    "        s.push('** ANCESTRAL QUE QUEBRA O FIXED: ' + nome +"
    "               ' (' + Math.round(br.width) + 'x' + Math.round(br.height) + ') -> ' + achou.join(', '));"
    "      }"
    "      e = e.parentElement;"
    "      nivel++;"
    "    }"
    "    s.push('offsetParent=' + (v.offsetParent ? (v.offsetParent.id || v.offsetParent.tagName) : 'null'));"
    "    return s.join(' || ');"
    "  } catch (e) { return 'ERRO: ' + String(e).slice(0, 90); }"
    "})()"
)


def main():
    print("=" * 78)
    print("  O `fixed` DA VITRINE — quem quebra, e por que ela mede 711")
    print("=" * 78)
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

    def ev(expr):
        n[0] += 1
        i = n[0]
        ws.send(json.dumps({"id": i, "method": "Runtime.evaluate",
                            "params": {"expression": expr, "returnByValue": True,
                                       "userGesture": True}}))
        t0 = time.time()
        while time.time() - t0 < 12:
            if i in resp:
                r = resp.pop(i)
                res = r.get("result") or {}
                if res.get("exceptionDetails"):
                    # =========================================================
                    # A MENSAGEM INTEIRA — e nao 70 caracteres de "Uncaught"
                    # =========================================================
                    # **`Uncaught` e o COMECO da mensagem, e o que importa vem
                    # depois.** *Cortar em 70 caracteres me deu a palavra
                    # "Uncaught" e nada mais — **duas vezes.***
                    ex = res["exceptionDetails"]
                    partes = [str(ex.get("text") or "")]
                    if ex.get("exception"):
                        partes.append(str(ex["exception"].get("description") or ""))
                        partes.append(str(ex["exception"].get("value") or ""))
                    return "** " + " | ".join(p for p in partes if p)[:400]
                return (res.get("result") or {}).get("value")
            time.sleep(0.03)
        return None

    ws.send(json.dumps({"id": 900, "method": "Runtime.enable"}))
    time.sleep(1.5)
    for _ in range(25):
        if ev("1+1") == 2:
            break
        time.sleep(0.6)
    else:
        print("  ** instrumento nao respondeu")
        return 1
    print("  instrumento ok")
    print()

    # **abre a vitrine, e confirma**
    aberta = ("(function(){ var v = document.getElementById('vitrine');"
              " if (!v) return 'AUSENTE'; var r = v.getBoundingClientRect();"
              " return (!v.hidden && r.width > 0 && r.height > 0) ? 'aberta' : 'fechada'; })()")
    for _ in range(3):
        if ev(aberta) == "aberta":
            break
        ev("(function(){ var b = document.getElementById('vitrine-toggle'); if (b) b.click(); return 1; })()")
        time.sleep(2)
    print(f"  a vitrine: {ev(aberta)}")
    print()

    for parte in str(ev(EXPR)).split(" || "):
        print(f"  {parte}")
    print()
    print("=" * 78)
    ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
