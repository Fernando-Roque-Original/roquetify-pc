# -*- coding: utf-8 -*-
"""
***AS DUAS JANELAS NO GRAFO REAL***

O `test/espectro-agrupado.test.js` prova a ARITMETICA: com dois buffers de
tamanhos certos, o `agrupar` acerta. **Ele nao prova que os dois buffers
existem, nem que o segundo analisador esta' LIGADO ao grafo.**

E ha' duas maneiras de o segundo analisador estar errado em silencio:

  1. **Construido e nunca ligado.** *Um `AnalyserNode` fora do grafo devolve
     zeros para sempre.* A banda desenharia a zeros — *e zeros parecem
     "silencio", que e' um estado legitimo da musica.* Ninguem dava por isso.

  2. **Ligado mas com o `fftSize` errado.** *O `frequencyBinCount` deixa de bater
     com o mapa, e cada banda do grave le' bins que nao lhe pertencem.*

Esta sonda mede os DOIS, no browser, com o app a correr:

  - o `fftSize` de cada analisador, e o `frequencyBinCount` que dele sai;
  - o `binsDaJanela` do mapa, e se bate com os dois;
  - e o TESTE DECISIVO: **som a andar, alguma vez o analisador do grave
    devolveu algo que nao zero?** *Um analisador fora do grafo nunca devolve.*

Uso:
    python sondas/as-duas-janelas-no-grafo.py
"""

import json
import sys
import time
from urllib.request import urlopen

from websocket import create_connection  # type: ignore


CDP = "http://127.0.0.1:9333"


def alvo():
    """A aba do Roquetify — *e nao o DevTools nem uma aba em branco.*"""
    for a in json.loads(urlopen(f"{CDP}/json/list").read()):
        if a.get("type") == "page" and "41730" in a.get("url", ""):
            return a["webSocketDebuggerUrl"]
    raise SystemExit("nao achei a aba do Roquetify em 41730")


