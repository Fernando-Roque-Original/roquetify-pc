"""O `(13)` — O MENU DE CONTEXTO. E o `None` que a minha sonda devolveu.

***O erro `#36`, e e o mesmo de hoje a tarde:***

    o `#player-add-playlist` devolveu ** None **
    -> e a sonda escreveu «the JSON object must be str... not NoneType»

> ***"O meu `ev()` devolve `None` quando o `Runtime.evaluate` nao traz `value` -
> *e eu tratei isso como «o elemento nao existe». *Mas `None` tambem acontece
> quando a expressao **lanca**, e o meu `ev` so apanha `exceptionDetails`."***

***E ha uma causa concreta:*** *o `#player-add-playlist` so existe **quando ha
uma faixa carregada** - *e a Biblioteca nao a tem.*

***Esta sonda: ***
    1. diz se o botao existe, e onde
    2. carrega uma faixa se preciso
    3. abre o menu, e mede o PIXEL de cada item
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

EXISTE = """(function(){
  var b = document.getElementById('player-add-playlist');
  if (!b) return JSON.stringify({ existe: false });
  var r = b.getBoundingClientRect();
  var cs = getComputedStyle(b);
  return JSON.stringify({ existe: true,
    rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    visivel: r.width > 2 && r.height > 2, display: cs.display,
    titulo: document.getElementById('player-title')?.textContent || '(sem faixa)' });
})()"""

MENU = """(function(){
  var menu = document.querySelector('#track-menu, .track-menu, [role=menu]');
  if (!menu) return JSON.stringify({ aberto: false,
    // **E procuro por QUALQUER coisa que pareca um menu.**
    candidatos: Array.prototype.slice.call(document.querySelectorAll('[class*=menu], [class*=context]'))
      .slice(0, 5).map(function(e){
        var r = e.getBoundingClientRect();
        return { quem: (e.id || e.className).slice(0, 30), w: Math.round(r.width), h: Math.round(r.height),
                 visivel: r.width > 4 && r.height > 4 };
      }) });
  var r = menu.getBoundingClientRect();
  var cs = getComputedStyle(menu);
  var out = { aberto: true, menu: { quem: (menu.id || menu.className).slice(0, 30),
    rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    cor: cs.color, fundo: cs.backgroundColor, z: cs.zIndex }, itens: [] };
  menu.querySelectorAll('button, li, a, [role=menuitem]').forEach(function(e, i){
    if (i > 10) return;
    var rr = e.getBoundingClientRect();
    if (rr.width < 4) return;
    var c = getComputedStyle(e);
    out.itens.push({ quem: (e.id || e.className || e.tagName).toString().slice(0, 26),
      rect: { x: Math.round(rr.x), y: Math.round(rr.y), w: Math.round(rr.width), h: Math.round(rr.height) },
      cor: c.color, fundo: c.backgroundColor,
      texto: (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 30) });
  });
  return JSON.stringify(out);
})()"""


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

    contagem = {}
    for y in range(0, alt, 2):
        for x in range(0, larg, 2):
            contagem[pix(x, y)] = contagem.get(pix(x, y), 0) + 1
    fundo = max(contagem, key=contagem.get)
    melhor, melhorDist = fundo, 0
    for y in range(alt):
        for x in range(larg):
            p = pix(x, y)
            d = abs(p[0] - fundo[0]) + abs(p[1] - fundo[1]) + abs(p[2] - fundo[2])
            if d > melhorDist:
                melhorDist, melhor = d, p
    a, b = lum(fundo), lum(melhor)
    return fundo, melhor, round((max(a, b) + 0.05) / (min(a, b) + 0.05), 2)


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
        return "** EXCECAO: " + str((e.get("exception") or {}).get("description", ""))[:160]
    v = (res.get("result") or {}).get("value")
    # **E o `None` passa a ser VISIVEL** - *o erro `#36`.*
    if v is None:
        return "** NONE (a expressao nao devolveu valor)"
    return v


def mede_pixel(rect, nome):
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
    fundo, texto, razao = analisa(px, canais, larg, alt)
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

print("=" * 96)
print("  O `(13)` — O MENU DE CONTEXTO")
print("=" * 96)
print("\n  1. o `#player-add-playlist` existe?")
print("     " + str(ev(EXISTE)))

print("\n  2. o menu, ANTES de eu clicar:")
print("     " + str(ev(MENU)))

print("\n  3. clico no botao:")
print("     " + str(ev("""(function(){
  var b = document.getElementById('player-add-playlist');
  if (!b) return 'o botao NAO existe';
  b.click();
  return 'cliquei';
})()""")))
time.sleep(1.5)

print("\n  4. e o menu, DEPOIS:")
d = ev(MENU)
try:
    o = json.loads(d)
    if not o.get("aberto"):
        print("     ** NAO ABRIU. Candidatos:")
        for c in o.get("candidatos") or []:
            print(f"        {c}")
    else:
        print(f"     o menu: {o['menu']}")
        mede_pixel(o["menu"]["rect"], "o MENU inteiro")
        for it in (o.get("itens") or [])[:6]:
            print(f"     item: {it['quem']:24} cor={it['cor']:20} fundo={it['fundo']:20} {it['texto']!r}")
            mede_pixel(it["rect"], "     -> o item")
except Exception as e:
    print("     ** " + str(e)[:100])
    print("     " + str(d)[:400])

print()
print("  --- PROVA NEGATIVA ---")
print("    - o fundo e o pixel mais COMUM: um menu pequeno pode ter o texto a dominar")
print("    - e o `captureScreenshot` com `clip` pode falhar com a janela em 2o plano")
ws.close()
