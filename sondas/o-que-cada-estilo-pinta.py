"""O QUE CADA ESTILO **PINTA** — *lido do `canvas`, pixel a pixel.*

=============================================================================
E A PERGUNTA, e ela vem do `#1113`
=============================================================================
***O print da vitrine aberta mostrou:***

    a capa REDONDA, *e à volta dela* ** UMA ORLA LISA ** *— *magenta/roxa*
    ** e nenhum traco, nenhuma coluna, nenhum ponto. **

***E o botao diz que o estilo e `Segmentos`:***

    «Estilo: ** Segmentos (o equalizador classico) **»

***Logo ha DUAS hipoteses, e NAO as posso confundir:***

    (a) o `segmentos` **cai para o anel** — *nao desenha colunas*
    (b) o `segmentos` desenha as colunas **fora do sitio** — *onde nao se veem*

> ### ***"E a `#610`: *medir **qual** — *e a medida é o que o `canvas` PINTA."***

=============================================================================
COMO ELA MEDE — e porque este metodo
=============================================================================
1. ** abre a vitrine ** (`#vitrine-toggle`)
2. ** poe a musica a tocar ** — *sem som, *para haver espectro: *o
   `AudioContext` so produz analise com o grafo a correr.*
3. ** para CADA um dos quatro estilos ** (`normal`, `circular`, `segmentos`, `curva`):
   * le ** os pixels do `canvas` ** pela `getImageData`
   * conta ** quantos pixels ACESOS ** ha, *e **em que aneis/colunas** estao
4. ** e compara ** — *um estilo que cai noutro da **a mesma contagem**.

> ### ***"E o `#154`: *se os quatro derem o **mesmo**, *entao nenhum esta a ser
> ### desenhado de forma diferente — *e isso **é** a resposta."***

** PROVA NEGATIVA: ** *isto LE o `canvas`; *nao mexe no `localStorage` do estilo
dele *— *e no fim **devolve o estilo** com que comecou.*
"""
import base64
import json
import os
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9222")
APP_URL = os.environ.get("SONDA_URL", "http://127.0.0.1:4173")
SAIDA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\backups\os-prints"

print("=" * 100, flush=True)
print("  O QUE CADA ESTILO PINTA — *lido do `canvas`*", flush=True)
print(f"  CDP: {CDP}   ·   URL: {APP_URL}", flush=True)
print("=" * 100, flush=True)

os.makedirs(SAIDA, exist_ok=True)


def abrir_alvo():
    try:
        u = f"{CDP}/json/new?{urllib.parse.quote(APP_URL + '/#/home', safe='')}"
        nova = json.loads(urllib.request.urlopen(
            urllib.request.Request(u, method="PUT"), timeout=15).read())
        return nova["id"], nova["webSocketDebuggerUrl"], "abri uma aba NOVA."
    except Exception:
        alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
        pg = [a for a in alvos if a.get("type") == "page"]
        if not pg:
            return None, None, "** e nao ha `page` nenhuma. **"
        return None, pg[0]["webSocketDebuggerUrl"], (
            f"liguei-me a que existe: «{pg[0].get('title', '?')[:40]}»")


alvo_id, url_ws, nota = abrir_alvo()
print(f"\n  {nota}", flush=True)
if not url_ws:
    raise SystemExit(0)

ws = create_connection(url_ws, timeout=60, max_size=200 * 1024 * 1024,
                       suppress_origin=True)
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
        d = ((res["exceptionDetails"].get("exception") or {}).get("description")
             or res["exceptionDetails"].get("text") or "?")
        return "** EXCECAO: " + str(d)[:200]
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


def print_de(caminho):
    r = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=False)
    d = (r.get("result") or {}).get("data")
    if not d:
        return None
    with open(caminho, "wb") as f:
        f.write(base64.b64decode(d))
    return os.path.getsize(caminho)


