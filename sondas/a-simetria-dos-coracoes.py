"""A SIMETRIA DOS DOIS CORACOES — *o nosso e o do Uiverse.*

=============================================================================
E O `#1978` — *e o coracao do Uiverse e o Font Awesome, `512x512`*
=============================================================================
***Lido na ronda 9, do HTML do componente (`o-html-do-uiverse.txt`):***

    ** `svg.icon.inactive` ** *— *`viewBox="0 0 512 512"`* *— *o contorno
       `M225.8 468.2l-2.5-2.3L48.1 303.2C17.4 274.7 0 234.7 0 192.8…`
    ** `svg.icon.active` ** *— *`viewBox="0 0 512 512"`* *— *o cheio
       `M47.6 300.4L228.3 469.1c7.5 7 17.4 10.9 27.7 10.9s20.2-3.9 27.7-10.9L464.4 300.4…`

***E o nosso*** *(`#player-favorite`)*: *`M1.69 2A4.582…` *— *`16x16`.*

=============================================================================
O QUE ESTA SONDA MEDE — *e e o defeito que o operador aponta*
=============================================================================
> ### ***"E o `#1959`: *a simetria mede-se: *para cada **linha** do desenho,
> ### *a tinta a **esquerda** e a **direita** do eixo *— *e num coracao bem
> ### feito a diferenca e **zero**."***

***Mas mede-se em PIXELS, e nao em unidades do `path`*** *— *porque e o que o
olho ve. *Logo:*

1. ** desenha os dois `path` ** *— *num `canvas`, *na **mesma** grelha
2. ** acha o eixo ** *— *o centro da caixa da tinta
3. ** e para cada linha, compara ** *a largura da tinta a esquerda com a direita
4. ** e resume: ** *o **desalinhamento medio** e o **maximo**, *em pixels

> ### ***"E a prova negativa: *esta sonda NAO julga beleza — *da um numero.
> ### *E se um `path` nao desenhar, *di-lo em vez de dar `0`."***
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

NOSSO = ("M1.69 2A4.582 4.582 0 0 1 8 2.023 4.583 4.583 0 0 1 11.88.817h.002a4.618 4.618 0 0 1 "
         "3.782 3.65v.003a4.543 4.543 0 0 1-1.011 3.84L9.35 14.629a1.765 1.765 0 0 1-2.093.464 "
         "1.762 1.762 0 0 1-.605-.463L1.348 8.309A4.582 4.582 0 0 1 1.689 2z"
         "m3.158.252A3.082 3.082 0 0 0 2.49 7.337l.005.005L7.94 13.92a.264.264 0 0 0 .313.002"
         "l.005-.005 5.441-6.574a3.082 3.082 0 0 0-2.355-4.09 3.082 3.082 0 0 0-3.096 1.343"
         ".85.85 0 0 1-1.485 0 3.08 3.08 0 0 0-1.875-1.345z")

# ***o Font Awesome do Uiverse — *lido do HTML do componente***
UIVERSE_INACTIVE = (
    "M225.8 468.2l-2.5-2.3L48.1 303.2C17.4 274.7 0 234.7 0 192.8v-3.3c0-70.4 50-130.8 "
    "119.2-144C158.6 37.9 198.9 47 231 69.6c9 6.4 17.4 13.8 25 22.3c4.2-4.8 8.7-9.2 13.5-13.3"
    "c3.7-3.2 7.5-6.2 11.5-9c0 0 0 0 0 0C313.1 47 353.4 37.9 392.8 45.4C462 58.6 512 119.1 "
    "512 189.5v3.3c0 41.9-17.4 81.9-48.1 110.4L288.7 465.9l-2.5 2.3c-8.2 7.6-19 11.9-30.2 "
    "11.9s-22-4.2-30.2-11.9zM239.1 145c-.4-.3-.7-.7-1-1.1l-17.8-20c0 0-.1-.1-.1-.1c0 0 0 0 0 0"
    "c-23.1-25.9-58-37.7-92-31.2C81.6 101.5 48 142.1 48 189.5v3.3c0 28.5 11.9 55.8 32.8 75.2"
    "L256 430.7 431.2 268c20.9-19.4 32.8-46.7 32.8-75.2v-3.3c0-47.3-33.6-88-80.1-96.9"
    "c-34-6.5-69 5.4-92 31.2c0 0 0 0-.1 .1s0 0-.1 .1l-17.8 20c-.3 .4-.7 .7-1 1.1"
    "c-4.5 4.5-10.6 7-16.9 7s-12.4-2.5-16.9-7z")

UIVERSE_ACTIVE = (
    "M47.6 300.4L228.3 469.1c7.5 7 17.4 10.9 27.7 10.9s20.2-3.9 27.7-10.9L464.4 300.4"
    "c30.4-28.3 47.6-68 47.6-109.5v-5.8c0-69.9-50.5-129.5-119.4-141C347 36.5 300.6 51.4 268 84"
    "L256 96 244 84c-32.6-32.6-79-47.5-124.6-39.9C50.5 55.6 0 115.2 0 185.1v5.8"
    "c0 41.5 17.2 81.2 47.6 109.5z")

print("=" * 100, flush=True)
print("  A SIMETRIA DOS DOIS CORACOES — *o nosso e o do Uiverse*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# LIGAR AO ELECTRON — *para desenhar num canvas a serio*
# ===========================================================================
CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
if not aba:
    print("  ** o Electron dele nao esta a responder em 9333 **", flush=True)
    raise SystemExit(1)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=45,
                       max_size=32 * 1024 * 1024, suppress_origin=True)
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


def ev(expressao, espera=60):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": "Runtime.evaluate",
                        "params": {"expression": expressao, "returnByValue": True,
                                   "userGesture": True, "awaitPromise": True}}))
    limite = time.time() + espera
    while time.time() < limite:
        if i in resp:
            r = resp.pop(i).get("result", {})
            if r.get("exceptionDetails"):
                return "** EXCECAO: " + str(r["exceptionDetails"].get("text"))[:300]
            return (r.get("result", {}) or {}).get("value")
    return None


ws.send(json.dumps({"id": 900, "method": "Runtime.enable"}))
time.sleep(0.8)

MEDIDOR = """(async function(d, vb, lado){
  // ***desenha num canvas `lado x lado` e mede a simetria***
  var cv = document.createElement('canvas');
  cv.width = lado; cv.height = lado;
  var ctx = cv.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, lado, lado);
  var p = new Path2D(d);
  ctx.save();
  // ***escala o `viewBox` para o canvas***
  var m = vb / lado;
  ctx.scale(1/m, 1/m);
  ctx.fillStyle = '#fff';
  ctx.fill(p, 'nonzero');
  ctx.restore();
  var img = ctx.getImageData(0, 0, lado, lado).data;
  function tinta(x, y){ return img[(y*lado + x)*4] > 128; }
  // ***a caixa da tinta***
  var x0 = lado, x1 = -1, y0 = lado, y1 = -1;
  for (var y = 0; y < lado; y++) for (var x = 0; x < lado; x++)
    if (tinta(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return JSON.stringify({erro: 'nao desenhou nada'});
  var eixo = (x0 + x1) / 2;
  // ***para cada linha, conta a tinta a esquerda e a direita do eixo***
  var difs = [], piorLinha = null, piorDif = -1;
  for (var y = y0; y <= y1; y++) {
    var esq = 0, dir = 0;
    for (var x = x0; x <= x1; x++) {
      if (!tinta(x, y)) continue;
      if (x < eixo - 0.5) esq++;
      else if (x > eixo + 0.5) dir++;
    }
    var dif = Math.abs(esq - dir);
    difs.push({y: y, esq: esq, dir: dir, dif: dif});
    if (dif > piorDif) { piorDif = dif; piorLinha = {y: y, esq: esq, dir: dir}; }
  }
  var media = difs.reduce(function(a, b){ return a + b.dif; }, 0) / difs.length;
  // ***e a CAIXA, para ver se o desenho esta centrado***
  return JSON.stringify({
    lado: lado, viewBox: vb,
    caixaDaTinta: {x0: x0, x1: x1, y0: y0, y1: y1,
      larg: x1-x0+1, alt: y1-y0+1,
      eixoDoDesenho: eixo, centroDoCanvas: lado/2,
      desvio: Math.round((eixo - lado/2)*10)/10},
    linhas: difs.length,
    desalinhamentoMedio: Math.round(media*100)/100,
    pior: {linha: piorLinha, dif: piorDif}
  });
})"""

print("\n  === 1. O NOSSO coracao (`16x16`) ===", flush=True)
r1 = ev(f"({MEDIDOR})({json.dumps(NOSSO)}, 16, 256)")
print(f"    {r1}", flush=True)

print("\n  === 2. O do UIVERSE — *o contorno* (`512x512`) ===", flush=True)
r2 = ev(f"({MEDIDOR})({json.dumps(UIVERSE_INACTIVE)}, 512, 256)")
print(f"    {r2}", flush=True)

print("\n  === 3. O do UIVERSE — *o cheio* (`512x512`) ===", flush=True)
r3 = ev(f"({MEDIDOR})({json.dumps(UIVERSE_ACTIVE)}, 512, 256)")
print(f"    {r3}", flush=True)

print("\n  === 4. e o RESUMO — *o numero que decide* ===", flush=True)
linhas = []
for rotulo, r in (("NOSSO (16x16)", r1), ("UIVERSE contorno (512)", r2), ("UIVERSE cheio (512)", r3)):
    try:
        d = json.loads(r or "{}")
    except Exception:
        linhas.append((rotulo, None, "** nao deu para ler **"))
        continue
    if d.get("erro"):
        linhas.append((rotulo, None, "** " + d["erro"] + " **"))
        continue
    linhas.append((rotulo, d, None))
    print(f"    ** {rotulo} **", flush=True)
    print(f"        desalinhamento medio .. {d['desalinhamentoMedio']} px", flush=True)
    print(f"        pior linha ............ {d['pior']['dif']} px  (linha {d['pior']['linha']['y']}:"
          f" esq {d['pior']['linha']['esq']} / dir {d['pior']['linha']['dir']})", flush=True)
    print(f"        caixa ................. {d['caixaDaTinta']['larg']}x{d['caixaDaTinta']['alt']}"
          f"   desvio do eixo: {d['caixaDaTinta']['desvio']} px", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga beleza: *da o desalinhamento em pixels ***", flush=True)
print("    - e ** desenha com `fill` a `nonzero`** *— *e nao testa `evenodd`", flush=True)
print("    - e se um `path` nao desenhar, *diz «nao desenhou nada»* *e nao da `0`*", flush=True)

ws.close()
