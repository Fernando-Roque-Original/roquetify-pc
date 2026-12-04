"""A VARREDURA DOS `grid` — *eu parti o dock por mexer num `grid` sem contar os filhos.*

***Duas vezes neste ciclo, o defeito foi o mesmo:***

    `(1)` eu pus o `⊕` num `grid` de **tres** colunas -> *o quarto filho ganhou uma LINHA*
    `(3)` eu fixei `15px` num sistema que era `1em`

> ***"Logo a pergunta que eu devia ter feito antes: *ha mais algum `grid` com
> filhos a mais? E mais algum tamanho fixo onde era relativo?"***

***Esta sonda percorre TODOS os `grid` da pagina e conta:***
    - quantas colunas a grelha declara
    - quantos filhos VISIVEIS ela tem
    - ** e se os filhos passam das colunas (o que lhes da uma linha a mais) **
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))), flush=True)

VARRER = """(function(){
  var suspeitos = [], vistos = 0;
  var IGNORAR = ['svg','g','path','defs','symbol','use','linearGradient','radialGradient','stop','clipPath','mask'];
  document.querySelectorAll('*').forEach(function(e){
    var cs = getComputedStyle(e);
    if (cs.display !== 'grid' && cs.display !== 'inline-grid') return;
    var colunas = cs.gridTemplateColumns;
    if (!colunas || colunas === 'none') return;
    // **Conto as colunas pelas medidas: "52px 44px 394px 44px" = 4.**
    var nCols = colunas.trim().split(/\\s+(?![^(]*\\))/).length;
    if (nCols < 2) return;
    // **E os filhos VISIVEIS** - *os que a grelha tem de arrumar.*
    var filhos = [];
    Array.prototype.slice.call(e.children).forEach(function(f){
      if (IGNORAR.indexOf(f.tagName.toLowerCase()) >= 0) return;
      var r = f.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      if (getComputedStyle(f).display === 'none') return;
      filhos.push({ quem: (f.id || f.className || f.tagName).toString().slice(0, 24),
                    col: getComputedStyle(f).gridColumn,
                    row: getComputedStyle(f).gridRow,
                    y: Math.round(r.y) });
    });
    if (!filhos.length) return;
    vistos++;
    // **O sinal: mais filhos do que colunas, e NENHUM deles com `grid-column` proprio.**
    var semColuna = filhos.filter(function(f){ return f.col === 'auto'; }).length;
    // **E se os filhos caem em LINHAS diferentes, isso confirma.**
    var linhas = {};
    filhos.forEach(function(f){ linhas[f.y] = (linhas[f.y] || 0) + 1; });
    var nLinhas = Object.keys(linhas).length;
    if (filhos.length > nCols && semColuna > 0) {
      suspeitos.push({
        quem: (e.id || e.className || e.tagName).toString().slice(0, 34),
        colunas: nCols, colunasRaw: colunas.slice(0, 46),
        filhos: filhos.length, semColuna: semColuna,
        linhasVisiveis: nLinhas,
        gridRows: cs.gridTemplateRows,
        nomes: filhos.map(function(f){ return f.quem; }).slice(0, 6)
      });
    }
  });
  suspeitos.sort(function(a,b){ return (b.filhos - b.colunas) - (a.filhos - a.colunas); });
  return JSON.stringify({ quantosGrid: vistos, suspeitos: suspeitos }, null, 1);
})()"""

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
n = [0]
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
    n[0] += 1
    i = n[0]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    t0 = time.time()
    while time.time() - t0 < 60:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:110])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(9)

print("=" * 100, flush=True)
print("  A VARREDURA DOS `grid` — algum com filhos a mais?", flush=True)
print("=" * 100, flush=True)

# **Nas cinco telas, e com a Fila aberta e o dialogo aberto.**
for rota in ("#/home", "#/library", "#/search", "#/history"):
    ev(f"(function(){{ location.hash = '{rota}'; return 1; }})()")
    time.sleep(2)
    try:
        o = json.loads(ev(VARRER))
        print(f"\n  {rota}  — grelhas lidas: ** {o['quantosGrid']} **   suspeitos: ** {len(o['suspeitos'])} **", flush=True)
        for s in o["suspeitos"][:6]:
            print(f"    {s['quem']:34} colunas={s['colunas']} filhos={s['filhos']} "
                  f"semColuna={s['semColuna']} linhas={s['linhasVisiveis']}", flush=True)
            print(f"        colunasRaw={s['colunasRaw']}", flush=True)
            print(f"        rows={s['gridRows']}  filhos={s['nomes']}", flush=True)
    except Exception as e:
        print(f"\n  {rota}  ** {str(e)[:110]}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - conto as colunas pelo TEXTO de `gridTemplateColumns`, e `repeat()` escaparia", flush=True)
print("    - e so vejo o que esta RENDERIZADO: um `grid` escondido nao aparece", flush=True)
ws.close()
