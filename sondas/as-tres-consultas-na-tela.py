"""A BUSCA — as TRES consultas do objectivo, na tela, e o que cada uma devolve.

***O objectivo pede, com estas palavras:***
    "MEDIR: quantos resultados voltam para 'shine on you crazy diamond' vs
     'crazy diamon' vs 'crazy diamond pink floid' (com erro proposital)."

***E a sonda anterior descobriu que a busca com `floid` JÁ acerta.***
*Falta medir as outras duas, e medir se a sugestao aparece quando ela FALHA.*

> ***"A sugestao so serve se a busca falhar. Se ela nao falha, a caixa nao aparece — e esta certo."***
"""
import io
import json
import subprocess
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

r = subprocess.run(
    ["node", "-e",
     "import('./sondas/js-da-busca-tolerante.mjs').then(m => process.stdout.write("
     "JSON.stringify({BUSCAR: m.BUSCAR('crazy diamond pink floid'), medir: m.MEDIR})))"],
    cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace")
if r.returncode != 0:
    print("  ** o node falhou: " + (r.stderr or "")[:300])
    raise SystemExit(1)
_BUSCAR = json.loads(r.stdout)


def buscar(consulta):
    """*A consulta vai por `JSON.stringify` dentro do proprio JS** - *sem string a dobrar.*"""
    template = _BUSCAR["BUSCAR"]
    # **O template tem a consulta antiga dentro; troco-a pelo marcador.**
    antiga = "'crazy diamond pink floid'"
    if antiga in template:
        return template.replace(antiga, json.dumps(consulta))
    # **E se nao estiver, procuro o `campo.value = "..."`.**
    i = template.find("campo.value = ")
    if i > 0:
        fim = template.find(";", i)
        return template[:i] + "campo.value = " + json.dumps(consulta) + template[fim:]
    return template


MEDIR = _BUSCAR["medir"]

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
    while time.time() - t0 < 75:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
time.sleep(1)

CONSULTAS = [
    ("shine on you crazy diamond", "o titulo certo"),
    ("crazy diamon", "uma letra a menos"),
    ("crazy diamond pink floid", "com ERRO proposital"),
    ("crazy diamond pink floyd", "sem erro"),
]

print("=" * 78)
print("  AS TRES CONSULTAS DO OBJECTIVO, na tela")
print("=" * 78)

for consulta, nota in CONSULTAS:
    ev("(function(){ location.hash = '#/home'; return 1; })()")
    time.sleep(2)
    ev(buscar(consulta))
    time.sleep(12)

    d = ev("""(function(){
      var out = {};
      out.status = (document.getElementById('source-status') || {}).textContent.slice(0, 44);
      out.sugestao = !!document.querySelector('.sugestao-de-grafia');
      var b = document.querySelector('.sugestao-de-grafia button');
      out.texto = b ? b.textContent : null;
      // **E o primeiro resultado**, que e o que o utilizador ve primeiro.
      var t = document.querySelector('#results-content h3, #results-content strong');
      out.primeiro = t ? t.textContent.trim().slice(0, 46) : null;
      return JSON.stringify(out);
    })()""")
    try:
        o = json.loads(d)
    except Exception:
        o = {}
    print()
    print(f'  "{consulta}"   ({nota})')
    print(f"    status ......... {o.get('status')}")
    print(f"    1.o resultado .. {o.get('primeiro')}")
    print(f"    sugestao ....... {'SIM: ' + str(o.get('texto')) if o.get('sugestao') else 'nao'}")

print()
print("  --- PROVA NEGATIVA ---")
print("    - depende da REDE: as contagens sao deste momento, e o catalogo muda")
print("    - so o primeiro resultado: a lista inteira nao foi medida")
ws.close()
