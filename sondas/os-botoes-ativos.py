"""A DEMANDA B — *«nao da pra saber se estao ativos».*

=============================================================================
O QUE ELE ESCREVEU — *e ele escreveu DUAS vezes*
=============================================================================
> ### ***"botao ativar ordem aleatoria denrto da vitrine quebrado foto 5 e tbm
> ### **nao tem como saber se esta ativado nao tem mudança ao clicar**"***

> ### ***"importar melhorro o sufoco mas **alguns icones por exemplo da letra nao da
> ### pra saber se estao ativos pois nao tem diferenciaçao de ativo ou desativo**
> ### verificar tbm **sempre antes de dizer que estaa tivo para nao lançar ativo
> ### falso** e coisa nao esta aparencendo"***

=============================================================================
E A PERGUNTA, dita com precisao
=============================================================================
***Nao e «faltam cores». E: *para TODOS os botoes que o app diz que estao
ligados, *o ECRÃ mostra isso?***

> ### ***"E ele avisa: *«nao lance ativo falso» — *o defeito nao e so nao se ver
> ### o activo; *e o app **dizer** que esta activo *e **nao parecer**."***

=============================================================================
O QUE ESTA SONDA FAZ — *e e uma varredura, e nao um palpite*
=============================================================================
   1. ** acha TODOS os elementos com `aria-pressed` ** no `index.html`
   2. ** e para cada um, compara a COR e o FUNDO nos dois estados **
   3. ** e diz quantos NAO mudam nada **                     <<< ** O DEFEITO **

> ### ***"E o `#101` manda contar TODAS as ocorrencias — *e nao olhar para uma."***
>
> ### ***"E o `#157` manda ver **onde** a regra vence: *um `aria-pressed` sem
> ### regra que o pinte e um estado que **nao existe para o olho**."***
"""
import json
import re
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection
import io
import os

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A DEMANDA B — QUAIS BOTOES MOSTRAM QUE ESTAO ACTIVOS?", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. NO FICHEIRO — *quem tem `aria-pressed`?*
# ===========================================================================
html = io.open(os.path.join(APP, "index.html"), encoding="utf-8").read()
com_id = re.findall(r'<[^>]*\sid="([^"]+)"[^>]*aria-pressed="([^"]*)"', html)
sem_id = len(re.findall(r"aria-pressed", html)) - len(com_id)

print(f"\n  === 1. os `aria-pressed` do `index.html` ===", flush=True)
print(f"    com `id` ....... ** {len(com_id)} **", flush=True)
for i, (id_, v) in enumerate(com_id):
    print(f"      #{id_:32} aria-pressed=\"{v}\"", flush=True)
print(f"    ** {sem_id} sem `id` ** (*que a sonda do DOM nao alcanca por id*)", flush=True)

# ===========================================================================
# 2. NO NAVEGADOR — *a cor nos DOIS estados*
# ===========================================================================
print(f"\n  === 2. e no navegador, a cor nos DOIS estados ===", flush=True)

alvo = None
alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=15).read())
for t in alvos:
    if "4173" in (t.get("url") or ""):
        alvo = t
        break

if not alvo:
    print("    ** nao ha aba do Roquetify aberta no 9222 **", flush=True)
    print("    (a sonda abre uma)", flush=True)

if not alvo:
    abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/home', safe='')}"
    req = urllib.request.Request(abrir, method="PUT")
    alvo = json.loads(urllib.request.urlopen(req, timeout=15).read())
    alvo_id = alvo.get("id")
else:
    alvo_id = None

ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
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
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

# ***A MEDIDA: *leio a cor com o `aria-pressed` como esta, *e depois com ele trocado.***
# *E o CSS reage sozinho, *porque um `[aria-pressed="true"]` e um seletor.*
# ===========================================================================
# O `#195` — *o `**` é decoração de Markdown, e NÃO existe em JavaScript*
# ===========================================================================
# ***MEDIDO em 23/10/2026:***
#
#     "   out.push({ id: id, original: original,"
#     "     comoEsta: comoEsta, trocado: trocado,"
#     "     ** muda: comoEsta !== trocado ** });"      <<< ** SyntaxError **
#
# > ### ***"E e a **QUARTA** vez hoje que a citacao me morde: *o `#85` (o heredoc do
# > ### PowerShell), *o `#138` (o `'''` dentro do `f'''`), *o `#187` (o
# > ### `Set-Content -Encoding`), *e agora o `**` DENTRO do JavaScript."***
#
# > ### ***"E a regra que faltava escrever: *o `**` e decoracao de **Markdown**, *e
# > ### **nao existe** em JavaScript. *Dentro de codigo, e lixo."***
# ===========================================================================
MEDIR = (
    "(function(ids){"
    " var out = [];"
    " ids.forEach(function(id){"
    "   var e = document.getElementById(id);"
    "   if (!e) { out.push({ id: id, erro: 'nao existe no DOM' }); return; }"
    "   var original = e.getAttribute('aria-pressed');"
    "   function ler(){ var cs = getComputedStyle(e);"
    "     return cs.color + '  |  ' + cs.backgroundColor + '  |  ' + cs.opacity; }"
    "   var comoEsta = ler();"
    "   e.setAttribute('aria-pressed', original === 'true' ? 'false' : 'true');"
    "   var trocado = ler();"
    "   e.setAttribute('aria-pressed', original);"
    "   out.push({ id: id, original: original,"
    "     comoEsta: comoEsta, trocado: trocado,"
    "     muda: comoEsta !== trocado });"
    " });"
    " return JSON.stringify(out);"
    " })"
)

ids = [i for i, _ in com_id]
r = ev(f"({MEDIR})({json.dumps(ids)})")
if r and r.startswith("["):
    itens = json.loads(r)
    mudam = [i for i in itens if i.get("muda")]
    nao_mudam = [i for i in itens if "muda" in i and not i["muda"]]
    erros = [i for i in itens if i.get("erro")]

    for i in itens:
        if i.get("erro"):
            print(f"    #{i['id']:30} ** {i['erro']} **", flush=True)
        elif i["muda"]:
            print(f"    #{i['id']:30} ** MUDA **  ({i['original']})", flush=True)
        else:
            print(f"    #{i['id']:30} ** NAO MUDA NADA **  <<< o defeito", flush=True)

    print(flush=True)
    print(f"    ** {len(mudam)} mudam · {len(nao_mudam)} NAO mudam · {len(erros)} nao existem **", flush=True)
else:
    print(f"    {r}", flush=True)

ws.close()
if alvo_id:
    try:
        urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
        print("\n  e a aba foi FECHADA.", flush=True)
    except Exception:
        pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - eu troco o `aria-pressed` pelo DOM: *isso prova a REGRA de CSS,", flush=True)
print("      e NAO prova que o `app.js` o escreve quando o usuario clica", flush=True)
print("    - ** e um botao pode mudar a cor por outra razao (classe, `hidden`)**", flush=True)
print("    - a tela `#/home` pode nao ter todos os botoes visiveis", flush=True)
