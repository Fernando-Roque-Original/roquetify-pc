"""O `secondary-button` — o botao ficou LAVADO com a minha correccao?

***O que eu vi no print do `hazy`:***

    "Explorar catalogo" ... com contorno e texto escuro, mas **apagado**
    e ao lado o "Ouvir destaque" ... verde, cheio

> ***"A correccao de hoje trocou `rgba(0,0,0,.58)` por `var(--veu-forte)` -
> *e no `hazy` o veu e `rgba(0,0,0,.1)`: *quase nada. *Logo o botao perdeu o
> RELEVO que tinha."***

***E a pergunta certa nao e «o texto se le?»** - *e sim: ***«isto PARECE um botao?»***

***Esta sonda mede, pelo pixel:***
    - o contraste TEXTO/FUNDO          (le-se?)
    - e a DIFERENCA entre o botao e a PAGINA  (ve-se?)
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))), flush=True)

ONDE = """(function(){
  var b = document.querySelector('.secondary-button');
  if (!b) return { erro: 'sem .secondary-button' };
  var r = b.getBoundingClientRect();
  var mae = b.parentElement;
  var rm = mae.getBoundingClientRect();
  return {
    botao: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
             texto: (b.textContent || '').trim().slice(0, 24) },
    // **A PAGINA a volta** - *para comparar o botao com o que ele devia destacar-se.*
    area: { x: Math.round(rm.x), y: Math.round(rm.y), w: Math.round(rm.width), h: Math.round(rm.height) },
    css: { fundo: getComputedStyle(b).backgroundColor,
           cor: getComputedStyle(b).color,
           borda: getComputedStyle(b).boxShadow }
  };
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


def snap(rect):
    cap = None
    cap = __import__("json")
    r = cmd("Page.captureScreenshot", format="png",
            clip={"x": rect["x"], "y": rect["y"], "width": rect["w"], "height": rect["h"], "scale": 1})
    dados = (r.get("result") or {}).get("data")
    if not dados:
        return None
    return ler_png(base64.b64decode(dados))


def fundo_mais_comum(lido):
    larg, alt, px, canais = lido
    contagem = {}
    for y in range(alt):
        for x in range(larg):
            i = (y * larg + x) * canais
            cor = (px[i], px[i + 1], px[i + 2])
            contagem[cor] = contagem.get(cor, 0) + 1
    return max(contagem, key=contagem.get)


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
    while time.time() - t0 < 40:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:100])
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

for tema in ("hazy", "mint", "dark"):
    ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
       "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
    ev("(function(){ location.hash = '#/home'; return 1; })()")
    time.sleep(0.3)
    cmd("Page.reload", ignoreCache=True)
    time.sleep(7)
    print(f"\n{'=' * 92}\n  O TEMA ** {tema} ** — o `secondary-button`\n{'=' * 92}", flush=True)
    try:
        o = ev(ONDE)
        if not isinstance(o, dict):
            o = json.loads(o)
        if o.get("erro"):
            print("  ** " + o["erro"], flush=True)
            continue
        print(f"  o botao: {o['botao']['texto']!r}  {o['botao']['w']}x{o['botao']['h']}", flush=True)
        print(f"  o CSS declara: fundo={o['css']['fundo']}  cor={o['css']['cor']}", flush=True)
        # **1. A cor do BOTAO.**
        lb = snap(o["botao"])
        # **2. E a cor da PAGINA a volta.**
        area = dict(o["area"])
        area["h"] = min(area["h"], 120)
        la = snap(area)
        if lb and la:
            fb = fundo_mais_comum(lb)
            fa = fundo_mais_comum(la)
            dist = abs(fb[0] - fa[0]) + abs(fb[1] - fa[1]) + abs(fb[2] - fa[2])

            def lum(c):
                def g(v):
                    v = v / 255
                    return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
                return 0.2126 * g(c[0]) + 0.7152 * g(c[1]) + 0.0722 * g(c[2])

            a, b = lum(fb), lum(fa)
            razao = round((max(a, b) + 0.05) / (min(a, b) + 0.05), 2)
            print(f"  o PIXEL do botao ..... rgb{fb}", flush=True)
            print(f"  o PIXEL da pagina .... rgb{fa}", flush=True)
            print(f"  ** a DIFERENCA (ve-se como botao?): {dist} de 765 **", flush=True)
            print(f"  ** o contraste botao/pagina: {razao}  "
                  f"({'ve-se' if dist > 28 else '** QUASE INVISIVEL'})", flush=True)
    except Exception as e:
        print("  ** " + str(e)[:110], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - a cor do botao e o pixel mais COMUM dele: o texto pode dominar num botao pequeno", flush=True)
print("    - e a 'diferenca' e soma de canais: 28 e um limiar que eu escolhi, nao da WCAG", flush=True)
ws.close()
