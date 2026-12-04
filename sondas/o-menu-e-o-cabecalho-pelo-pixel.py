"""O `(13)` E O `(14)` — o menu de contexto e o cabecalho da Biblioteca.

***As palavras dele:***
    `(13)` o menu de contexto ilegivel
    `(14)` o cabecalho da Biblioteca azul com texto preto

> ***"Eu nao os reproduzi, e pedi um print. *Mas ha uma parte que eu POSSO medir
> sem o print: **a cor declarada**, e o par texto/fundo."***

***E com a licao `#34` aprendida:*** *nao basta ler o `rgba` - *leio o PIXEL.*

***Esta sonda:***
    1. abre o menu de contexto (o `⊕` da capa, que eu ja sei abrir)
    2. mede o menu: fundo, cor, e o PIXEL de cada item
    3. vai a Biblioteca e mede o cabecalho
"""
import base64
import io
import json
import os
import re
import struct
import threading
import time
import urllib.request
import zlib

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))))

MEDIR = """JSON.stringify((function(){
  function cx(e){
    if (!e) return null;
    var r = e.getBoundingClientRect();
    var cs = getComputedStyle(e);
    return { quem: (e.id || e.className || e.tagName).toString().slice(0, 30),
             rect: { x: Math.round(r.x), y: Math.round(r.y),
                     w: Math.round(r.width), h: Math.round(r.height) },
             cor: cs.color, fundo: cs.backgroundColor, visivel: r.width > 4 && r.height > 4 };
  }
  var out = {};
  // **1. O MENU DE CONTEXTO.**
  var menu = document.querySelector('#track-menu, .track-menu, [role=menu]');
  out.menu = cx(menu);
  if (menu) {
    out.menuItens = [];
    menu.querySelectorAll('button, li, a').forEach(function(e, i){
      if (i > 8) return;
      var r = e.getBoundingClientRect();
      if (r.width < 4) return;
      out.menuItens.push(cx(e));
    });
  }
  // **2. O CABECALHO DA BIBLIOTECA.**
  var lib = document.querySelector('#library-view');
  out.biblioteca = cx(lib);
  if (lib) {
    out.cabecalho = cx(lib.querySelector('header, .library-heading, h1, h2'));
    out.titulos = [];
    lib.querySelectorAll('h1, h2, h3').forEach(function(e, i){
      if (i > 4) return;
      out.titulos.push(cx(e));
    });
  }
  return out;
})())"""


