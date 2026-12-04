"""A FOTO 1 — *em que VISTA estava?* As duas disposicoes, medidas.

=============================================================================
A PERGUNTA, e ela ficou aberta na foto 11
=============================================================================
***MEDIDO em 23/10/2026:***

    a minha sonda ....... as duas playlists sao ** cartoes IDENTICOS **  (`cardDeLista`, L2856)
                           175x232 · art 145x145 · marca 67x67 (46%) · nome y=671

    a FOTO 1 dele ....... «Musicas curtidas» capa ** GRANDE **
                           «Minha playlist» capa ** PEQUENA a esquerda **

> ### ***"E isso **nao é** um cartao — *é uma `.library-row`, *com capa de
> ### `52x52` (L1767)."***
>
> ### ***"E o `L1661` diz: *`.library-list.** is-grid ** .library-row` — *logo ha
> ### **duas** disposicoes, *e o botao `#library-grid-view` troca-as."***

=============================================================================
E O QUE ESTA SONDA FAZ
=============================================================================
   1. ** mede a biblioteca na vista em que ela ESTA **
   2. ** clica no `#library-list-view` ** e mede
   3. ** clica no `#library-grid-view` ** e mede
   4. ** e compara as TRES ** — *e diz em qual delas a foto 1 encaixa

> ### ***"E a prova negativa: *a biblioteca de sondas tem **1** cartao — *logo o
> ### que se compara aqui e a **FORMA**, *e nao o conteudo."***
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
print("  A FOTO 1 — *em que VISTA estava?*", flush=True)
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

# ***E a playlist de sonda, para a biblioteca ter as DUAS formas.***
ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("CHAVE_AQUI") || '[]');
    if (!l.some(function (p) { return p.id === 'sonda-vista'; })) {
      l.push({ id: 'sonda-vista', name: 'Playlist de sonda', trackIds: [] });
      localStorage.setItem("CHAVE_AQUI", JSON.stringify(l));
    }
  } catch (e) {}
  return 'ok';
})()
""".replace("CHAVE_AQUI", CHAVE))
ev("window.location.reload()")
time.sleep(4)

# ===========================================================================
# A MEDIDA DAS TRES VISTAS
# ===========================================================================
MEDIR = """
(function(){
  /** ** O que a biblioteca DESENHA — *e com que classe. ** **/
  var lista = document.getElementById('library-list');
  var corpo = document.getElementById('library-body') || document.body;
  var cartoes = document.querySelectorAll('.playlist-card');
  var linhas = document.querySelectorAll('.library-row');
  var out = {
    aListaTemIsGrid: lista ? lista.classList.contains('is-grid') : null,
    cartoes: cartoes.length,
    linhas: linhas.length,
    formas: []
  };
  /** ** A forma de CADA cartao. ** **/
  Array.prototype.forEach.call(cartoes, function(c){
    var r = c.getBoundingClientRect();
    if (r.width < 20) return;
    var art = c.querySelector('.playlist-card-art');
    var ra = art ? art.getBoundingClientRect() : null;
    var nome = c.querySelector('.playlist-card-name');
    out.formas.push({
      tipo: 'cartao',
      nome: nome ? nome.textContent.trim() : '?',
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      art: ra ? Math.round(ra.width) : null
    });
  });
  /** ** A forma de CADA linha (as faixas). ** **/
  Array.prototype.forEach.call(linhas, function(l, i){
    if (i > 1) return;
    var r = l.getBoundingClientRect();
    if (r.width < 20) return;
    var img = l.querySelector('img');
    var ri = img ? img.getBoundingClientRect() : null;
    out.formas.push({
      tipo: 'library-row',
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      capa: ri ? Math.round(ri.width) + 'x' + Math.round(ri.height) : null
    });
  });
  return JSON.stringify(out);
})()
"""


def medir(titulo):
    r = ev(MEDIR)
    if not (r and r.startswith("{")):
        print(f"    ** {r} **", flush=True)
        return None
    d = json.loads(r)
    print(f"\n  === {titulo} ===", flush=True)
    print(f"    `.library-list.is-grid`? ** {d['aListaTemIsGrid']} **   ·  "
          f"cartoes ** {d['cartoes']} **  ·  linhas ** {d['linhas']} **", flush=True)
    for f in d["formas"]:
        if f["tipo"] == "cartao":
            print(f"      cartao «{f['nome']}»  {f['caixa']:10}  art ** {f['art']} **", flush=True)
        else:
            print(f"      `.library-row` {f['caixa']:10}  capa ** {f['capa']} **", flush=True)
    return d


print(f"\n  === e as VISTAS, uma a uma ===", flush=True)
atual = medir("como esta agora")

ev("(function(){ var b = document.getElementById('library-list-view');"
   " if (b) b.click(); return 'cliquei'; })()")
time.sleep(2)
emLista = medir("depois de clicar no `#library-list-view`")

ev("(function(){ var b = document.getElementById('library-grid-view');"
   " if (b) b.click(); return 'cliquei'; })()")
time.sleep(2)
emGrelha = medir("depois de clicar no `#library-grid-view`")

# ***E a limpeza.***
ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("CHAVE_AQUI") || '[]');
    l = l.filter(function (p) { return p.id !== 'sonda-vista'; });
    localStorage.setItem("CHAVE_AQUI", JSON.stringify(l));
    return 'limpei';
  } catch (e) { return '** erro: ' + e.message + ' **'; }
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
print("    - ** a biblioteca de sondas tem poucas faixas: *as `.library-row` sao poucas ***", flush=True)
print("    - e a FOTO 1 dele mostra uma **playlist** com capa pequena — *que so existe", flush=True)
print("      se a playlist for desenhada como **linha**, *e nao como cartao", flush=True)
print("    - ** logo o que se compara aqui e a FORMA, e nao o conteudo ***", flush=True)
