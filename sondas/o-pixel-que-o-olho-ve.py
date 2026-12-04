"""O `(12)` — O PIXEL COMPOSTO. *O que o olho ve, e nao o que o CSS declara.*

***O erro `#34`, e e o quarto da familia hoje:***

    vi `background: rgba(0,0,0,.58)` e conclui «fundo preto»
    -> troquei-o pelo `--veu-forte` (10%)
    -> e o contraste NAO mudou: ** 1.18 -> 1.18 **

> ***"O `getComputedStyle` devolve o `rgba` SEM o compor. *O que o olho ve e a
> MISTURA com o que esta por baixo - *e eu nunca a medi."***

***Esta sonda mede o PIXEL REAL:***
    1. tira um print da regiao do botao
    2. le a cor do pixel no meio do botao (o fundo composto)
    3. e compara com a cor do texto

***E o texto tambem e um pixel** - *por isso leio os DOIS da imagem.*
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

# **Onde esta o botao** - *e as duas cores que o CSS declara.*
ONDE = """JSON.stringify((function(){
  var b = document.querySelector('.secondary-button');
  if (!b) return { erro: 'sem .secondary-button' };
  var r = b.getBoundingClientRect();
  var cs = getComputedStyle(b);
  return {
    rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    declarado_fundo: cs.backgroundColor,
    declarado_cor: cs.color,
    texto: (b.textContent || '').trim().slice(0, 30),
    quem: (b.id || b.className).slice(0, 30),
    // **E o fundo de quem esta por baixo** - *o que o veu deixa passar.*
    pai_fundo: (function(){
      var n = b.parentElement, sobe = 0;
      while (n && sobe < 8) {
        var c = getComputedStyle(n).backgroundColor;
        if (c && c !== 'rgba(0, 0, 0, 0)') return c;
        n = n.parentElement; sobe++;
      }
      return '(nenhum)';
    })()
  };
})())"""


def ler_png(dados):
    """Le um PNG simples e devolve (largura, altura, pixels RGBA)."""
    if dados[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    pos = 8
    largura = altura = None
    idat = b""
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
            if filtro == 1:
                linha[i] = (linha[i] + a) & 255
            elif filtro == 2:
                linha[i] = (linha[i] + b) & 255
            elif filtro == 3:
                linha[i] = (linha[i] + (a + b) // 2) & 255
            elif filtro == 4:
                pp = a + b - c
                pa, pb, pc = abs(pp - a), abs(pp - b), abs(pp - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                linha[i] = (linha[i] + pr) & 255
        pixels += linha
        anterior = linha
    return largura, altura, pixels, canais


def pixel(pixels, canais, largura, x, y):
    i = (y * largura + x) * canais
    return pixels[i], pixels[i + 1], pixels[i + 2]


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


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

for tema in ("hazy", "mint", "dark"):
    ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
       "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(6.5)
    d = ev(ONDE)
    try:
        o = json.loads(d)
        if o.get("erro"):
            print(f"\n  ** {tema}: {o['erro']}")
            continue
        print(f"\n  === {tema} ===  o botao: {o['quem']}  texto={o['texto']!r}")
        print(f"     rect ............. {o['rect']}")
        print(f"     o CSS DECLARA ..... fundo={o['declarado_fundo']}  cor={o['declarado_cor']}")
        print(f"     o pai por baixo .. {o['pai_fundo']}")
        captura = cmd("Page.captureScreenshot", format="png",
                      clip={"x": o["rect"]["x"], "y": o["rect"]["y"],
                            "width": max(2, o["rect"]["w"]), "height": max(2, o["rect"]["h"]),
                            "scale": 1})
        dados = (captura.get("result") or {}).get("data")
        if not dados:
            print("     ** sem print: " + json.dumps(captura)[:120])
            continue
        lido = ler_png(base64.b64decode(dados))
        if not lido:
            print("     ** nao consegui ler o PNG")
            continue
        larg, alt, px, canais = lido
        # **A cor do FUNDO: o canto do botao.** *E a cor do TEXTO: o pixel mais escuro/claro.*
        f = pixel(px, canais, larg, 3, 3)
        # **Percorro a linha do meio e procuro o pixel que mais difere do fundo.**
        melhor, melhorDist = f, 0
        meio = alt // 2
        for x in range(2, larg - 2):
            p = pixel(px, canais, larg, x, meio)
            dist = abs(p[0] - f[0]) + abs(p[1] - f[1]) + abs(p[2] - f[2])
            if dist > melhorDist:
                melhorDist, melhor = dist, p
        print(f"     ** O PIXEL REAL **  fundo rgb{f}  ·  texto rgb{melhor}  (distancia {melhorDist})")

        def lum(c):
            def g(v):
                v = v / 255
                return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
            return 0.2126 * g(c[0]) + 0.7152 * g(c[1]) + 0.0722 * g(c[2])

        a, b = lum(f), lum(melhor)
        razao = round((max(a, b) + 0.05) / (min(a, b) + 0.05), 2)
        aviso = "  ** FALHA" if razao < 4.5 else "  OK"
        print(f"     ** O CONTRASTE QUE O OLHO VE: {razao}{aviso}")
    except Exception as e:
        print(f"  ** {tema}: {str(e)[:90]}")

print()
print("  --- PROVA NEGATIVA ---")
print("    - leio o canto (3,3) como fundo: se houver uma borda la, leio a borda")
print("    - e procuro o texto so na LINHA DO MEIO: um texto de duas linhas escapa")
ws.close()
