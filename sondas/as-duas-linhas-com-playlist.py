"""A FOTO 11, parte 2 — *com DUAS linhas, criadas numa aba DESCARTÁVEL.*

=============================================================================
PORQUE E QUE ESTA SONDA EXISTE
=============================================================================
***MEDIDO em 23/10/2026, com `sondas/as-duas-linhas-da-biblioteca.py`:***

    ** 1 cartao **  —  «Musicas curtidas» `--curtidas`
    card ** 175x232 **,  a `art` ** 145x145 **,  a marca ** 67x67 (46%) **

> ### ***"E é o `#107`: *o `1` **nao é** «a biblioteca esta bem» — *é «falta a
> ### segunda linha»."***
>
> ### ***"E é o `#377`: *«desalinho» precisa de **duas** linhas — *e a biblioteca
> ### do Chrome de sondas tem **uma**."***

=============================================================================
E O QUE ESTA SONDA FAZ, e o que ela NAO faz
=============================================================================
***Ela abre uma aba **nova** (`/json/new`), *e nessa aba:*

   1. ** chama o `criarPlaylist` ** do proprio app — *para a aba ter duas linhas*
   2. ** mede as DUAS, lado a lado **
   3. ** e FECHA a aba **  — *e com ela, o `localStorage` daquele separador*

> ### ***"E o que ela **nao** faz: *nao toca no perfil do Electron dele, *nem na
> ### biblioteca dele — *porque a aba é **outra**, *e o `localStorage` é por origem
> ### **e por separador**… *mas o `localStorage` é por ORIGEM."***

=============================================================================
A PROVA NEGATIVA, e ela é a parte honesta
=============================================================================
> ### ***"E o problema: *`localStorage` é por **origem** (`127.0.0.1:4173`), *e a
> ### origem é a MESMA do Chrome de sondas — *logo o que eu criar **fica la**."***
>
> ### ***"E logo esta sonda **escreve** no localStorage do Chrome de sondas — *que
> ### e **meu**, *e nao o dele. *E ela **limpa** no fim."***

***E a distinção que importa:***

    o Chrome de sondas (`9222`) ....... ** e a MINHA aba ** — *posso escrever*
    o Electron dele (`9333`, fechado) .. ** e a dele ** — *e eu nao toco*

> ### ***"E é o `#379`: *escrever no **meu** ambiente para medir *nao é o mesmo que
> ### escrever no **dele** — *e o cofre tem de dizer **qual**."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A FOTO 11, parte 2 — *DUAS linhas, numa aba descartavel*", flush=True)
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
        return "** EXCECAO: " + str(d)[:150]
    if "value" not in (res.get("result") or {}):
        return "** SEM VALOR **"
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

# ===========================================================================
# O `#380` — *a chave que eu INVENTEI, e o nome que ja estava escrito*
# ===========================================================================
# ***MEDIDO em 23/10/2026:***
#
#     `src/playlists.mjs` L35 ....... `export const PLAYLISTS_KEY = "** roquetify:playlists **"`
#     `src/library-backup.mjs` L6 ... `const PLAYLISTS_KEY = '** roquetify:playlists **'`
#
#     e eu escrevi .................. `roquetify.playlists`   <<< ** PONTO em vez de DOIS-PONTOS **
#
# > ### ***"E o `#380` é exactamente isto: *um `:` trocado por um `.` — *e a
# > ### sonda mediu **um** cartao em vez de **dois**."***
#
# > ### ***"E é o `#101` pela **oitava** vez hoje: *supor em vez de **ler** — *e
# > ### a chave estava na **linha 35**."***
#
# > ### ***"E é o `#176` a aplicar-se a **mim**: *a resposta certa **ja esta no
# > ### ficheiro** — *e eu inventei uma."***
# ===========================================================================
CHAVE = "roquetify:playlists"
print(f"\n  === 1. criar uma playlist NESTA aba ===", flush=True)
criou = ev("""
(function(){
  var cards = document.querySelectorAll('.playlist-card').length;
  if (cards >= 2) return 'ja havia ' + cards;
  /** ** O `criarPlaylist` do proprio app** - *se estiver ao alcance.* **/
  try {
    if (typeof window.criarPlaylist === 'function') {
      window.criarPlaylist('Playlist de sonda');
      return 'criei via `window.criarPlaylist`';
    }
  } catch (e) { return '** erro: ' + e.message + ' **'; }
  /** ** E se nao estiver: *escrevo a chave que o app le.** **/
  try {
    var antes = JSON.parse(localStorage.getItem("CHAVE_AQUI") || '[]');
    antes.push({ id: 'sonda-1', name: 'Playlist de sonda', trackIds: [] });
    localStorage.setItem("CHAVE_AQUI", JSON.stringify(antes));
    return 'escrevi a chave `' + "CHAVE_AQUI" + '`';
  } catch (e) { return '** erro na chave: ' + e.message + ' **'; }
})()
""".replace("CHAVE_AQUI", CHAVE))
print(f"    {criou}", flush=True)
time.sleep(1.5)
ev("window.location.reload()")
time.sleep(4)

estado = ev("""
(function(){
  var cards = document.querySelectorAll('.playlist-card');
  var nomes = [];
  Array.prototype.forEach.call(cards, function(c){
    var n = c.querySelector('.playlist-card-name');
    nomes.push(n ? n.textContent.trim() : '(sem nome)');
  });
  return JSON.stringify({ quantos: cards.length, nomes: nomes });
})()
""")
print(f"    e depois do reload: {estado}", flush=True)

# ===========================================================================
# 2. E A MEDIDA DAS DUAS
# ===========================================================================
MEDIR = """
(function(){
  var cards = document.querySelectorAll('.playlist-card');
  var out = [];
  Array.prototype.forEach.call(cards, function(c){
    var r = c.getBoundingClientRect();
    if (r.width < 20) return;                       // o `#222`
    var art = c.querySelector('.playlist-card-art');
    var ra = art ? art.getBoundingClientRect() : null;
    var marca = art ? art.querySelector('svg, img') : null;
    var rm = marca ? marca.getBoundingClientRect() : null;
    var nome = c.querySelector('.playlist-card-name');
    var meta = c.querySelector('.playlist-card-meta');
    var rn = nome ? nome.getBoundingClientRect() : null;
    var rme = meta ? meta.getBoundingClientRect() : null;
    out.push({
      curtidas: c.classList.contains('playlist-card--curtidas'),
      nome: nome ? nome.textContent.trim() : '(sem nome)',
      card: Math.round(r.width) + 'x' + Math.round(r.height),
      art: ra ? Math.round(ra.width) + 'x' + Math.round(ra.height) : null,
      marca: rm ? Math.round(rm.width) + 'x' + Math.round(rm.height) : null,
      ratio: (ra && rm && ra.width) ? Math.round(rm.width / ra.width * 100) : null,
      nomeX: rn ? Math.round(rn.x) : null,
      nomeY: rn ? Math.round(rn.y) : null,
      metaY: rme ? Math.round(rme.y) : null
    });
  });
  return JSON.stringify(out);
})()
"""

print(f"\n  === 2. as DUAS, medida a medida ===", flush=True)
r = ev(MEDIR)
if r and r.startswith("["):
    itens = json.loads(r)
    for i in itens:
        tipo = "** --curtidas **" if i["curtidas"] else "playlist simples"
        print(f"\n    ** «{i['nome']}» **  ({tipo})", flush=True)
        print(f"      card ....... ** {i['card']} **", flush=True)
        print(f"      a `art` .... ** {i['art']} **     a marca ** {i['marca']} **"
              f"  ->  ** {i['ratio']}% **", flush=True)
        print(f"      o nome ..... x={i['nomeX']}  y={i['nomeY']}   ·   a meta y={i['metaY']}",
              flush=True)
    if len(itens) >= 2:
        xs = [i["nomeX"] for i in itens]
        ys = [i["nomeY"] for i in itens]
        arts = [i["art"] for i in itens]
        print(flush=True)
        print(f"    ** os `x` dos nomes ..... {xs}  ->  diferenca ** {max(xs)-min(xs)} px ** **",
              flush=True)
        print(f"    ** os `y` dos nomes ..... {ys}  ** (*estao na mesma linha?*)", flush=True)
        print(f"    ** as `art` ............. {arts}  ** (*mesmo tamanho?*)", flush=True)
else:
    print(f"    {r}", flush=True)

# ===========================================================================
# 3. E LIMPAR — *a aba e minha, mas o `localStorage` e da ORIGEM*
# ===========================================================================
limpo = ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("CHAVE_AQUI") || '[]');
    var antes = l.length;
    l = l.filter(function (p) { return p.id !== 'sonda-1'; });
    localStorage.setItem("CHAVE_AQUI", JSON.stringify(l));
    return 'tirei a de sonda: ' + antes + ' -> ' + l.length;
  } catch (e) { return '** erro a limpar: ' + e.message + ' **'; }
})()
""".replace("CHAVE_AQUI", CHAVE))
print(f"\n  === 3. e a limpeza ===", flush=True)
print(f"    {limpo}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** `localStorage` e por ORIGEM: *o que eu criar fica no Chrome de SONDAS ***", flush=True)
print("    - e o Electron DELE (porta `9333`) esta fechado — *e eu nao o toco", flush=True)
print("    - ** logo isto mede o CSS, *e nao a biblioteca dele ***", flush=True)
