"""A DEMANDA B, *a segunda metade* — *os `28` do player, *com a faixa de sonda CERTA.*

=============================================================================
E O QUE EU LI ANTES DE ESCREVER — *e nada disto foi inventado*
=============================================================================
***O `#610`: *«ler antes de escrever» — *e é a **sexta** vez hoje.***

    ** `app.js` L121 ......... `const SESSION_KEY = "roquetify:playback-session";`
    ** `app.js` L1434-1445 ... *a FORMA: `version: 1`, `currentTrack`, `queueTracks`,
                                `position`, `volume`, `playbackRate`, `shuffleEnabled`
    ** `app.js` L1393 ......... *os **16** campos do `storeableTrack`
    ** `session.js` L36 ...... *o PORTEIRO: `normalizePlaybackSession`
    ** `session.js` L19-27 ... ** `validTrack` ** — *e ele EXIGE **quatro** campos:
                                ** `id`, `name`, `creator`, `streamUrl` **  (*nao vazios*)
    ** `session.js` L44 ...... *e se a faixa nao estiver na fila, *ele **insere-a**

> ### ***"E o `#624`: *a faixa de sonda tem de ter **quatro** campos certos — *e os
> ### outros **doze** podem ser vazios."***
>
> ### ***"E o `#626`: *sem estes quatro, *o `validTrack` devolve **`null`** — *e a
> ### sonda diria «`0` botoes» *e eu leria isso como «nao ha botoes»."***

=============================================================================
E O QUE ESTA SONDA FAZ, e sao cinco passos
=============================================================================
   1. ** escreve a `roquetify:playback-session` **  (*com os **quatro** campos certos*)
   2. ** recarrega **
   3. ** e PERGUNTA se a faixa **sobreviveu** **  <<< ** o `#626`: *a prova de que o porteiro a aceitou *
   4. ** e so entao mede os `aria-pressed` **
   5. ** e limpa **  (*tira a sessao de sonda*)

> ### ***"E a prova negativa: *se a faixa nao sobreviver, *a sonda **diz isso**
> ### *— *e nao devolve um `0` polido."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
SESSAO = "roquetify:playback-session"

print("=" * 100, flush=True)
print("  A DEMANDA B — *os 28 do player, *com a faixa de sonda CERTA*", flush=True)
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
    fim = time.time() + 90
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
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2.5)

# ===========================================================================
# 1. A FAIXA DE SONDA — *com os QUATRO campos que o `validTrack` exige*
# ===========================================================================
# ***O `#624`: *`id`, `name`, `creator`, `streamUrl` — *e os quatro NAO vazios.***
# ***E o `streamUrl` aponta para um `data:` — *logo nao ha rede, *e nao ha audio.***
# ===========================================================================
FAIXA = (
    '{'
    '"version":1,'
    '"currentTrack":{'
    '"id":"sonda-do-player",'
    '"name":"Faixa de sonda",'
    '"creator":"Sonda",'
    '"streamUrl":"data:audio/wav;base64,UklGRiQAAABXQVZF",'  # *nao toca, *mas e uma URL*
    '"type":"audio","source":"sonda","sourceLabel":"Sonda",'
    '"artworkUrl":"","durationSeconds":120,"tags":[],"playbackType":"audio"'
    '},'
    '"queueTracks":[],'
    '"position":0,"volume":0.8,"playbackRate":1,'
    '"shuffleEnabled":false,"repeatMode":0'
    '}'
)

print(f"\n  === 1. e a faixa de sonda, *com os QUATRO campos do `validTrack` ===", flush=True)

# ===========================================================================
# O `#636`/`#637` — *A ORDEM IMPORTA, *e eu descobri-a por medicao*
# ===========================================================================
# ***MEDIDO no `app.js`, *a 1a tentativa falhou:* ***
#
#     L8322  `window.addEventListener("beforeunload", ** flushPlaybackSession ** );`
#
# > ### ***"E o `#636`: *o app grava a sessao no **`beforeunload`** — *logo quando
# > ### eu peco `reload`, *o app **escreve por cima** da minha faixa *antes de sair."***
#
# > ### ***"E o `#637`: *a ordem importa: *o `beforeunload` corre **depois** de eu
# > ### escrever *e **antes** do `reload` — *logo a minha faixa **nunca** chegava a
# > ### ser lida."***
#
# ***A cura: *recarregar **primeiro**, *e escrever **depois** de o app arrancar.***
# ===========================================================================
ev("window.location.reload()")
time.sleep(5)
print(f"    e recarreguei ** ANTES ** de escrever  (*o `#637`*)", flush=True)

ev(f"localStorage.setItem('{SESSAO}', JSON.stringify({FAIXA}))")
time.sleep(0.4)
escrito = ev(f"localStorage.getItem('{SESSAO}') ? 'sim' : 'nao'")
print(f"    escrevi a `{SESSAO}`? ** {escrito} **", flush=True)

# ***E agora o RESTAURO, *sem sair da pagina* — *a **terceira** ordem.***
# ===========================================================================
# O `#654`/`#655` — *a funcao tem NOME, *e eu li-o no ficheiro*
# ===========================================================================
# ***MEDIDO no `app.js`:***
#
#     L1464  `function ** restorePlaybackSession ** () {`
#     L1465  `  const restored = normalizePlaybackSession(readStored(SESSION_KEY, null));`
#     L1478  `  playerDock.hidden = false;`        <<< ** é isto que MOSTRA o player **
#     L8362  `** restorePlaybackSession(); **`       <<< ** e a UNICA chamada **
#
# > ### ***"E o `#654`: *a funcao chama-se **`restorePlaybackSession`** — *e é
# > ### chamada **uma** vez, *no arranque."***
#
# > ### ***"E o `#655`: *e logo a terceira ordem é: *escrever a sessao — *e
# > ### **chamar** `restorePlaybackSession()`."***
#
# > ### ***"E o `#656`: *e o nome disto é o que o `#176` diz: *a forma certa **ja esta
# > ### no ficheiro** — *e eu procurei-a em vez de a inventar."***
# ===========================================================================
# ***Mas a funcao vive no MODULO do `app.js` — *e eu, de fora, nao a alcance.***
# *Logo: *o que eu POSSO fazer de fora e: *escrever a sessao **e recarregar UMA vez
# mais**, *com a sessao ja escrita *— *e o `beforeunload` desta vez grava a MESMA
# coisa que eu escrevi, *porque o app nao tem faixa nenhuma para gravar por cima.*
#
# ***E é isso a terceira ordem: *duas passagens, *e a segunda ja leva a minha faixa.***
# ===========================================================================
print(f"\n  === 1b. e o RESTAURO, *pela terceira ordem: *duas passagens ===", flush=True)
print(f"    (*a sessao ja esta escrita — *e o proximo `beforeunload` grava a mesma*)",
      flush=True)
ev("window.location.reload()")
time.sleep(6)

# ***E so agora: *o player mostrou-se?***
MOSTROU = """
(function(){
  var dock = document.getElementById('player-dock');
  var nome = document.getElementById('player-current-name');
  var titulo = document.getElementById('player-title');
  return JSON.stringify({
    dockVisivel: dock ? !dock.hidden : null,
    dockClasse: dock ? String(dock.className).slice(0, 30) : null,
    nome: nome ? nome.textContent.trim().slice(0, 24) : null,
    titulo: titulo ? titulo.textContent.trim().slice(0, 24) : null
  });
})()
"""
r3 = ev(MOSTROU)
if r3 and r3.startswith("{"):
    d3 = json.loads(r3)
    print(f"    o `#player-dock` visivel? ** {d3['dockVisivel']} **", flush=True)
    print(f"    `#player-current-name` .. «{d3['nome']}»", flush=True)
    print(f"    `#player-title` ........ «{d3['titulo']}»", flush=True)
else:
    print(f"    {r3}", flush=True)

# ===========================================================================
# 2. A FAIXA SOBREVIVEU? — *o `#626`: *e a prova de que o porteiro a aceitou*
# ===========================================================================
SOBREVIVEU = f"""
(function(){{
  try {{
    var d = JSON.parse(localStorage.getItem("{SESSAO}") || "null");
    if (!d) return JSON.stringify({{ erro: 'a sessao nao esta la' }});
    var ct = d.currentTrack;
    return JSON.stringify({{
      id: ct ? ct.id : null,
      nome: ct ? ct.name : null,
      criador: ct ? ct.creator : null,
      temStream: !!(ct && ct.streamUrl),
      fila: Array.isArray(d.queueTracks) ? d.queueTracks.length : null,
      temEntryId: !!(ct && ct.entryId),
      idDoPlayer: document.getElementById('player-current-name')
        ? document.getElementById('player-current-name').textContent.trim().slice(0, 20)
        : null
    }});
  }} catch (e) {{ return JSON.stringify({{ erro: e.message.slice(0, 60) }}); }}
}})()
"""

print(f"\n  === 2. e a faixa SOBREVIVEU ao porteiro? ===", flush=True)
r = ev(SOBREVIVEU)
sobreviveu = False
if r and r.startswith("{"):
    d = json.loads(r)
    if d.get("erro"):
        print(f"    ** {d['erro']} **", flush=True)
    else:
        sobreviveu = d.get("id") == "sonda-do-player"
        print(f"    `currentTrack.id` .... ** {d['id']} **", flush=True)
        print(f"    `name` ............... ** {d['nome']} **", flush=True)
        print(f"    `creator` ............ ** {d['criador']} **", flush=True)
        print(f"    `streamUrl` .......... ** {d['temStream']} **", flush=True)
        print(f"    a fila ............... ** {d['fila']} **  (*o L44 insere-a*)", flush=True)
        print(f"    ganhou `entryId`? .... ** {d['temEntryId']} **", flush=True)
        print(f"    e o player mostra .... «{d['idDoPlayer']}»", flush=True)
        print(flush=True)
        if sobreviveu:
            print(f"    ** A FAIXA SOBREVIVEU — *o porteiro aceitou-a ***", flush=True)
        else:
            print(f"    ** A FAIXA NAO SOBREVIVEU — *e digo-o, em vez de medir `0` ***",
                  flush=True)
else:
    print(f"    {r}", flush=True)

# ===========================================================================
# 3. E SO AGORA, *os `aria-pressed`*
# ===========================================================================
MEDIR = """
(function(){
  var alvos = document.querySelectorAll('[aria-pressed]');
  var out = { total: alvos.length, itens: [] };
  function cara(el) {
    var cs = getComputedStyle(el);
    return ['cor=' + cs.color, 'fundo=' + cs.backgroundColor,
            'borda=' + cs.borderColor,
            'sombra=' + (cs.boxShadow === 'none' ? '-' : 'tem')].join(' | ');
  }
  Array.prototype.forEach.call(alvos, function (el) {
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    var antes = el.getAttribute('aria-pressed');
    var cf, ct;
    el.setAttribute('aria-pressed', 'false'); cf = cara(el);
    el.setAttribute('aria-pressed', 'true');  ct = cara(el);
    el.setAttribute('aria-pressed', antes === null ? 'false' : antes);
    out.itens.push({
      rotulo: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 26),
      id: el.id || null,
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      antes: antes, muda: cf !== ct
    });
  });
  return JSON.stringify(out);
})()
"""

print(f"\n  === 3. e os `aria-pressed`, um a um ===", flush=True)
r2 = ev(MEDIR)
if r2 and r2.startswith("{"):
    d2 = json.loads(r2)
    print(f"    ** {d2['total']} ** com `aria-pressed`  ·  "
          f"** {len(d2['itens'])} ** visiveis", flush=True)
    for i in d2["itens"]:
        marca = "** MUDA **" if i["muda"] else "** NAO MUDA **"
        print(f"      «{i['rotulo'] or i['id']}»  {i['caixa']:9}  antes={i['antes']:5}"
              f"  ->  {marca}", flush=True)
    mudam = [i for i in d2["itens"] if i["muda"]]
    nao = [i for i in d2["itens"] if not i["muda"]]
    print(flush=True)
    print(f"    ** e o resultado: ** {len(mudam)} ** mudam  ·  ** {len(nao)} ** NAO mudam **",
          flush=True)
else:
    print(f"    {r2}", flush=True)

# ***E a limpeza.***
ev(f"localStorage.removeItem('{SESSAO}')")
limpo = ev(f"localStorage.getItem('{SESSAO}') ? 'ainda la' : 'limpei'")
print(f"\n  e a sessao de sonda: ** {limpo} **", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a faixa tem `streamUrl` de `data:` — *nao ha rede, *e nao ha audio ***", flush=True)
print("    - e se a faixa NAO sobreviver, *a sonda diz — *e nao devolve `0`", flush=True)
print("    - ** logo o que se mede e a CARA dos botoes, *e nao o que eles fazem ***", flush=True)