cmd("Runtime.enable")
cmd("Page.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2.5)

# ===========================================================================
# 0. ABRIR A VITRINE — *e a `#1104`: ela e um DIALOGO*
# ===========================================================================
# ***E o `#1115` mordeu-me aqui:*** *a ronda 8 mediu a vitrine com caixa **`0x0`**
# *e os QUATRO estilos deram **`0` pixels** — *e isso **nao** era «nao desenha»:
# era «o `canvas` esta **fora do ecra**».*
#
# > ### ***"E o `#1117`: *a minha sondagem nao abriu a vitrine — *o clique correu
# > ### na `page` que ja existia, *e ela estava **noutra vista**."***
#
# > ### ***"E o `#1118`: *a sonda tem de **provar que o sujeito esta visivel**
# > ### *antes de contar pixels — *um `0` de um `canvas` invisivel **nao e** um
# > ### desenho vazio."***
#
# ***Logo agora sao TRES passos, e cada um e verificado:***
#     1. ir para a vista certa (`#/home`) — *e ESPERAR a vista montar*
#     2. clicar em `#vitrine-toggle` — *e ESPERAR a caixa deixar de ser `0x0`*
#     3. so entao contar pixels
# ===========================================================================
print(f"\n  === 0. abrir a vitrine — *com o sujeito VERIFICADO* ===", flush=True)

# ***1. a vista.***
ev("window.location.hash = '#/home'")
time.sleep(2.5)
r_vista = ev("""(function(){
  var t = document.getElementById('vitrine-toggle');
  return JSON.stringify({
    hash: window.location.hash,
    toggleExiste: !!t,
    toggleCaixa: t ? Math.round(t.getBoundingClientRect().width) + 'x' +
                     Math.round(t.getBoundingClientRect().height) : null
  });
})()""")
print(f"    1. a vista ..... {r_vista}", flush=True)

# ***2. o clique — *e o `#1129`: so clicar SE estiver FECHADA.***
# ***Um botao de ALTERNAR nao e idempotente: *clicar duas vezes fecha o que abriu.***
estava_aberta = ev("""(function(){
  var v = document.getElementById('vitrine');
  return v ? (v.hidden === false) : null;
})()""")
if estava_aberta is True:
    print(f"    2. a vitrine ja estava ABERTA — *nao clico* (o `#1129`)", flush=True)
else:
    ev("(function(){ var b=document.getElementById('vitrine-toggle'); if(b) b.click(); return 'ok'; })()")
    print(f"    2. cliquei em `#vitrine-toggle` (estava fechada)", flush=True)

# ***3. e ESPERAR a caixa deixar de ser 0x0.***
abriu = False
for tentativa in range(12):
    time.sleep(0.6)
    r0 = ev("""(function(){
      var v = document.getElementById('vitrine');
      var c = document.getElementById('vitrine-visualizador');
      var rv = v ? v.getBoundingClientRect() : null;
      var rc = c ? c.getBoundingClientRect() : null;
      return JSON.stringify({
        vitrine: rv ? Math.round(rv.width) + 'x' + Math.round(rv.height) : null,
        canvas: c ? { w: c.width, h: c.height,
                      css: rc ? Math.round(rc.width) + 'x' + Math.round(rc.height) : null } : null,
        oculta: v ? v.hidden : null
      });
    })()""")
    if r0 and r0.startswith("{"):
        d0 = json.loads(r0)
        caixa = (d0.get("canvas") or {}).get("css") or "0x0"
        if caixa != "0x0" and caixa != "** 0x0 **":
            abriu = True
            break

print(f"    2. e a vitrine .. {r0}   (tentativa {tentativa + 1})", flush=True)
if not abriu:
    print(flush=True)
    print("    ** NAO ABRIU — *e medir pixels aqui seria o `#1115` outra vez. ***", flush=True)
    print("    ** *A sonda PARA, e diz porque. ***", flush=True)
    ws.close()
    if alvo_id:
        try:
            urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
        except Exception:
            pass
    raise SystemExit(0)
print(f"    ** e o SUJEITO ESTA VISIVEL. **", flush=True)

# ===========================================================================
# 1. METER A FAIXA A TOCAR — *sem som, so para haver espectro*
# ===========================================================================
print(f"\n  === 1. por a faixa a tocar (para haver espectro) ===", flush=True)
TOCAR = r"""
(function(){
  /** ** E o botao de play do player, *e nao um `audio.play()` meu. ***
   ** *Assim o grafo do app e que alimenta o visualizador. ** **/
  var cand = document.querySelectorAll(
    '#player button, .player button, .player-bar button, [aria-label*="Tocar"], [aria-label*="Reproduzir"]');
  var alvo = null;
  Array.prototype.forEach.call(cand, function (b) {
    var r = b.getBoundingClientRect();
    if (r.width >= 8 && r.height >= 8 && !b.disabled) {
      var l = (b.getAttribute('aria-label') || '') + ' ' + (b.id || '');
      if (/play|tocar|reproduzir/i.test(l)) alvo = alvo || b;
    }
  });
  if (alvo) { alvo.click(); return 'cliquei: ' + (alvo.getAttribute('aria-label') || alvo.id); }
  return 'nao achei botao de tocar';
})()
"""
print(f"    {ev(TOCAR)}", flush=True)
time.sleep(3.5)

r1 = ev("""(function(){
  var a = document.querySelector('audio');
  var c = document.getElementById('vitrine-visualizador');
  return JSON.stringify({
    audio: a ? { paused: a.paused, corrente: a.currentTime, duracao: a.duration } : null,
    canvasAceso: null
  });
})()""")
print(f"    o audio ....... {r1}", flush=True)

# ===========================================================================
# 2. OS QUATRO ESTILOS — *e o que cada um PINTA*
# ===========================================================================
# ***E o `#1113` — a medida e o PIXEL, *e nao o rotulo do botao.***
CONTAR = r"""
(function(){
  var c = document.getElementById('vitrine-visualizador');
  if (!c) return JSON.stringify({ erro: 'nao ha canvas' });
  var ctx = c.getContext('2d');
  if (!ctx) return JSON.stringify({ erro: 'nao ha contexto 2d' });
  var w = c.width, h = c.height;
  var d;
  try { d = ctx.getImageData(0, 0, w, h).data; }
  catch (e) { return JSON.stringify({ erro: 'getImageData falhou: ' + e.message }); }

  /** ** O centro, e o raio — *o mesmo que o desenho usa. ** **/
  var cx = w / 2, cy = h / 2;
  var rMax = Math.min(cx, cy);

  var acesos = 0, fora = 0, dentro = 0;
  /** ** E as COLUNAS: *conto por faixas de X, *para ver se ha barras. ** **/
  var colunas = {};
  for (var y = 0; y < h; y += 1) {
    for (var x = 0; x < w; x += 1) {
      var i = (y * w + x) * 4;
      var a = d[i + 3];
      if (a < 24) continue;
      acesos += 1;
      var dx = x - cx, dy = y - cy;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > rMax) fora += 1; else dentro += 1;
      var faixa = Math.floor((x / w) * 10);
      colunas[faixa] = (colunas[faixa] || 0) + 1;
    }
  }
  var lista = [];
  for (var k = 0; k < 10; k += 1) lista.push(colunas[k] || 0);
  return JSON.stringify({ w: w, h: h, acesos: acesos, dentro: dentro, fora: fora,
                          colunas: lista });
})()
"""

ESTADOS = ["normal", "circular", "segmentos", "curva"]
antes = ev("""(function(){
  var b = document.getElementById('vtr-visual-estilo');
  return b ? (b.textContent || '').trim() : null;
})()""")
print(f"\n  === 2. os quatro estilos — o que cada um PINTA ===", flush=True)
print(f"    ** o estilo com que ele ficou: ** «{antes}»", flush=True)

# ***E o botao cicla: *clico N vezes e leio o rotulo a cada vez.***
for volta in range(1, 5):
    rot = ev("""(function(){
      var b = document.getElementById('vtr-visual-estilo');
      return b ? (b.textContent || '').trim() : null;
    })()""")
    time.sleep(0.9)
    m = ev(CONTAR)
    print(flush=True)
    print(f"    ** volta {volta}: o botao diz «{rot}» **", flush=True)
    if m and m.startswith("{"):
        dm = json.loads(m)
        if dm.get("erro"):
            print(f"      {dm['erro']}", flush=True)
        else:
            print(f"      canvas .......... {dm['w']}x{dm['h']}", flush=True)
            print(f"      pixels acesos ... ** {dm['acesos']} **", flush=True)
            print(f"      dentro / fora ... {dm['dentro']} / ** {dm['fora']} **", flush=True)
            print(f"      e por coluna .... {dm['colunas']}", flush=True)
            if dm["acesos"]:
                print(f"      fracao fora ..... ** {round(100 * dm['fora'] / dm['acesos'], 1)}% **",
                      flush=True)
    else:
        print(f"      {m}", flush=True)
    # ***E clico no ESTILO, *para passar ao seguinte — *e Tiro um PRINT de cada.***
    p_estilo = print_de(os.path.join(SAIDA, f"estilo-{volta}-{str(rot).lower()}.png"))
    print(f"      e o print ...... ** {p_estilo} ** bytes  (estilo-{volta}-{str(rot).lower()}.png)",
          flush=True)
    ev("(function(){ var b=document.getElementById('vtr-visual-estilo'); if(b) b.click(); return 'ok'; })()")

# ***E volto o estilo com que ele estava.***
for _ in range(6):
    atual = ev("""(function(){ var b=document.getElementById('vtr-visual-estilo');
                   return b ? (b.textContent || '').trim() : null; })()""")
    if atual == antes:
        break
    ev("(function(){ var b=document.getElementById('vtr-visual-estilo'); if(b) b.click(); return 'ok'; })()")
    time.sleep(0.6)
final = ev("""(function(){ var b=document.getElementById('vtr-visual-estilo');
               return b ? (b.textContent || '').trim() : null; })()""")
print(f"\n    ** e o estilo ficou: ** «{final}»   (comecou em «{antes}»)", flush=True)

# ===========================================================================
# 3. E UM PRINT COM O `segmentos` A VISTA
# ===========================================================================
p = print_de(os.path.join(SAIDA, "o-que-cada-estilo-pinta.png"))
print(f"\n  === 3. e o PRINT ===", flush=True)
print(f"    `o-que-cada-estilo-pinta.png` ... ** {p} ** bytes", flush=True)

ws.close()
if alvo_id:
    try:
        urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    except Exception:
        pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO muda o estilo guardado: *no fim devolve-o ***", flush=True)
print("    - e ** nao escreve no `localStorage` ** — *so clica no botao do estilo", flush=True)
print("    - e se o audio nao tocar, *o espectro fica a ZERO — *e ai as contagens", flush=True)
print("      medem o DESENHO DE REPOUSO, *e nao o do audio. *Isso esta dito acima", flush=True)
