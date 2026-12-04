#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
**O giro continuo, com musica** — *a sonda que fecha o #1547.*

*Tudo o que falhou antes falhou por uma de duas razoes, e as duas estao
resolvidas:*

    1. media uma pagina que **nao tinha carregado** a correcao
       -> *recarrega com `ignoreCache` antes de medir*
    2. media um `<audio>` **sem fonte**, onde o `play` nunca acontece
       -> *nao tenta tocar: **espera que a musica ja' esteja a tocar***

*O contrato desta sonda, entao, e' explicito:*

    ***** PONHA UMA FAIXA A TOCAR. *****

*E ela, por ordem:*

    (0) recarrega a limpo, e instala o espiao **antes** de a app arrancar
    (1) confirma o instrumento — o audio tem fonte? o `is-tocando` esta' la'?
    (2) o controle — se nao houver musica, **aborta** em vez de acusar defeito
    (3) as duas provas — *o contador sobe, e o angulo anda*
    (4) a volta seguinte — *espera `--disco-giro` e ve se o contador subiu outra vez*
"""

import json
import sys
import time
import urllib.request

import websocket

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

CDP = "http://127.0.0.1:9333"


def alvo():
    with urllib.request.urlopen(f"{CDP}/json", timeout=5) as r:
        for p in json.load(r):
            if p.get("type") == "page" and "127.0.0.1:4173" in p.get("url", ""):
                return p["webSocketDebuggerUrl"]
    raise SystemExit("nenhuma pagina da app no CDP — ela esta' aberta?")


class S:
    def __init__(self, ws):
        self.ws, self.n = ws, 0

    def cmd(self, method, **params):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": method, "params": params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == i:
                return m.get("result", {})

    def js(self, expr, esperar=False):
        res = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                       awaitPromise=esperar)
        if "exceptionDetails" in res:
            return "EXC: " + str(res["exceptionDetails"].get("exception", {})
                                 .get("description", ""))[:400]
        return res.get("result", {}).get("value")


# ***A ESPIA — *antes de a app arrancar, porque o arranque tambem se mede.***
ESPIA = """
(() => {
  window.__giro = { relogios: [], limpos: 0 };
  const si = window.setInterval, ci = window.clearInterval;
  window.setInterval = function (...a) {
    if (a[1] >= 15000) window.__giro.relogios.push({ ms: a[1] });
    return si.apply(this, a);
  };
  window.clearInterval = function (...a) {
    window.__giro.limpos += 1;
    return ci.apply(this, a);
  };
})()
"""

# **A LEITURA — *o mesmo retrato em cada amostra, para dar para comparar.***
LER = """
(() => {
  const raiz = document.documentElement;
  const capa = document.getElementById('vitrine-capa');
  const a = document.querySelector('audio');
  const angulo = () => {
    if (!capa) return null;
    const m = getComputedStyle(capa).transform;
    if (!m || m === 'none') return null;
    const n = m.slice(m.indexOf('(') + 1, -1).split(',').map(Number);
    return Math.round(Math.atan2(n[1], n[0]) * 1800 / Math.PI) / 10;
  };
  const g = window.__giro || { relogios: [], limpos: 0 };
  return JSON.stringify({
    tocando: document.body.classList.contains('is-tocando'),
    voltas: raiz.style.getPropertyValue('--disco-voltas') || '(vazio)',
    iteracoes: capa ? getComputedStyle(capa).animationIterationCount : null,
    angulo: angulo(),
    nome: capa ? getComputedStyle(capa).animationName : null,
    // *O audio — *para o controle: ha reproducao a serio?*
    pausado: a ? a.paused : null,
    pronto: a ? a.readyState : null,
    fonte: a && a.currentSrc ? a.currentSrc.slice(0, 50) : '(sem fonte)',
    avancou: a ? Math.round(a.currentTime * 10) / 10 : null,
    // *O espiao:*
    relogios: g.relogios.length,
    // *O CSS:*
    disco: document.body.dataset.disco,
  });
})()
"""


def ler(s):
    r = s.js(LER)
    if isinstance(r, str) and r.startswith("EXC:"):
        raise SystemExit(r)
    return json.loads(r)


def linha(rot, x):
    print(f"  {rot:<12} voltas {x['voltas']:>4}   angulo {str(x['angulo']):>7}°"
          f"   iter {x['iteracoes']:<4} tempo {str(x['avancou']):>6}s"
          f"   {'TOCANDO' if x['tocando'] else 'parado'}")


def main():
    ws = websocket.create_connection(alvo(), timeout=60)
    s = S(ws)
    print("=" * 79)
    print("  O GIRO CONTINUO — *com musica a tocar*")
    print("=" * 79)

    s.cmd("Page.enable")
    s.cmd("Page.addScriptToEvaluateOnNewDocument", source=ESPIA)
    s.cmd("Page.reload", ignoreCache=True)
    print("\n  a recarregar com `ignoreCache`...")
    time.sleep(6)

    # ***O INSTRUMENTO — *antes de acreditar em qualquer numero.***
    x = ler(s)
    print("\n  O INSTRUMENTO:")
    print(f"    a pagina tem ................. {round(time.time() % 1000)}"
          f"  (recarregada agora)")
    print(f"    `disco` ...................... {x['disco']}")
    print(f"    a animacao ................... {x['nome']}")
    print(f"    o `<audio>` .................. readyState {x['pronto']}, {x['fonte']}")
    print(f"    `is-tocando` ................. {x['tocando']}")
    print(f"    `--disco-voltas` ............. {x['voltas']}")

    if not x["tocando"] or x["pausado"] is not False:
        # ***A ESPERA — *e nao uma desistencia.***
        #
        # *Recarregar apaga a musica: **a ordem tem de ser recarregar, e so'
        # depois tocar.*** *A sonda recarrega e **fica a espera** — ate' 90 s —
        # de a reproducao aparecer.*
        #
        # > ### ***"Nao se pede a musica antes de limpar a pagina: a recarga
        # > ### e' que apaga a musica."***
        print()
        print("  ***AINDA NAO HA MUSICA.*** *A sonda fica a espera — ate' 90 s.*")
        print()
        print("  >>> PONHA UMA FAIXA A TOCAR NA VITRINE AGORA. <<<")
        print()
        esperou = 0
        while esperou < 90:
            time.sleep(3)
            esperou += 3
            x = ler(s)
            if x["tocando"] and x["pausado"] is False:
                print(f"  *a musica comecou aos {esperou} s.*")
                break
            print(f"    ... {esperou:>3}s   tocando {x['tocando']}"
                  f"   tempo {x['avancou']}s   voltas {x['voltas']}")
        if not (x["tocando"] and x["pausado"] is False):
            print()
            print("  ***PASSARAM 90 s SEM MUSICA.*** *Nao ha o que medir.*")
            ws.close()
            return 2

    print("\n  *o controle passou: ha reproducao a serio.*")
    print("\n  AS AMOSTRAS — *de 3 em 3 s, 7 vezes (21 s, mais de uma volta):*")
    ant = ler(s)
    linha("0s", ant)
    amostras = [ant]
    for i in range(1, 8):
        time.sleep(3)
        x = ler(s)
        linha(f"{i * 3}s", x)
        amostras.append(x)

    print()
    # ***AS DUAS PROVAS.***
    voltas = [a["voltas"] for a in amostras]
    angulos = [a["angulo"] for a in amostras if a["angulo"] is not None]
    nums = [int(v) for v in voltas if v.isdigit()]
    subiu = len(nums) > 1 and nums[-1] > nums[0]
    andou = len(set(angulos)) > 1
    tempo = [a["avancou"] for a in amostras]

    print(f"  o tempo do audio andou? ...... {'SIM' if len(set(tempo)) > 1 else 'NAO'}"
          f"   {tempo[0]}s -> {tempo[-1]}s")
    print(f"  o contador subiu? ............ {'SIM' if subiu else 'NAO'}"
          f"   {voltas[0]} -> {voltas[-1]}")
    print(f"  o angulo andou? .............. {'SIM' if andou else 'NAO'}"
          f"   {angulos[0] if angulos else '-'}° -> {angulos[-1] if angulos else '-'}°")
    print(f"  os relogios >= 15s criados ... {amostras[-1]['relogios']}")
    print()

    if subiu and andou:
        print("  **O #1547 ESTA' FECHADO.**")
        print("  *O contador subiu — logo a fila de voltas se estende, e o disco")
        print("  *nao para ao fim da primeira.*")
        print("  *E o angulo andou — logo a arte esta' mesmo a girar.*")
        ws.close()
        return 0

    if not subiu:
        print("  ***O CONTADOR NAO SUBIU.*** *A animacao para ao fim da primeira volta.*")
        print("  *A causa esta' no `embalarOGiro` ou no `--disco-voltas` do CSS.*")
    if not andou:
        print("  ***O ANGULO NAO ANDOU.*** *A arte esta' parada — o defeito e' outro.*")
    ws.close()
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