def ler_png(dados):
    if dados[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    pos, largura, altura, idat, cor = 8, None, None, b"", 6
    while pos < len(dados):
        (tam,) = struct.unpack(">I", dados[pos:pos + 4])
        tipo = dados[pos + 4:pos + 8]
        corpo = dados[pos + 8:pos + 8 + tam]
        if tipo == b"IHDR":
            largura, altura, prof, cor = struct.unpack(">IIBB", corpo[:10])
            if prof != 8 or cor not in (2, 6):
                return None
        elif tipo == b"IDAT":
            idat += corpo
        elif tipo == b"IEND":
            break
        pos += 12 + tam
    if not largura:
        return None
    canais = 3 if cor == 2 else 4
    bruto = zlib.decompress(idat)
    passo = largura * canais
    pixels = bytearray()
    anterior = bytearray(passo)
    p = 0
    for _ in range(altura):
        filtro = bruto[p]
        linha = bytearray(bruto[p + 1:p + 1 + passo])
        p += 1 + passo
        for i in range(passo):
            a = linha[i - canais] if i >= canais else 0
            b = anterior[i]
            c = anterior[i - canais] if i >= canais else 0
            if filtro == 1: linha[i] = (linha[i] + a) & 255
            elif filtro == 2: linha[i] = (linha[i] + b) & 255
            elif filtro == 3: linha[i] = (linha[i] + (a + b) // 2) & 255
            elif filtro == 4:
                pp = a + b - c
                pa, pb, pc = abs(pp - a), abs(pp - b), abs(pp - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                linha[i] = (linha[i] + pr) & 255
        pixels += linha
        anterior = linha
    return largura, altura, pixels, canais


def analisa(px, canais, larg, alt):
    def pix(x, y):
        i = (y * larg + x) * canais
        return px[i], px[i + 1], px[i + 2]

    def lum(c):
        def g(v):
            v = v / 255
            return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
        return 0.2126 * g(c[0]) + 0.7152 * g(c[1]) + 0.0722 * g(c[2])

    # **O fundo: o pixel mais COMUM da imagem** - *e nao o canto, que pode ser borda.*
    contagem = {}
    for y in range(0, alt, 2):
        for x in range(0, larg, 2):
            contagem[pix(x, y)] = contagem.get(pix(x, y), 0) + 1
    fundo = max(contagem, key=contagem.get)
    # **O texto: o pixel mais LONGE do fundo.**
    melhor, melhorDist = fundo, 0
    for y in range(0, alt):
        for x in range(0, larg):
            p = pix(x, y)
            d = abs(p[0] - fundo[0]) + abs(p[1] - fundo[1]) + abs(p[2] - fundo[2])
            if d > melhorDist:
                melhorDist, melhor = d, p
    a, b = lum(fundo), lum(melhor)
    razao = round((max(a, b) + 0.05) / (min(a, b) + 0.05), 2)
    return fundo, melhor, melhorDist, razao


alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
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
    while time.time() - t0 < 90:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
    return (res.get("result") or {}).get("value")


def mede_o_pixel(rect, nome):
    if not rect or rect["w"] < 4 or rect["h"] < 4:
        print(f"     {nome}: ** nao esta visivel")
        return
    cap = cmd("Page.captureScreenshot", format="png",
              clip={"x": rect["x"], "y": rect["y"], "width": rect["w"],
                    "height": rect["h"], "scale": 1})
    dados = (cap.get("result") or {}).get("data")
    if not dados:
        print(f"     {nome}: ** sem print")
        return
    lido = ler_png(base64.b64decode(dados))
    if not lido:
        print(f"     {nome}: ** PNG ilegivel")
        return
    larg, alt, px, canais = lido
    fundo, texto, dist, razao = analisa(px, canais, larg, alt)
    aviso = "  ** FALHA" if razao < 4.5 else "  OK"
    print(f"     {nome}: fundo rgb{fundo}  texto rgb{texto}  -> ** {razao} **{aviso}  ({larg}x{alt})")


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(12)

# **1. A BIBLIOTECA.**
ev("(function(){ location.hash = '#/library'; return 1; })()")
time.sleep(3)
print("=" * 96)
print("  O `(14)` — O CABECALHO DA BIBLIOTECA")
print("=" * 96)
d = ev(MEDIR)
try:
    o = json.loads(d)
    print(f"\n  a vista ...... {o.get('biblioteca')}")
    print(f"  o cabecalho .. {o.get('cabecalho')}")
    for t in (o.get("titulos") or []):
        print(f"  titulo ....... {t}")
    mede_o_pixel(o.get("cabecalho") and o["cabecalho"]["rect"], "o CABECALHO")
    for t in (o.get("titulos") or [])[:2]:
        mede_o_pixel(t["rect"], "o " + t["quem"])
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:800])

# **2. O MENU DE CONTEXTO** - *pelo `⊕` da capa, que eu ja sei abrir.*
print()
print("=" * 96)
print("  O `(13)` — O MENU DE CONTEXTO")
print("=" * 96)
print("  a abrir o menu pelo `+` da capa:")
print("  " + str(ev("""(function(){
  var b = document.getElementById('player-add-playlist');
  if (!b) return '** sem #player-add-playlist';
  b.click();
  return 'cliquei';
})()""")))
time.sleep(1.5)
d = ev(MEDIR)
try:
    o = json.loads(d)
    print(f"\n  o menu ....... {o.get('menu')}")
    mede_o_pixel(o.get("menu") and o["menu"]["rect"], "o MENU inteiro")
    for it in (o.get("menuItens") or [])[:5]:
        mede_o_pixel(it["rect"], "  " + it["quem"])
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:800])

print()
print("  --- PROVA NEGATIVA ---")
print("    - o fundo e o pixel mais COMUM: se o texto ocupar mais area que o fundo, inverte")
print("    - e leio o texto como o pixel mais LONGE: um icone colorido pode ser escolhido")
ws.close()
