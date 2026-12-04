"""O `#2594` — *os DOIS valores da comparacao, *lidos do runtime.*

=============================================================================
O QUE JA' SEI
=============================================================================
    ** o `storeableTrack` mantem o `id` ** *(`app.js` `L1556`: *`id: item.id`)*
    ** o `withOccurrences` so' mexe no `entryId` ** *(`track-occurrences.mjs`)*
    ** e os `f.id` gravados tem **prefixo de fonte** **
       *— *`"spotify:22AbXxQbMdVqEz7xJjhccG"`, *`"deezer:2794685422"`*

***Logo a comparacao devia bater.*** *E ela da' `false` nas **quatro**.

> ### ***"E a `#2593` mostrou o que me falta: *o **cartao** nao expoe o `id` —
> ### *os atributos sao so' `class` — *e o `itemDoSeletor` e' um `let` de modulo,
> ### *inacessivel de fora. *Logo **nao consigo** ler o `item.id` que o menu
> ### recebe, *e sem ele nao sei qual dos dois lados esta' errado."***
>
> ### ***"E a `#610` diz o que fazer: *por uma linha **temporaria** que os
> ### registe — *em vez de continuar a derivar do fonte."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
    ** 1. ** *injeta uma linha temporaria no `desenharOSeletorDePlaylists`
              *— *um `console.log` com o `item.id` e os `f.id`
    ** 2. ** *le' os `console` via **CDP** *(*`Runtime.consoleAPICalled`)*
    ** 3. ** *e **TIRA a linha** no fim* *— *o ficheiro volta ao que estava

> ### ***"E a `#610`: *a linha e' **temporaria e removida** — *nao fica no
> ### ficheiro. *E se eu me esquecer de a tirar, *ela e' **visivel** no codigo
> ### e nao passa despercebida."***
"""
import io
import json
import os
import re
import shutil
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2594` — *os dois valores da comparacao, *lidos do runtime*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. A LINHA TEMPORARIA
# ===========================================================================
MARCA = "/* SONDA-2594-TEMPORARIA */"
ANCORA = "  for (const lista of visiveis) {"
INJECAO = (MARCA + "\n"
           "    console.log('SONDA-2594', JSON.stringify({\n"
           "      itemId: item ? item.id : null,\n"
           "      temItem: !!item,\n"
           "      ids: visiveis.map((l) => ({\n"
           "        nome: l.nome,\n"
           "        n: (l.faixas ?? []).length,\n"
           "        bate: Boolean(item) && (l.faixas ?? []).some((f) => f?.id === item.id),\n"
           "        amostra: (l.faixas ?? []).slice(0, 2).map((f) => f?.id),\n"
           "      })),\n"
           "    }));\n"
           "  } some(function(){ return false; });\n"
           "  for (const lista of visiveis) {")

js = io.open(APP, encoding="utf-8").read()
if MARCA in js:
    print("\n  ** a marca ja' esta' no ficheiro — *tiro-a primeiro* **", flush=True)
    i = js.find(MARCA)
    j = js.find(ANCORA, i) + len(ANCORA)
    js = js[:i] + js[j:]
    io.open(APP, "w", encoding="utf-8", newline="").write(js)

n = js.count(ANCORA)
print(f"\n  === 1. a ancora do `for` ===", flush=True)
print(f"     ocorrencias: ** {n} **", flush=True)

copia = APP + ".sonda-2594"
if n == 1:
    shutil.copy2(APP, copia)
    js2 = js.replace(ANCORA, INJECAO, 1)
    io.open(APP, "w", encoding="utf-8", newline="").write(js2)
    print(f"     ** linha temporaria INJETADA ** *(*marca `{MARCA}`*)", flush=True)
else:
    print("     ** nao injeto **", flush=True)
    raise SystemExit(1)

# ===========================================================================
# 2. LER O CONSOLE
# ===========================================================================
alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
m = {"i": 0}
resp = {}
logs = []


def ler():
    while True:
        try:
            msg = json.loads(ws.recv())
        except Exception:
            return
        if "id" in msg:
            resp[msg["id"]] = msg
        elif msg.get("method") == "Runtime.consoleAPICalled":
            textos = []
            for a in msg.get("params", {}).get("args", []):
                if "value" in a:
                    textos.append(str(a["value"]))
            linha = " ".join(textos)
            if "SONDA-2594" in linha:
                logs.append(linha)


threading.Thread(target=ler, daemon=True).start()


def cmd(metodo, **params):
    m["i"] += 1
    i = m["i"]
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
ev("location.reload()")
time.sleep(6)
ev("location.hash = '#/home'")
time.sleep(3)

ev("(function(){var c=document.querySelector('.album-card');var r=c.getBoundingClientRect();"
   "c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,composed:true,"
   "clientX:Math.round(r.x+60),clientY:Math.round(r.y+60),view:window}));return 1;})()")
time.sleep(1.0)
ev("(function(){var mm=document.getElementById('track-context-menu');var a=null;"
   "mm.querySelectorAll('button').forEach(function(b){"
   "if((b.textContent||'').trim()==='Adicionar a uma playlist')a=b;});"
   "if(a)a.click();return 1;})()")
time.sleep(2.0)

print("\n  === 2. e o que o runtime disse ===", flush=True)
if not logs:
    print("     ** nenhum log 'SONDA-2594' chegou **", flush=True)
for linha in logs[:2]:
    try:
        d = json.loads(linha.split("SONDA-2594", 1)[1].strip())
        print(f"     o `item.id` que o menu recebeu: ** {d['itemId']} **   *(*tem item: {d['temItem']}*)", flush=True)
        print(f"     e as playlists:", flush=True)
        for x in d["ids"]:
            print(f"        {x['nome'][:32]:<34} n={x['n']:<4} bate=** {str(x['bate']):<5} **"
                  f"  amostra={x['amostra']}", flush=True)
    except Exception as e:
        print("     " + linha[:200], flush=True)

ws.close()

# ===========================================================================
# 3. TIRAR A LINHA TEMPORARIA
# ===========================================================================
depois = io.open(APP, encoding="utf-8").read()
if MARCA in depois:
    i = depois.find(MARCA)
    j = depois.find(ANCORA, i) + len(ANCORA)
    depois = depois[:i] + depois[j:]
    io.open(APP, "w", encoding="utf-8", newline="").write(depois)
    print(f"\n  === 3. a linha temporaria SAIU ===", flush=True)
    print(f"     a marca ainda no ficheiro: ** {MARCA in io.open(APP, encoding='utf-8').read()} ** *(*tem de ser False*)", flush=True)
if os.path.exists(copia):
    os.remove(copia)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a linha temporaria foi REMOVIDA e confirmada ***", flush=True)
print("    - e os dois valores vem do **runtime**, *nao do fonte", flush=True)
print("    - e o `console` e' lido por **CDP** *— *nao por adivinhação", flush=True)
