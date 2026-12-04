"""A PONTE E A PASTA — *o resumo diz `0`, e a pasta tem `2` ficheiros.*

=============================================================================
E O `#1575` — *um defeito medido, e real*
=============================================================================
***MEDIDO na ronda 147, na tela:***

    `#offline-summary` .... « ** `1` na cache · `3.4` MB · `0` em arquivo em Downloads ** »
    `#library-summary` .... «Nenhuma faixa salva.»

***E no disco, na pasta que o codigo diz (`app.js` L181):***

    `C:\\Users\\ferna\\AppData\\Roaming\\Roquetify\\Downloads`
       `Djonga - MELHOR-QUE-ONTEM [3268059091].m4a` ....... `3.25` MB
       `Joao-Gustavo-e-Murilo - Postinho-de-Gasolina […].webm`  `2.33` MB

> ### ***"E o `#1575`: *a pasta tem **`2`** ficheiros — *e o resumo diz **`0`**."***

=============================================================================
E O `#1581` — *o meu erro de busca, e a licao*
=============================================================================
***Na ronda 147 procurei a ponte por CINCO nomes*** — *`roquetify`, `electronAPI`,
`roquetifyAPI`, `ponte`, `api`* — *e concluí «sem ponte exposta».*

> ### ***"E o `#1581`: *e é o `#101` pela TRIGESIMA-TERCEIRA vez: *procurei cinco
> ### nomes *e o **sexto** era o certo — *o `roquetifyDesktop` (`app.js` L817)."***

=============================================================================
O QUE ESTA SONDA MEDE — *e por esta ordem*
=============================================================================
1. ** a ponte ** *— `typeof window.roquetifyDesktop`, *e as suas chaves*
2. ** o que ela devolve ** *— `listarDownloads()` cru, *sem interpretacao*
3. ** e o resumo ** *— o `#offline-summary`, *tal como aparece na tela*

***E a prova negativa:*** *esta sonda **nao** julga se o resumo deve ou nao mexer —
*compara **o que a pasta tem** com **o que o resumo diz**.
"""
import json
import os
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")

print("=" * 100, flush=True)
print("  A PONTE E A PASTA — *o que a pasta tem, e o que o resumo diz*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# A. O DISCO — *lido do sistema, nao do app*
# ===========================================================================
PASTA = os.path.join(os.environ.get("APPDATA", ""), "Roquetify", "Downloads")
print("\n  === A. a PASTA, lida do disco (nao do app) ===", flush=True)
print(f"    {PASTA}", flush=True)
no_disco = []
if os.path.isdir(PASTA):
    for nome in sorted(os.listdir(PASTA)):
        caminho = os.path.join(PASTA, nome)
        if os.path.isfile(caminho):
            no_disco.append((nome, os.path.getsize(caminho)))
    for nome, tamanho in no_disco:
        print(f"      {nome}   ({tamanho / 1048576:.2f} MB)", flush=True)
    print(f"    ** {len(no_disco)} ficheiro(s) **", flush=True)
else:
    print("    ** a pasta NAO existe **", flush=True)

# ===========================================================================
# B. A PONTE E O RESUMO — *lidos do app*
# ===========================================================================
alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
pagina = [a for a in alvos if a.get("type") == "page"][0]
ws = create_connection(pagina["webSocketDebuggerUrl"], timeout=45,
                       max_size=8 * 1024 * 1024, suppress_origin=True)


def ev(expressao, i, espera=30, await_promise=False):
    params = {"expression": expressao, "returnByValue": True, "userGesture": True}
    if await_promise:
        params["awaitPromise"] = True
    ws.send(json.dumps({"id": i, "method": "Runtime.evaluate", "params": params}))
    limite = time.time() + espera
    while time.time() < limite:
        m = json.loads(ws.recv())
        if m.get("id") == i:
            r = m.get("result", {})
            if r.get("exceptionDetails"):
                return "** EXCECAO: " + str(r["exceptionDetails"].get("text"))[:200]
            return (r.get("result", {}) or {}).get("value")
    return None


print("\n  === B. a PONTE — `window.roquetifyDesktop` ===", flush=True)
ponte = ev("""(function(){
  var p = window.roquetifyDesktop;
  if (!p) return JSON.stringify({existe: false});
  return JSON.stringify({existe: true, chaves: Object.keys(p).slice(0, 20),
    temListar: typeof p.listarDownloads});
})()""", 1)
print(f"    {ponte}", flush=True)

print("\n  === C. o que a ponte DEVOLVE ===", flush=True)
devolve = ev("""(function(){
  var p = window.roquetifyDesktop;
  if (!p || typeof p.listarDownloads !== 'function') return 'sem listarDownloads';
  return p.listarDownloads()
    .then(function(r){ return JSON.stringify(r).slice(0, 500); })
    .catch(function(e){ return '** ERRO: ' + e.message; });
})()""", 2, await_promise=True)
print(f"    {devolve}", flush=True)

print("\n  === D. o RESUMO, tal como aparece ===", flush=True)
resumo = ev("""(function(){
  var e = document.getElementById('offline-summary');
  var l = document.getElementById('library-summary');
  return JSON.stringify({offline: e ? e.textContent.trim() : null,
                         library: l ? l.textContent.trim() : null});
})()""", 3)
print(f"    {resumo}", flush=True)

# ===========================================================================
# E. A COMPARACAO — *e é isto que a sonda serve para dizer*
# ===========================================================================
print("\n  === E. a comparacao ===", flush=True)
print(f"    ** a pasta tem ......... {len(no_disco)} ficheiro(s) **", flush=True)
try:
    d = json.loads(resumo or "{}")
    texto = d.get("offline") or ""
    print(f"    ** e o resumo diz ...... «{texto}» **", flush=True)
    numeros = [int(p) for p in __import__("re").findall(r"\b(\d+)\b", texto)]
    print(f"    ** os numeros do resumo: {numeros} **", flush=True)
except Exception as e:
    print(f"    ** nao deu para comparar: {e}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga se o resumo DEVE mexer: *compara os dois lados ***", flush=True)
print("    - e ** NAO le a `CacheStorage`** *— *so a pasta e o resumo*", flush=True)
print("    - e se a pasta nao existir, *diz «nao existe»* *e nao «0 ficheiros»*", flush=True)
print("    - e ** a ponte so é lida pelo nome certo ** (`roquetifyDesktop`), *que é o do codigo*", flush=True)

ws.close()
