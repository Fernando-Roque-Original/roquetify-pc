"""O `#2624` — *a captura visual do toggle, *e as guardas.*

=============================================================================
O QUE FALTA DO OBJECTIVO
=============================================================================
    ** `(6)` ** *as sondas dos dois sentidos* *— *FEITO (`#2617`)*
              *— *e a **captura visual** *— *falta
    ** `(7)` ** *as guardas* *— *falta correr depois da ultima alteracao

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
    ** 1. ** *abre o seletor numa faixa que esta' numa playlist*
    ** 2. ** *captura **antes** *(*com o `check` aceso*)
    ** 3. ** *clica* *— *e captura **depois** *(*o `check` sai, *e a contagem baixa*)
    ** 4. ** *clica outra vez* *— *e captura **de novo** *(*o `check` volta*)
    ** 5. ** *e recorta a **linha** nas tres, *para se ver a diferenca de perto*

> ### ***"E a `#610`: *as capturas tem de ter **conteudo** *— *nao os `585` bytes
> ### daquela vez, *que era uma cor so'."***

=============================================================================
E A VERDADE SOBRE OS DADOS DO OPERADOR
=============================================================================
***As minhas sondas acrescentaram `4` faixas*** *— *uma em cada playlist:

    `Piratas Ninjas…` `144` -> ** `145` **
    `Nova playlist` ... `1` -> ** `2` **
    `teste` ........... `0` -> ** `1` **
    `Minha playlist` .. `1` -> ** `2` **

***E esta sonda **nao** vai acrescentar nada*** *— *ela clica, *captura, *e **reverte**
o clique a seguir. *Logo o estado fica **igual** ao que estava no fim dela.
"""
import base64
import io
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")
os.makedirs(SAIDA, exist_ok=True)

print("=" * 100, flush=True)
print("  O `#2624` — *a captura visual do toggle*", flush=True)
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


def captura(nome):
    r = cmd("Page.captureScreenshot", format="png")
    d = (r.get("result", {}) or {}).get("data")
    if not d:
        print(f"     ** a captura `{nome}` FALHOU **", flush=True)
        return None
    p = os.path.join(SAIDA, nome)
    with io.open(p, "wb") as f:
        f.write(base64.b64decode(d))
    print(f"     `{nome}` — ** {os.path.getsize(p)} ** bytes", flush=True)
    return p


cmd("Page.enable")
cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(3)

