"""A PREFERENCIA DA LETRA - o ciclo dos tres estados, medido na tela.

O CICLO, e o que cada passo tem de provar
=============================================================================
    auto  -> "Letra: sob demanda"    a letra da vitrine VISIVEL
    sempre-> "Letra: sempre"          a letra da vitrine VISIVEL
    nunca -> "Letra: desligada"       a letra da vitrine ESCONDIDA

**A PROVA NEGATIVA:** *ela le o `localStorage` **e** o efeito na vitrine a cada
passo.* *Se o modo mudar e o efeito nao, ela diz **PRESO** — *que foi o defeito
que eu criei ao chamar `vitrine?.mostrarLetra?.()` num metodo que nao existia.*
"""

import io
import json
import os
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CDP = "http://127.0.0.1:9333"
EXPR_PATH = os.path.join(APP, "sondas", "_expr-a-preferencia-da-letra.js")


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=25, max_size=60 * 1024 * 1024,
                                    suppress_origin=True)
        self.n, self.resp = 0, {}
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m

    def cmd(self, metodo, **params):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 15:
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
            return "** " + " | ".join(p for p in partes if p)[:300]
        return (res.get("result") or {}).get("value")


TIRAR_DO_NUNCA = """(function(){
  try { localStorage.removeItem('roquetify:letra:v1'); } catch(e) {}
  return 'limpo';
})()"""


def main():
    print("=" * 78)
    print("  A PREFERENCIA DA LETRA — o ciclo dos tres estados")
    print("=" * 78)
    print()

    expr = io.open(EXPR_PATH, encoding="utf-8", errors="replace").read()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos
                 if a.get("type") == "page" and "sw.js" not in a.get("url", "")), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    for _ in range(25):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.6)
    else:
        print("  ** instrumento nao respondeu")
        return 1
    print("  instrumento ok")

    # **limpa a preferencia e recarrega, para o ciclo comecar de `auto`**
    c.ev(TIRAR_DO_NUNCA)
    c.cmd("Page.reload", ignoreCache=True)
    for _ in range(35):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.8)
    time.sleep(2.5)
    print("  recarregado com a preferencia limpa")
    print()

    # **abre a vitrine, para a letra dela ser mensuravel**
    for _ in range(3):
        aberta = c.ev("(function(){var v=document.getElementById('vitrine');"
                      " if(!v) return false; var r=v.getBoundingClientRect();"
                      " return (!v.hidden && r.width>0) ? true : false;})()")
        if aberta is True:
            break
        c.ev("(function(){var b=document.getElementById('vitrine-toggle'); if(b) b.click(); return 1;})()")
        time.sleep(2)
    print(f"  a vitrine: {'aberta' if aberta is True else 'FECHADA'}")
    print()

    for passo in range(3):
        print(f"  --- passo {passo + 1} ---")
        for linha in str(c.ev(expr)).split("\n"):
            print(f"    {linha}")
        print()
        if passo < 2:
            c.ev("(function(){var b=document.getElementById('lyrics-toggle'); if(b) b.click(); return 1;})()")
            time.sleep(1.5)

    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
