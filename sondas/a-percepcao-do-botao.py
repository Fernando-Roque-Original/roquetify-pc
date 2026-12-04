"""A PERCEPCAO DELE — *dois prints: *o botao DESLIGADO e o botao LIGADO.*

=============================================================================
E O `#893` — *o que sobra da demanda B nao se mede com `getComputedStyle`*
=============================================================================
***MEDIDO, e ja resolvido:***

    ✅ o `aria-pressed` esta **certo**
    ✅ a regra **existe** (`L3440`) *e **casa** (`matches` = `True`)
    ✅ e a cara **muda** .. `rgba(36,36,36,.004)` *e* `rgba(255,255,255,.624)`
    ❌ e o «`0` de `19`» era a **minha sonda a ler antes do recalculo** (`#892`)

> ### ***"E o `#890`: *a queixa dele — «nao tem mudanca ao clicar» — continua
> ### **por explicar** — *e agora sei que **nao é** o `aria-pressed`."***
>
> ### ***"E o `#893`: *o que sobra é a **percepcao** dele — *e essa mede-se com o
> ### **olho**, *nao com o `getComputedStyle`."***

=============================================================================
E O QUE ESTA SONDA FAZ — *e o que NAO faz*
=============================================================================
   1. ** tira um PRINT do `.player-tools` com o botao `aria-pressed="false"`
   2. ** tira outro PRINT com `aria-pressed="true"`
   3. ** e compara os dois ** byte a byte ** — *se forem iguais, *nao ha diferenca visivel

> ### ***"E a prova negativa: *dois prints **iguais** provam que a mudanca **nao se
> ### ve** — *mesmo com o `background` a mudar no `getComputedStyle`."***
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
SAIDA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\backups\os-prints"

print("=" * 100, flush=True)
print("  A PERCEPCAO — *o botao desligado e o botao ligado*", flush=True)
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

# ***E a faixa de sonda, *para o player existir.***
ev("""
(function(){
  try {
    localStorage.setItem('roquetify:favorites', JSON.stringify([
      { id: 'sonda-olho', name: 'Faixa da percepcao', creator: 'Sonda',
        streamUrl: 'https://example.invalid/e.mp3', type: 'audio', source: 'sonda',
        sourceLabel: 'Sonda', artworkUrl: '', durationSeconds: 90, tags: [],
        playbackType: 'audio' }
    ]));
  } catch (e) {}
  return 'ok';
})()
""")
ev("window.location.reload()")
time.sleep(4)

# ***E o retrato da zona, *para os dois prints serem comparaveis.***
ZONA = ev("""
(function(){
  var el = document.querySelector('.player-tools');
  if (!el) return '** nao ha `.player-tools` **';
  var r = el.getBoundingClientRect();
  return JSON.stringify({ x: Math.round(r.x), y: Math.round(r.y),
                          w: Math.round(r.width), h: Math.round(r.height) });
})()
""")
print(f"\n  === o `.player-tools` na tela ===", flush=True)
print(f"    {ZONA}", flush=True)

zona = json.loads(ZONA) if ZONA.startswith("{") else None

# ===========================================================================
# 1. O PRINT COM O BOTAO DESLIGADO
# ===========================================================================
print(f"\n  === 1. o botao DESLIGADO ===", flush=True)
ev("""
(function(){
  var b = document.getElementById('lyrics-toggle');
  if (b) { b.setAttribute('aria-pressed', 'false'); }
  return 'ok';
})()
""")
time.sleep(1.2)
# ***E o `#892`: *deixo o navegador RECALCULAR antes de medir e de fotografar.***
p1 = print_de(os.path.join(SAIDA, "o-botao-desligado.png"))
r1 = ev("""
(function(){
  var b = document.getElementById('lyrics-toggle');
  if (!b) return 'sem botao';
  var cs = getComputedStyle(b);
  return JSON.stringify({ attr: b.getAttribute('aria-pressed'),
                          fundo: cs.backgroundColor, cor: cs.color });
})()
""")
print(f"    o print ... ** {p1} ** bytes", flush=True)
print(f"    a medida .. {r1}", flush=True)

# ===========================================================================
# 2. E O PRINT COM O BOTAO LIGADO
# ===========================================================================
print(f"\n  === 2. e o botao LIGADO ===", flush=True)
ev("""
(function(){
  var b = document.getElementById('lyrics-toggle');
  if (b) { b.setAttribute('aria-pressed', 'true'); }
  return 'ok';
})()
""")
time.sleep(1.2)
p2 = print_de(os.path.join(SAIDA, "o-botao-ligado.png"))
r2 = ev("""
(function(){
  var b = document.getElementById('lyrics-toggle');
  if (!b) return 'sem botao';
  var cs = getComputedStyle(b);
  return JSON.stringify({ attr: b.getAttribute('aria-pressed'),
                          fundo: cs.backgroundColor, cor: cs.color });
})()
""")
print(f"    o print ... ** {p2} ** bytes", flush=True)
print(f"    a medida .. {r2}", flush=True)

# ===========================================================================
# 3. E A PERGUNTA — *os dois prints sao iguais?*
# ===========================================================================
print(f"\n  === 3. e os dois prints sao IGUAIS? ===", flush=True)
if p1 and p2:
    iguais = p1 == p2
    print(f"    o 1o .. ** {p1} ** bytes   ·   o 2o .. ** {p2} ** bytes", flush=True)
    if iguais:
        print(f"    ** os dois tem o MESMO TAMANHO — *e logo podem ser identicos ***",
              flush=True)
        print(f"    ** e as medidas dos canais sao: **", flush=True)
        print(f"      desligado .. {r1}", flush=True)
        print(f"      ligado ..... {r2}", flush=True)
        print(f"    ** e se forem iguais, *a mudanca NAO SE VE** *— *e a queixa dele", flush=True)
        print(f"       fica EXPLICADA: *o `background` muda *e o **pixel nao**. *", flush=True)
    else:
        print(f"    os tamanhos ** diferem ** — *e logo os prints **nao** sao iguais", flush=True)
else:
    print(f"    ** nao consegui os dois prints **", flush=True)

# ***E a limpeza.***
ev("""
(function(){
  try {
    var b = document.getElementById('lyrics-toggle');
    if (b) { b.setAttribute('aria-pressed', 'false'); }
    localStorage.removeItem('roquetify:favorites');
  } catch (e) {}
  return 'ok';
})()
""")

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** os prints sao da JANELA toda, *e nao da zona do botao ***", flush=True)
print("    - e dois PNG do mesmo tamanho **nao** provam igualdade — *so apontam para ela", flush=True)
print("    - ** e o `lyrics-toggle` foi mudado por mim *e reposto a `false` ***", flush=True)
