"""O `#2617` — *o TOGGLE, *com a faixa CERTA — *a prova nos dois sentidos.*

=============================================================================
O QUE A `#2612` ENCONTROU — *e e' esta' a faixa que serve*
=============================================================================
    ** a faixa ** ... *«Postinho de Gasolina»*
    ** o `id` ** .. *`deezer:4179195042`* *— *e esta' na playlist **`Minha playlist`**
    ** e tem CARTAO a' vista na home ** *— *`"Postinho de GasolinaJoão Gustavo e Muril"`

***E e' o cartao que eu clicava **desde o inicio** — *mas com o `id` ERRADO:* *o
cartao da home tem `deezer:4337389322` *e o da playlist tem `deezer:4179195042`.
*Sao **dois `id`** para a **mesma** musica.

> ### ***"E logo o `jaTem` era `nao` **e estava CERTO** — *aquela **gravacao**
> ### nao esta' la'. *O toggle **nunca teve como** marcar."***

=============================================================================
OS DOIS ERROS DA `#2610` — *e os dois sao `#243`*
=============================================================================
***(a) A PROCURA:*** *`indexOf('Minha playlist') === 0`* *— *e o `textContent` e'
`"♪Minha playlist1"`, *com o `music-note` da capa **antes** e a contagem **depois**.
*Logo `=== 0` **nunca** casava. *Agora e' `indexOf(nome) !== -1`.*

***(b) A FAIXA:*** *clicava num cartao ao acaso. *Agora a faixa e' escolhida pelo
`id` que **esta' na playlist**, *e o cartao e' encontrado pelo **nome** dela.

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
    ** 1. ** *escolhe a faixa pelo `id` da playlist* *— *e acha o **cartao** dela
    ** 2. ** *abre o menu **nesse cartao** *— *e o `item.id` passa a ser o **certo**
    ** 3. ** *abre o seletor e confirma que a linha vem **MARCADA***
    ** 4. ** *clica* *— *e a **contagem baixa** *(*a faixa **sai**)*
    ** 5. ** *clica outra vez* *— *e a contagem **sobe** *(*a faixa **volta**)*
    ** 6. ** *e a **terceira*** *— *para excluir «acertou por acaso»

***E TUDO NO MESMO `Runtime.evaluate` por passo** *— *porque a `#2604` falhou
por medir o dialogo **depois** de ele fechar.

> ### ***"E a `#243`: *um sentido so' nao distingue «alterna» de «remove para
> ### sempre». *Os **dois** e' que provam."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

print("=" * 100, flush=True)
print("  O `#2617` — *o toggle nos dois sentidos, *com a faixa certa*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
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
ev("location.hash = '#/home'")
time.sleep(3)

# ===========================================================================
# UM `ev` QUE ABRE O MENU NO CARTAO CERTO *E* O SELETOR
# ===========================================================================
# ***O nome da faixa vem do `localStorage`; *o cartao e' achado por ele.***
ABRIR = """(function(){
  var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
  var alvo = null;
  l.forEach(function(p){
    (p.faixas || []).forEach(function(f){
      if (alvo) return;
      var nome = String(f.name || '').slice(0, 16);
      if (!nome) return;
      var cartao = null;
      document.querySelectorAll('.album-card').forEach(function(c){
        if ((c.textContent || '').indexOf(nome) !== -1) cartao = c; });
      if (cartao) alvo = {playlist: p.nome, faixa: f.name, id: f.id, cartao: cartao,
        nomeCurto: nome}; }); });
  if (!alvo) return JSON.stringify({erro: 'nenhuma faixa das playlists tem cartao a vista'});
  var r = alvo.cartao.getBoundingClientRect();
  alvo.cartao.dispatchEvent(new MouseEvent('contextmenu',
    {bubbles:true, cancelable:true, composed:true,
     clientX: Math.round(r.x + 60), clientY: Math.round(r.y + 60), view: window}));
  var m = document.getElementById('track-context-menu');
  if (!m || m.hidden) return JSON.stringify({erro: 'o menu nao abriu'});
  var a = null;
  m.querySelectorAll('button').forEach(function(b){
    if ((b.textContent || '').trim() === 'Adicionar a uma playlist') a = b; });
  if (!a) return JSON.stringify({erro: 'sem a accao'});
  a.click();
  var d = document.getElementById('seletor-de-playlists');
  if (!d || !d.open) return JSON.stringify({erro: 'o seletor nao abriu'});
  var lista = document.getElementById('seletor-lista');
  var linha = null;
  lista.querySelectorAll('.seletor-item').forEach(function(b){
    var t = (b.textContent || '').replace(/\\s+/g, ' ').trim();
    if (t.indexOf(alvo.playlist) !== -1 && !linha) linha = b; });
  return JSON.stringify({
    faixa: alvo.faixa, id: alvo.id, playlist: alvo.playlist,
    marcadas: (function(){ var n = 0;
      lista.querySelectorAll('.seletor-item').forEach(function(b){
        if (b.dataset.jaTem === 'sim') n++; }); return n; })(),
    aLinhaDaPlaylist: linha ? {jaTem: linha.dataset.jaTem,
      selecionado: linha.getAttribute('aria-selected'), title: linha.title} : null
  });
})()"""

print("\n  === 1. abro o seletor NA FAIXA CERTA ===", flush=True)
r1 = ev(ABRIR)
print("     " + str(r1), flush=True)

try:
    d1 = json.loads(r1)
    playlist = d1.get("playlist")
except Exception:
    playlist = None

if not playlist:
    print("\n  ** nao consegui abrir — *paro, *e digo-o* **", flush=True)
    ws.close()
    raise SystemExit(0)

# ===========================================================================
# O CLIQUE — *e a medicao, *no MESMO `ev`*
# ===========================================================================
CLICAR = """(function(){
  var nome = %s;
  var lista = document.getElementById('seletor-lista');
  if (!lista) return JSON.stringify({erro: 'sem lista'});
  var alvo = null;
  lista.querySelectorAll('.seletor-item').forEach(function(b){
    var t = (b.textContent || '').replace(/\\s+/g, ' ').trim();
    if (t.indexOf(nome) !== -1 && !alvo) alvo = b; });
  if (!alvo) return JSON.stringify({erro: 'sem a linha'});
  var antes = alvo.dataset.jaTem;
  alvo.click();
  var lista2 = document.getElementById('seletor-lista');
  var linha = null;
  lista2.querySelectorAll('.seletor-item').forEach(function(b){
    var t = (b.textContent || '').replace(/\\s+/g, ' ').trim();
    if (t.indexOf(nome) !== -1 && !linha) linha = b; });
  var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
  var contagem = null;
  l.forEach(function(p){ if (p.nome === nome) contagem = (p.faixas || []).length; });
  var dd = document.getElementById('seletor-de-playlists');
  return JSON.stringify({
    antes: antes,
    depois: linha ? {jaTem: linha.dataset.jaTem,
      selecionado: linha.getAttribute('aria-selected'), title: linha.title} : null,
    contagemDaPlaylist: contagem,
    dialogoAberto: dd ? dd.open : null,
    marcadasNaLista: (function(){ var n = 0;
      lista2.querySelectorAll('.seletor-item').forEach(function(b){
        if (b.dataset.jaTem === 'sim') n++; }); return n; })()
  });
})()""" % json.dumps(playlist)

print("\n  === 2. CLICO *(*1.o sentido: *deve TIRAR*) ===", flush=True)
print("     " + str(ev(CLICAR)), flush=True)
time.sleep(0.5)

print("\n  === 3. CLICO outra vez *(*2.o sentido: *deve VOLTAR A POR*) ===", flush=True)
print("     " + str(ev(CLICAR)), flush=True)
time.sleep(0.5)

print("\n  === 4. e a terceira *(*exclui «acertou por acaso»*) ===", flush=True)
print("     " + str(ev(CLICAR)), flush=True)
time.sleep(0.5)

print("\n  === 5. e reponho o estado ===", flush=True)
print("     " + str(ev(CLICAR)), flush=True)
time.sleep(0.5)

print("\n  === 6. o estado final ===", flush=True)
print("     " + str(ev("(function(){"
                     "var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');"
                     "return l.map(function(p){ return p.nome + '=' + ((p.faixas||[]).length); })"
                     ".join(' | ');})()")), flush=True)
ev("(function(){var d=document.getElementById('seletor-de-playlists'); if(d&&d.open)d.close(); return 1;})()")
ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a faixa vem do `localStorage` *** *— *nao escolhida a' sorte", flush=True)
print("    - e o cartao e' achado pelo **nome** da faixa *— *nao o primeiro", flush=True)
print("    - e a procura do nome e' `!== -1` *— *nao `=== 0` *(*o `music-note` vem antes*)", flush=True)
print("    - e **cada passo e' um `ev`** *— *sem janela para o menu fechar *(`#2604`)*", flush=True)
print("    - e os **dois** sentidos sao medidos, *mais um **terceiro** *— *exclui o acaso", flush=True)
