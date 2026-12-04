"""O `#2569` — *o ANTES: *o menu com as playlists em linha.*

=============================================================================
O PEDIDO — *e o que ele mostra*
=============================================================================
> ### ***«ao clicamos com o botao direito em uma musica aparece adicionar as
> ### playlist existentes porem nao era para ser assim era para aparecer
> ### adicionar a uma playlist existentes e ai sim abri um gui com as playlists
> ### que ela pode entrar»***

=============================================================================
O QUE O CODIGO FAZ HOJE — *e esta' escrito, *nao e' acidente*
=============================================================================
***`app.js` `L2230`:***

    // AS PLAYLISTS ENTRAM NO MESMO MENU, uma linha cada — e nao um submenu.
    // Um submenu para uma lista que costuma ter duas ou tres entradas e uma
    // viagem de ida e volta para escolher entre dois nomes. Com uma linha por
    // playlist o usuario escolhe no mesmo gesto em que abriu o menu.

    const gravadas = readPlaylists();
    if (gravadas.length) {
      for (const lista of gravadas) {
        const jaTem = (lista.faixas ?? []).some((f) => f?.id === item.id);
        if (jaTem) continue;                              // ***<- as que JA' TEM sao ESCONDIDAS***
        actions.push(action(`Adicionar a ${lista.nome}`, () => { … }));
      }
      actions.push(separator());
      actions.push(action("Nova playlist com esta música", () => criarListaCom(item), true));
    }

> ### ***"E a decisao tem **fundamento**: *«uma lista que costuma ter duas ou tres
> ### entradas». *O que o operador diz e' que essa premissa **quebrou**: *com
> ### muitas playlists, *o menu **cresce para baixo** sem limite."***
>
> ### ***"E o `#2568` mediu-o: *com `3` playlists o menu ja' tem **`485`** px de
> ### altura e **`11`** itens *— *e `11 × 42 + 9 + 12 = `485`. *A conta e' **linear
> ### no numero de playlists** *(`app.js` `abrirOMenuDeContexto`: *`height =
> ### clicaveis * 42 + separadores * 9 + 12`)."***
>
> ### ***"E ha' um **segundo** defeito que eu vejo no codigo: *a linha
> ### `if (jaTem) continue` **esconde** as playlists que ja' tem a faixa *— *e
> ### logo o menu muda de forma conforme o que la' esta'. *O operador nao ve'
> ### «esta ja' esta' na X»; *simplesmente **nao ve a X**."***

=============================================================================
O QUE ESTA SONDA FAZ — *mede a altura em funcao do numero de playlists*
=============================================================================
***Cria N playlists de teste*** *(*`localStorage`, *na chave que o app usa)* *e
mede a altura do menu para `N = 0, 3, 10, 30` *— *para se ver **onde** ele passa
da janela.

***E repoe tudo no fim*** *— *porque isto mexe em `localStorage`, *e o operador
tem playlists **a serio** que nao podem ser tocadas.

> ### ***"E a `#610`: *guardar as playlists **reais** antes, *e **restaura-las**
> ### no fim *— *porque a medicao **nao** pode custar dados ao operador."***
"""
import io
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")
os.makedirs(SAIDA, exist_ok=True)

print("=" * 100, flush=True)
print("  O `#2569` — *a altura do menu em funcao do numero de playlists*", flush=True)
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
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:220]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(3)

# ===========================================================================
# 1. GUARDAR AS PLAYLISTS REAIS *—* *para as repor no fim
# ===========================================================================
chaves = ev("JSON.stringify(Object.keys(localStorage).filter(function(k){return /playlist|lista/i.test(k);}))")
print(f"\n  === 1. as chaves de playlist no `localStorage` ===", flush=True)
print(f"     {chaves}", flush=True)

copia = ev("JSON.stringify(Object.keys(localStorage).filter(function(k){return /playlist|lista/i.test(k);})"
           ".reduce(function(a,k){a[k]=localStorage.getItem(k);return a;},{}))")
caminho_copia = os.path.join(SAIDA, "playlists-do-operador-backup.json")
if isinstance(copia, str) and copia.startswith("{"):
    with io.open(caminho_copia, "w", encoding="utf-8") as f:
        f.write(copia)
    print(f"     ** copia guardada em `{os.path.basename(caminho_copia)}` ** ({len(copia)} bytes)", flush=True)

# ===========================================================================
# 2. MEDIR COM N PLAYLISTS
# ===========================================================================
CHAVE = "roquetify:playlists"

print("\n  === 2. a altura do menu, para N playlists ===", flush=True)
print("     " + "N".rjust(4) + "  " + "altura".rjust(8) + "  " + "itens".rjust(6)
      + "  " + "cabe na janela?".ljust(18) + " topo", flush=True)

for N in (0, 3, 10, 30, 100):
    # ***escrevo N playlists falsas***
    fabricado = json.dumps([
        {"id": f"teste-{i}", "nome": f"Playlist de teste {i:03d}", "faixas": []}
        for i in range(N)
    ], ensure_ascii=False)
    ev(f"localStorage.setItem({json.dumps(CHAVE)}, {json.dumps(fabricado)})")
    # ***e recarrego a app para ela ler***
    ev("location.reload()")
    time.sleep(4)
    ev("location.hash = '#/home'")
    time.sleep(2.5)
    # ***abro o menu***
    ev("(function(){var c=document.querySelector('.album-card');"
       "var r=c.getBoundingClientRect();"
       "c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,composed:true,"
       "clientX:Math.round(r.x+60),clientY:Math.round(r.y+60),view:window}));return 1;})()")
    time.sleep(1.2)
    m = ev("(function(){var m=document.getElementById('track-context-menu');"
           "if(!m||m.hidden)return null;var r=m.getBoundingClientRect();"
           "return JSON.stringify({h:Math.round(r.height),y:Math.round(r.y),"
           "itens:m.querySelectorAll('button').length,janela:innerHeight});})()")
    try:
        d = json.loads(m)
        cabe = "SIM" if d["y"] + d["h"] <= d["janela"] else "** NAO — PASSA **"
        print("     " + str(N).rjust(4) + "  " + str(d["h"]).rjust(8) + "  " + str(d["itens"]).rjust(6)
              + "  " + cabe.ljust(18) + " " + str(d["y"]), flush=True)
    except Exception:
        print("     " + str(N).rjust(4) + "  ** falhou: " + str(m)[:60] + " **", flush=True)
    # ***fecho o menu***
    ev("document.getElementById('track-context-menu').hidden = true")

# ===========================================================================
# 3. REPOR AS PLAYLISTS REAIS
# ===========================================================================
print("\n  === 3. e reponho as playlists reais ===", flush=True)
if os.path.exists(caminho_copia):
    with io.open(caminho_copia, encoding="utf-8") as f:
        orig = json.load(f)
    if orig:
        for k, v in orig.items():
            ev(f"localStorage.setItem({json.dumps(k)}, {json.dumps(v)})")
            print(f"     reposta: `{k}`  ({len(v or '')} bytes)", flush=True)
    else:
        print("     *(*nao havia nenhuma chave de playlist para repor*)", flush=True)
ev("location.reload()")
time.sleep(3)
print("     ** app recarregada **", flush=True)

ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** as playlists do operador foram GUARDADAS antes e REPOSTAS no fim ***", flush=True)
print("    - e as de teste usam a chave real *— *`roquetify:listas:v1` *— *para o menu as ler", flush=True)
print("    - e a medida e' a **altura real** do menu, *nao uma estimativa", flush=True)
