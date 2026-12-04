"""A QUEIXA Nº 1 — *«o botao direito na playlist nao abre o menuzinho».*

=============================================================================
E O QUE ELE ESCREVEU, e é a **primeira** queixa da lista
=============================================================================
> ### ***«açoes do botao direito ao clicar em cima da playlist ainda nao abre o
> ### menuzinho igual quando abrimos na biblioteca, mas por exemplo se clicarmos ali
> ### com o botao direito seria interessante tipo **mudar nome**, **apagar**, ao
> ### clicar com o direito»***

=============================================================================
E O QUE EU JA MEDI — *a leitura, *antes de tocar em nada*
=============================================================================
    ** `app.js` L2104 .... `function abrirOMenuDeContexto(actions, event) {`   *o abridor*
    ** `app.js` L399 ..... `const trackContextMenu = byId("track-context-menu");`  *o menu*
    ** `app.js` L2253 .... `row.addEventListener("contextmenu", (event) => openTrackMenu(event, item));`
                             <<< ** e é na ** `row`** — *uma FAIXA *
    ** `app.js` L2856 .... `li.append(cardDeLista(lista))`   <<< ** e o CARTAO de playlist *
    ** `playlists.mjs` L171 `export function renomearPlaylist(playlists, id, novoNome)`
    ** `playlists.mjs` L177 `export function apagarPlaylist(playlists, id)`
    ** `playlists.mjs` L499 `export function eCurtidas(playlist)`   *a guarda das curtidas*

> ### ***"E o `#701`: *sete pecas existem, *e falta **ligá-las**."***

=============================================================================
E O QUE ESTA SONDA MEDE — *o COMPORTAMENTO, *e nao o codigo*
=============================================================================
   1. ** dispara um `contextmenu` ** num cartao de playlist **de verdade**
   2. ** e ve se o `#track-context-menu` **abre** **
   3. ** e repete numa ** `.library-row`** (*a faixa*), *para comparar
   4. ** e conta as accoes de cada um **

> ### ***"E a prova negativa: *a biblioteca de sondas tem **1** cartao e **0** faixas
> ### — *logo o segundo teste pode nao ter onde correr."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
CHAVE = "roquetify:playlists"

print("=" * 100, flush=True)
print("  A QUEIXA No 1 — *o botao direito na playlist*", flush=True)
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

# ***E a playlist de sonda, *para haver um cartao que **nao** seja as curtidas.***
ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("CHAVE_AQUI") || '[]');
    if (!l.some(function (p) { return p.id === 'sonda-menu'; })) {
      l.push({ id: 'sonda-menu', name: 'Playlist de sonda', trackIds: [] });
      localStorage.setItem("CHAVE_AQUI", JSON.stringify(l));
    }
    /** ** E o `#706`: *a biblioteca de sondas **nao tem faixas** — *logo o contraste
     ** com a `.library-row` nao tinha onde correr. *E a cura é: *guardar UMA faixa. ** **/
    if (!localStorage.getItem('roquetify:favorites')) {
      localStorage.setItem('roquetify:favorites', JSON.stringify([{
        id: 'sonda-faixa', name: 'Faixa de sonda', creator: 'Sonda',
        streamUrl: 'https://example.invalid/a.mp3', type: 'audio',
        source: 'sonda', sourceLabel: 'Sonda', artworkUrl: '',
        durationSeconds: 120, tags: [], playbackType: 'audio'
      }]));
    }
  } catch (e) {}
  return 'ok';
})()
""".replace("CHAVE_AQUI", CHAVE))
ev("window.location.reload()")
time.sleep(4)

