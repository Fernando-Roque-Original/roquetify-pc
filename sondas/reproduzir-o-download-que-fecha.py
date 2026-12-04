"""O DOWNLOAD QUE FECHA O APP - reproduzido, com o log do processo principal.

O QUE O OPERADOR DISSE, e ele repetiu
=============================================================================
    "ao clicar em baixar musica do app electron ele feixou"
    "o app tbm fecha se clicar em dowload"

O QUE JA SE SABE
=============================================================================
**O handler `roquetify:salvar-download` (main.mjs:210-277) tem TRES guardas e
TODO o corpo em `try/catch` que DEVOLVE erro.** *Ele nao pode derrubar o app.*

**E o log de antes tinha:**

    [proxy] yTAbbQeAsLQ corpo interrompido
    QUATRO requisicoes de 4,8 MB (~19 MB)

**MEDIDO agora, no log do processo principal:**

    [proxy] jLw_GvqLeXQ bytes=0-3334877 :: HTTP 206

*Uma resposta PARCIAL (`206`) de 3,3 MB.* ***O proxy entrega o audio em pedacos —
e o download pede o arquivo inteiro.***

O QUE ESTA SONDA FAZ
=============================================================================
    1. anota o PID e o estado do app ANTES
    2. aciona o `#player-download` PELA SONDA
    3. espera, e verifica se o app AINDA ESTA VIVO
    4. e le o log do processo principal

**A PROVA NEGATIVA:** *ela imprime o PID antes e depois.*
*"O app fechou" e uma frase que so vale com o PID — *o `innerHeight` falhando
tambem parece "fechou".*
"""

import io
import json
import os
import subprocess
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"
LOG_ERR = os.path.join(os.environ.get("TEMP", "."), "electron-err.log")
LOG_OUT = os.path.join(os.environ.get("TEMP", "."), "electron-out.log")


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=25, max_size=80 * 1024 * 1024,
                                    suppress_origin=True)
        self.n, self.resp, self.morto = 0, {}, False
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                self.morto = True
                return
            if "id" in m:
                self.resp[m["id"]] = m

    def cmd(self, metodo, **params):
        self.n += 1
        i = self.n
        try:
            self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        except Exception:
            self.morto = True
            return {}
        t0 = time.time()
        while time.time() - t0 < 10:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr, await_p=False):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     awaitPromise=await_p, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            partes = [str(ex.get("text") or "")]
            if ex.get("exception"):
                partes.append(str(ex["exception"].get("description") or ""))
            return "** " + " | ".join(p for p in partes if p)[:200]
        return (res.get("result") or {}).get("value")


def pids_do_electron():
    try:
        r = subprocess.run(["powershell", "-NoProfile", "-Command",
                            "(Get-Process -Name electron -ErrorAction SilentlyContinue).Id -join ','"],
                           capture_output=True, text=True, timeout=20)
        return [p for p in (r.stdout or "").strip().split(",") if p.strip()]
    except Exception:
        return []


def ler_log(caminho, n=40):
    try:
        linhas = io.open(caminho, encoding="utf-8", errors="replace").read().splitlines()
        return linhas[-n:]
    except FileNotFoundError:
        return []


def main():
    print("=" * 78)
    print("  O DOWNLOAD QUE FECHA O APP — com o log do processo principal")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos
                 if a.get("type") == "page" and "sw.js" not in a.get("url", "")), None)
    if not alvo:
        print("  ** sem pagina na 9333 — o app nao esta de pe")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    for _ in range(25):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.6)
    print("  instrumento ok")

    # **o estado ANTES, e o PID**
    antes_pids = pids_do_electron()
    antes_estado = c.ev("innerWidth + 'x' + innerHeight")
    tam_log = len(ler_log(LOG_ERR, 99999))
    print(f"  ANTES: pids={len(antes_pids)}  janela={antes_estado}  linhas-no-log={tam_log}")
    print()

    # **o botao certo: `#player-download`**
    tem = c.ev("!!document.getElementById('player-download')")
    print(f"  o `#player-download` existe? {tem}")
    if tem is not True:
        print("  ** nao achei o botao — nao concluo")
        c.ws.close()
        return 1

    print("  --- clicando em BAIXAR ---")
    c.ev("(function(){ document.getElementById('player-download').click(); return 1; })()")
    print("    clicado")
    print()

    # **e acompanha: a cada 2s, por 20s**
    for i in range(10):
        time.sleep(2)
        vivo = c.ev("1+1")
        if c.morto or vivo != 2:
            print(f"    [{2*(i+1):2}s] ** A CONEXAO CAIU — o app fechou **")
            break
        estado = c.ev("document.getElementById('player-download').dataset.state || "
                      "document.getElementById('player-download').getAttribute('aria-label') || '?'")
        print(f"    [{2*(i+1):2}s] vivo, o botao diz: {estado}")
    print()

    depois_pids = pids_do_electron()
    agora = None if c.morto else c.ev("innerWidth + 'x' + innerHeight")
    print(f"  DEPOIS: pids={len(depois_pids)}  janela={agora}")
    if len(depois_pids) < len(antes_pids):
        print(f"  ** O APP FECHOU (ou perdeu processo): {len(antes_pids)} -> {len(depois_pids)} **")
    elif agora is None:
        print("  ** A PAGINA NAO RESPONDE, mas o processo vive — e outra coisa **")
    else:
        print("  >>> O APP CONTINUOU VIVO.")
    print()

    # **e o log, que e o que o operador pediu**
    print("  --- o LOG do processo principal (as ultimas linhas) ---")
    for linha in ler_log(LOG_ERR, 35):
        print(f"    {linha}")
    print()
    print("  --- a saida padrao ---")
    for linha in ler_log(LOG_OUT, 20):
        print(f"    {linha}")
    print()
    print("=" * 78)
    try:
        c.ws.close()
    except Exception:
        pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
