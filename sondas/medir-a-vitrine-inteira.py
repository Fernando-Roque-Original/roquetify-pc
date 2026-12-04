"""A VITRINE INTEIRA - o que ela e feita, e onde cada parte cai.

O QUE A MEDICAO ANTERIOR DERRUBOU
=============================================================================
    ESTOURO: 0 de largura, 0 de altura      <<< NAO HA ESTOURO
    overflow=hidden/hidden

> ***As barras de rolagem que eu vi no print NAO sao da vitrine.***
> *E o conteudo nao rola: o `hidden` **corta**.*

**E o numero que importa apareceu numa linha:**

    .vitrine-capa-area dentro de .vitrine-corpo: 388x311  passa +234 de ALTURA

*Uma caixa de `311px` dentro de um corpo de `77`.*

O QUE ESTA SONDA MEDE
=============================================================================
**1. o TAMANHO de cada parte da vitrine** — *sem so os que passam do pai*
**2. de quem sao as BARRAS DE ROLAGEM** — *varrendo a pagina inteira por
   `scrollHeight > clientHeight`*
**3. e as regras de `min-height`/`height` fixas** *da vitrine*

**A PROVA NEGATIVA:** *ela varre a pagina TODA procurando barras, e nao so a
vitrine.* *Se a barra do print for de outro elemento, ela **nomeia** o elemento
— *em vez de eu atribuir a vitrine um defeito que e de outra caixa.*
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

ABRIR = ("(function(){ var b = document.getElementById('vitrine-toggle');"
         " if (b) b.click(); return 'ok'; })()")

PARTES = (
    "(function(){"
    "  try {"
    "    var v = document.getElementById('vitrine');"
    "    if (!v) return 'vitrine=AUSENTE';"
    "    var s = [];"
    "    var alvos = ['#vitrine', '.vitrine-corpo', '.vitrine-capa-area', '#vitrine-capa',"
    "                 '.vitrine-fundo', '#vitrine-fundo-capa', '#vitrine-letra',"
    "                 '.vitrine-topo', '#vitrine-fila', '.vitrine-faixa', '#vitrine-close'];"
    "    for (var i = 0; i < alvos.length; i++) {"
    "      var e = v.querySelector(alvos[i]);"
    "      if (!e) { s.push(alvos[i] + ' = AUSENTE'); continue; }"
    "      var b = e.getBoundingClientRect();"
    "      var c = getComputedStyle(e);"
    "      s.push(alvos[i] + ' = ' + Math.round(b.width) + 'x' + Math.round(b.height) +"
    "        ' em(' + Math.round(b.x) + ',' + Math.round(b.y) + ')' +"
    "        ' minimo=' + c.minHeight + ' altura=' + c.height +"
    "        ' overflow=' + c.overflowY + ' linhas=' + (c.gridTemplateRows || 'none').slice(0, 44));"
    "    }"
    "    return s.join(' || ');"
    "  } catch (e) { return 'ERRO: ' + String(e).slice(0, 90); }"
    "})()"
)

BARRAS = (
    "(function(){"
    "  try {"
    "    var s = [];"
    "    var todos = document.querySelectorAll('*');"
    "    for (var i = 0; i < todos.length && s.length < 10; i++) {"
    "      var e = todos[i];"
    "      var dv = e.scrollHeight - e.clientHeight;"
    "      var dh = e.scrollWidth - e.clientWidth;"
    "      if (!e.clientHeight) continue;"
    "      if (dv > 2 || dh > 2) {"
    "        var c = getComputedStyle(e);"
    "        var nome = e.id ? '#' + e.id : (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/)[0] : e.tagName);"
    "        s.push(nome + ': ' + dv + ' de altura, ' + dh + ' de largura' +"
    "               ' overflow=' + c.overflowY + '/' + c.overflowX);"
    "      }"
    "    }"
    "    return s.length ? s.join(' || ') : '(nenhum elemento rola)';"
    "  } catch (e) { return 'ERRO: ' + String(e).slice(0, 90); }"
    "})()"
)


def main():
    print("=" * 78)
    print("  A VITRINE INTEIRA - as partes, e de quem sao as barras")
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
                    return "** " + str(res["exceptionDetails"].get("text"))[:70]
                return (res.get("result") or {}).get("value")
            time.sleep(0.03)
        return None

    ws.send(json.dumps({"id": 900, "method": "Runtime.enable"}))
    time.sleep(1.5)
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

    print("  --- abrindo a vitrine, e CONFIRMANDO que ela abriu ---")
    # =========================================================================
    # A SONDA TEM DE PROVAR O ESTADO QUE ELA MEDE
    # =========================================================================
    # **A primeira versao mediu `#vitrine = AUSENTE` e `0x0 em (0,0)` em tudo**
    # — *porque a vitrine **fechou** entre o clique e a medicao.*
    #
    # > ***Medir o estado errado e ler os numeros como se fossem do estado certo
    # > foi o defeito que me pegou o dia inteiro.***
    #
    # **Agora ela TENTA abrir, e confere.** *Se nao abrir, ela diz — em vez de
    # medir zeros e me deixar descobrir depois.*
    aberta = ("(function(){ var v = document.getElementById('vitrine');"
              " if (!v) return 'AUSENTE';"
              " var r = v.getBoundingClientRect();"
              " return (!v.hidden && r.width > 0 && r.height > 0) ? 'aberta' : 'fechada'; })()")
    for tentativa in range(3):
        ev(ABRIR)
        time.sleep(2)
        estado = ev(aberta)
        print(f"    tentativa {tentativa + 1}: {estado}")
        if estado == "aberta":
            break
    if ev(aberta) != "aberta":
        print("    ** a vitrine NAO abriu — a medicao abaixo NAO vale")
        ws.close()
        return 1
    print()

    print("  --- AS PARTES DA VITRINE ---")
    for parte in str(ev(PARTES)).split(" || "):
        print(f"    {parte}")
    print()

    print("  --- QUEM TEM BARRA DE ROLAGEM (na pagina toda) ---")
    for parte in str(ev(BARRAS)).split(" || "):
        print(f"    {parte}")
    print()
    print("=" * 78)
    ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
