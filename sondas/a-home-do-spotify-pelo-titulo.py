"""O `#2632` — *a home do Spotify, *lida PELO TITULO.*

=============================================================================
O QUE A `#2630` ENSINOU — *e o erro que ela tinha*
=============================================================================
***As seccoes que apanhei estavam **certas**:*

    «Boa noite» · «Recentes» · «Suas músicas estão com saudade» · «Seus mixes mais ouvidos»
    «Episódios sugeridos» · «Programas para conhecer» · «2ZDinizz» · «Rádio de BK»

***E as tres familias de titulo — *e' isso que da' a personalizacao:***
    ** (1) genericas ** ....... «Recentes», *«Episódios sugeridos»
    ** (2) em 1.a pessoa ** ... «**Suas** músicas…», *«**Seus** mixes…»
    ** (3) por ARTISTA ** .... «2ZDinizz», *«Rádio de BK»

> ### ***"E o ERRO da `#2630`: *o meu selector apanhava `section` **aninhadas** *—
> ### *a 1.a secção deu **`104`** cartões com o título «Início» *— *o que e'
> ### **impossivel**: *aquilo e' o **contentor da pagina**. *E' a `#243` na minha
> ### propria leitura."***

=============================================================================
O QUE ESTA SONDA FAZ — *pelo TITULO, *de baixo para cima*
=============================================================================
    ** 1. ** *acha **todos** os `h2` da pagina* *— *cada um e' o titulo de uma seccao
    ** 2. ** *de cada `h2`, *sobe ate' achar o contentor que tem os **cartoes***
              *— *e para no primeiro que tenha **varios** irmaos do mesmo tamanho*
    ** 3. ** *e le', *por seccao:*
              *o tipo (grelha/carrossel), *quantos cartoes, *o tamanho
              *e o **`href` do `<a>` de dentro do 1.o cartao** *— *que diz **o que** e'
              *e o **`aria-label`** desse cartao *— *que diz **como** o Spotify o descreve
    ** 4. ** *e o **subtitulo** de cada cartao* *(*«Playlist • X», *«Álbum • Y»)*

> ### ***"E a `#611`: *uma leitura, *e a estrutura inteira com os tipos."***
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")

print("=" * 100, flush=True)
print("  O `#2632` — *a home do Spotify, *pelo titulo*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if "xpui" in (a.get("url") or "")), None)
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
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:250]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
time.sleep(2)

LEITURA = """(function(){
  var out = [];
  var h2s = document.querySelectorAll('h2');
  h2s.forEach(function(h){
    var titulo = (h.textContent || '').trim().slice(0, 48);
    if (!titulo) return;
    // ***o contentor DA SECCAO: *subo ate' achar um que tenha VARIOS `<a>`***
    var no = h.parentElement;
    var cartoes = [];
    for (var sobe = 0; sobe < 6 && no; sobe++) {
      var as = no.querySelectorAll('a[href]');
      // ***filtro: *so' os que parecem cartoes (tamanho razoavel)***
      var bons = [];
      as.forEach(function(a){
        var r = a.getBoundingClientRect();
        if (r.width > 90 && r.width < 320 && r.height > 80) bons.push(a);
      });
      if (bons.length >= 2) { cartoes = bons; break; }
      no = no.parentElement;
    }
    if (!cartoes.length) return;
    // ***e o contentor que ROLA***
    var rolador = null;
    if (no) no.querySelectorAll('div').forEach(function(d){
      if (!rolador && d.scrollWidth > d.clientWidth + 8 && d.clientWidth > 300) rolador = d;
    });
    var r0 = cartoes[0].getBoundingClientRect();
    var texto = (cartoes[0].textContent || '').replace(/\\s+/g, ' ').trim();
    out.push({
      titulo: titulo,
      tipo: rolador ? 'carrossel' : 'grelha',
      cartoes: cartoes.length,
      tamanho: Math.round(r0.width) + 'x' + Math.round(r0.height),
      primeiroHref: cartoes[0].getAttribute('href'),
      primeiroAria: (cartoes[0].getAttribute('aria-label') || '').slice(0, 60),
      primeiroTexto: texto.slice(0, 80),
      // ***o subtitulo: *o 2.o pedaco de texto do cartao *(*«Playlist • X»*)***
      subtitulo: (function(){
        var sp = cartoes[0].querySelectorAll('span, div');
        var t = [];
        sp.forEach(function(e){
          if (e.children.length === 0) {
            var x = (e.textContent || '').trim();
            if (x && t.indexOf(x) === -1 && x.length < 60) t.push(x);
          }
        });
        return t.slice(0, 3).join('  /  ');
      })()
    });
  });
  return JSON.stringify(out, null, 1);
})()"""

print("\n  === as SECCOES, *pelo titulo* ===", flush=True)
r = ev(LEITURA)
try:
    lista = json.loads(r)
    for s in lista:
        print(f"\n  ** «{s['titulo']}» **", flush=True)
        print(f"     tipo: ** {s['tipo']} **   cartões: ** {s['cartoes']} **   tamanho: ** {s['tamanho']} **", flush=True)
        print(f"     o 1.o `href`: {s['primeiroHref']}", flush=True)
        print(f"     o 1.o `aria`: «{s['primeiroAria']}»", flush=True)
        print(f"     subtítulo: «{s['subtitulo'][:70]}»", flush=True)
    caminho = os.path.join(SAIDA, "spotify-home-por-titulo.json")
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(lista, f, ensure_ascii=False, indent=1)
    print(f"\n  guardado em `{os.path.basename(caminho)}`", flush=True)
except Exception:
    print("  " + str(r)[:200], flush=True)

ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** leio pelo `h2` *** *— *cada titulo E' uma seccao *(`#2630` apanhava aninhadas)", flush=True)
print("    - e o `href` do `<a>` diz **o que** e' *— *playlist, *album, *artista", flush=True)
print("    - e o `subtitulo` diz **como** o Spotify o descreve *(*«Playlist • X»*)", flush=True)
