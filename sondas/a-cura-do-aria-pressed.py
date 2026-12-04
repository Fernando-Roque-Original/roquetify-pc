"""A CURA DO `#829` — *provada no MEU browser, *sem tocar no dele.*

=============================================================================
O QUE ESTA SONDA PROVA — *e o que NAO prova*
=============================================================================
    ✅ PROVA ....... *que a regra nova (`styles.css` **`v=223`**) pinta **dois**
                     canais *— *e que o botao ligado passa a ter `background`
    ❌ NAO PROVA ... *que chegou a tela DELE *— *e ele serve o `v=222`

> ### ***"E o `#838`: *ele esta a servir o `styles.css` `v=222` — *e eu mudei
> ### para **`v=223`** — *e o app nao recarregou."***
>
> ### ***"E o `#841`: *posso provar a cura num browser **meu** — *e isso **nao**
> ### toca no dele."***

=============================================================================
E A MEDIDA — *a mesma dos `19`: *trocar `aria-pressed` e ler a CARA*
=============================================================================
*A diferenca: *aqui a pagina e **minha** (`4173`), *e serve o `v=223`.*
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A CURA DO `#829` — *provada no MEU browser*", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
req = urllib.request.Request(abrir, method="PUT")
nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
alvo_id = nova.get("id")

ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
nmsg = {"n": 0}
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
    nmsg["n"] += 1
    i = nmsg["n"]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    fim = time.time() + 60
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True,
            awaitPromise=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e2 = res["exceptionDetails"]
        d = ((e2.get("exception") or {}).get("description") or e2.get("text") or "?")
        return "** EXCECAO: " + str(d)[:160]
    if "value" not in (res.get("result") or {}):
        return "** SEM VALOR **"
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2.5)

# ===========================================================================
# 1. QUAL `styles.css` ESTA A SERVIZIO?
# ===========================================================================
print(f"\n  === 1. qual `styles.css` esta a servico ===", flush=True)
versao = ev("""
(function(){
  var l = document.querySelector('link[href*="styles.css"]');
  return l ? l.getAttribute('href') : '** nao ha link **';
})()
""")
print(f"    o `link` ...... ** {versao} **", flush=True)

# ***E a REGRA existe mesmo no ficheiro servido?***
tem = ev("""
(function(){
  var achou = null;
  for (var i = 0; i < document.styleSheets.length; i++) {
    var s = document.styleSheets[i];
    var regras;
    try { regras = s.cssRules; } catch (e) { continue; }
    if (!regras) continue;
    for (var j = 0; j < regras.length; j++) {
      var r = regras[j];
      if (r.selectorText && r.selectorText.indexOf('.player-tools .icon-button[aria-pressed="true"]') >= 0) {
        achou = r.cssText;
      }
    }
  }
  return achou;
})()
""")
print(f"    a regra nova .. ** {tem} **", flush=True)

# ===========================================================================
# 2. E A PROVA — *a cara muda?*
# ===========================================================================
# ***E a faixa de sonda, *para o player existir.***
ev("""
(function(){
  try {
    localStorage.setItem('roquetify:favorites', JSON.stringify([
      { id: 'sonda-cura', name: 'Faixa da cura', creator: 'Sonda',
        streamUrl: 'https://example.invalid/c.mp3', type: 'audio', source: 'sonda',
        sourceLabel: 'Sonda', artworkUrl: '', durationSeconds: 90, tags: [],
        playbackType: 'audio' }
    ]));
  } catch (e) {}
  return 'ok';
})()
""")
ev("window.location.reload()")
time.sleep(4)

print(f"\n  === 2. e a PROVA: *a cara muda? ===", flush=True)
prova = ev("""
(function(){
  var out = { achou: 0, mudam: 0, itens: [] };
  var alvos = document.querySelectorAll('.player-tools .icon-button, .player-tools button');
  Array.prototype.forEach.call(alvos, function (el) {
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    out.achou += 1;
    var antes = el.getAttribute('aria-pressed');
    var cf, ct;
    el.setAttribute('aria-pressed', 'false');
    cf = getComputedStyle(el).backgroundColor;
    el.setAttribute('aria-pressed', 'true');
    ct = getComputedStyle(el).backgroundColor;
    el.setAttribute('aria-pressed', antes === null ? 'false' : antes);
    var muda = cf !== ct;
    if (muda) out.mudam += 1;
    out.itens.push({
      rotulo: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 26),
      fundoFalse: cf, fundoTrue: ct, muda: muda
    });
  });
  return JSON.stringify(out);
})()
""")

if prova and prova.startswith("{"):
    d = json.loads(prova)
    print(f"    botoes no `.player-tools` .. ** {d['achou']} **", flush=True)
    print(f"    e ** MUDAM ** ............. ** {d['mudam']} **", flush=True)
    for i in d["itens"]:
        marca = "** MUDA **" if i["muda"] else "** NAO MUDA **"
        print(f"      «{i['rotulo']}»  {i['fundoFalse']}  ->  {i['fundoTrue']}   {marca}",
              flush=True)
else:
    print(f"    {prova}", flush=True)

# ***E a limpeza.***
ev("(function(){ try { localStorage.removeItem('roquetify:favorites'); } catch(e){} return 'ok'; })()")

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** isto corre no MEU `9222` (`4173`) — *e NAO na tela dele ***", flush=True)
print("    - ** logo prova que a REGRA funciona, *e NAO que ela chegou la ***", flush=True)
print("    - e o Electron dele serve o `styles.css` **`v=222`**, *e a cura esta no **`v=223`**",
      flush=True)
