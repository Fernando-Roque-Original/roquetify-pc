"""O QUE ESTOURA A LARGURA DA VITRINE - o mesmo padrao do dialogo de importar.

O QUE O PRINT MOSTROU (464x237, a janela do mini player)
=============================================================================
    o X de fechar ......... canto superior esquerdo
    a CAPA ................ achatada, cortada
    os CARTOES da fila .... "Fran's Cafe" e "FROID"
    **DUAS barras de rolagem** — uma vertical a direita, uma HORIZONTAL embaixo

> ***Conteudo mais largo que a caixa. E o operador ja me deu este diagnostico
> uma vez, sobre o dialogo de importar:*** *"é o mesmo padrao dos 12px do
> cabeçalho: conteudo mais largo que a caixa."*

O QUE ESTA SONDA MEDE
=============================================================================
**Cada filho da vitrine, e o quanto ele PASSA da caixa:**

    largura do filho - largura do pai
    altura do filho  - altura do pai

**E os suspeitos de sempre, que a sonda imprime explicitamente:**

    `min-width` fixo          <- o que nao encolhe
    `grid-template-columns`   <- colunas que somam mais que a caixa
    `white-space: nowrap`     <- texto que nao quebra

**A PROVA NEGATIVA:** *ela **so** mede com a vitrine ABERTA e com o `scrollWidth`
do container.* *Se o `scrollWidth` for igual ao `clientWidth`, ela diz que
**nao ha estouro** — *em vez de eu supor pelo print.*
"""

import json
import os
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

ABRIR = ("(function(){"
         "  var v = document.getElementById('vitrine');"
         "  var b = document.getElementById('vitrine-toggle');"
         "  if (b) b.click();"
         "  return v ? 'ok' : 'sem vitrine';"
         "})()")

MEDIR = (
    "(function(){"
    "  try {"
    "    var v = document.getElementById('vitrine');"
    "    if (!v) return 'vitrine=AUSENTE';"
    "    var cs = getComputedStyle(v);"
    "    var s = [];"
    "    s.push('a CAIXA: ' + Math.round(v.clientWidth) + 'x' + Math.round(v.clientHeight) +"
    "     '  scroll=' + v.scrollWidth + 'x' + v.scrollHeight +"
    "     '  overflow=' + cs.overflowX + '/' + cs.overflowY);"
    "    s.push('ESTOURO: ' + (v.scrollWidth - v.clientWidth) + ' de largura, ' +"
    "           (v.scrollHeight - v.clientHeight) + ' de altura');"
    "    var achados = 0;"
    "    var todos = v.querySelectorAll('*');"
    "    for (var i = 0; i < todos.length; i++) {"
    "      var c = todos[i];"
    "      var b = c.getBoundingClientRect();"
    "      if (!b.width && !b.height) continue;"
    "      var pai = c.parentElement;"
    "      if (!pai) continue;"
    "      var p = pai.getBoundingClientRect();"
    "      var passaW = Math.round(b.width - p.width);"
    "      var passaH = Math.round(b.height - p.height);"
    "      if (passaW > 1 || passaH > 1) {"
    "        var cc = getComputedStyle(c);"
    "        var nome = c.id ? '#' + c.id : (typeof c.className === 'string' && c.className ? '.' + c.className.trim().split(/\\s+/)[0] : c.tagName);"
    "        var nomePai = pai.id ? '#' + pai.id : (typeof pai.className === 'string' && pai.className ? '.' + pai.className.trim().split(/\\s+/)[0] : pai.tagName);"
    "        s.push(nome + ' dentro de ' + nomePai + ': ' + Math.round(b.width) + 'x' + Math.round(b.height) +"
    "          ' passa +' + passaW + 'x+' + passaH + ' min-w=' + cc.minWidth +"
    "          ' cols=' + String(cc.gridTemplateColumns).slice(0, 40) +"
    "          ' nowrap=' + (cc.whiteSpace === 'nowrap'));"
    "        achados++;"
    "        if (achados > 12) break;"
    "      }"
    "    }"
    "    if (!achados) s.push('(nenhum filho passa do pai — o estouro vem de dentro de um deles)');"
    "    return s.join(' || ');"
    "  } catch (e) { return 'ERRO NA SONDA: ' + String(e).slice(0, 90); }"
    "})()"
)


def main():
    print("=" * 78)
    print("  O QUE ESTOURA A LARGURA DA VITRINE")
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
    ok = None
    for _ in range(25):
        ok = ev("1+1")
        if ok == 2:
            break
        time.sleep(0.6)
    if ok != 2:
        print(f"  ** o instrumento nao respondeu (1+1 = {ok!r})")
        return 1
    print("  instrumento ok")
    print()

    print("  --- abrindo a vitrine ---")
    print(f"    {ev(ABRIR)}")
    time.sleep(2.5)
    print()

    v = ev(MEDIR)
    for parte in str(v).split(" || "):
        print(f"  {parte}")
    print()
    print("=" * 78)
    ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
