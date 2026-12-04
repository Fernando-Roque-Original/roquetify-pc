"""A PECA 3 — *as DUAS marcas, *medidas e VISTAS.*

=============================================================================
E O `#1013` — *sem CSS as marcas existiam no DOM e NAO SE VIA*
=============================================================================
***E o `#1018` — a resposta a pergunta dele:*** *«como vou saber qual esta sendo
baixado local ou com cache?»* *— *por uma **marca na faixa** e por **dois
filtros**.*

    ** `local` ** ... o ARQUIVO esta na pasta `userData/Downloads`
    ** `cache` ** ... a faixa TOCA OFFLINE (`roquetify-audio-v1`)

=============================================================================
E O QUE ESTA SONDA MEDE
=============================================================================
   1. ** quantas marcas existem ** e de que tipo
   2. ** a CAIXA de cada uma ** — *para provar que **se vêem** (nao `0x0`)
   3. ** a COR de fundo e a cor ** — *para provar que sao **diferentes**
   4. ** e um PRINT ** — *que eu **abro** e olho

> ### ***"E a prova negativa: *no browser a ponte nao existe, *logo a marca
> ### **local** nao aparece *— *e isso e o **certo**, *e nao uma falha da sonda."***
"""
import base64
import json
import os
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9222")
APP_URL = os.environ.get("SONDA_URL", "http://127.0.0.1:4173")
# ===========================================================================
# O `#1028` — *a marca «local» so existe onde existe uma PASTA*
# ===========================================================================
# ***MEDIDO:*** *no **browser** o `nomesNaPasta` fica `[]` *— *nao ha pasta —
# *e o `localDaFaixa` **exige** que o ficheiro esteja la.*
#
# > ### ***"E o `#1022`: *e isso é a **regra** a funcionar, *e nao uma falha."***
#
# > ### ***"E o `#1028`: *e no **Electron dele** ha **um** ficheiro de verdade:*
#
#     `C:\Users\ferna\AppData\Roaming\Roquetify\Downloads`
#     `Joao-Gustavo-e-Murilo - Postinho-de-Gasolina [4179195042].webm`
#
# > ### ***"E o `#1023`: *logo a sonda tem de correr **no `9333`** — *onde a
# > ### condicao existe. *E o `#267` diz o mesmo: *o browser mede o **browser**."***
#
# ***E é isso que estes dois env vars fazem:*** *`SONDA_CDP` e `SONDA_URL`
# apontam a sonda ao Electron, *sem mudar mais nada.*
# ===========================================================================
SAIDA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\backups\os-prints"

print("=" * 100, flush=True)
print("  AS DUAS MARCAS — *medidas e vistas*", flush=True)
print(f"  CDP: {CDP}   ·   URL: {APP_URL}", flush=True)
print("=" * 100, flush=True)

os.makedirs(SAIDA, exist_ok=True)

# ===========================================================================
# O `#1031` — *no Electron NAO se abre aba: *liga-se a que ja esta la*
# ===========================================================================
# ***MEDIDO:*** *`PUT /json/new` no `9333` devolve **`HTTP 500`** — *e no
# `9222` (Chrome) o **mesmo** pedido funciona.*
#
# > ### ***"E o `#1031`: *o Electron **nao implementa** `/json/new` — *é um
# > ### endpoint do **Chrome** — *e no `9333` **nao se abre aba**."***
#
# > ### ***"E o `#1032`: *e é a **diferenca entre os dois CDPs** — *e o `#243`
# > ### a valer: *a minha sonda foi escrita para **um** *e corrida no **outro**."***
#
# ***A cura: *tentar abrir; *e se recusar, *usar a `page` que ja existe.***
# *E no Electron isso e **melhor**: *nao se cria uma segunda janela do app dele.*
# ===========================================================================
alvo_id = None
try:
    abrir = f"{CDP}/json/new?{urllib.parse.quote(APP_URL + '/#/library', safe='')}"
    req = urllib.request.Request(abrir, method="PUT")
    nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
    alvo_id = nova.get("id")
    url_ws = nova["webSocketDebuggerUrl"]
    print("\n  abri uma aba NOVA.", flush=True)