class Sessao:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=30)
        self.n = 0

    def cmd(self, metodo, **params):
        self.n += 1
        self.ws.send(json.dumps({"id": self.n, "method": metodo, "params": params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == self.n:
                if "error" in m:
                    raise SystemExit(f"{metodo}: {m['error']}")
                return m.get("result", {})

    def js(self, expr):
        r = self.cmd(
            "Runtime.evaluate",
            expression=expr,
            returnByValue=True,
            awaitPromise=True,
        )
        if r.get("exceptionDetails"):
            d = r["exceptionDetails"]
            raise SystemExit(d.get("exception", {}).get("description", str(d)))
        return r["result"].get("value")


# ---------------------------------------------------------------------------
# A MEDICAO — *tudo numa expressao so', para ler o MESMO instante*
# ---------------------------------------------------------------------------
# *Ler em duas idas ao browser daria dois quadros diferentes — e o defeito que
# se procura e' justamente "um leitor ve o futuro".*
SONDA = r"""
(() => {
  const v = globalThis.Roquetify?.visualizador?.() ?? null;
  if (!v) return { erro: 'a app nao expos o Roquetify.visualizador()' };
  const pede = v.binsQueOMapaPede || [0, 0];
  return {
    ligado: v.ligado,
    temNo: v.temNo,
    motivo: v.motivo,
    // --- o FFT de cada janela, e os bins que dele saem ---
    fftPrincipal: v.fftPrincipal,
    fftDoGrave: v.fftDoGrave,
    binsDoAnalisador: v.binsDoAnalisador,
    binsDoGrave: v.binsDoGrave,
    // --- o que o MAPA decidiu ---
    janelaDoGrave: v.janelaDoGrave,
    binsQueOMapaPede: pede,
    desacordoDeJanelas: v.desacordoDeJanelas,
    // --- o veredicto, calculado aqui e nao deixado ao olho ---
    batePrincipal: v.binsDoAnalisador === pede[0],
    bateGrave: v.janelaDoGrave ? v.binsDoGrave === pede[1] : true,
    // --- e o quadro real: o grave tem sinal, ou sao zeros? ---
    amostrasDoPrimeiroQuadro: v.amostrasDoPrimeiroQuadro,
    bandasDoAnalisador: v.bandasDoAnalisador,
  };
})()
"""


def main():
    s = Sessao(alvo())
    # ***O foco emulado, ANTES de tudo.*** *Sem isto o `requestAnimationFrame`
    # nao corre numa janela que nao tem o foco, e o visualizador fica parado —
    # *e uma leitura parada parece um defeito.*
    s.cmd("Emulation.setFocusEmulationEnabled", enabled=True)
    s.cmd("Page.enable")
    # ***Recarregar SEM cache.*** *Senao mede-se o codigo de ontem — *e ja'
    # aconteceu nesta casa: uma medicao numa janela que nao corre o codigo que
    # se escreveu nao e' uma medicao, e' uma memoria.*
    s.cmd("Page.reload", ignoreCache=True)
    time.sleep(4)

    # -----------------------------------------------------------------------
    # LIGAR O VISUALIZADOR E PO'R SOM — *senao nao ha' no' nenhum para medir.*
    # -----------------------------------------------------------------------
    # ***O `motivo: null` diz "nunca tentou".*** *O `pendurarOVisualizadorNoGrafo`
    # so' corre quando ha' um quadro a desenhar, e nao ha' quadro sem som.*
    print("ligar o visualizador:",
          s.js("""(() => {
            const b = document.getElementById('vtr-visual-ligar');
            if (!b) return 'nao achei o botao #vtr-visual-ligar';
            if (document.body.dataset.visualizador === 'ligado') return 'ja estava ligado';
            b.click();
            return 'cliquei';
          })()"""))
    time.sleep(2.0)

    print("por som:",
          s.js("""(() => {
            const a = document.querySelector('audio');
            if (!a) return 'nao ha <audio>';
            a.muted = true;
            const p = a.play();
            if (p && p.catch) p.catch(() => {});
            return 'paused=' + a.paused + ' src=' + (a.currentSrc || a.src || 'sem src');
          })()"""))
    time.sleep(4.0)

    # -----------------------------------------------------------------------
    # ***O SOM DE TESTE — um tom, injetado no MESMO grafo***
    # -----------------------------------------------------------------------
    # *Sem faixa, o `<audio>` nao alimenta nada e as bandas dao zero.*
    # *E zeros nao se distinguem de "o analisador do grave esta' fora do grafo".*
    #
    # *A solucao e' injetar sinal no MESMO `AudioContext` que o visualizador usa:
    # um oscilador a `60 Hz` (grave puro) mais um a `6 kHz` (agudo), ambos com
    # ganho baixo.* *Se a janela do grave estiver mesmo ligada, o bin dos `60 Hz`
    # acende; se estiver fora do grafo, fica a zero.*
    # -----------------------------------------------------------------------
    print()
    print("injetar um tom de teste (60 Hz + 6 kHz):",
          s.js("""(() => {
            const no = globalThis.Roquetify.__noDoVisualizador();
            if (!no) return 'sem o no do visualizador (ligue o visualizador primeiro)';
            const ctx = no.analisador.context;
            if (globalThis.__tomDaSonda) globalThis.__tomDaSonda.stop();
            const oscGrave = ctx.createOscillator();
            const oscAgudo = ctx.createOscillator();
            const g = ctx.createGain();
            oscGrave.frequency.value = 60;
            oscAgudo.frequency.value = 6000;
            g.gain.value = 0.35;
            // *Direto no primeiro analisador: e' a MESMA corrente do som.*
            oscGrave.connect(g); oscAgudo.connect(g);
            g.connect(no.analisador);
            oscGrave.start(); oscAgudo.start();
            globalThis.__tomDaSonda = { stop(){ try{oscGrave.stop();oscAgudo.stop();}catch(e){} } };
            return 'a tocar 60 Hz + 6 kHz';
          })()"""))
    time.sleep(1.5)

    r = s.js(SONDA)

    # -----------------------------------------------------------------------
    # ***A PROVA QUE FALTA: AS BANDAS DO GRAVE TEM SINAL?***
    # -----------------------------------------------------------------------
    # *As duas janelas existirem nao prova que a do grave esta' ALIMENTADA.*
    # *Um `AnalyserNode` fora do grafo existe, tem `fftSize`, tem
    # `frequencyBinCount` — e devolve zeros para sempre.*
    #
    # ***E os zeros nao se distinguem de silencio.*** *Por isso a sonda injeta
    # um tom de frequencia CONHECIDA e vai procura-lo no bin certo de cada
    # janela.*
    #
    # *O bin esperado nao se adivinha:* *`bin = hz / (taxa/2) * bins`.* *Como a
    # taxa real pode ser `48000` e nao `44100`, a conta faz-se com a taxa que o
    # contexto diz — *e e' isso que a torna uma prova e nao uma coincidencia.*
    # -----------------------------------------------------------------------
    print()
    print("== o sinal ATRAVESSA as duas janelas? ==")
    prova = s.js("""(() => {
      const no = globalThis.Roquetify.__noDoVisualizador();
      if (!no) return { erro: 'sem no' };
      const principal = no.analisador, grave = no.analisadorDoGrave;
      const ctx = principal.context;
      const sonda = (an, hz) => {
        const b = new Uint8Array(an.frequencyBinCount);
        an.getByteFrequencyData(b);
        const i = Math.round(hz / (ctx.sampleRate / 2) * an.frequencyBinCount);
        let soma = 0; for (const v of b) soma += v;
        return { hz, bin: i, valor: b[i], somaDosBytes: soma };
      };
      return {
        estadoDoContexto: ctx.state,
        taxaReal: ctx.sampleRate,
        tomAtivo: Boolean(globalThis.__tomDaSonda),
        // *O `60 Hz` e o `6 kHz` — cada um no bin da SUA janela.*
        principal_60: sonda(principal, 60),
        principal_6k: sonda(principal, 6000),
        grave_60: sonda(grave, 60),
        grave_6k: sonda(grave, 6000),
      };
    })()""")
    print(json.dumps(prova, indent=2, ensure_ascii=False))

    # *E o veredicto, dito por mim.*
    print()
    falhasDoTom = []
    if prova.get("erro"):
        falhasDoTom.append(prova["erro"])
    elif not prova["tomAtivo"]:
        falhasDoTom.append("o tom de teste nao ficou ativo")
    else:
        # *Um analisador ALIMENTADO tem soma; um fora do grafo tem soma `0`.*
        for nome in ("principal_60", "principal_6k", "grave_60", "grave_6k"):
            s_ = prova[nome]
            if s_["somaDosBytes"] == 0:
                falhasDoTom.append(
                    f"a janela '{nome.split('_')[0]}' devolveu ZERO bytes na leitura"
                    f" inteira — *esse analisador pode estar fora do grafo*")
            elif s_["valor"] < 40:
                falhasDoTom.append(
                    f"o tom de {s_['hz']} Hz nao acendeu o bin {s_['bin']} da janela"
                    f" '{nome.split('_')[0]}' (valor {s_['valor']})")

    if falhasDoTom:
        print("***FALHOU na injecao de sinal*** — e as razoes:")
        for f in falhasDoTom:
            print("  -", f)
        sys.exit(1)

    print("***PASSOU*** — o tom de `60 Hz` e o de `6 kHz` acenderam, cada um no bin")
    print("    da SUA janela. Os dois analisadores estao no grafo, e os dois ouvem.")
    print(f"    60 Hz ..: bin {prova['grave_60']['bin']} da grave (valor"
          f" {prova['grave_60']['valor']}) | bin {prova['principal_60']['bin']} da"
          f" principal (valor {prova['principal_60']['valor']})")
    print(f"    6 kHz ..: bin {prova['grave_6k']['bin']} da grave (valor"
          f" {prova['grave_6k']['valor']}) | bin {prova['principal_6k']['bin']} da"
          f" principal (valor {prova['principal_6k']['valor']})")
    print(f"    taxa real: {prova['taxaReal']} Hz — *e nao os `44100` de omissao*")

    # *Desligar o tom — isto e' um instrumento, e nao um alarme.*
    s.js("globalThis.__tomDaSonda && globalThis.__tomDaSonda.stop()")

    print(json.dumps(r, indent=2, ensure_ascii=False))

    # -----------------------------------------------------------------------
    # ***O VEREDICTO*** — *dito por mim, e nao deixado ao olho de quem le'.*
    # -----------------------------------------------------------------------
    print()
    if r.get("erro"):
        raise SystemExit("FALHOU: " + r["erro"])
    if not r["temNo"]:
        raise SystemExit(f"FALHOU: o visualizador nao tem no' (motivo: {r['motivo']!r})"
                         " — *ligue o visualizador e ponha som a tocar.*")

    falhas = []
    if r["fftPrincipal"] != 4096:
        falhas.append(f"a janela principal tem fftSize {r['fftPrincipal']}, e devia ser 4096")
    if r["janelaDoGrave"] and r["fftDoGrave"] != 8192:
        falhas.append(f"o mapa PEDE a janela do grave e ela tem fftSize "
                      f"{r['fftDoGrave']}, e devia ser 8192")
    if not r["batePrincipal"]:
        falhas.append(f"os bins da principal ({r['binsDoAnalisador']}) nao batem com "
                      f"o que o mapa pede ({r['binsQueOMapaPede'][0]})")
    if not r["bateGrave"]:
        falhas.append(f"os bins do grave ({r['binsDoGrave']}) nao batem com o que o "
                      f"mapa pede ({r['binsQueOMapaPede'][1]})")
    if r["desacordoDeJanelas"]:
        falhas.append("o mapa pede DUAS janelas e o no' so' sabe ler UMA — "
                      "o grave esta' a ler bins que nao lhe pertencem")

    if falhas:
        print("***FALHOU*** — e as razoes, uma a uma:")
        for f in falhas:
            print("  -", f)
        sys.exit(1)

    print("***PASSOU*** — as duas janelas existem, e cada uma tem os bins que o "
          "mapa lhe pede.")
    print(f"    principal: {r['binsDoAnalisador']} bins (fftSize {r['fftPrincipal']})")
    if r["janelaDoGrave"]:
        print(f"    grave ....: {r['binsDoGrave']} bins (fftSize {r['fftDoGrave']})")
    else:
        print("    grave ....: *o mapa dispensou a segunda janela nesta taxa*")
    print(f"    bandas ...: {r['bandasDoAnalisador']}")


if __name__ == "__main__":
    main()
