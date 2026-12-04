"""O `(1)` — *o tempo no dock, MEDIDO no ecra.*

=============================================================================
O QUE O OPERADOR ESCREVEU
=============================================================================
> ### ***"(1) player desalinhado como o tempo da musica ali"***

***E ele desenhou uma ELIPSE a volta do dock — *e o TEMPO esta dentro dela.***

***A correccao foi `grid-column: 2` -> `1`, e o desvio caiu de `+139px` para `0`.***

=============================================================================
E A MEDIDA QUE INTERESSA — *nao a largura do dock*
=============================================================================
> ***"Nao medir a largura do dock: *medir o TEMPO."***

***Esta sonda mede:***
   1. o `x` do `#player-current` e do `#player-duration`
   2. o centro da barra (`#player-progress`) contra o centro do dock
   3. ** e o centro do botao do PLAY** — *porque e com ele que ele compara*
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
ALVO_URL = "http://127.0.0.1:4173/#/home"

print("=" * 100, flush=True)
print("  O `(1)` — O TEMPO NO DOCK, MEDIDO NO ECRA", flush=True)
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
print(f"\n  a pagina ......... ** {ev('document.readyState')} **  ·  a janela ** {ev('innerWidth')}x{ev('innerHeight')} **", flush=True)

MEDIDA = (
    "JSON.stringify((function(){"
    " function cx(sel){ var e = document.querySelector(sel); if (!e) return null;"
    "   var r = e.getBoundingClientRect();"
    "   if (r.width === 0 || r.height === 0) {"
    "     return { x: Math.round(r.x), w: 0, centro: null, y: Math.round(r.y), h: 0,"
    "              visivel: false, motivo: 'caixa ' + Math.round(r.width) + 'x' + Math.round(r.height) };"
    "   }"
    "   return { x: Math.round(r.x), w: Math.round(r.width), centro: Math.round(r.x + r.width/2),"
    "            y: Math.round(r.y), h: Math.round(r.height), visivel: true }; }"
    " var dock = cx('.player-dock') || cx('footer');"
    " var barra = cx('#player-progress');"
    " var atual = cx('#player-current');"
    " var dur = cx('#player-duration');"
    " var play = cx('#player-play') || cx('.transport-buttons .play-button');"
    " var transporte = cx('.transport');"
    " var timeline = cx('.timeline');"
    " /** ** E o desvio SO existe se os DOIS lados tiverem caixa. ** **/"
    " var centro = (dock && dock.visivel && dock.centro !== null) ? dock.centro : null;"
    " return {"
    "   dock: dock, barra: barra, atual: atual, duracao: dur, play: play,"
    "   transporte: transporte, timeline: timeline,"
    "   desvioDoTempo: (barra && barra.visivel && centro !== null) ? (barra.centro - centro) : null,"
    "   desvioDoPlay: (play && play.visivel && centro !== null) ? (play.centro - centro) : null,"
    "   tempoNoTransporte: (barra && barra.visivel && transporte && transporte.visivel)"
    "     ? (barra.x >= transporte.x && barra.x + barra.w <= transporte.x + transporte.w) : null,"
    "   /** ** E a marca que impede o falso verde. ** **/"
    "   medivel: Boolean(dock && dock.visivel && barra && barra.visivel)"
    " };"
    " })())"
)

print(f"\n  --- a medida ---", flush=True)
r = ev(MEDIDA)
print(f"    {r}", flush=True)

# **E a leitura, ja digerida.**
if r and r.startswith("{"):
    d = json.loads(r)
    print(f"\n  --- e a leitura ---", flush=True)
    for nome in ("dock", "transporte", "timeline", "barra", "atual", "duracao", "play"):
        v = d.get(nome)
        if not v:
            print(f"    {nome:12} ** (nao existe nesta tela) **", flush=True)
            continue
        marca = "visivel" if v.get("visivel") else f"** {v.get('motivo', 'invisivel')} **"
        print(f"    {nome:12} x={str(v['x']):>5}  w={str(v['w']):>4}"
              f"  centro={str(v.get('centro')):>5}  {marca}", flush=True)

    # =====================================================================
    # O `#107` — *a guarda contra o FALSO VERDE*
    # =====================================================================
    # ***A primeira versao devolveu `desvioDoTempo: 0` — *e o dock media `0x0`.***
    # *`0 - 0 = 0`: *o desvio era zero porque **nada existia**, *e nao porque
    # estava alinhado.*
    #
    # > ### ***"E `0` e uma **mentira educada**: *parece uma resposta, *e nao e."***
    #
    # ***Logo esta sonda FALHA ALTO quando nao ha caixa*** — *em vez de devolver
    # um numero que eu podia acreditar.*
    # =====================================================================
    if not d.get("medivel"):
        print(f"\n  ** NAO MEDIVEL — o dock ou a barra nao tem caixa. **", flush=True)
        print(f"  ** O `desvioDoTempo` ({d.get('desvioDoTempo')}) NAO significa nada: *nao ha nada para medir. **", flush=True)
        print(flush=True)
        print("  --- PROVA NEGATIVA, e ela e o resultado ---", flush=True)
        print("    - o perfil do Chrome esta VAZIO, e sem faixa o dock nao se abre", flush=True)
        print("    - ** e este `NAO MEDIVEL` e a correccao do `#107`: *o `0` de antes era falso verde", flush=True)
        print("    - a medida que conta (`+139px` -> `0`) ja foi feita no Electron, em 23/10/2026", flush=True)
        ws.close()
        try:
            urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
        except Exception:
            pass
        raise SystemExit(0)

    print(f"\n    ** o desvio do TEMPO em relacao ao dock: "
          f"{d.get('desvioDoTempo')} px **", flush=True)
    print(f"    e o desvio do PLAY: .................... {d.get('desvioDoPlay')} px", flush=True)
    print(f"    e o tempo esta DENTRO do transporte? ... ** {d.get('tempoNoTransporte')} **", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o perfil do Chrome esta VAZIO: o dock pode nao ter faixa nenhuma", flush=True)
print("    - e a medida e do LAYOUT, com a janela a 929x917 — nao a 1920", flush=True)
print("    - logo o numero que conta e o DESVIO, e nao o x absoluto", flush=True)
