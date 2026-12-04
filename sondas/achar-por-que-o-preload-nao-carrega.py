"""POR QUE O PRELOAD NAO CARREGA - o console do Electron, lido pelo CDP.

O QUE EU JA SEI (medido)
=============================================================================
    window.roquetifyDesktop ......... undefined        <- no RENDERER
    preload.cjs ..................... 3.229 bytes, expoe `roquetifyDesktop`
                                       com `setMiniPlayer`  <- NO DISCO
    main.mjs ........................ ipcMain.handle('roquetify:set-mini-player')
                                       preload: join(here, "preload.cjs")
                                       sandbox: true · contextIsolation: true

**A ponte esta correta nos DOIS lados e nao aparece no renderer.**

> *O cofre ja registrou o mesmo sintoma UMA VEZ: `preload.mjs` →*
> *`SyntaxError: Cannot use import statement outside a module` sob `sandbox: true`.*

**E o `preload.cjs` tem um `require` de ARQUIVO na linha 30:**

    const { version } = require("../package.json");

*O comentario do arquivo diz "o `require` resolve porque o preload.cjs e
CommonJS" — **mas isso e uma suposicao escrita como se fosse fato**.*

O QUE ESTA SONDA FAZ
=============================================================================
**Ela escuta o console do Electron.** *O erro do preload e impresso pelo processo
principal, e o CDP o repassa como evento.*

    1. `Runtime.enable` + `Log.enable`  -> captura os eventos
    2. recarrega a pagina (`Page.reload`) -> **forca o preload a rodar de novo**
    3. e le tudo o que chegar, filtrando por `preload` / `Unable to load`

**A PROVA NEGATIVA:** *ela tambem escuta o console de um **reload normal**.*
*Se nada sobre preload aparecer, ela diz isso — e nao conclui.*

**E ela confirma a versao do Electron** - *porque o `preload.cjs` diz "Electron 44+"
no cabecalho, e isso pode nao ser verdade.*
"""

import json
import sys
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"


def main():
    print("=" * 78)
    print("  POR QUE O PRELOAD NAO CARREGA - o console do Electron")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** nenhuma pagina na 9333")
        return 1

    # **a versao do Electron, pelo proprio CDP**
    try:
        v = json.loads(urllib.request.urlopen(f"{CDP}/json/version", timeout=8).read())
        print(f"  Browser : {v.get('Browser')}")
        print(f"  UA      : {v.get('User-Agent', '')[:90]}")
    except Exception as e:
        print(f"  ** version falhou: {e}")

    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=25,
                           max_size=50 * 1024 * 1024, suppress_origin=True)
    seq = [0]
    eventos = []

    import threading
    def ler():
        while True:
            try:
                m = json.loads(ws.recv())
            except Exception:
                return
            mt = m.get("method")
            if mt in ("Runtime.consoleAPICalled", "Log.entryAdded",
                      "Runtime.exceptionThrown"):
                eventos.append(m)

    t = threading.Thread(target=ler, daemon=True)
    t.start()

    def cmd(metodo, **params):
        seq[0] += 1
        ws.send(json.dumps({"id": seq[0], "method": metodo, "params": params}))
        while True:
            m = json.loads(ws.recv())
            if m.get("id") == seq[0]:
                return m

    cmd("Runtime.enable")
    cmd("Log.enable")
    cmd("Page.enable")

    print()
    print("  recarregando a pagina (forca o preload a rodar de novo)...")
    cmd("Page.reload", ignoreCache=True)
    import time
    time.sleep(6)

    print(f"  eventos capturados: {len(eventos)}")
    print()

    # **filtra o que interessa**
    achou_preload = False
    for e in eventos:
        mt = e.get("method")
        p = e.get("params", {})
        texto = ""
        if mt == "Runtime.consoleAPICalled":
            texto = " ".join(str(a.get("value", a.get("description", "")))
                             for a in p.get("args", []))[:300]
            fonte = p.get("type")
        elif mt == "Log.entryAdded":
            texto = (p.get("entry", {}).get("text") or "")[:300]
            fonte = p.get("entry", {}).get("source")
        elif mt == "Runtime.exceptionThrown":
            texto = str(p.get("exceptionDetails", {}).get("text"))[:300]
            fonte = "exception"
        else:
            continue

        interessa = any(k in texto.lower() for k in
                        ("preload", "unable to load", "cannot use import",
                         "roquetify", "sandbox", "contextbridge", "require"))
        marca = "  <<< ***" if interessa else ""
        if interessa:
            achou_preload = True
        print(f"    [{fonte}] {texto}{marca}")

    print()
    print("=" * 78)
    if achou_preload:
        print(">>> O CONSOLE DISSE O MOTIVO. *A linha marcada e a causa.*")
    else:
        print(">>> NADA SOBRE O PRELOAD no console do renderer.")
        print("    *Isso NAO prova que ele carregou — o erro e do processo")
        print("    PRINCIPAL, e pode nao chegar ao renderer.*")
        print()
        print("    O caminho certo entao e ler o STDERR do Electron,")
        print("    subindo-o com a saida capturada de verdade.")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
