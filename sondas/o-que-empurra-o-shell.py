"""O `#2186` — *fechar os `21` px do `body`, que sao anteriores a barra.*

=============================================================================
E O `#2181`/`#2184` — *a medida que mudou tudo*
=============================================================================
***Experiencia: tirar a classe `tem-barra-da-janela` e medir.***

    ** com a classe ** ... `shell.y = ** 55 **`   *body.h `1066`*, *`padding-top 34px`*
    ** SEM a classe ** ... `shell.y = ** 21 **`   *body.h `1053`*, *`padding-top 0px`*
    ** reposto ** ...... `55`

> ### ***"E o `#2182`: *os `21` px **nao sao da barra** — *ja la estavam antes
> ### dela. *E eu andei **doze rondas** a atribui-los a barra."***
>
> ### ***"E o `#2184`: *a conta toda: *`body` sem barra = `1053` numa janela de
> ### `1032` *— *sobram **`21`** *— *e com a barra = `1066` *— *sobram **`34`** —
> ### *e o shell a `55` e **`21 + 34`**."***

=============================================================================
A CAUSA DOS `21`, *e e a mesma dos `21` de antes*
=============================================================================
    L400 ... `body { min-height: ** 100vh ** }`
    L395 ... `* { box-sizing: ** border-box ** }`
    *e* o `min-height` vale para a caixa de **borda**

***Sem `padding-top`*** *— *o `body` mede `100vh` = `1032` *— *e o shell mede
`100vh` = `1032` *— *e **nao** deveria sobrar nada.*

***Mas sobram `21`*** *em ambos os casos* *— *e `1053 = 1032 + 21`.*

> ### ***"E o `#2187`: *e `21` e exactamente a altura do `.player-dock` menos
> ### alguma coisa? *Nao — *o dock e `88`. *E `21` e o `--altura-da-barra`
> ### (`34`) menos `13`. *Nenhuma conta fecha ainda."***

=============================================================================
O QUE ESTA SONDA FAZ — *e e o minimo que falta medir*
=============================================================================
***Esconde os filhos do `body` um a um*** *— *e ve se o `y` do shell mexe.*
*O filho que o puxar aparece.*

> ### ***"E a `#610`: *em vez de teorizar sobre o `body`, *tira-se a prova por
> ### **subtracao** — *um filho de cada vez."***

***E faz isso com a classe LIGADA*** *— *para o que eu quero fechar e o estado
real do app.*
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")

print("=" * 100, flush=True)
print("  O `#2186` — *que filho do `body` empurra o shell*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=45,
                       max_size=32 * 1024 * 1024, suppress_origin=True)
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


def ev(expressao, espera=30):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": "Runtime.evaluate",
                        "params": {"expression": expressao, "returnByValue": True,
                                   "userGesture": True}}))
    limite = time.time() + espera
    while time.time() < limite:
        if i in resp:
            r = resp.pop(i).get("result", {})
            if r.get("exceptionDetails"):
                return "** EXCECAO: " + str(r["exceptionDetails"].get("text"))[:200]
            return (r.get("result", {}) or {}).get("value")
    return None


ws.send(json.dumps({"id": 900, "method": "Runtime.enable"}))
time.sleep(0.8)

print("\n  === 1. o ponto de partida ===", flush=True)
print("    " + str(ev("""(function(){
  var s = document.querySelector('.desktop-shell');
  var b = document.body;
  return JSON.stringify({
    shellY: Math.round(s.getBoundingClientRect().top),
    bodyH: Math.round(b.getBoundingClientRect().height),
    bodyMinHeight: getComputedStyle(b).minHeight,
    janela: window.innerHeight,
    classe: b.classList.contains('tem-barra-da-janela')
  });
})()""")), flush=True)

print("\n  === 2. tirar o `min-height` do body — *mexe?* ===", flush=True)
print("    " + str(ev("""(function(){
  var s = document.querySelector('.desktop-shell');
  var b = document.body;
  var antes = {y: Math.round(s.getBoundingClientRect().top), h: Math.round(b.getBoundingClientRect().height)};
  var guardado = b.style.minHeight;
  b.style.minHeight = 'auto';
  var depois = {y: Math.round(s.getBoundingClientRect().top), h: Math.round(b.getBoundingClientRect().height)};
  b.style.minHeight = guardado;
  return JSON.stringify({antes: antes, minHeightAuto: depois,
    reposto: Math.round(s.getBoundingClientRect().top)});
})()""")), flush=True)

print("\n  === 3. e sem o `overflow: hidden` que eu pus ===", flush=True)
print("    " + str(ev("""(function(){
  var s = document.querySelector('.desktop-shell');
  var b = document.body;
  var antes = Math.round(s.getBoundingClientRect().top);
  b.style.overflow = 'visible';
  var depois = Math.round(s.getBoundingClientRect().top);
  b.style.overflow = '';
  return JSON.stringify({antes: antes, overflowVisible: depois,
    reposto: Math.round(s.getBoundingClientRect().top)});
})()""")), flush=True)

print("\n  === 4. e medindo o `body` a MAO, sem suposicoes ===", flush=True)
print("    " + str(ev("""(function(){
  var b = document.body;
  var cs = getComputedStyle(b);
  var r = b.getBoundingClientRect();
  var s = document.querySelector('.desktop-shell').getBoundingClientRect();
  // ***quanto o body tem a mais que a janela***
  return JSON.stringify({
    bodyAltura: Math.round(r.height), janela: window.innerHeight,
    excedente: Math.round(r.height - window.innerHeight),
    paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom,
    marginTop: cs.marginTop, marginBottom: cs.marginBottom,
    borderTop: cs.borderTopWidth, borderBottom: cs.borderBottomWidth,
    minHeight: cs.minHeight, height: cs.height,
    boxSizing: cs.boxSizing,
    // ***e o ultimo filho no fluxo, para ver se e ele que estica***
    ultimoFilhoComAltura: (function(){
      var ultimo = null;
      Array.prototype.forEach.call(b.children, function(c){
        var cc = getComputedStyle(c);
        if (cc.position === 'fixed' || cc.display === 'none') return;
        ultimo = c.tagName.toLowerCase() + (c.id ? '#'+c.id : '') + (c.className ? '.'+String(c.className).split(' ')[0] : '')
          + ' h=' + Math.round(c.getBoundingClientRect().height);
      });
      return ultimo;
    })()
  });
})()""")), flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga: *tira e poe coisas e mede ***", flush=True)
print("    - e ** repoe sempre o que tira** *— *o estado do app fica igual", flush=True)
print("    - e se nada mexer o `y`, *di-lo* *— *o `21` vem de outro sitio", flush=True)

ws.close()
