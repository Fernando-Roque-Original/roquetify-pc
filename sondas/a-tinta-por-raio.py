"""A TINTA POR RAIO — *e o instrumento que DISTINGUE o anel das barras.*

=============================================================================
E O `#1511` — *a «tinta total» NAO distingue, e por isso nao serve*
=============================================================================
***MEDIDO nas rondas 127 e 129, com a mesma conta:***

    ** antes de mexer no comprimento ** ... `tinta 14503` / `215296` = ** `6.7%` **
    ** e depois (`26·v` -> `58·v`) ** ...... `14445 .. 14766` / `215296` = ** `6.7%` **

> ### ***"E o `#1508`: *as barras **cresceram ao dobro** — *e a tinta **nao mudou** —
> ### *e logo o comprimento **nao e** o que limita a tinta."***

> ### ***"E o `#1512`: *e e o `#243`: *«tinta total» **nao distingue** «anel» de
> ### «barras» — *e foi por isso que os dois numeros deram o mesmo."***

=============================================================================
O QUE ESTA SONDA FAZ, E PORQUE ASSIM
=============================================================================
1. ** le o canvas do visualizador ** *pixel a pixel*
2. ** calcula o RAIO de cada amostra ** *a partir do centro*
3. ** agrupa em COROAS ** de `16` px *— *e conta a tinta em cada
4. ** compara com o ANEL ** *— *que esta em `meio ± amplitude` (≈ `215` px)

> ### ***"E o `#1513`: *o anel aparece como um **pico** numa coroa — *e as barras,
> ### *se existirem, aparecem **depois** dela. *E e isso que distingue."***

***E a prova negativa:*** *esta sonda **nao** julga se esta bonito — *conta tinta
por raio, *e o resto e com o olho.*
"""
import json
import os
import sys
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")

print("=" * 100, flush=True)
print("  A TINTA POR RAIO — *o anel e as barras, contados em separado*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
pagina = [a for a in alvos if a.get("type") == "page"][0]
ws = create_connection(pagina["webSocketDebuggerUrl"], timeout=60,
                       max_size=16 * 1024 * 1024, suppress_origin=True)


def ev(expressao, i):
    ws.send(json.dumps({"id": i, "method": "Runtime.evaluate",
                        "params": {"expression": expressao, "returnByValue": True,
                                   "userGesture": True}}))
    limite = time.time() + 30
    while time.time() < limite:
        m = json.loads(ws.recv())
        if m.get("id") == i:
            r = m.get("result", {})
            if r.get("exceptionDetails"):
                return "** EXCECAO: " + str(r["exceptionDetails"].get("text"))[:180]
            return (r.get("result", {}) or {}).get("value")
    return None


# ===========================================================================
# 1. O SUJEITO — *e a vitrine tem de estar ABERTA (`#1429`)*
# ===========================================================================
print("\n  === 1. o sujeito ===", flush=True)
estado = ev("""(function(){
  var v = document.getElementById('vitrine');
  var c = document.getElementById('vitrine-visualizador');
  var a = document.querySelector('audio');
  if (!v || !c) return JSON.stringify({erro: 'sem vitrine ou sem canvas'});
  return JSON.stringify({
    vitrineAberta: v.hidden === false,
    canvas: c.width + 'x' + c.height,
    tocando: a ? !a.paused : null,
    t: a ? Math.round(a.currentTime) : null,
    estilo: (document.getElementById('vtr-visual-estilo') || {}).textContent
  });
})()""", 1)
print(f"    {estado}", flush=True)

# ***e se nao estiver aberta, abre-se — *e confirma-se que abriu***
try:
    d = json.loads(estado or "{}")
except Exception:
    d = {}
if d.get("vitrineAberta") is not True:
    print("    ** a vitrine estava fechada — a abrir **", flush=True)
    ev("(function(){var b=document.getElementById('vitrine-toggle'); if(b) b.click(); return 'ok';})()", 2)
    time.sleep(3)
    estado = ev("""(function(){ var v = document.getElementById('vitrine');
      return JSON.stringify({vitrineAberta: v ? v.hidden === false : null}); })()""", 3)
    print(f"    {estado}", flush=True)

# ===========================================================================
# 2. A TINTA POR COROA
# ===========================================================================
print("\n  === 2. a tinta por raio (coroas de 16 px) ===", flush=True)
print("      raio .......... tinta ...... barra", flush=True)
leitura = ev("""(function(){
  var c = document.getElementById('vitrine-visualizador');
  if (!c) return 'sem canvas';
  var ctx = c.getContext('2d');
  var w = c.width, h = c.height;
  var dados = ctx.getImageData(0, 0, w, h).data;
  var cx = w / 2, cy = h / 2;
  var passo = 16;
  var coroas = {};
  var maiorRaio = Math.round(Math.sqrt(cx * cx + cy * cy));
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var k = (y * w + x) * 4;
      if (dados[k] < 12 && dados[k+1] < 12 && dados[k+2] < 12) continue;
      var dx = x - cx, dy = y - cy;
      var r = Math.floor(Math.sqrt(dx * dx + dy * dy) / passo) * passo;
      coroas[r] = (coroas[r] || 0) + 1;
    }
  }
  var linhas = [];
  for (var r = 0; r <= maiorRaio; r += passo) {
    linhas.push([r, coroas[r] || 0]);
  }
  return JSON.stringify({passo: passo, maiorRaio: maiorRaio, coroas: linhas,
    total: linhas.reduce(function(s, l){ return s + l[1]; }, 0)});
})()""", 4)

try:
    dados = json.loads(leitura)
except Exception:
    print(f"    ** nao deu para ler: {leitura}", flush=True)
    ws.close()
    sys.exit(1)

maior = max((v for _, v in dados["coroas"]), default=0) or 1
for raio, valor in dados["coroas"]:
    if valor == 0 and raio > 0 and raio % 32:
        continue
    barra = "#" * int(48 * valor / maior)
    print(f"    {str(raio).rjust(4)} px ..... {str(valor).rjust(6)} ...... {barra}", flush=True)

print(f"\n    ** tinta total: {dados['total']} **   (o `maiorRaio` e {dados['maiorRaio']})", flush=True)

# ===========================================================================
# 3. ONDE ESTA O ANEL, E O QUE VEM DEPOIS DELE
# ===========================================================================
print("\n  === 3. o pico, e o que vem depois ===", flush=True)
coroas = dados["coroas"]
if coroas:
    pico_raio, pico_valor = max(coroas, key=lambda par: par[1])
    print(f"    o PICO ......... coroa de ** {pico_raio} px ** com ** {pico_valor} ** amostras", flush=True)
    depois = [(r, v) for r, v in coroas if r > pico_raio and v > 0]
    fora = sum(v for _, v in depois)
    print(f"    e POR FORA ..... ** {fora} ** amostras em ** {len(depois)} ** coroas", flush=True)
    for r, v in depois[:10]:
        print(f"        {str(r).rjust(4)} px -> {v}", flush=True)
    print(flush=True)
    print(f"    > ***e a razao «fora / dentro»: {round(100.0 * fora / max(1, dados['total']), 1)}% da tinta", flush=True)
    print("    >  esta FORA do anel — *e sao essas as BARRAS.***", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga se esta bonito: *conta tinta por raio ***", flush=True)
print("    - e ** NAO mede o anel e as barras se estiverem sobrepostos ** *num mesmo raio*", flush=True)
print("    - e ** a leitura e de UM quadro ** *— *nao de uma media no tempo*", flush=True)
print("    - e se a vitrine estiver fechada, *o canvas da `0x0`* *e a sonda di-lo*", flush=True)

ws.close()
