"""OS TRES CANDIDATOS COM NOME DELE — *medidos no ecra.*

=============================================================================
A AUDITORIA DEU **CANDIDATOS**, e nao defeitos
=============================================================================
***MEDIDO com `sondas/a-auditoria-de-alinhamento.py`, em 23/10/2026:***

    FAMILIA 3 — `line-height` apertado ....... ** 11 regras **
        L3398  ** 1.18 **  `.lyrics-line`      <<< ** A FOTO 13 **
        L962   ** 0.9 **   `.home-hero h1, .search-heading h1, .library-heading …`
        L1363  ** 0.92 **  `.hero-copy-result h3`

    FAMILIA 6 — `text-overflow` sem `min-width: 0` ... ** 5 regras **
        L5058  ** `.playlist-card-name` **     <<< ** A FOTO 1 **
        L6773  ** `.file-picker-nome` **       <<< ** A FOTO 12 **

> ### ***"E os dois candidatos tem NOME DELE: *o `.playlist-card-name` e a
> ### «Minha playlist» da foto 1; *o `.file-picker-nome` e o «Escolher arquivo…
> ### nenhum escolhido» da foto 12."***
>
> ### ***"E os versos da letra (`1.18`) sao a foto 13."***

=============================================================================
E O QUE DECIDE NAO E O FICHEIRO — *e o ECO*
=============================================================================
***Um `line-height: 1.18` pode ser perfeito para um rotulo curto, *e apertado
para um verso de letra. **O ficheiro da o candidato; *a medida da o defeito.***

***Logo esta sonda mede, nos TRES:***
   1. ** a caixa vs o TEXTO **  (*`scrollWidth` > `clientWidth` = ESTOURO*)
   2. ** o numero de LINHAS reais **  (*`Range.getClientRects().length`*)
   3. ** a ALTURA da linha vs o `font-size` **  (*o `1.18` medido, e nao lido*)
   4. ** o `min-width: 0` que falta, *e o que ele resolve***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  OS TRES CANDIDATOS COM NOME DELE", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
try:
    req = urllib.request.Request(abrir, method="PUT")
    nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
except Exception as e:
    print(f"\n  ** nao consegui abrir a aba: {str(e)[:90]} **", flush=True)
    raise SystemExit(1)

alvo_id = nova.get("id")
ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
c = {"n": 0}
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
    c["n"] += 1
    i = c["n"]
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
        e2 = res["exceptionDetails"]
        return "** " + str((e2.get("exception") or {}).get("description", ""))[:110]
    v = (res.get("result") or {}).get("value")
    return "** NONE" if v is None else v


cmd("Runtime.enable")
cmd("Page.enable")

for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(3)
print(f"\n  a pagina ** {ev('document.readyState')} **", flush=True)

# ===========================================================================
# E O `#154` NA BASE — *ha DADOS para medir?*
# ===========================================================================
O_QUE_HA = (
    "(function(){"
    " var c = document.getElementById('library-content');"
    " var cartoes = document.querySelectorAll('.playlist-card').length;"
    " var nomes = document.querySelectorAll('.playlist-card-name').length;"
    " var filePicker = document.querySelectorAll('.file-picker-nome').length;"
    " var letra = document.querySelectorAll('.lyrics-line').length;"
    " return JSON.stringify({"
    "   diz: c ? (c.textContent || '').trim().slice(0, 70) : '(sem area)',"
    "   playlistCards: cartoes, nomes: nomes,"
    "   filePickerNome: filePicker, lyricsLine: letra });"
    " })()"
)
print(f"\n  === 0. e HA DADOS para medir? ===", flush=True)
print(f"    {ev(O_QUE_HA)}", flush=True)

# ===========================================================================
# A MEDIDA — *uma funcao, tres alvos*
# ===========================================================================
MEDIR = """
(function(sel){
  var alvos = document.querySelectorAll(sel);
  if (!alvos.length) return JSON.stringify({ erro: 'nao ha ' + sel + ' nesta tela' });
  var e = alvos[0];
  var cs = getComputedStyle(e);
  var r = e.getBoundingClientRect();
  /** ** E as LINHAS a serio, com o `Range`. ** **/
  var linhas = 0;
  try {
    var rg = document.createRange();
    rg.selectNodeContents(e);
    linhas = rg.getClientRects().length;
  } catch (err) { linhas = -1; }
  return JSON.stringify({
    sel: sel,
    texto: (e.textContent || '').trim().slice(0, 40),
    fonte: cs.fontSize,
    lineHeightLido: cs.lineHeight,
    /** ** E a RAZAO medida - *o `1.18` a serio. ** **/
    razao: (function(){
      var lh = parseFloat(cs.lineHeight);
      var fs = parseFloat(cs.fontSize);
      if (!lh || !fs) return null;
      return Math.round((lh / fs) * 100) / 100;
    })(),
    largura: Math.round(r.width),
    altura: Math.round(r.height),
    /** ** O ESTOURO: *o texto e mais largo que a caixa? ** **/
    clientW: e.clientWidth,
    scrollW: e.scrollWidth,
    estoura: e.scrollWidth > e.clientWidth + 1,
    corte: cs.textOverflow,
    nowrap: cs.whiteSpace,
    minWidth: cs.minWidth,
    overflow: cs.overflow,
    linhas: linhas,
    /** ** E o PAI, que e quem decide o `min-width`. ** **/
    pai: e.parentElement ? (e.parentElement.tagName + '.' +
      String(e.parentElement.className).split(' ')[0]) : null,
    paiMinWidth: e.parentElement ? getComputedStyle(e.parentElement).minWidth : null,
    paiDisplay: e.parentElement ? getComputedStyle(e.parentElement).display : null
  });
})
"""

for sel in (".playlist-card-name", ".file-picker-nome", ".lyrics-line"):
    print(f"\n  === {sel} ===", flush=True)
    r = ev(f"({MEDIR})('{sel}')")
    if r and r.startswith("{"):
        d = json.loads(r)
        if d.get("erro"):
            print(f"    ** {d['erro']} **", flush=True)
            continue
        print(f"    «{d['texto']}»", flush=True)
        print(f"    fonte ** {d['fonte']} **  ·  `line-height` lido ** {d['lineHeightLido']} **"
              f"  ·  ** razao {d['razao']} **", flush=True)
        print(f"    caixa ** {d['largura']}x{d['altura']} **  ·  linhas ** {d['linhas']} **", flush=True)
        print(f"    o texto cabe? clientW={d['clientW']} scrollW={d['scrollW']} "
              f"-> ** {'ESTOURA' if d['estoura'] else 'cabe'} **", flush=True)
        print(f"    `text-overflow` ** {d['corte']} **  ·  `white-space` ** {d['nowrap']} **"
              f"  ·  `min-width` ** {d['minWidth']} **", flush=True)
        print(f"    pai ** {d['pai']} ** ({d['paiDisplay']}, min-width {d['paiMinWidth']})", flush=True)
    else:
        print(f"    {r}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception as e:
    print(f"\n  ** a aba ficou aberta: {str(e)[:60]} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o perfil esta VAZIO: *pode nao haver playlist nenhuma* (`#154`)", flush=True)
print("    - o `.file-picker-nome` so existe com o dialogo de IMPORTAR aberto", flush=True)
print("    - e o `.lyrics-line` so existe com uma faixa a tocar", flush=True)
print("    - ** logo o `0` de cada um NAO quer dizer «esta bem» **", flush=True)