# ===========================================================================
# O TESTE — *disparo um `contextmenu` num cartao, *e vejo o que acontece*
# ===========================================================================
# ***E O `#712`: *a minha 1a REGUA ESTAVA MAL ESCRITA.***
#
#     eu escrevi ... `abriu = (antes === true) && (menu.hidden === false)`
#     *e na 2a vez o menu **ja estava aberto** *— *logo `antes` era `false`,
#     *e a conta deu **`False`** *com o menu **aberto**.*
#
# > ### ***"E o `#712`: *a minha regua media «mudou de escondido para visivel» —
# > ### *e o que interessa é «ficou visivel»."***
#
# > ### ***"E é o `#243` pela **decima oitava** vez hoje: *um criterio que nao distingue
# > ### dois casos *nao é um criterio."***
#
# ***A cura: *fechar o menu PRIMEIRO, *e medir so o «ficou visivel».***
# ===========================================================================
TESTE = """
(function(){
  var cartao = document.querySelector('.playlist-card');
  var menu = document.getElementById('track-context-menu');
  if (!cartao) return JSON.stringify({ erro: 'nao ha `.playlist-card`' });
  if (!menu) return JSON.stringify({ erro: 'nao ha `#track-context-menu`' });

  /** ** O `#712`: *fecho-o primeiro, *para a medida ser so «ficou visivel». ** **/
  menu.hidden = true;
  var r = cartao.getBoundingClientRect();
  var alvo = cartao.querySelector('.playlist-card-name') || cartao;
  alvo.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, view: window,
    clientX: Math.round(r.left + 10), clientY: Math.round(r.top + 10)
  }));

  return JSON.stringify({
    cartao: (cartao.querySelector('.playlist-card-name') || {}).textContent,
    /** ** E o criterio CERTO: *ficou visivel? ** **/
    abriu: menu.hidden === false,
    accoes: Array.prototype.map.call(menu.children, function (c) {
      return (c.textContent || '').trim().slice(0, 24);
    })
  });
})()
"""

print(f"\n  === 1. o `contextmenu` num CARTAO de playlist ===", flush=True)
r = ev(TESTE)
if r and r.startswith("{"):
    d = json.loads(r)
    if d.get("erro"):
        print(f"    ** {d['erro']} **", flush=True)
    else:
        # ***E O `#715`: *o `print` tem de acompanhar o JSON — *e o `KeyError`
        # apanhou-me quando eu mudei um e nao o outro.***
        print(f"    o cartao ............ «{d['cartao']}»", flush=True)
        print(f"    ** ABRIU? .......... ** {d['abriu']} ** **", flush=True)
        print(f"    e as accoes ......... "
              f"{d['accoes'] or '(*nenhuma*)'}", flush=True)
else:
    print(f"    {r}", flush=True)

# ***E fecho o menu, *para o teste seguinte ser limpo.***
ev("(function(){ var m = document.getElementById('track-context-menu');"
   " if (m) m.hidden = true; return 'fechei'; })()")
time.sleep(0.4)

# ===========================================================================
# E O CONTRASTE — *a mesma coisa numa `.library-row` (a faixa)*
# ===========================================================================
print(f"\n  === 2. e o MESMO numa `.library-row` (*a faixa*) — *o contraste* ===", flush=True)
TESTE_ROW = """
(function(){
  var menu = document.getElementById('track-context-menu');
  var rows = document.querySelectorAll('.library-row');
  if (!rows.length) return JSON.stringify({ erro: 'NAO HA `.library-row` — *a biblioteca de sondas esta vazia*' });
  var row = rows[0];
  var antes = menu.hidden;
  var r = row.getBoundingClientRect();
  row.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, view: window,
    clientX: Math.round(r.left + 10), clientY: Math.round(r.top + 10)
  }));
  return JSON.stringify({
    quantasRows: rows.length,
    abriu: antes === true && menu.hidden === false,
    accoes: Array.prototype.map.call(menu.children, function (c) {
      return (c.textContent || '').trim().slice(0, 24);
    })
  });
})()
"""
r2 = ev(TESTE_ROW)
if r2 and r2.startswith("{"):
    d2 = json.loads(r2)
    if d2.get("erro"):
        print(f"    ** {d2['erro']} **", flush=True)
    else:
        print(f"    `.library-row` na pagina .. ** {d2['quantasRows']} **", flush=True)
        print(f"    ** ABRIU? ................ ** {d2['abriu']} ** **", flush=True)
        print(f"    e as accoes .............. {d2['accoes'] or '(*nenhuma*)'}", flush=True)
else:
    print(f"    {r2}", flush=True)

# ***E a limpeza — *as duas coisas que eu escrevi.***
ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("CHAVE_AQUI") || '[]');
    l = l.filter(function (p) { return p.id !== 'sonda-menu'; });
    localStorage.setItem("CHAVE_AQUI", JSON.stringify(l));
    localStorage.removeItem('roquetify:favorites');
    return 'limpei as duas';
  } catch (e) { return 'erro'; }
})()
""".replace("CHAVE_AQUI", CHAVE))

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o disparo é `new MouseEvent('contextmenu')` — *nao é um rato a serio ***", flush=True)
print("    - e a biblioteca de sondas tem **1** cartao e **0** faixas *— *o 2o teste pode nao correr", flush=True)
print("    - ** logo o que se mede e o COMPORTAMENTO do cartao, *e nao o do rato ***", flush=True)
