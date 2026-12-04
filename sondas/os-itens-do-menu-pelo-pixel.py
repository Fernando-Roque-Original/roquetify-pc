"""O `(13)` — OS ITENS DO MENU, e nao o contentor.

***O erro `#39`, e e a licao do `(7)` pela TERCEIRA vez hoje:***

    eu medi o menu INTEIRO (o pixel mais comum / o mais distante)
    -> e o «texto mais distante» foi o **branco do contentor**, e nao o texto dos itens
    -> e deu `10.09` no `paper`, «legivel»

> ***"Medir o contentor e nao o filho que leva o valor - *o `<input>` em vez do
> `<label>`, *o `#vitrine-tempo` em vez dos filhos, *e agora o menu em vez dos itens."***

***E a suspeita, lida do CSS:***

    L2947  .track-context-menu { color: ** white **; background: ** #282828 ** }   <<< par FIXO
    L2948  .track-context-menu button { color: ** var(--text) ** }                  <<< e os itens SEGUEM O TEMA

***Nos temas CLAROS o `--text` e escuro -> texto escuro sobre `#282828`.***

***Esta sonda mede CADA ITEM, pelo pixel, nos temas claros.***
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

ITENS = """(function(){
  var menu = document.getElementById('track-context-menu');
  if (!menu || menu.hidden) return { aberto: false };
  var cs = getComputedStyle(menu);
  var out = { aberto: true, pronto: document.readyState === 'complete',
              contentor: { cor: cs.color, fundo: cs.backgroundColor }, itens: [] };
  menu.querySelectorAll('button').forEach(function(b, i){
    if (i > 6) return;
    var r = b.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return;
    var c = getComputedStyle(b);
    out.itens.push({
      texto: (b.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 26),
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      cor: c.color, fundo: c.backgroundColor,
      emFoco: document.activeElement === b
    });
  });
  return out;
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
    for y in range(alt):
        for x in range(larg):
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
    while time.time() - t0 < 30:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:90])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


def pixel_de(rect):
    if not rect or rect["w"] < 8 or rect["h"] < 8:
        return None, "** sem area"
    cap = cmd("Page.captureScreenshot", format="png",
              clip={"x": rect["x"], "y": rect["y"], "width": rect["w"],
                    "height": min(rect["h"], 200), "scale": 1})
    dados = (cap.get("result") or {}).get("data")
    if not dados:
        return None, "** sem print"
    lido = ler_png(base64.b64decode(dados))
    if not lido:
        return None, "** PNG ilegivel"
    larg, alt, px, canais = lido
    fundo, texto, razao = analisa(px, canais, larg, alt)
    return razao, f"rgb{fundo}/rgb{texto}"


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

for tema in ("hazy", "mint", "paper", "dark"):
    ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
       "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(7)
    print(f"\n{'=' * 96}\n  O TEMA ** {tema} ** — os ITENS do menu, um a um\n{'=' * 96}", flush=True)
    ev("(function(){ var b = document.getElementById('player-add-playlist'); if (b) b.click(); return 1; })()")
    time.sleep(0.9)
    try:
        o = ev(ITENS)
        # **O CDP ja devolve o objecto:** *nao ha segunda serializacao.*
        if not isinstance(o, dict):
            o = json.loads(o)
        if not o.get("aberto"):
            print("  ** o menu nao abriu", flush=True)
            continue
        print(f"  o contentor:  cor={o['contentor']['cor']:20} fundo={o['contentor']['fundo']}", flush=True)
        for it in o["itens"]:
            razao, cores = pixel_de(it["rect"])
            foco = "  <<< EM FOCO" if it["emFoco"] else ""
            aviso = "  ** FALHA" if (razao is not None and razao < 4.5) else ""
            print(f"    {it['texto']:26} css: cor={it['cor']:20} fundo={it['fundo']:20}", flush=True)
            print(f"      ->  o PIXEL: {cores:32} = ** {razao} **{aviso}{foco}", flush=True)
    except Exception as e:
        print("  ** " + str(e)[:100], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o fundo de cada item e o pixel mais COMUM dele: um item com :hover inverte", flush=True)
print("    - e so 4 temas: os outros 8 nao entraram nesta passagem", flush=True)
ws.close()
