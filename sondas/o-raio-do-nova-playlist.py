"""O `#2608` — *o `border-radius` do «Nova playlist»: *quadrado, *e devia ser redondo.*

=============================================================================
O QUE O OPERADOR VIU — *e ele tem razao*
=============================================================================
> ### ***«o hover em cima de nova playlist no submenu e' quadrado enquanto das
> ### outras opcoes e' arredondado nos cantos consegue conferir»***

=============================================================================
A CAUSA — *medida no CSS (`#2607`)*
=============================================================================
    ** `.seletor-item` ** *(*as playlists)* ** `border-radius: ** 4px **` *** ** ✅
    ** `.seletor-criar` ** *(*o «+ Nova playlist»)* ** *** sem raio nenhum *** ** ❌

***E os dois usam o **mesmo** `:hover`:***
    `.seletor-item:hover { background: var(--veu-forte); }`
    `.seletor-criar:hover { background: var(--veu-forte); }`

*— *logo um pinta **redondo** e o outro **quadrado**.

> ### ***"E' a `#243`: *dois `:hover` iguais, *e um `border-radius` que so' um
> ### deles tem."***
>
> ### ***"E eu apanhei-o a **escrever**: *pus `border-bottom: 1px solid var(--line)`
> ### no `.seletor-criar` *(*o separador, *como o Spotify*)* *e `margin-bottom: 6px`
> ### *— *e **esqueci o raio**, *porque o separador deu-me a ilusao de a linha
> ### estar «fechada»."***

=============================================================================
O QUE ESTA SONDA FAZ — *mede, *corrige, *e mede outra vez*
=============================================================================
    ** 1. ** *mede o `border-radius` **computado** dos dois *(*no app a correr*)*
    ** 2. ** *acrescenta o raio ao `.seletor-criar`* *— *o **mesmo** `4px` dos itens
    ** 3. ** *e mede outra vez* *— *os dois tem de dar o **mesmo** valor

> ### ***"E a `#610`: *medir o **computado**, *nao o declarado — *porque pode
> ### haver outro sitio a dar o raio."***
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
CSS = os.path.join(RAIZ, "styles.css")

print("=" * 100, flush=True)
print("  O `#2608` — *o raio do «Nova playlist»*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. A REGRA DECLARADA
# ===========================================================================
c = io.open(CSS, encoding="utf-8").read()
limpo = re.sub(r"/\*[\s\S]*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), c)
print("\n  === 1. o que o CSS declara ===", flush=True)
for sel in (".seletor-item", ".seletor-criar"):
    m = re.search(r"(?m)^" + re.escape(sel) + r"\s*\{([^}]*)\}", limpo)
    if m:
        r = re.search(r"border-radius:\s*([^;]+)", m.group(1))
        print(f"     `{sel}`: ** {r.group(1).strip() if r else '(nenhum)'} **", flush=True)

# ===========================================================================
# 2. A CORRECCAO
# ===========================================================================
ANTES = """.seletor-criar {
  display: flex; align-items: center; gap: 8px;
  width: 100%; box-sizing: border-box;
  min-height: 40px;
  padding: 6px 8px;
  border: 0; border-bottom: 1px solid var(--line);
  margin-bottom: 6px;"""

NOVO = """.seletor-criar {
  display: flex; align-items: center; gap: 8px;
  width: 100%; box-sizing: border-box;
  min-height: 40px;
  padding: 6px 8px;
  border: 0; border-bottom: 1px solid var(--line);
  margin-bottom: 6px;
  /* ***O `#2608` — *e o raio que faltava.***
   *
   * ***O operador viu-o:*** *«o hover em cima de nova playlist no submenu e'
   * quadrado enquanto das outras opcoes e' arredondado nos cantos».*
   *
   * ***E a causa:*** *o `.seletor-item` tem `border-radius: 4px` e este **nao
   * tinha nenhum** *— *e os dois usam o **mesmo** `:hover`
   * (`background: var(--veu-forte)`). *Logo um pintava **redondo** e o outro
   * **quadrado**.
   *
   * > ### ***"E' a `#243`: *dois `:hover` iguais, *e um `border-radius` que so'
   * > ### um deles tem."***
   *
   * ***E eu apanhei-o a escrever:*** *pus o `border-bottom` (o separador, como o
   * Spotify) *e **esqueci o raio** — *o separador deu-me a ilusao de a linha
   * estar «fechada». *O **mesmo** `4px` dos itens, *para nao inventar um
   * segundo numero.
   */
  border-radius: 4px;"""

n = c.count(ANTES)
print(f"\n  === 2. a correccao ===", flush=True)
print(f"     ocorrencias da regra: ** {n} **", flush=True)

if n == 1:
    c2 = c.replace(ANTES, NOVO)
    bk = CSS + ".antes-do-raio-do-nova-playlist"
    if not os.path.exists(bk):
        shutil.copy2(CSS, bk)
        print(f"     copia: `{os.path.basename(bk)}`", flush=True)
    io.open(CSS, "w", encoding="utf-8", newline="").write(c2)
    print(f"     ** ESCRITO ** — {len(c)} -> {len(c2)} caracteres", flush=True)
else:
    print("     ** nao mexo *(`#107`)* **", flush=True)
    raise SystemExit(1)

lido = io.open(CSS, encoding="utf-8").read()
limpo2 = re.sub(r"/\*[\s\S]*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), lido)
print("\n  === 3. e o CSS agora declara ===", flush=True)
for sel in (".seletor-item", ".seletor-criar"):
    m = re.search(r"(?m)^" + re.escape(sel) + r"\s*\{([^}]*)\}", limpo2)
    if m:
        r = re.search(r"border-radius:\s*([^;]+)", m.group(1))
        print(f"     `{sel}`: ** {r.group(1).strip() if r else '(nenhum)'} **", flush=True)

n_regras = len(re.findall(r"([^\n{}]+)\{([^{}]*)\}", limpo2))
print(f"\n     regras: ** {n_regras} **", flush=True)

# ===========================================================================
# 4. E O COMPUTADO, *no app a correr*
# ===========================================================================
alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
m = {"i": 0}
resp = {}


def ler():
    while True:
        try:
            msg = json.loads(ws.recv())
        except Exception:
            return
        if "id" in msg:
            resp[msg["id"]] = msg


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
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:220]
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
time.sleep(1.5)

print("\n  === 4. e o COMPUTADO, *no app a correr* ===", flush=True)
print("     " + str(ev("(function(){"
                     "var l = document.getElementById('seletor-lista');"
                     "var criar = document.getElementById('seletor-criar');"
                     "var itens = l ? l.querySelectorAll('.seletor-item') : [];"
                     "var primeiro = itens.length ? getComputedStyle(itens[0]).borderRadius : '(sem itens)';"
                     "var doCriar = criar ? getComputedStyle(criar).borderRadius : '(sem criar)';"
                     "return JSON.stringify({"
                     "oItem: primeiro, oCriar: doCriar,"
                     "saoIguais: primeiro === doCriar}, null, 1);})()")), flush=True)

ev("(function(){var d=document.getElementById('seletor-de-playlists'); if(d&&d.open)d.close(); return 1;})()")
ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o valor e' o MESMO dos itens *** *— *`4px`, *nao um numero novo", flush=True)
print("    - e a medida e' a **computada**, *no app a correr", flush=True)
print("    - e **nao** toquei no `:hover` *nem no `:active` *— *so' no raio", flush=True)
print("    - e ha' copia `styles.css.antes-do-raio-do-nova-playlist`", flush=True)
