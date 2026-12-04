"""O PRINT — *e eu ABRO-o e olho, *como ele pediu.*

=============================================================================
O QUE ELE ESCREVEU, *e que eu ainda nao cumpri hoje*
=============================================================================
> ### ***"sempre faça sondas e testes visuais, permissao eu lhe dou powershell
> ### e prints"***

***E eu fiz **sondas** o dia todo, *e **nenhum print** — *e ele pediu os **dois**.***

> ### ***"E é o `#511`: *uma sonda mede **numeros**; *um print mostra **o que se ve**.
> ### *E ha defeitos que so o print apanha."***

=============================================================================
E O QUE ESTA SONDA FAZ, e sao tres passos
=============================================================================
   1. ** abre a app **  (*a `#/library`, *que e onde a foto 1 e a 11 dele estao*)
   2. ** tira um print ** (`Page.captureScreenshot`) *e **grava-o num ficheiro**
   3. ** e diz o caminho ** — *para eu o **abrir** e **olhar**

> ### ***"E o print e do **Chrome de sondas**, *e nao do Electron dele — *e a prova
> ### negativa diz isso."***
"""
import base64
import json
import os
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
SAIDA = os.path.join(APP, "backups", "os-prints")

print("=" * 100, flush=True)
print("  O PRINT — *e eu abro-o e olho*", flush=True)
print("=" * 100, flush=True)

os.makedirs(SAIDA, exist_ok=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
req = urllib.request.Request(abrir, method="PUT")
nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
alvo_id = nova.get("id")

ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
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
    fim = time.time() + 90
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
        return "** EXCECAO: " + str(d)[:150]
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
cmd("Page.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(1)

# ===========================================================================
# E a playlist de sonda, *para o print ter as DUAS linhas da barra*
# ===========================================================================
ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("roquetify:playlists") || '[]');
    if (!l.some(function (p) { return p.id === 'sonda-print'; })) {
      l.push({ id: 'sonda-print', name: 'Minha playlist', trackIds: [] });
      localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    }
  } catch (e) {}
  return 'ok';
})()
""")
ev("window.location.reload()")
time.sleep(4)

# ***E a janela, *num tamanho que caiba no print e mostre a barra.***
cmd("Emulation.setDeviceMetricsOverride", width=1280, height=900,
    deviceScaleFactor=1, mobile=False)
time.sleep(1.5)

print(f"\n  === 1. o print da `#/library` ===", flush=True)
r = cmd("Page.captureScreenshot", format="png")
dados = ((r.get("result") or {}).get("data"))
if not dados:
    print(f"    ** nao consegui tirar o print: {str(r)[:140]} **", flush=True)
else:
    bruto = base64.b64decode(dados)
    caminho = os.path.join(SAIDA, "a-biblioteca-com-a-barra.png")
    with open(caminho, "wb") as f:
        f.write(bruto)
    print(f"    ** gravado: {caminho} **", flush=True)
    print(f"    ** {len(bruto)} bytes **", flush=True)

# ===========================================================================
# E o print da BUSCA, *que e onde a foto 3 dele vive*
# ===========================================================================
print(f"\n  === 2. e o print da `#/search`, *com a busca a correr* ===", flush=True)
ev("window.location.hash = '#/search'")
time.sleep(2)
ev("""
(function(){
  var caixa = document.getElementById('search-input');
  if (!caixa) return 'sem caixa';
  caixa.focus();
  caixa.value = 'funk brasileiro';
  caixa.dispatchEvent(new Event('input', { bubbles: true }));
  var f = caixa.form;
  if (f) f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  return 'busquei';
})()
""")
time.sleep(7)
r2 = cmd("Page.captureScreenshot", format="png")
dados2 = ((r2.get("result") or {}).get("data"))
if dados2:
    bruto2 = base64.b64decode(dados2)
    caminho2 = os.path.join(SAIDA, "a-busca-com-a-barra-dos-tres.png")
    with open(caminho2, "wb") as f:
        f.write(bruto2)
    print(f"    ** gravado: {caminho2} **", flush=True)
    print(f"    ** {len(bruto2)} bytes **", flush=True)
else:
    print(f"    ** nao consegui: {str(r2)[:140]} **", flush=True)

# ***E a limpeza.***
ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("roquetify:playlists") || '[]');
    l = l.filter(function (p) { return p.id !== 'sonda-print'; });
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    return 'limpei';
  } catch (e) { return 'erro'; }
})()
""")

cmd("Emulation.clearDeviceMetricsOverride")
ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(f"\n  ** e os prints estao em: {SAIDA} **", flush=True)
print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o print e do Chrome de SONDAS (`9222`), *e nao do Electron dele (`9333`) ***", flush=True)
print("    - e a biblioteca de sondas tem **poucas faixas** — *o print nao mostra a dele", flush=True)
print("    - ** logo este print mede o CSS, *e nao o conteudo dele ***", flush=True)
