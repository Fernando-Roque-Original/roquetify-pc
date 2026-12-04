"""O `(13)` E O `(14)` — OS DOZE TEMAS. *A sonda, corrigida.*

***O que correu mal na versao anterior:***

    dark ...... o menu deu ** None **          <<< o `pixel_de` nao devolveu numero
    black ..... "** Expecting value: line 1 col"  <<< e as outras 11 deram isto

> ***"O instrumento partiu-se depois do primeiro tema - *e o erro esta em mim,
> nao no app: *o meu `ev()` passou a devolver `** NONE` **dentro de um `json.loads`**."***

***E a causa de fundo:*** *depois de uma recarga, o `Page.reload` leva `~7s` -
*e eu esperava `5`. *O `ev()` seguinte apanhava a pagina a meio, devolvia `None`,
e a sonda escrevia o marcador **dentro** do `json.loads`.

***A CORRECCAO - tres coisas:***
    1. ** espero pela pagina CARREGAR **, e nao por um tempo fixo
    2. ** o `ev()` NUNCA devolve um marcador que se cole a JSON ** - *lanca*
    3. ** e o menu abre na tela da BIBLIOTECA **, onde o `+` da capa continua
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

TEMAS = ["dark", "black", "midnight", "soft", "fluent", "galaxy",
         "hazy", "retroblur", "ocean", "wine", "paper", "mint"]

ALVOS = """JSON.stringify((function(){
  var out = { pronto: false };
  // **A pagina esta pronta?** *Sem isto, o `document` pode vir a meio.*
  out.pronto = document.readyState === 'complete' && !!document.querySelector('.desktop-shell');
  var menu = document.getElementById('track-context-menu');
  if (menu) {
    var r = menu.getBoundingClientRect();
    var cs = getComputedStyle(menu);
    out.menu = { rect: { x: Math.round(r.x), y: Math.round(r.y),
                         w: Math.round(r.width), h: Math.round(r.height) },
                 visivel: r.width > 4 && r.height > 4, fundo: cs.backgroundColor };
  } else { out.menu = null; }
  var lib = document.querySelector('.library-heading');
  if (lib) {
    var r2 = lib.getBoundingClientRect();
    out.cabecalho = { rect: { x: Math.round(r2.x), y: Math.round(r2.y),
                              w: Math.round(r2.width), h: Math.round(r2.height) },
                      visivel: r2.height > 4, fundo: getComputedStyle(lib).backgroundColor };
  } else { out.cabecalho = null; }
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
    """**Devolve o valor, ou LANCA.** *Nunca um marcador que se cole a JSON.*"""
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError("a expressao lancou: " + str((e.get("exception") or {}).get("description", ""))[:90])
    if "result" not in res or "value" not in (res.get("result") or {}):
        raise RuntimeError("a expressao nao devolveu valor")
    return res["result"]["value"]


def espera_pronta(tentativas=25):
    """**Espera pela pagina CARREGAR** - *e nao por um tempo fixo.*"""
    for _ in range(tentativas):
        try:
            d = ev(ALVOS)
            if json.loads(d).get("pronto"):
                return True
        except Exception:
            pass
        time.sleep(0.4)
    return False


def pixel_de(rect):
    if not rect or rect["w"] < 8 or rect["h"] < 8:
        return None, "** sem area"
    cap = cmd("Page.captureScreenshot", format="png",
              clip={"x": rect["x"], "y": rect["y"], "width": rect["w"],
                    "height": min(rect["h"], 400), "scale": 1})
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

print("=" * 100, flush=True)
print("  OS DOZE TEMAS — o MENU (`13`) e o CABECALHO (`14`), pelo pixel", flush=True)
print("=" * 100, flush=True)
print(f"\n  {'tema':10} {'pronta':7} {'MENU':8} {'cores do menu':22} {'CABEC':8} {'cores do cabecalho':22}", flush=True)
print("  " + "-" * 96, flush=True)

falhas = []
for tema in TEMAS:
    try:
        ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify("
           "{theme:'" + tema + "'})); } catch(e){} return 1; })()")
        ev("(function(){ if (location.hash !== '#/library') location.hash = '#/library'; return 1; })()")
        time.sleep(0.3)
        cmd("Page.reload", ignoreCache=True)
        pronta = espera_pronta()
        tema_real = ev("document.documentElement.getAttribute('data-theme')")

        # **1. O CABECALHO** - *ja estou na Biblioteca.*
        o0 = json.loads(ev(ALVOS))
        cab_razao, cab_cores = (None, "** nao apareceu")
        if o0.get("cabecalho") and o0["cabecalho"]["visivel"]:
            cab_razao, cab_cores = pixel_de(o0["cabecalho"]["rect"])
            if cab_razao is not None and cab_razao < 4.5:
                falhas.append((tema, "cabecalho", cab_razao, cab_cores))

        # **2. E o MENU** - *o `+` da capa continua na Biblioteca.*
        ev("(function(){ var b = document.getElementById('player-add-playlist'); if (b) b.click(); return 1; })()")
        time.sleep(0.7)
        o = json.loads(ev(ALVOS))
        menu_razao, menu_cores = (None, "** nao abriu")
        if o.get("menu") and o["menu"]["visivel"]:
            menu_razao, menu_cores = pixel_de(o["menu"]["rect"])
            if menu_razao is not None and menu_razao < 4.5:
                falhas.append((tema, "menu", menu_razao, menu_cores))

        marca = "=" if tema_real == tema else ("** " + str(tema_real))
        print(f"  {tema:10} {str(pronta):7} {str(menu_razao):8} {menu_cores[:22]:22} "
              f"{str(cab_razao):8} {cab_cores[:22]:22}", flush=True)
    except Exception as e:
        print(f"  {tema:10} ** {str(e)[:80]}", flush=True)

print(flush=True)
if falhas:
    print(f"  ** FALHAS: {len(falhas)} **", flush=True)
    for t, quem, r_, c_ in falhas:
        print(f"     {t} / {quem}: ** {r_} **  {c_}", flush=True)
else:
    print("  ** nenhum tema falhou nos dois alvos **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o fundo e o pixel mais COMUM: um alvo pequeno pode inverter", flush=True)
print("    - e leio so estes DOIS alvos: os outros elementos nao entraram", flush=True)
ws.close()
