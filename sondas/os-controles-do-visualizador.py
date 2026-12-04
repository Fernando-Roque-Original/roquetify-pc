"""OS QUATRO CONTROLES DO VISUALIZADOR — *existem? *e VEEM-SE?*

=============================================================================
E A PERGUNTA DESTA SONDA, e ela vem do `#1097`
=============================================================================
***A foto 10 dele pede DUAS coisas:***

    «e tem que ter um botao ali para ativar ele e escolehr se quer o em volta
     do disco ou se quer o quadradao»

***E o `index.html` JA TEM os tres (L727-L733):***

    `#vtr-visual` ......... o grupo
    ** o botao de LIGAR ** ... `aria-label="Ligar o visualizador"`
    `#vtr-visual-estilo` .. "Estilo"
    `#vtr-visual-forma` ... "Forma"

***Logo ha DUAS hipoteses, e so uma é o defeito:***

    (a) os botoes existem mas **nao se veem** (o defeito é de CSS/lugar)
    (b) os botoes veem-se e o defeito é **estetico** («feio comparado ao premium»)

> ### ***"E o `#154` proibe dizer «nao existe» quando o que ha é um `0x0`:
> ### *sao coisas DIFERENTES, e esta sonda separa-as."***

=============================================================================
O QUE ELA MEDE
=============================================================================
   1. ** o sujeito ** — o painel da vitrine esta aberto? (`.vitrine-visual`)
   2. ** os tres botoes ** — cada um: caixa, `disabled`, visivel?
   3. ** o TEXTO de cada um ** — *para ver se o rotulo diz o que faz*
   4. ** o estado do visualizador ** — ligado ou desligado, e o `aria-pressed`
   5. ** e um PRINT ** — *que eu ABRO e olho*

** PROVA NEGATIVA: ** *o painel pode nao estar aberto — *e ai a sonda DIZ que
nao ha sujeito, *em vez de reportar `0` botoes como se fosse um defeito.*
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
print("  OS QUATRO CONTROLES DO VISUALIZADOR — *existem? e veem-se?*", flush=True)
print(f"  CDP: {CDP}   ·   URL: {APP_URL}", flush=True)
print("=" * 100, flush=True)

os.makedirs(SAIDA, exist_ok=True)


def abrir_alvo():
    """**Abre uma aba; e no Electron liga-se a que ja existe (`#1031`).**"""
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
    fim = time.time() + 60
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        d = ((res["exceptionDetails"].get("exception") or {}).get("description")
             or res["exceptionDetails"].get("text") or "?")
        return "** EXCECAO: " + str(d)[:180]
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
# 0. ABRIR A VITRINE — *e o `#1104` diz porque isto e obrigatorio*
# ===========================================================================
# ***MEDIDO na ronda 5:*** *os QUATRO controles existiam e tinham caixa **`0x0`**
# *— *e a causa **nao** era defeito:*
#
#     `index.html` L556  `<div id="vitrine" class="vitrine" ** role="dialog"
#                        aria-modal="true" ** ...>`
#
# > ### ***"E o `#1104`: *a vitrine é um **diálogo**, fechado por omissão — *e os
# > ### quatro controles vivem **dentro** dela — *e daí o `0x0`."***
#
# > ### ***"E o `#1105`: *é o `#154` no estado mais puro: *«fechado» **não é**
# > ### «não existe» — *e um `0x0` medido com o diálogo fechado **não diz nada**."***
#
# ***E a foto `6` dele é a vitrine ABERTA:*** *o «POSTINHO DE GASOLINA» dentro do
# anel de traços.* **Logo a sonda tem de a abrir.**
# ===========================================================================
print(f"\n  === 0. ABRIR a vitrine ===", flush=True)
ANTES = ev("""(function(){
  var v = document.getElementById('vitrine');
  return JSON.stringify({ oculta: v ? v.hidden : null,
    caixa: v ? Math.round(v.getBoundingClientRect().width) + 'x' +
               Math.round(v.getBoundingClientRect().height) : null });
})()""")
print(f"    antes .......... {ANTES}", flush=True)

ev("""(function(){
  var b = document.getElementById('vitrine-toggle');
  if (b) { b.click(); return 'cliquei'; }
  return 'nao ha #vitrine-toggle';
})()""")
time.sleep(1.6)

DEPOIS = ev("""(function(){
  var v = document.getElementById('vitrine');
  var g = document.getElementById('vtr-visual');
  return JSON.stringify({ oculta: v ? v.hidden : null,
    caixa: v ? Math.round(v.getBoundingClientRect().width) + 'x' +
               Math.round(v.getBoundingClientRect().height) : null,
    grupo: g ? Math.round(g.getBoundingClientRect().width) + 'x' +
               Math.round(g.getBoundingClientRect().height) : null });
})()""")
print(f"    depois ......... {DEPOIS}", flush=True)

# ===========================================================================
# 1. O SUJEITO — *o painel da vitrine esta aberto?*
# ===========================================================================
print(f"\n  === 1. o SUJEITO ===", flush=True)
SUJEITO = r"""
(function(){
  var p = document.querySelector('.vitrine-visual');
  var g = document.getElementById('vtr-visual');
  return JSON.stringify({
    painelExiste: !!p,
    painelCaixa: p ? Math.round(p.getBoundingClientRect().width) + 'x' +
                     Math.round(p.getBoundingClientRect().height) : null,
    grupoExiste: !!g,
    grupoCaixa: g ? Math.round(g.getBoundingClientRect().width) + 'x' +
                    Math.round(g.getBoundingClientRect().height) : null,
    canvasExiste: !!document.getElementById('vitrine-visualizador')
  });
})()
"""
r = ev(SUJEITO)
if r and r.startswith("{"):
    d = json.loads(r)
    print(f"    `.vitrine-visual` .......... ** {d['painelExiste']} **  {d['painelCaixa'] or ''}", flush=True)
    print(f"    `#vtr-visual` (o grupo) .... ** {d['grupoExiste']} **  {d['grupoCaixa'] or ''}", flush=True)
    print(f"    `#vitrine-visualizador` .... ** {d['canvasExiste']} **", flush=True)
    if not d["painelExiste"]:
        print(flush=True)
        print("    ** NAO HA SUJEITO — *o painel da vitrine nao esta montado. ***", flush=True)
        print("    ** *e dizer «0 botoes» aqui seria o `#222`: *um `0` de nada medido. ***", flush=True)
else:
    print(f"    {r}", flush=True)

# ===========================================================================
# 2. OS TRES BOTOES
# ===========================================================================
print(f"\n  === 2. os TRES botoes do visualizador ===", flush=True)
BOTOES = r"""
(function(){
  var ids = ['vtr-visual-estilo', 'vtr-visual-forma'];
  var out = { grupoBotoes: [], soltos: [] };

  /** **E o de LIGAR nao tem id: *acha-se pelo `aria-label`.** **/
  var grupo = document.getElementById('vtr-visual');
  if (grupo) {
    Array.prototype.forEach.call(grupo.querySelectorAll('button'), function (b) {
      var r = b.getBoundingClientRect();
      var cs = getComputedStyle(b);
      out.grupoBotoes.push({
        id: b.id || '(sem id)',
        texto: (b.textContent || '').trim() || '(so icone)',
        rotulo: b.getAttribute('aria-label') || '',
        caixa: Math.round(r.width) + 'x' + Math.round(r.height),
        desabilitado: !!b.disabled,
        display: cs.display,
        opacidade: cs.opacity,
        visivel: r.width >= 4 && r.height >= 4 && cs.display !== 'none'
      });
    });
  }
  ids.forEach(function (id) {
    var b = document.getElementById(id);
    if (!b) { out.soltos.push({ id: id, existe: false }); return; }
    var r = b.getBoundingClientRect();
    out.soltos.push({
      id: id, existe: true,
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      desabilitado: !!b.disabled,
      dentroDoGrupo: !!(grupo && grupo.contains(b))
    });
  });
  return JSON.stringify(out);
})()
"""
r2 = ev(BOTOES)
if r2 and r2.startswith("{"):
    d2 = json.loads(r2)
    print(f"    ** e os botoes dentro de `#vtr-visual`: ** {len(d2['grupoBotoes'])}", flush=True)
    for b in d2["grupoBotoes"]:
        v = "** VE-SE **" if b["visivel"] else "** NAO SE VE **"
        dd = "** DESABILITADO **" if b["desabilitado"] else "ligado"
        print(flush=True)
        print(f"      `{b['id']}`  «{b['texto']}»  ({b['rotulo']})", flush=True)
        print(f"        caixa ... ** {b['caixa']} **   {v}", flush=True)
        print(f"        estado .. {dd}   display={b['display']}  opacidade={b['opacidade']}", flush=True)
    print(flush=True)
    for s in d2["soltos"]:
        if not s.get("existe"):
            print(f"    ** `#{s['id']}` NAO EXISTE no documento **", flush=True)
        else:
            print(f"    `#{s['id']}`  caixa ** {s['caixa']} **  "
                  f"desabilitado=** {s['desabilitado']} **  "
                  f"dentro do grupo=** {s['dentroDoGrupo']} **", flush=True)
else:
    print(f"    {r2}", flush=True)

# ===========================================================================
# 3. O ESTADO — *ligado ou desligado?*
# ===========================================================================
print(f"\n  === 3. e o ESTADO do visualizador ===", flush=True)
ESTADO = r"""
(function(){
  var p = document.querySelector('[aria-label="Ligar o visualizador"]');
  var est = document.getElementById('vtr-visual-estilo');
  var frm = document.getElementById('vtr-visual-forma');
  return JSON.stringify({
    botaoLigar: p ? { pressed: p.getAttribute('aria-pressed'),
                      rotulo: p.getAttribute('aria-label') } : null,
    estilo: est ? { texto: (est.textContent || '').trim(),
                    rotulo: est.getAttribute('aria-label'),
                    titulo: est.getAttribute('title'),
                    disabled: !!est.disabled } : null,
    forma: frm ? { texto: (frm.textContent || '').trim(),
                   rotulo: frm.getAttribute('aria-label'),
                   titulo: frm.getAttribute('title'),
                   disabled: !!frm.disabled } : null,
    guardado: (function () {
      try { return localStorage.getItem('roquetify:visualizador'); } catch (e) { return null; }
    })()
  });
})()
"""
r3 = ev(ESTADO)
if r3 and r3.startswith("{"):
    d3 = json.loads(r3)
    print(f"    o botao de LIGAR .... ** {d3['botaoLigar']} **", flush=True)
    print(f"    o ESTILO ............ ** {d3['estilo']} **", flush=True)
    print(f"    a FORMA ............. ** {d3['forma']} **", flush=True)
    print(f"    o guardado .......... {d3['guardado']}", flush=True)
else:
    print(f"    {r3}", flush=True)

p = print_de(os.path.join(SAIDA, "os-controles-do-visualizador.png"))
print(f"\n  === 4. e o PRINT ===", flush=True)
print(f"    `os-controles-do-visualizador.png` ... ** {p} ** bytes", flush=True)

ws.close()
if alvo_id:
    try:
        urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    except Exception:
        pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO liga nem desliga o visualizador: *so LE ***", flush=True)
print("    - *logo ela mede o estado em que ele o deixou, *e nao um estado meu", flush=True)
print("    - e ** nao clica em Estilo nem em Forma **: *isso esta na sonda seguinte", flush=True)
