"""O `#2630` — *as seccoes da home do Spotify, *lidas por mim.*

=============================================================================
PORQUE EU PROPRIO O FACO
=============================================================================
***O subagente falhou **tres** vezes a gravar o relatorio*** *— *mas deu-me duas
informacoes uteis nas mensagens:*

    ** nao ha JSON blob nem `window.__INITIAL_STATE__` **
    ** mas um **React fiber root** e' alcancavel **

> ### ***"E o que eu preciso e' **barato**: *a **lista das seccoes**, *em ordem,
> ### *com o titulo e o tipo. *Nao preciso da fiber *— *a **estrutura** esta' no
> ### **DOM**, *que eu leio em **uma** chamada."***
>
> ### ***"E a `#610`: *medir eu mesmo, *em vez de esperar por um quarto envio."***

=============================================================================
O QUE ESTA SONDA LE'
=============================================================================
    ** 1. ** *todos os `<section>` e `.Section` da home, *em ordem*
    ** 2. ** *o titulo de cada *— *procurando o `h1`/`h2`/`aria-label` mais proximo*
    ** 3. ** *o tipo: *grelha ou carrossel* *— *medindo `scrollWidth > clientWidth` no
              contentor dos cartoes*
    ** 4. ** *quantos cartoes, *e o tamanho deles*
    ** 5. ** *e o **primeiro** cartao de cada seccao, *com o `href`, *o `aria-label`
              e o `data-testid` *— *para se ver **que tipo de coisa** e'

> ### ***"E a `#611`: *uma chamada, *e a resposta inteira."***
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
os.makedirs(SAIDA, exist_ok=True)

print("=" * 100, flush=True)
print("  O `#2630` — *as seccoes da home do Spotify*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if "xpui" in (a.get("url") or "")), None)
if not aba:
    print("\n  ** o Spotify nao esta' aberto **", flush=True)
    raise SystemExit(1)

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

print("\n  === 0. onde estamos ===", flush=True)
print("     url: " + str(ev("location.href"))[:90], flush=True)
print("     titulo: " + str(ev("document.title"))[:70], flush=True)

# ===========================================================================
# AS SECCOES — *uma leitura so'*
# ===========================================================================
SECOES = """(function(){
  var out = [];
  // ***O Spotify usa `section` com um `aria-label` ou um `h2` dentro.***
  var sections = document.querySelectorAll('section, [data-testid="home-page"] > div > div');
  var vistas = 0;
  sections.forEach(function(s){
    if (vistas >= 14) return;
    var r = s.getBoundingClientRect();
    if (r.width < 400 || r.height < 40) return;
    // ***o titulo: *`h` dentro, *ou o `aria-label`***
    var h = s.querySelector('h1, h2, h3');
    var titulo = h ? (h.textContent || '').trim().slice(0, 46) : '';
    if (!titulo) titulo = (s.getAttribute('aria-label') || '').trim().slice(0, 46);
    if (!titulo) return;
    vistas++;
    // ***os cartoes: *procuro o contentor com muitos filhos do mesmo tamanho***
    var candidatos = s.querySelectorAll('[data-testid="card"], a[href], [role="button"]');
    var cartoes = [];
    candidatos.forEach(function(c){
      var rc = c.getBoundingClientRect();
      if (rc.width > 90 && rc.width < 320 && rc.height > 90) cartoes.push(c);
    });
    // ***e o contentor que rola***
    var rolador = null;
    s.querySelectorAll('div').forEach(function(d){
      if (!rolador && d.scrollWidth > d.clientWidth + 8 && d.clientWidth > 300) rolador = d;
    });
    var primeiro = cartoes[0] || null;
    var rp = primeiro ? primeiro.getBoundingClientRect() : null;
    out.push({
      titulo: titulo,
      tipo: rolador ? 'carrossel' : 'grelha',
      rolagem: rolador ? (rolador.scrollWidth - rolador.clientWidth) : 0,
      cartoes: cartoes.length,
      tamanho: rp ? Math.round(rp.width) + 'x' + Math.round(rp.height) : null,
      // ***e o primeiro cartao: *que coisa e'?***
      primeiro: primeiro ? {
        href: primeiro.getAttribute('href'),
        aria: (primeiro.getAttribute('aria-label') || '').slice(0, 70),
        testid: primeiro.getAttribute('data-testid'),
        texto: (primeiro.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 70)
      } : null
    });
  });
  return JSON.stringify(out, null, 1);
})()"""

print("\n  === 1. as SECCOES, em ordem ===", flush=True)
r = ev(SECOES)
print(r if r else "  ** nada **", flush=True)

# ***e guardo no ficheiro***
caminho = os.path.join(SAIDA, "spotify-home-seccoes.json")
if isinstance(r, str) and r.startswith("["):
    with open(caminho, "w", encoding="utf-8") as f:
        f.write(r)
    print(f"\n  guardado em `{os.path.basename(caminho)}`", flush=True)

# ===========================================================================
# A SAUDACAO — *a primeira seccao*
# ===========================================================================
print("\n  === 2. e a SAUDACAO *(*a 1.a seccao*) ===", flush=True)
print("     " + str(ev("(function(){"
                     "var h = document.querySelector('h1, h2');"
                     "return h ? (h.textContent||'').trim().slice(0,80) : '** sem h1/h2 **';})()")), flush=True)

# ===========================================================================
# ALGUM SINAL DE PERSONALIZACAO?
# ===========================================================================
print("\n  === 3. ha' titulos de PERSONALIZACAO? ===", flush=True)
print("     " + str(ev("(function(){"
                     "var alvos = ['Feito para', 'Para voce', 'Para você', 'Mix', 'Descobertas',"
                     "'Favoritos', 'Tocados recentemente', 'Em alta', 'Recomendad', 'Porque',"
                     "'Seus artistas', 'Mais do que', 'Retomar', 'Novidades'];"
                     "var txt = document.body.innerText || '';"
                     "var achou = [];"
                     "alvos.forEach(function(a){ if (txt.indexOf(a) !== -1) achou.push(a); });"
                     "return achou.join('  |  ') || '** nenhum **';})()")), flush=True)

""
ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** uma leitura so' *** *— *barato, *e sem depender de subagente", flush=True)
print("    - e o tipo (grelha/carrossel) e' **medido** *(`scrollWidth`) *— *nao adivinhado", flush=True)
print("    - e o primeiro cartao traz o `href` *— *que diz **o que** e' a coisa", flush=True)
