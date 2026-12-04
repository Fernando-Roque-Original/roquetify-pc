"""O `#111` — *ha DOIS botoes de aleatorio, e eu medi UM.*

=============================================================================
O QUE ACONTECEU
=============================================================================
***A auditoria mediu o `#vtr-shuffle` (o da VITRINE) e deu:***

    ANTES:  aria=** false ** · cor `rgb(179,179,179)`
    DEPOIS: aria=** true **  · cor `rgb(179,179,179)`   <<< e o mesmo cinzento

***E o `#player-shuffle` (o do DOCK) deu:***

    DEPOIS: aria=** true ** · cor `rgb(30, 215, 96)`    <<< ** este acende **

> ### ***"Mas a imagem 5 dele e `39x37` — *um recorte pequeno — *e eu **nao sei qual dos
> dois** ele recortou."***

=============================================================================
E SAO **DOIS** BOTOES, com o MESMO ICONE
=============================================================================
***Um na vitrine (`#vtr-shuffle`), *e um no dock (`#player-shuffle`) — *e o da vitrine
copia apenas o `aria-pressed`, o `title` e o `aria-label`.***

> ***"Logo o defeito pode ser **num**, no **outro**, ou nos **dois** — *e medir um so nao
> responde."***

***Esta sonda mede os DOIS, ao mesmo tempo, *e diz o que cada um faz:***
   *a cor, o fundo, e o `aria-pressed` — *antes e depois do clique.*

***E ela mede TAMBEM o `#vtr-repeat`, o `#vtr-letra` e o `#vtr-disco`** — *porque o
operador disse que «nao da pra saber se estao ativos», *e estes sao os quatro da vitrine.*
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
ALVO_URL = "http://127.0.0.1:4173/#/library"

print("=" * 100, flush=True)
print("  O `#111` — OS QUATRO BOTOES DA VITRINE E OS QUATRO DO DOCK", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote(ALVO_URL, safe='')}"
try:
    req = urllib.request.Request(abrir, method="PUT")
    nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
except Exception as e:
    print(f"\n  ** nao consegui abrir a aba: {str(e)[:90]} **", flush=True)
    raise SystemExit(1)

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
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:110]
    v = (res.get("result") or {}).get("value")
    return "** NONE" if v is None else v


cmd("Runtime.enable")
cmd("Page.enable")

for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(3)
print(f"\n  a pagina ** {ev('document.readyState')} **", flush=True)

# ===========================================================================
# OS QUATRO PARES: *o da vitrine e o do dock*
# ===========================================================================
PARES = [
    ("aleatorio", "vtr-shuffle", "player-shuffle"),
    ("repetir", "vtr-repeat", "player-repeat"),
    ("letra", "vtr-letra", "lyrics-toggle"),
    ("disco", "vtr-disco", "disco-toggle"),
]

MEDE = (
    "JSON.stringify((function(){"
    " var ids = %s;"
    " var out = {};"
    " ids.forEach(function(id){"
    "   var e = document.getElementById(id);"
    "   if (!e) { out[id] = 'NAO EXISTE'; return; }"
    "   var r = e.getBoundingClientRect();"
    "   var cs = getComputedStyle(e);"
    "   out[id] = { aria: e.getAttribute('aria-pressed'),"
    "               cor: cs.color, fundo: cs.backgroundColor,"
    "               opacidade: cs.opacity,"
    "               tamanho: (r.width > 0) ? Math.round(r.width) + 'x' + Math.round(r.height) : '0x0',"
    "               titulo: (e.title || '').slice(0, 40),"
    "               classe: String(e.className).slice(0, 40) };"
    " });"
    " return out;"
    " })())"
)

TODOS = [x for par in PARES for x in par[1:]]
ANTES = json.loads(ev(MEDE % json.dumps(TODOS)))

print(f"\n  === ANTES de clicar ===", flush=True)
for rotulo, naVitrine, noDock in PARES:
    for id_ in (naVitrine, noDock):
        v = ANTES.get(id_)
        if v == "NAO EXISTE":
            print(f"    {rotulo:10} {id_:18} ** NAO EXISTE **", flush=True)
            continue
        print(f"    {rotulo:10} {id_:18} aria={str(v['aria']):5} cor={v['cor']:20} "
              f"fundo={v['fundo']:20} {v['tamanho']:8}", flush=True)

# **E clico nos QUATRO da vitrine** - *um a um, e vejo cada um.*
print(f"\n  === e clico nos QUATRO da vitrine ===", flush=True)
for rotulo, naVitrine, noDock in PARES:
    clicou = ev(f"(function(){{ var e = document.getElementById('{naVitrine}');"
                f" if (!e) return 0; e.click(); return 1; }})()")
    time.sleep(0.9)
    DEPOIS = json.loads(ev(MEDE % json.dumps([naVitrine, noDock])))
    print(f"\n    --- {rotulo} (cliquei em `{naVitrine}`: {clicou}) ---", flush=True)
    for id_ in (naVitrine, noDock):
        a = ANTES.get(id_)
        d = DEPOIS.get(id_)
        if a == "NAO EXISTE" or d == "NAO EXISTE":
            print(f"      {id_:18} ** NAO EXISTE **", flush=True)
            continue
        # **E o que MUDOU?** - *a cor e o `aria`.*
        mudouAria = a["aria"] != d["aria"]
        mudouCor = a["cor"] != d["cor"]
        mudouFundo = a["fundo"] != d["fundo"]
        marca = []
        if mudouAria: marca.append("aria")
        if mudouCor: marca.append(f"** cor {a['cor']} -> {d['cor']} **")
        if mudouFundo: marca.append(f"** fundo {a['fundo']} -> {d['fundo']} **")
        print(f"      {id_:18} aria={str(d['aria']):5} cor={d['cor']:20} "
              f"{' · '.join(marca) if marca else '** NADA MUDOU **'}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o perfil do Chrome esta VAZIO: a vitrine pode nao estar montada", flush=True)
print("    - e o clique dispara o handler do app: *o estado pode nao mudar se nao houver faixa*", flush=True)
