"""O `⊕` NAO ABRE O MENU — e das tres hipoteses, qual e?

***MEDIDO em 22/10/2026:***

    o botao existe .......... add=x95 y894 44x44, com o `plus-circle` visivel
    e o clique ............... ** menuAberto: false, itens: [] **

***As tres hipoteses, e como se distinguem:***

    A. o listener nao esta ligado ....... `getEventListeners` (nao existe no CDP assim)
    B. o `currentTrack` e nulo .......... o `if (!currentTrack) return;` sai em silencio
    C. o `openTrackMenu` lanca .......... a excecao aparece na consola

***Esta sonda testa as tres, e mais uma: o `openTrackMenu` a ser chamado A MAO.***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
n = [0]
resp = {}
excecoes = []
consola = []


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m
        elif m.get("method") == "Runtime.exceptionThrown":
            d = ((m.get("params") or {}).get("exceptionDetails") or {})
            excecoes.append(str((d.get("exception") or {}).get("description") or d.get("text"))[:200])
        elif m.get("method") == "Runtime.consoleAPICalled":
            p = m.get("params") or {}
            consola.append(" ".join(str(a.get("value", a.get("description", "?"))) for a in (p.get("args") or []))[:160])


threading.Thread(target=ler, daemon=True).start()


def cmd(met, **p):
    n[0] += 1
    i = n[0]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    t0 = time.time()
    while time.time() - t0 < 75:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:250]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(14)

print("=" * 84)
print("  O `⊕` NAO ABRE O MENU — qual das tres?")
print("=" * 84)

print("\n  A. o botao esta na pagina, e o app.js correu ate ao fim?")
print("     " + str(ev("""JSON.stringify({
  botaoExiste: !!document.getElementById('player-add-playlist'),
  marcadorDoFim: typeof window.__roquetifyPronto !== 'undefined',
  playerProgressExiste: !!document.getElementById('player-progress'),
  temHandler: !!document.getElementById('player-add-playlist').onclick
})""")))

print("\n  B. o `currentTrack` tem valor? (sem faixa, o handler sai em silencio)")
print("     e vou procurar uma pista na tela: o titulo do player")
print("     " + str(ev("JSON.stringify({ titulo: document.getElementById('player-title').textContent, "
                        "artista: document.getElementById('player-artist').textContent, "
                        "artSrc: (document.getElementById('player-art').src || '').slice(0, 40) })")))

print("\n  C. e agora eu ABRO o menu A MAO — o `openTrackMenu` funciona?")
print("     ** mas o `openTrackMenu` esta dentro do modulo, e nao no `window`.")
print("     ** logo o que eu posso testar e: clicar no `#player-add-playlist` e ver a consola")

excecoes.clear()
ev("(function(){ document.getElementById('player-add-playlist').click(); return 1; })()")
time.sleep(1.0)
print("     e depois do clique:")
print("       o menu ....... " + str(ev("!document.getElementById('track-context-menu').hidden")))
print("       itens ........ " + str(ev("document.getElementById('track-context-menu').children.length")))
if excecoes:
    print("       ** e houve EXCECAO:")
    for e in excecoes[-3:]:
        print("          " + e)
else:
    print("       ** e nenhuma excecao")

print("\n  D. e o MESMO clique no `#player-favorite` — esse funciona? (comparacao)")
antes = ev("document.getElementById('player-favorite').getAttribute('aria-pressed')")
ev("(function(){ document.getElementById('player-favorite').click(); return 1; })()")
time.sleep(0.6)
depois = ev("document.getElementById('player-favorite').getAttribute('aria-pressed')")
print(f"     aria-pressed: {antes} -> {depois}   {'mudou' if antes != depois else '** nao mudou'}")
ev("(function(){ document.getElementById('player-favorite').click(); return 1; })()")

print("\n  E. e se eu clicar no `⋮` de um cartao (que usa o mesmo openTrackMenu)?")
print("     " + str(ev("""(function(){
  var mais = document.querySelector('.track-more, .track-actions button:last-child');
  if (!mais) return '** nao achei um botao mais num cartao';
  mais.click();
  return 'cliquei em ' + (mais.className || mais.id);
})()""")))
time.sleep(0.8)
print("     e o menu agora: " + str(ev("JSON.stringify({aberto: !document.getElementById('track-context-menu').hidden, "
                                       "itens: document.getElementById('track-context-menu').children.length})")))

print("\n  --- PROVA NEGATIVA ---")
print("    - nao inspecionei os listeners com o `getEventListeners` (precisa do contexto do console)")
print("    - e nao testei em outra rota alem da Inicio")
ws.close()