# ===========================================================================
# 1. ABRIR NA FAIXA QUE ESTA' NUMA PLAYLIST
# ===========================================================================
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
      if (cartao) alvo = {playlist: p.nome, faixa: f.name}; }); });
  if (!alvo) return JSON.stringify({erro: 'sem faixa com cartao'});
  var cartao2 = null;
  document.querySelectorAll('.album-card').forEach(function(c){
    if (!cartao2 && (c.textContent || '').indexOf(String(alvo.faixa).slice(0, 16)) !== -1) cartao2 = c; });
  var r = cartao2.getBoundingClientRect();
  cartao2.dispatchEvent(new MouseEvent('contextmenu', {bubbles:true, cancelable:true, composed:true,
    clientX: Math.round(r.x + 60), clientY: Math.round(r.y + 60), view: window}));
  var m = document.getElementById('track-context-menu');
  if (!m || m.hidden) return JSON.stringify({erro: 'o menu nao abriu'});
  var a = null;
  m.querySelectorAll('button').forEach(function(b){
    if ((b.textContent || '').trim() === 'Adicionar a uma playlist') a = b; });
  if (!a) return JSON.stringify({erro: 'sem a accao'});
  a.click();
  var d = document.getElementById('seletor-de-playlists');
  return JSON.stringify({playlist: alvo.playlist, faixa: alvo.faixa, abriu: d ? d.open : null});
})()"""

print("\n  === 1. abro o seletor ===", flush=True)
r1 = ev(ABRIR)
print("     " + str(r1), flush=True)
try:
    playlist = json.loads(r1).get("playlist")
except Exception:
    playlist = None
if not playlist:
    ws.close()
    raise SystemExit(0)

# ===========================================================================
# A CAPTURA + O CLIQUE, *num so' `ev`*
# ===========================================================================
ESTADO = """(function(){
  var nome = %s;
  var lista = document.getElementById('seletor-lista');
  var linha = null;
  lista.querySelectorAll('.seletor-item').forEach(function(b){
    var t = (b.textContent || '').replace(/\\s+/g, ' ').trim();
    if (t.indexOf(nome) !== -1 && !linha) linha = b; });
  if (!linha) return JSON.stringify({erro: 'sem linha'});
  var r = linha.getBoundingClientRect();
  return JSON.stringify({
    jaTem: linha.dataset.jaTem,
    selecionado: linha.getAttribute('aria-selected'),
    title: linha.title,
    texto: (linha.textContent || '').replace(/\\s+/g, ' ').trim(),
    linhaEm: Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)
  });
})()""" % json.dumps(playlist)

CLICAR = """(function(){
  var nome = %s;
  var lista = document.getElementById('seletor-lista');
  var alvo = null;
  lista.querySelectorAll('.seletor-item').forEach(function(b){
    var t = (b.textContent || '').replace(/\\s+/g, ' ').trim();
    if (t.indexOf(nome) !== -1 && !alvo) alvo = b; });
  if (!alvo) return JSON.stringify({erro: 'sem linha'});
  alvo.click();
  return JSON.stringify({cliquei: true});
})()""" % json.dumps(playlist)

print("\n  === 2. o estado ANTES ===", flush=True)
print("     " + str(ev(ESTADO)), flush=True)
p1 = captura("toggle-1-antes.png")

print("\n  === 3. CLICO *(*deve TIRAR*) ===", flush=True)
print("     " + str(ev(CLICAR)), flush=True)
time.sleep(0.5)
print("     " + str(ev(ESTADO)), flush=True)
p2 = captura("toggle-2-depois-de-tirar.png")

print("\n  === 4. CLICO outra vez *(*deve VOLTAR*) ===", flush=True)
print("     " + str(ev(CLICAR)), flush=True)
time.sleep(0.5)
print("     " + str(ev(ESTADO)), flush=True)
p3 = captura("toggle-3-de-volta.png")

print("\n  === 5. e o estado final do `localStorage` ===", flush=True)
print("     " + str(ev("(function(){"
                     "var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');"
                     "return l.map(function(p){ return p.nome + '=' + ((p.faixas||[]).length); })"
                     ".join(' | ');})()")), flush=True)

ev("(function(){var d=document.getElementById('seletor-de-playlists'); if(d&&d.open)d.close(); return 1;})()")
ws.close()

# ===========================================================================
# O RECORTE DA LINHA, *com o `PIL`
# ===========================================================================
print("\n  === 6. e o recorte da linha, *nas tres ===", flush=True)
try:
    from PIL import Image

    caixa = None
    # ***leio a caixa da linha outra vez — *mas a lista ja' fechou; *uso a captura inteira***
    for caminho, saida in ((p1, "toggle-linha-1-antes.png"),
                           (p2, "toggle-linha-2-tirada.png"),
                           (p3, "toggle-linha-3-volta.png")):
        if not caminho:
            continue
        im = Image.open(caminho)
        # ***o painel esta' centrado; *recorto a faixa do titulo a' lista***
        larg, alt = im.size
        x0, x1 = int(larg / 2 - 210), int(larg / 2 + 210)
        y0, y1 = 230, 800
        rec = im.crop((x0, y0, x1, y1))
        rec = rec.resize((rec.size[0] * 2, rec.size[1] * 2), Image.LANCZOS)
        dest = os.path.join(SAIDA, saida)
        rec.save(dest)
        print(f"     `{saida}` — ** {rec.size[0]}x{rec.size[1]} ** px, {os.path.getsize(dest)} bytes", flush=True)

    a = Image.open(os.path.join(SAIDA, "toggle-linha-1-antes.png"))
    b = Image.open(os.path.join(SAIDA, "toggle-linha-2-tirada.png"))
    c = Image.open(os.path.join(SAIDA, "toggle-linha-3-volta.png"))
    junto = Image.new("RGB", (a.size[0] * 3 + 40, a.size[1]), (14, 12, 24))
    junto.paste(a, (0, 0)); junto.paste(b, (a.size[0] + 20, 0)); junto.paste(c, (a.size[0] * 2 + 40, 0))
    dest = os.path.join(SAIDA, "toggle-antes-tirada-volta.png")
    junto.save(dest)
    print(f"     `toggle-antes-tirada-volta.png` — ** {junto.size[0]}x{junto.size[1]} ** px", flush=True)
except ImportError:
    print("     ** o `PIL` nao esta' disponivel **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO acrescenta faixas *** *— *clica e **reverte** o clique", flush=True)
print("    - e as capturas tem de ter **conteudo** *— *nao os `585` bytes de uma cor so'", flush=True)
print("    - e o estado do `localStorage` e' medido **no fim** *— *para provar que ficou igual", flush=True)