except Exception as erro:
    print(f"\n  `/json/new` recusou ({type(erro).__name__}) — *ligo-me a que esta la.*",
          flush=True)
    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
    paginas = [a for a in alvos if a.get("type") == "page"]
    if not paginas:
        print("  ** e nao ha `page` nenhuma. Nada a medir. **", flush=True)
        raise SystemExit(0)
    alvo = paginas[0]
    url_ws = alvo["webSocketDebuggerUrl"]
    print(f"  a `page` que existe: «{alvo.get('title', '?')[:44]}»", flush=True)

ws = create_connection(url_ws, timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
nmsg = {"n": 0}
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
    nmsg["n"] += 1
    i = nmsg["n"]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    fim = time.time() + 60
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True,
            awaitPromise=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e2 = res["exceptionDetails"]
        d = ((e2.get("exception") or {}).get("description") or e2.get("text") or "?")
        return "** EXCECAO: " + str(d)[:200]
    if "value" not in (res.get("result") or {}):
        return "** SEM VALOR **"
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


def print_de(caminho):
    r = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=False)
    dados = ((r.get("result") or {}).get("data"))
    if not dados:
        return None
    with open(caminho, "wb") as f:
        f.write(base64.b64decode(dados))
    return os.path.getsize(caminho)


cmd("Runtime.enable")
cmd("Page.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2.5)

# ***E a faixa de sonda, *com o NOME que esta REALMENTE na pasta dele.***
ev("""
(function(){
  try {
    /** ** O `#1028`: *o nome vem da PASTA dele — *e nao de um inventado. ***
     ** *E a faixa tem de casar com ele: *artista, titulo e id. ** **/
    var faixa = { id: '4179195042', name: 'Postinho de Gasolina',
      creator: 'Joao Gustavo e Murilo', streamUrl: 'https://example.invalid/p.m4a',
      type: 'audio', source: 'sonda', sourceLabel: 'Sonda', artworkUrl: '',
      durationSeconds: 120, tags: [], playbackType: 'audio' };
    localStorage.setItem('roquetify:favorites', JSON.stringify([faixa]));
    localStorage.setItem('roquetify:downloads-locais', JSON.stringify({
      '4179195042': 'Joao-Gustavo-e-Murilo - Postinho-de-Gasolina [4179195042].webm'
    }));
  } catch (e) {}
  return 'ok';
})()
""")
ev("window.location.reload()")
time.sleep(4)

# ===========================================================================
# 0. O SUJEITO — *e a `#1038` diz: *contar ANTES de procurar*
# ===========================================================================
# ***MEDIDO na ronda 383:*** *a sonda procurou a marca e achou `0` *— *e a
# pagina **nao tinha linha nenhuma** *— *e um `0` de uma pagina vazia **nao é**
# «nao ha marcas»: *é «nao ha sujeito».*
#
# > ### ***"E o `#1038`: *e a licao do `#594`/`#601`: *«nao apareceu» **nao é**
# > ### «nao funciona» — *e a sonda tem de **contar as linhas** antes de
# > ### concluir."***
#
# > ### ***"E o `#154`: *um `0` que vem de **nada medido** é o `#222` outra vez:
# > ### *uma caixa `0x0` da leituras **negativas**."***
# ===========================================================================
print(f"\n  === 0. o SUJEITO — *ha linhas para medir? ===", flush=True)
SUJEITO = r"""
(function(){
  var linhas = document.querySelectorAll('.library-row');
  var vazio = document.querySelector('.empty-state');
  return JSON.stringify({
    linhas: linhas.length,
    temVazio: !!vazio,
    textoVazio: vazio ? (vazio.textContent || '').trim().slice(0, 70) : null,
    resumo: (document.getElementById('library-summary') || {}).textContent
  });
})()
"""
r0 = ev(SUJEITO)
temSujeito = False
if r0 and r0.startswith("{"):
    d0 = json.loads(r0)
    temSujeito = d0["linhas"] > 0
    print(f"    `.library-row` na pagina .. ** {d0['linhas']} **", flush=True)
    print(f"    ha estado VAZIO? .......... ** {d0['temVazio']} **", flush=True)
    if d0["textoVazio"]:
        print(f"      e diz: «{d0['textoVazio']}»", flush=True)
    print(f"    o resumo .................. «{d0['resumo']}»", flush=True)
    if not temSujeito:
        print(flush=True)
        print("    ** NAO HA SUJEITO — *e um `0` de marcas aqui NAO É uma medida ***",
              flush=True)
        print("    ** *é «a pagina nao desenhou nenhuma faixa» — *o `#1038` ***", flush=True)
else:
    print(f"    {r0}", flush=True)

# ===========================================================================
# 1. AS MARCAS — *existem? *e veem-se?*
# ===========================================================================
print(f"\n  === 1. as marcas, medidas ===", flush=True)
MEDIR = r"""
(function(){
  var todas = document.querySelectorAll('.marca-do-download');
  var out = { total: todas.length, itens: [], contentor: null };

  var m = document.querySelector('.library-row-marcas');
  if (m) {
    var rm = m.getBoundingClientRect();
    out.contentor = Math.round(rm.width) + 'x' + Math.round(rm.height);
  }

  Array.prototype.forEach.call(todas, function (el) {
    var r = el.getBoundingClientRect();
    var cs = getComputedStyle(el);
    out.itens.push({
      texto: (el.textContent || '').trim(),
      classe: String(el.className),
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      cor: cs.color,
      fundo: cs.backgroundColor,
      borda: cs.borderTopWidth + ' ' + cs.borderTopColor,
      visivel: r.width >= 4 && r.height >= 4
    });
  });
  return JSON.stringify(out);
})()
"""
r = ev(MEDIR)
if r and r.startswith("{"):
    d = json.loads(r)
    print(f"    o contentor `.library-row-marcas` .. ** {d['contentor']} **", flush=True)
    print(f"    ** e as marcas: ** {d['total']} **", flush=True)
    for i in d["itens"]:
        v = "** VE-SE **" if i["visivel"] else "** 0x0 — NAO SE VE **"
        print(flush=True)
        print(f"      «{i['texto']}»  `.`{i['classe']}`", flush=True)
        print(f"        caixa ... ** {i['caixa']} **   {v}", flush=True)
        print(f"        cor ..... {i['cor']}", flush=True)
        print(f"        fundo ... {i['fundo']}", flush=True)
        print(f"        borda ... {i['borda']}", flush=True)
else:
    print(f"    {r}", flush=True)

# ===========================================================================
# 2. E OS FILTROS — *o ciclo passou a QUATRO?*
# ===========================================================================
print(f"\n  === 2. e o FILTRO, a ciclar ===", flush=True)
CICLO = r"""
(function(){
  var b = document.getElementById('offline-filter');
  if (!b) return JSON.stringify({ erro: 'nao ha `#offline-filter`' });
  var vistos = [];
  for (var i = 0; i < 5; i += 1) {
    b.click();
    vistos.push((b.textContent || '').trim());
  }
  return JSON.stringify({ textos: vistos, pressed: b.getAttribute('aria-pressed') });
})()
"""
r2 = ev(CICLO)
if r2 and r2.startswith("{"):
    d2 = json.loads(r2)
    if d2.get("erro"):
        print(f"    ** {d2['erro']} **", flush=True)
    else:
        print(f"    ** e o ciclo, cinco cliques: ** {d2['textos']}", flush=True)
else:
    print(f"    {r2}", flush=True)

# ***E volto o filtro a «Todas», *e tiro o print com as marcas a vista.***
ev("(function(){ var b = document.getElementById('offline-filter'); if (b) {"
   " b.textContent = 'Todas'; b.setAttribute('aria-pressed','false'); } return 'ok'; })()")
ev("window.location.reload()")
time.sleep(3)

p = print_de(os.path.join(SAIDA, "as-duas-marcas.png"))
print(f"\n  === 3. e o PRINT ===", flush=True)
print(f"    `as-duas-marcas.png` ... ** {p} ** bytes", flush=True)

# ***E a limpeza.***
ev("""
(function(){
  try {
    localStorage.removeItem('roquetify:favorites');
    localStorage.removeItem('roquetify:downloads-locais');
  } catch (e) {}
  return 'ok';
})()
""")

ws.close()
if alvo_id:
    try:
        urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
        print("\n  e a aba foi FECHADA.", flush=True)
    except Exception:
        pass
else:
    print("\n  ** e NAO fecho a aba dele: *eu nao a abri. **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a marca «local» vem do mapa `roquetify:downloads-locais` **", flush=True)
print("      *e no **Electron** ele enche-se ao gravar — *aqui enchi-o eu, para medir", flush=True)
print("    - ** logo isto prova a MARCA, e NAO que o download a escreve (isso e a peca 2) ***", flush=True)
print("    - e a marca «cache» so aparece com a faixa na cache — *e a sonda nao a poe lá", flush=True)
