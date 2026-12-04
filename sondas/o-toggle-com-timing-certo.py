"""O `#2610` — *o toggle, *nos dois sentidos — *com o timing CORRIGIDO.*

=============================================================================
PORQUE A `#2604` FALHOU — *e a culpa foi minha*
=============================================================================
***A `#2604` fazia `ev(abrir)`, *`time.sleep(1.2)`, *`ev(medir)`** *— *e o
`dialogo()` dizia `open: false`.* *Mas o teste **manual** (`#2605`) abriu-o bem:
*`open: true`, *`display: block`, *`4` itens.*

> ### ***"E a diferenca: *os `MouseEvent` que eu disparo sao **sinteticos**
> ### (`isTrusted: false`) *— *e o menu **fecha ao clique seguinte** noutro
> ### sitio. *Entre o `ev` que abre e o `ev` que mede ha' **meio segundo** em
> ### que qualquer coisa pode fechar."***
>
> ### ***"E a `#610` diz o que fazer: *fazer **tudo no MESMO
> ### `Runtime.evaluate`** *— *abrir, *clicar *e medir, *sem `sleep` pelo meio.
> ### *Assim nao ha' janela para o menu fechar."***

=============================================================================
O QUE ESTA SONDA FAZ — *num unico `ev`, *por passo*
=============================================================================
    ** 1. ** *abre o menu **e** clica na accao **e** mede o dialogo* *— *tudo junto
    ** 2. ** *le' a contagem do `localStorage` **e** a linha da `Minha playlist`*
    ** 3. ** *clica na linha **e** mede a contagem **e** o `aria-selected`* *— *junto
    ** 4. ** *clica **outra vez** e mede* *— *o **segundo sentido**
    ** 5. ** *e uma **terceira** vez* *— *para excluir «acertou por acaso»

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
print("  O `#2610` — *o toggle nos dois sentidos, *num so' `ev` por passo*", flush=True)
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
# UM SO' `ev` QUE ABRE, *CLICA E MEDE — *sem janela para o menu fechar*
# ===========================================================================
ABRIR_E_MEDIR = """(function(){
  var res = {};
  var c = document.querySelector('.album-card');
  if (!c) return JSON.stringify({erro: 'sem cartao'});
  var r = c.getBoundingClientRect();
  c.dispatchEvent(new MouseEvent('contextmenu', {bubbles:true, cancelable:true, composed:true,
    clientX: Math.round(r.x+60), clientY: Math.round(r.y+60), view: window}));
  var m = document.getElementById('track-context-menu');
  if (!m || m.hidden) return JSON.stringify({erro: 'o menu nao abriu'});
  var a = null;
  m.querySelectorAll('button').forEach(function(b){
    if ((b.textContent||'').trim() === 'Adicionar a uma playlist') a = b; });
  if (!a) return JSON.stringify({erro: 'sem a accao'});
  a.click();
  var d = document.getElementById('seletor-de-playlists');
  res.abriu = d ? d.open : null;
  res.display = d ? getComputedStyle(d).display : null;
  var l = document.getElementById('seletor-lista');
  res.itens = l ? l.querySelectorAll('.seletor-item').length : null;
  if (l) {
    var linhas = [];
    l.querySelectorAll('.seletor-item').forEach(function(b){
      if (b.dataset.jaTem === 'sim') linhas.push((b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,30));
    });
    res.marcadas = linhas;
  }
  return JSON.stringify(res);
})()"""

print("\n  === 1. abro o menu, clico na accao e meco — *tudo num `ev`* ===", flush=True)
print("     " + str(ev(ABRIR_E_MEDIR)), flush=True)

# ===========================================================================
# O ESTADO, *com a contagem e a linha marcada*
# ===========================================================================
ESTADO = """(function(){
  var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
  var contagem = l.map(function(p){ return p.nome + '=' + ((p.faixas||[]).length); }).join(' | ');
  var el = document.getElementById('seletor-de-playlists');
  var lista = document.getElementById('seletor-lista');
  var linha = null;
  if (lista) {
    lista.querySelectorAll('.seletor-item').forEach(function(b){
      var t = (b.textContent||'').replace(/\\s+/g,' ').trim();
      if (t.indexOf('Minha playlist') === 0) linha = {
        jaTem: b.dataset.jaTem,
        selecionado: b.getAttribute('aria-selected'),
        title: b.title
      };
    });
  }
  return JSON.stringify({contagem: contagem, dialogoAberto: el ? el.open : null, linha: linha});
})()"""

print("\n  === 2. o estado inicial ===", flush=True)
print("     " + str(ev(ESTADO)), flush=True)

# ===========================================================================
# O CLIQUE — *e a medicao, *no mesmo `ev`*
# ===========================================================================
CLICAR_E_MEDIR = """(function(){
  var lista = document.getElementById('seletor-lista');
  if (!lista) return JSON.stringify({erro: 'sem lista'});
  var alvo = null;
  lista.querySelectorAll('.seletor-item').forEach(function(b){
    var t = (b.textContent||'').replace(/\\s+/g,' ').trim();
    if (t.indexOf('Minha playlist') === 0) alvo = b; });
  if (!alvo) return JSON.stringify({erro: 'sem a linha da Minha playlist'});
  var antes = alvo.dataset.jaTem;
  alvo.click();
  // ***depois do clique a lista foi REDESENHADA — *leio a linha NOVA***
  var lista2 = document.getElementById('seletor-lista');
  var linha = null;
  lista2.querySelectorAll('.seletor-item').forEach(function(b){
    var t = (b.textContent||'').replace(/\\s+/g,' ').trim();
    if (t.indexOf('Minha playlist') === 0) linha = {
      jaTem: b.dataset.jaTem, selecionado: b.getAttribute('aria-selected'), title: b.title }; });
  var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
  var contagem = l.map(function(p){ return p.nome + '=' + ((p.faixas||[]).length); }).join(' | ');
  var d = document.getElementById('seletor-de-playlists');
  return JSON.stringify({antes: antes, depois: linha, contagem: contagem,
    dialogoAberto: d ? d.open : null,
    marcadas: (function(){ var n = 0;
      lista2.querySelectorAll('.seletor-item').forEach(function(b){ if (b.dataset.jaTem === 'sim') n++; });
      return n; })()});
})()"""

print("\n  === 3. CLICO na `Minha playlist` *(*o 1.o sentido*) ===", flush=True)
print("     " + str(ev(CLICAR_E_MEDIR)), flush=True)
time.sleep(0.6)

print("\n  === 4. CLICO outra vez *(*o 2.o sentido*) ===", flush=True)
print("     " + str(ev(CLICAR_E_MEDIR)), flush=True)
time.sleep(0.6)

print("\n  === 5. e a terceira *(*para excluir «acertou por acaso»*) ===", flush=True)
print("     " + str(ev(CLICAR_E_MEDIR)), flush=True)
time.sleep(0.6)

print("\n  === 6. e reponho, *se for preciso ===", flush=True)
final = ev(ESTADO)
print("     " + str(final), flush=True)
try:
    d = json.loads(final)
    if d["linha"] and d["linha"]["jaTem"] != "sim":
        ev(CLICAR_E_MEDIR)
        time.sleep(0.6)
        print("     reposoto: " + str(ev(ESTADO)), flush=True)
except Exception:
    pass

ev("(function(){var d=document.getElementById('seletor-de-playlists'); if(d&&d.open)d.close(); return 1;})()")
ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** cada passo e' UM `ev` *** *— *sem janela para o menu fechar *(`#2604`)*", flush=True)
print("    - e os **dois** sentidos sao medidos *— *tirar E por", flush=True)
print("    - e ha' um **terceiro** clique *— *exclui «acertou por acaso»", flush=True)
print("    - e o `dialogoAberto` e' medido a cada clique *— *prova que **fica aberto**", flush=True)
print("    - e o estado e' **reposto** no fim", flush=True)
