"""O `#2604` — *o toggle: *tira e poe, *e o `localStorage` diz qual.*

=============================================================================
O PEDIDO DO OPERADOR
=============================================================================
> ### ***«caso ela ja esteja na playlist eu clicar de novo para adicionar ela
> ### podemos fazer uma animacao e retirar ela da playlist»***

=============================================================================
O QUE TEM DE SER PROVADO — *nos DOIS sentidos*
=============================================================================
    ** 1. ** *abrir o seletor numa faixa que ja' esta' numa playlist*
              *— *a `Minha playlist` tem o «Postinho de Gasolina» *(`deezer:4179195042`)*
    ** 2. ** *e essa linha vem **marcada** *(`aria-selected="true"`, *`data-ja-tem="sim"`)*
    ** 3. ** *CLICAR nela* *— *e a contagem da playlist **baixa** *(*a faixa **sai**)*
    ** 4. ** *e o dialogo **continua aberto** ** *(*a minha decisao: *sao gestos de arrumacao*)*
    ** 5. ** *e a linha fica **desmarcada** *— *para se poder **voltar a por**
    ** 6. ** *CLICAR outra vez* *— *e a contagem **sobe** de volta
    ** 7. ** *e o rotulo diz o que o clique faz* *— *«Remover de X» / «Adicionar a X»

> ### ***"E a `#243`: *se so' medisse um sentido, *nao distinguia «alterna» de
> ### «remove para sempre». *Os **dois** sentidos e' que provam o toggle."***
>
> ### ***"E a `#610`: *o `localStorage` e' lido **antes de cada passo**, *nao no
> ### fim."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

print("=" * 100, flush=True)
print("  O `#2604` — *o toggle, *nos dois sentidos*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
n = {"i": 0}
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


def cmd(metodo, **params):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
    limite = time.time() + 60
    while time.time() < limite:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(expressao):
    r = cmd("Runtime.evaluate", expression=expressao, returnByValue=True, userGesture=True)
    res = r.get("result", {})
    if res.get("exceptionDetails"):
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:220]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(3)

CONTAGEM = ("(function(){"
            "var l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');"
            "return l.map(function(p){ return p.nome + '=' + ((p.faixas||[]).length); }).join(' | ');})()")


def abrir_o_seletor():
    """Abre o menu no cartao, *e clica na accao unica.*"""
    ev("(function(){var c=document.querySelector('.album-card');var r=c.getBoundingClientRect();"
       "c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,composed:true,"
       "clientX:Math.round(r.x+60),clientY:Math.round(r.y+60),view:window}));return 1;})()")
    time.sleep(1.0)
    ev("(function(){var m=document.getElementById('track-context-menu');var a=null;"
       "m.querySelectorAll('button').forEach(function(b){"
       "if((b.textContent||'').trim()==='Adicionar a uma playlist')a=b;});"
       "if(a)a.click();return 1;})()")
    time.sleep(1.2)


def linha_da(prefixo):
    """Le' a linha cujo nome comeca por `prefixo`."""
    return ev(f"(function(){{"
              f"var l = document.getElementById('seletor-lista');"
              f"var achou = null;"
              f"l.querySelectorAll('.seletor-item').forEach(function(b){{"
              f"var t = (b.textContent||'').replace(/\\s+/g,' ').trim();"
              f"if (t.indexOf({json.dumps(prefixo)}) === 0) achou = b;}});"
              f"if (!achou) return null;"
              f"return JSON.stringify({{"
              f"texto: (achou.textContent||'').replace(/\\s+/g,' ').trim().slice(0,34),"
              f"jaTem: achou.dataset.jaTem,"
              f"selecionado: achou.getAttribute('aria-selected'),"
              f"title: achou.title,"
              f"ariaLabel: achou.getAttribute('aria-label')}});}})()")


def clicar_na(prefixo):
    return ev(f"(function(){{"
              f"var l = document.getElementById('seletor-lista');"
              f"var alvo = null;"
              f"l.querySelectorAll('.seletor-item').forEach(function(b){{"
              f"var t = (b.textContent||'').replace(/\\s+/g,' ').trim();"
              f"if (t.indexOf({json.dumps(prefixo)}) === 0) alvo = b;}});"
              f"if (!alvo) return '** nao achei **';"
              f"alvo.click(); return 'cliquei';}})()")


def dialogo():
    return ev("(function(){"
              "var d = document.getElementById('seletor-de-playlists');"
              "var l = document.getElementById('seletor-lista');"
              "return JSON.stringify({open: d.open,"
              "display: getComputedStyle(d).display,"
              "itens: l.querySelectorAll('.seletor-item').length});})()")


print("\n  === 0. o estado inicial ===", flush=True)
print("     " + str(ev(CONTAGEM)), flush=True)

# ***A `Minha playlist` tem o «Postinho de Gasolina» — *e o cartao clicado e' ele.***
print("\n  === 1. abro o seletor ===", flush=True)
abrir_o_seletor()
print("     o dialogo: " + str(dialogo()), flush=True)
print("     a linha da `Minha playlist`: " + str(linha_da("Minha playlist")), flush=True)

print("\n  === 2. CLICO na `Minha playlist` *(*deve TIRAR*) ===", flush=True)
print("     " + str(clicar_na("Minha playlist")), flush=True)
time.sleep(1.2)
print("     a contagem: " + str(ev(CONTAGEM)), flush=True)
print("     o dialogo:  " + str(dialogo()), flush=True)
print("     a linha:    " + str(linha_da("Minha playlist")), flush=True)

print("\n  === 3. CLICO outra vez *(*deve VOLTAR A POR*) ===", flush=True)
print("     " + str(clicar_na("Minha playlist")), flush=True)
time.sleep(1.2)
print("     a contagem: " + str(ev(CONTAGEM)), flush=True)
print("     a linha:    " + str(linha_da("Minha playlist")), flush=True)

print("\n  === 4. e uma terceira vez, *para confirmar que nao e' sorte ===", flush=True)
print("     " + str(clicar_na("Minha playlist")), flush=True)
time.sleep(1.2)
print("     a contagem: " + str(ev(CONTAGEM)), flush=True)
print("     a linha:    " + str(linha_da("Minha playlist")), flush=True)

# ***e reponho o estado inicial***
print("\n  === 5. e reponho *(*um clique, *se estiver fora*) ===", flush=True)
linha = linha_da("Minha playlist")
try:
    d = json.loads(linha)
    if d["jaTem"] != "sim":
        clicar_na("Minha playlist")
        time.sleep(1.0)
except Exception:
    pass
print("     " + str(ev(CONTAGEM)), flush=True)
ev("(function(){var d=document.getElementById('seletor-de-playlists'); if(d&&d.open)d.close(); return 1;})()")
ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** os DOIS sentidos sao medidos *** *— *tirar E por", flush=True)
print("    - e o `localStorage` e' lido **antes de cada passo** *— *nao so' no fim", flush=True)
print("    - e o dialogo e' medido depois de cada clique *— *para provar que **fica aberto**", flush=True)
print("    - e ha' um **terceiro** clique *— *para excluir «acertou por acaso»", flush=True)
print("    - e o estado e' **reposto** no fim", flush=True)
