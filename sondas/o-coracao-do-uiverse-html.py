"""O CORACAO DO UIVERSE — *a aba «HTML» do painel de codigo.*

=============================================================================
E O `#1969` — *o painel tem DUAS abas, e eu lia a errada*
=============================================================================
***MEDIDO na ronda 6, na pagina dele:***

    ** `button` «HTML» ** ... *`1081,118` *`130x32`*   <<< ** a aba certa **
    ** `button` «CSS» ** .... *`1211,118` *`130x32`*  *— *e era a que estava **activa**
    ** e a arvore ** ....... `div.flex [** HTML CSS **]` *e um `button.copy-all` *«Copy»

> ### ***"E a `#243` pela **setima** vez: *o conteudo estava a **um clique**,
> ### *e eu lia a **outra** aba."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
1. ** carrega na aba «HTML» ** *— *pelo `textContent` exacto
2. ** espera o painel trocar **
3. ** e le o codigo ** *— *do `pre`/`textarea` do editor
4. ** e imprime-o inteiro ** *— *para eu ver os `<svg>` com os `d`

> ### ***"E a prova negativa: *se a aba nao mudar o conteudo, *di-lo* — *em
> ### vez de concluir «nao existe»."***
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP_CHROME", "http://127.0.0.1:9222")

print("=" * 100, flush=True)
print("  O CORACAO DO UIVERSE — *a aba «HTML»*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if "uiverse" in (a.get("url") or "")), None)
if not aba:
    print("  ** a aba do Uiverse nao esta aberta **", flush=True)
    raise SystemExit(1)
print(f"  a aba: {aba['url'][:80]}", flush=True)

ws = create_connection(aba["webSocketDebuggerUrl"], timeout=45,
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

LEITOR = """(function(){
  var ta = document.querySelector('.npm__react-simple-code-editor__textarea');
  var pre = document.querySelector('.editor pre') || document.querySelector('.editor');
  return JSON.stringify({
    daTextarea: ta ? (ta.value || '').length : null,
    doPre: pre ? (pre.textContent || '').length : null,
    texto: ta ? (ta.value || '') : (pre ? pre.textContent : null)
  });
})()"""

print("\n  === 1. ANTES do clique — *o que o painel mostra* ===", flush=True)
antes = None
try:
    antes = json.loads(ev(LEITOR) or "{}")
except Exception:
    antes = {}
print(f"    textarea={antes.get('daTextarea')}  pre={antes.get('doPre')}", flush=True)
print(f"    inicio: {str(antes.get('texto'))[:90]!r}", flush=True)

print("\n  === 2. carrego na aba «HTML» ===", flush=True)
clique = ev("""(function(){
  var alvos = [];
  Array.prototype.forEach.call(document.querySelectorAll('button'), function(b){
    if ((b.textContent || '').trim() === 'HTML') alvos.push(b);
  });
  if (!alvos.length) return 'nao achei o botao HTML';
  // ***prefiro o que esta no painel de codigo (junto ao «CSS»)***
  var b = alvos[0];
  alvos.forEach(function(x){ if (/px-3/.test(String(x.className))) b = x; });
  b.click();
  return 'carreguei: ' + b.textContent.trim() + '  em ' + Math.round(b.getBoundingClientRect().x) + ',' + Math.round(b.getBoundingClientRect().y);
})()""")
print(f"    {clique}", flush=True)
time.sleep(2.5)

print("\n  === 3. DEPOIS — *o codigo da aba HTML* ===", flush=True)
depois = None
try:
    depois = json.loads(ev(LEITOR) or "{}")
except Exception:
    depois = {}
print(f"    textarea={depois.get('daTextarea')}  pre={depois.get('doPre')}", flush=True)
texto = depois.get("texto") or ""
print(flush=True)
print("  ---------------------------------------------------------------", flush=True)
print(texto[:4000], flush=True)
print("  ---------------------------------------------------------------", flush=True)

# ***e se o texto tiver `svg`, extraio os `d`***
import re
ds = re.findall(r'd="([^"]{20,})"', texto)
print(f"\n  === 4. os `d` encontrados: {len(ds)} ===", flush=True)
for d in ds:
    print(f"      {d[:400]}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga beleza: *mostra o codigo da aba ***", flush=True)
print("    - e se a aba nao mudar o conteudo, *o `antes` e o `depois` sao iguais* *e di-lo*", flush=True)
print("    - e se nao houver `d`, *diz `0`* *e nao inventa um coracao*", flush=True)

ws.close()
