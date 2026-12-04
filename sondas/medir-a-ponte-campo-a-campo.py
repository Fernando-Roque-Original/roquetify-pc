"""A PONTE, CAMPO POR CAMPO - com um retorno que NAO engole `undefined`.

O QUE A CONSULTA ANTERIOR DEVOLVEU
=============================================================================
    a conexao devolve valor? 2       <- o instrumento funciona
    resposta: {}

**`{}` tem DUAS leituras, e elas sao opostas:**

    A) `window.roquetifyDesktop` e `undefined`  -> a ponte NAO EXISTE
    B) a ponte existe, SEM o `setMiniPlayer`    -> a ponte existe e esta INCOMPLETA

*E o `JSON.stringify` de um objeto cujos valores sao `undefined` devolve `{}` —
**entao ele nao distingue A de B.***

O QUE ESTA FAZ
=============================================================================
**Devolve STRINGS, e nao um objeto.** *Assim `undefined` vira `"undefined"`, e
nao desaparece.*

E ela cobre os **quatro** lugares onde a verdade pode estar:

    1. o `window` do RENDERER  ......... o contexto onde o app.js roda
    2. o `preload.cjs` no disco  ....... o que ele DEVERIA expor
    3. o `main.mjs` no disco  .......... o que ele registra no ipcMain
    4. e o `contextIsolation` .......... se o preload roda ISOLADO do renderer
"""

import io
import json
import os
import re
import sys
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# **strings, e nao objeto** - o `undefined` nao pode desaparecer
JS_STRINGS = """() => {
  const d = window.roquetifyDesktop;
  return [
    "typeof window.roquetifyDesktop = " + typeof d,
    "d === undefined = " + (d === undefined),
    "d === null = " + (d === null),
    "Object.keys(d).length = " + (d ? Object.keys(d).length : "n/a"),
    "metodos = " + (d ? JSON.stringify(Object.keys(d)) : "n/a"),
    "typeof d.setMiniPlayer = " + (d ? typeof d.setMiniPlayer : "n/a"),
    "chaves no window que citam roquetify = " +
      JSON.stringify(Object.keys(window).filter((k) => /roquetify/i.test(k))),
    "electron no userAgent = " + /Electron/.test(navigator.userAgent),
    "contextIsolation = " + (typeof process !== "undefined" ? "process EXPOSTO" : "sem process"),
  ].join("\\n");
}"""


def cmd(ws, seq, metodo, **params):
    seq[0] += 1
    ws.send(json.dumps({"id": seq[0], "method": metodo, "params": params}))
    while True:
        m = json.loads(ws.recv())
        if m.get("id") == seq[0]:
            return m


def avaliar(ws, seq, expr, await_p=False):
    r = cmd(ws, seq, "Runtime.evaluate", expression=expr, returnByValue=True,
            awaitPromise=await_p, userGesture=True)
    res = r.get("result") or {}
    return ((res.get("result") or {}).get("value"), res.get("exceptionDetails"))


def main():
    print("=" * 78)
    print("  A PONTE, CAMPO POR CAMPO")
    print("=" * 78)
    print()

    # -----------------------------------------------------------------------
    # 1. o que o RENDERER ve
    # -----------------------------------------------------------------------
    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page" and "41730" in (a.get("url") or "")), None)
    if not alvo:
        print("  ** nenhuma pagina do app na 9333")
        return 1

    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=20,
                           max_size=50 * 1024 * 1024, suppress_origin=True)
    seq = [0]

    v, exc = avaliar(ws, seq, "1+1")
    print(f"  --- 0. a conexao (1+1) --- {v}")
    if v != 2:
        print("  ** a conexao nao devolve valor; nada abaixo vale")
        return 1

    print()
    print("  --- 1. O QUE O RENDERER VE ---")
    v, exc = avaliar(ws, seq, JS_STRINGS)
    if exc:
        print(f"    ** excecao: {str(exc.get('text'))[:100]}")
    for linha in (v or "(sem resposta)").split("\n"):
        print(f"    {linha}")

    # -----------------------------------------------------------------------
    # 2. o preload.cjs no disco
    # -----------------------------------------------------------------------
    print()
    print("  --- 2. O `preload.cjs` NO DISCO (o que ele DEVERIA expor) ---")
    p = os.path.join(APP, "electron", "preload.cjs")
    if not os.path.exists(p):
        print("    ** nao existe")
    else:
        t = io.open(p, encoding="utf-8", errors="replace").read()
        print(f"    {len(t)} bytes")
        for m in re.finditer(r"contextBridge\.exposeInMainWorld\(\s*['\"]([^'\"]+)['\"]\s*,\s*\{?", t):
            print(f"    expoe no mundo: `{m.group(1)}`")
        # **e os metodos que ele poe la**
        metodos = re.findall(r"^\s{2,}(\w+)\s*[:(]", t, re.M)
        print(f"    metodos declarados: {', '.join(dict.fromkeys(metodos))[:200]}")
        for alvo_txt in ("setMiniPlayer", "isMiniPlayer", "miniPlayer"):
            print(f"    cita `{alvo_txt}`? {alvo_txt in t}")

    # -----------------------------------------------------------------------
    # 3. o main.mjs no disco
    # -----------------------------------------------------------------------
    print()
    print("  --- 3. O `main.mjs` NO DISCO (o que ele registra) ---")
    m = os.path.join(APP, "electron", "main.mjs")
    t2 = io.open(m, encoding="utf-8", errors="replace").read()
    for m2 in re.finditer(r"ipcMain\.(handle|on)\(\s*['\"]([^'\"]+)['\"]", t2):
        print(f"    ipcMain.{m2.group(1)}('{m2.group(2)}')")
    print(f"    cita `setMiniPlayer`? {'setMiniPlayer' in t2}")
    print(f"    cita `preload`? {'preload' in t2}")
    for m3 in re.finditer(r"preload:\s*([^,\n]+)", t2):
        print(f"    preload apontado para: {m3.group(1).strip()}")
    for m4 in re.finditer(r"(sandbox|contextIsolation):\s*(\w+)", t2):
        print(f"    {m4.group(1)}: {m4.group(2)}")

    print()
    print("=" * 78)
    ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
