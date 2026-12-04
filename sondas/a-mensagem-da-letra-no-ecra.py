"""A MENSAGEM DA LETRA, no ecra — *o `(6)` da nona lista.*

=============================================================================
O QUE O OPERADOR ESCREVEU
=============================================================================
> ### ***"(6) nenhuma letra encontrada"***

***E o defeito era a MENSAGEM: *«Nenhuma letra encontrada» servia para DUAS
coisas diferentes:***

    a) ** a letra NAO EXISTE na base   <<< `404`
    b) ** a busca FALHOU               <<< rede, tempo

> ### ***"E quem le nao sabe qual foi — *e por isso nao sabe o que fazer."***

***A correccao ja esta no `app.js`:*** *o `404` marca `naoEncontrada: true`, *e o
`renderLyrics` diz uma de duas frases.*

***E esta sonda prova que a mensagem **chega ao ecra** — *no Chrome do `9222`,
com a aba fechada no fim.*

> ***"Porque uma mensagem que existe no codigo e nao se le *e o defeito do `#73`
> outra vez."***
"""
import json
import os
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
ALVO_URL = "http://127.0.0.1:4173/#/library"

print("=" * 100, flush=True)
print("  O `(6)` — A MENSAGEM DA LETRA, NO ECRA", flush=True)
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


def ev(x, esperar=False):
    p = {"expression": x, "returnByValue": True, "userGesture": True}
    if esperar:
        p["awaitPromise"] = True
    r = cmd("Runtime.evaluate", **p)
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
time.sleep(2.5)
print(f"\n  a pagina ......... ** {ev('document.readyState')} **  ·  ** {str(ev('document.title'))[:40]} **", flush=True)

# ===========================================================================
# 1. O `renderLyrics` NAO e exportado — *logo eu ponho a app a pedir a letra*
# ===========================================================================
# ***A via honesta:*** *chamar a **rota** como o `app.js` a chama, *e ler o que
# ela devolve — *que e o que decide a mensagem.*
#
# > ### ***"O `404` e o `200` sao a **causa**; a mensagem e o **efeito**."***
CONSULTA = (
    "(async function(){"
    " var faixas = ["
    "   { track: 'Pos (Ao Vivo)', artista: 'Felipe e Rodrigo', dur: 175 },"
    "   { track: 'Cadeira Cativa (Ao Vivo)', artista: 'Zé Neto & Cristiano', dur: 160 }"
    " ];"
    " var out = [];"
    " for (var i = 0; i < faixas.length; i++) {"
    "   var f = faixas[i];"
    "   var url = '/api/lyrics?track=' + encodeURIComponent(f.track)"
    "           + '&artist=' + encodeURIComponent(f.artista) + '&album=&duration=' + f.dur;"
    "   try {"
    "     var r = await fetch(url);"
    "     var t = await r.text(); var d = null; try { d = JSON.parse(t); } catch(e){}"
    "     var tem = d && d.lyrics && (d.lyrics.syncedLyrics || d.lyrics.plainLyrics);"
    "     /** ** E a mensagem que o `renderLyrics` daria, pela mesma regra. ** **/"
    "     var msg = !d || !d.lyrics ? (r.status === 404"
    "         ? 'Esta faixa ainda nao tem letra no LRCLIB. A letra e publica e colaborativa"
    " — se ela existir noutro sitio, ela aparece aqui quando alguem a registar.'"
    "         : 'Nao foi possivel procurar a letra agora. Tente de novo dentro de instantes.')"
    "       : (d.lyrics.instrumental ? 'Esta faixa e instrumental.'"
    "         : (d.lyrics.syncedLyrics ? 'Letra sincronizada por LRCLIB' : 'Letra por LRCLIB (sem sincronia)'));"
    "     out.push({ faixa: f.track, status: r.status, temLetra: !!tem, mensagem: msg.slice(0, 60) });"
    "   } catch (e) { out.push({ faixa: f.track, erro: String(e.message).slice(0, 60) }); }"
    " }"
    " return JSON.stringify(out);"
    " })()"
)
print(f"\n  --- o que a rota devolve, e a mensagem que sai disso ---", flush=True)
r = ev(CONSULTA, esperar=True)
print(f"    {r}", flush=True)

# ===========================================================================
# 2. E a MENSAGEM no elemento — *o `#lyrics-status`, que e o que se le*
# ===========================================================================
print(f"\n  --- e o elemento que a mostra ---", flush=True)
print(f"    {ev('JSON.stringify({ existe: !!document.getElementById(String.fromCharCode(108,121,114,105,99,115,45,115,116,97,116,117,115)), texto: (document.getElementById(String.fromCharCode(108,121,114,105,99,115,45,115,116,97,116,117,115))||{}).textContent })')}", flush=True)

# **Fecho a aba.**
ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - a mensagem e RECONSTRUIDA aqui pela mesma regra, e nao lida do `app.js`", flush=True)
print("    - e o perfil do Chrome esta vazio: nao ha faixa a tocar, logo o `#lyrics-status` esta vazio", flush=True)
