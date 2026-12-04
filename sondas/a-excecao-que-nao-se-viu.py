"""O `#214` — *o `NONE` nao e uma resposta, *e a excepcao tem de ser VISTA.*

=============================================================================
O QUE ACONTECEU
=============================================================================
    `=== 2. e a cor do `#lyrics-follow`, *e ele esta VISIVEL?* ===`
    ** NONE **

***E o `ev()` devolve `"** NONE"` quando o valor e `null`.***

> ### ***"Mas a funcao tinha um `if (!b) return '…'` — *logo se o botao nao
> ### existisse, *ela devolvia uma **string**, *e nao `null`."***
>
> ### ***"E logo ela **rebentou** — *e eu nao vi a excepcao."***

=============================================================================
O `#214`, e ele e o erro de metodo desta ronda
=============================================================================
***O `Runtime.evaluate` devolve `exceptionDetails` quando a expressao lanca. *E o
meu `ev()` **le** isso:**

```python
if res.get("exceptionDetails"):
    return "** " + str(...)[:110]
```

> ### ***"Logo se a mensagem nao apareceu, *nao houve excepcao de expressao."***
>
> ### ***"E sobra a terceira hipotese: *o `JSON.stringify` recebeu `undefined` — *e
> ### o `undefined` **nao** e serializavel, *e o protocolo devolve `null`."***

=============================================================================
E O QUE ISTO ENSINA, escrito
=============================================================================
    ** um `null` pode vir de:**
        1. a expressao devolveu `null`        -> *eu vi, e sei*
        2. a expressao devolveu `undefined`   -> ** o protocolo transforma em `null` **
        3. a expressao lancou                 -> *o `exceptionDetails` avisa*

> ### ***"E logo o `NONE` esconde o caso `2` — *e o caso `2` e um BUG na minha
> ### funcao, *e nao uma medida."***
>
> ### ***"E a cura e: *devolver SEMPRE uma string, *e nunca `undefined`."***

***Esta sonda faz isso: *devolve sempre `JSON.stringify`, *e se algo faltar, di-lo
POR PALAVRAS.***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  O `#214` — A EXCECAO TEM DE SER VISTA, E NAO ADIVINHADA", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/home', safe='')}"
req = urllib.request.Request(abrir, method="PUT")
nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
alvo_id = nova.get("id")

ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
c = {"n": 0}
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


def cmd(met, **p):
    c["n"] += 1
    i = c["n"]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    fim = time.time() + 60
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    """**Devolve o valor, OU a excepcao POR PALAVRAS** - *nunca `None` sem dizer por que.*"""
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e2 = res["exceptionDetails"]
        d = ((e2.get("exception") or {}).get("description") or e2.get("text") or "?")
        return "** EXCECAO: " + str(d)[:130]
    if "value" not in (res.get("result") or {}):
        # ***O `#214`: *sem `value`, *o protocolo esta a esconder um `undefined`.***
        return "** SEM VALOR (undefined?) **  tipo=" + str((res.get("result") or {}).get("type"))
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

# ===========================================================================
# 1. O BOTAO EXISTE NA `#/home`?
# ===========================================================================
print(f"\n  === 1. o `#lyrics-follow` existe nesta tela? ===", flush=True)
print(f"    {ev('document.getElementById(\"lyrics-follow\") === null ? \"NAO existe\" : \"existe\"')}", flush=True)
print(f"    e o painel da letra? "
      f"{ev('JSON.stringify({ painel: Boolean(document.getElementById(\"lyrics-panel\")), '
            'linhas: document.querySelectorAll(\".lyrics-line\").length })')}", flush=True)

# ===========================================================================
# 2. A MEDIDA, E ELA DEVOLVE SEMPRE UMA STRING
# ===========================================================================
# ***A licao do `#214`: *uma funcao que mede **nunca** devolve `undefined`.***
MEDIR = (
    "(function(){"
    " var b = document.getElementById('lyrics-follow');"
    " if (!b) return JSON.stringify({ erro: 'NAO EXISTE nesta tela' });"
    " var r = b.getBoundingClientRect();"
    " var cs = getComputedStyle(b);"
    " var original = b.getAttribute('aria-pressed');"
    " /** ** Leio a cor, troco, leio outra vez, e devolvo. ** **/"
    " var comoEsta = cs.color + ' | ' + cs.backgroundColor;"
    " b.setAttribute('aria-pressed', original === 'true' ? 'false' : 'true');"
    " var cs2 = getComputedStyle(b);"
    " var trocado = cs2.color + ' | ' + cs2.backgroundColor;"
    " b.setAttribute('aria-pressed', original);"
    " return JSON.stringify({"
    "   existe: true,"
    "   classe: String(b.className),"
    "   visivel: r.width > 0 && r.height > 0,"
    "   caixa: Math.round(r.width) + 'x' + Math.round(r.height),"
    "   original: String(original),"
    "   comoEsta: comoEsta,"
    "   trocado: trocado,"
    "   muda: comoEsta !== trocado"
    " });"
    " })()"
)
print(f"\n  === 2. e o `#lyrics-follow`, medido ===", flush=True)
r = ev(MEDIR)
print(f"    {r}", flush=True)
if r and r.startswith("{"):
    d = json.loads(r)
    if d.get("erro"):
        print(f"\n    ** {d['erro']} **  <<< *a `#/home` nao abre o painel da letra*", flush=True)
    else:
        print(f"\n    a `class` ......... ** {d['classe']} **", flush=True)
        print(f"    visivel ........... ** {d['visivel']} **  ({d['caixa']})", flush=True)
        print(f"    o `aria-pressed` .. ** {d['original']} **", flush=True)
        print(f"    como esta ......... {d['comoEsta']}", flush=True)
        print(f"    trocado ........... ** {d['trocado']} **", flush=True)
        print(f"    ** muda? ** ....... ** {d['muda']} **", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - a `#/home` nao abre o painel da letra: *o botao pode nao estar la*", flush=True)
print("    - ** e um botao `display: none` mede `0x0`, *e a cor dele nao e a que o olho ve ***", flush=True)
print("    - a medida REAL precisa do painel ABERTO", flush=True)
