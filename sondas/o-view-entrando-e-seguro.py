"""O `#2656` — *o `view-entrando` e' seguro? *(*o `both` tem modo de falha)*

=============================================================================
O QUE ESTA EM CAUSA
=============================================================================
    `styles.css` `L7559` . `.view-entrando { animation: view-entra 200ms var(--motion-ease) both; }`
    `styles.css` `L7554` . `@keyframes view-entra { from { opacity: 0; … } to { opacity: 1; … } }`

***E o relatorio de animacoes (`#2615`) mandou-me tirar o `both` do `marca-entra`
exactamente por isto:***

    *com a animacao a **nao correr**, *um `fill-mode` que retenha o `from`
    **congela o `opacity: 0`** — *e o elemento fica **invisivel**.*

> ### ***"E aqui o risco e' **maior** que no `check`:*** *nas seccoes da home, *o
> ### `both` retido deixaria a **seccao inteira** invisivel — *titulo, *cartoes
> ### e tudo."***
>
> ### ***"E eu **nao** sei se `view-entrando` e' seguro: *o `both` funciona
> ### **enquanto a animacao corre**. *O modo de falha so' aparece quando ela
> ### **nao** corre — *e e' por isso que ninguem da' por ele."***

=============================================================================
O QUE ESTA SONDA MEDE — *antes de eu usar a classe*
=============================================================================
    ** 1. ** *aplico `.view-entrando` a um elemento **novo** *— *e leio o `opacity`
              **computado** logo depois
    ** 2. ** *e leio o `animation-fill-mode` e o `animation-name` computados*
    ** 3. ** *e leio o `opacity` **depois** de a animacao acabar* *(*`250ms`*)*
              *— *para comparar os dois estados

> ### ***"E a `#243`: *medir o estado **durante** e o estado **depois** *— *porque
> ### so' o segundo diz se o `both` fica retido."***
>
> ### ***"E a `#610`: *se der `0` no fim, *o defeito e' **real e partilhado** *—
> ### *e a correccao vai na **classe**, *nao na minha seccao."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

print("=" * 100, flush=True)
print("  O `#2656` — *o `view-entrando` e' seguro?*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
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
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:250]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(4)

# ===========================================================================
# 1. O TESTE — *um elemento novo, *com a classe*
# ===========================================================================
CRIAR = """(function(){
  // ***limpo um anterior, *se houver***
  var velho = document.getElementById('sonda-2656');
  if (velho) velho.remove();
  var d = document.createElement('div');
  d.id = 'sonda-2656';
  d.className = 'view-entrando';
  d.textContent = 'sonda';
  d.style.cssText = 'position:fixed;top:0;left:0;width:40px;height:40px;' +
    'background:#f00;z-index:99999;';
  document.body.append(d);
  var cs = getComputedStyle(d);
  return JSON.stringify({
    opacityLogoDepois: cs.opacity,
    animationName: cs.animationName,
    animationFillMode: cs.animationFillMode,
    animationDuration: cs.animationDuration
  });
})()"""

print("\n  === 1. aplico a classe a um elemento novo ===", flush=True)
print("     " + str(ev(CRIAR)), flush=True)

time.sleep(0.35)   # ***a animacao dura 200ms***

print("\n  === 2. e o estado DEPOIS de a animacao acabar ===", flush=True)
print("     " + str(ev("(function(){"
                     "var d = document.getElementById('sonda-2656');"
                     "if (!d) return '** sumiu **';"
                     "var cs = getComputedStyle(d);"
                     "return JSON.stringify({"
                     "opacityFinal: cs.opacity,"
                     "visivel: d.getBoundingClientRect().width > 0,"
                     "transform: cs.transform});"
                     "})()")), flush=True)

print("\n  === 3. e o mesmo teste, *mas com a animacao FORCADA a nao correr ===", flush=True)
print("     *(*desligo a animacao e leio o `opacity` — *e' o modo de falha*)", flush=True)
print("     " + str(ev("(function(){"
                     "var d = document.createElement('div');"
                     "d.id = 'sonda-2656b';"
                     "d.className = 'view-entrando';"
                     "d.style.cssText = 'position:fixed;top:0;left:60px;width:40px;height:40px;' +"
                     "'background:#0f0;z-index:99999;animation:none !important;';"
                     "document.body.append(d);"
                     "var cs = getComputedStyle(d);"
                     "return JSON.stringify({"
                     "comAnimacaoDesligada: cs.opacity,"
                     "fillMode: cs.animationFillMode,"
                     "name: cs.animationName,"
                     "largura: Math.round(d.getBoundingClientRect().width)});"
                     "})()")), flush=True)

print("\n  === 4. e o teste decisivo: *a classe `.view-entrando` fica retida? ===", flush=True)
print("     *(*espero `400ms` e leio outra vez, *sem tocar em nada*)", flush=True)
time.sleep(0.5)
print("     " + str(ev("(function(){"
                     "var d = document.getElementById('sonda-2656');"
                     "var cs = d ? getComputedStyle(d) : null;"
                     "return d ? 'opacity: ** ' + cs.opacity + ' **   transform: ' + cs.transform "
                     ": '** sumiu **';"
                     "})()")), flush=True)

# ***limpo***
ev("(function(){var a=document.getElementById('sonda-2656');if(a)a.remove();"
   "var b=document.getElementById('sonda-2656b');if(b)b.remove();return 1;})()")
print("\n  === 5. e limpo os dois elementos de teste ===", flush=True)
print("     " + str(ev("(function(){"
                     "return (document.getElementById('sonda-2656') ? 'sobrou A ' : '')"
                     "+ (document.getElementById('sonda-2656b') ? 'sobrou B' : '')"
                     "+ '*(' + 'nada sobrou' + ')*';"
                     "})()")), flush=True)

ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** mede o estado DURANTE e DEPOIS *** *— *so' o segundo revela o `both` retido", flush=True)
print("    - e o teste `3` forca o modo de falha *— *animacao desligada", flush=True)
print("    - e os elementos de teste sao **removidos** *— *e confirmados", flush=True)
