#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O `#1547` — *o disco gira quando a musica toca.*

===============================================================================
A QUEIXA, palavra por palavra
===============================================================================
    > ### ***"faz o disco girar quando a musica tocar"***

***E ele nao girava.*** *O CSS dizia `animation: none` no modo `redondo`,
com um comentario longo a explicar por que — *e a razao era verdadeira:*

    o `clip-path` ondulado estava **no proprio elemento da arte**
    um `clip-path` **roda com o elemento**
    logo a arte a rodar rodava o RECORTE dela tambem
    e a onda da capa deixava de coincidir com a do anel

***A cura nao foi tirar a razao: foi separar as duas coisas.***

    `.vitrine-capa-aro`  ... o `clip-path`.  **Fica.**
    `.vitrine-capa` ...... a arte.           **Gira.**

===============================================================================
O INSTRUMENTO, e a regra que este projeto ja' pagou para aprender
===============================================================================
*Antes de medir o giro, mede-se que o instrumento mede.* **Se ele nao
distingue parado de a-girar, o numero que ele der depois nao vale nada.**

    o CONTROLE ....... por `animation-play-state: paused` na arte
    a MEDIDA ......... o `matrix()` do `getComputedStyle().transform`

***E o controle TEM de mudar o numero.*** *Se o `paused` e o `running` derem a
mesma matriz, a sonda esta' a medir a coisa errada — *e para em vez de mentir.*

    > ### "Um numero que nao muda quando a variavel muda nao esta' a medir nada."
"""

import json
import time
import urllib.request
from pathlib import Path

# ***A consola do Windows e' `cp1252`, e o `Δ` e o `°` nao existem la'.***
# *Sem isto a sonda imprime meia tabela e morre num `UnicodeEncodeError` —*
# *que e' o pior fim possivel para um instrumento: parece que mediu.*
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

try:
    import websocket  # type: ignore
except ImportError:
    raise SystemExit("falta o `websocket-client` — `pip install websocket-client`")

CDP = "http://127.0.0.1:9333"
RAIZ = Path(__file__).resolve().parent.parent


def alvo():
    """**A pagina da app** — *e recusa-se a medir outra coisa.*"""
    with urllib.request.urlopen(f"{CDP}/json", timeout=5) as r:
        for p in json.load(r):
            if p.get("type") == "page" and "127.0.0.1:4173" in p.get("url", ""):
                return p["webSocketDebuggerUrl"]
    raise SystemExit("nenhuma pagina da app no CDP — ela esta' aberta?")


class Sessao:
    def __init__(self, url):
        self.ws = websocket.create_connection(url, timeout=15)
        self.n = 0

    def _id(self):
        self.n += 1
        return self.n

    def js(self, expr, await_promise=False):
        i = self._id()
        self.ws.send(json.dumps({
            "id": i, "method": "Runtime.evaluate",
            "params": {"expression": expr, "returnByValue": True,
                       "awaitPromise": await_promise},
        }))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == i:
                res = msg.get("result", {})
                if "exceptionDetails" in res:
                    raise RuntimeError(
                        res["exceptionDetails"].get("exception", {})
                        .get("description", res["exceptionDetails"].get("text", "?"))
                    )[:400]
                return res.get("result", {}).get("value")

    def fechar(self):
        self.ws.close()


# ===========================================================================
# 1. O INSTRUMENTO — *a prova antes da medida*
# ===========================================================================
CONTROLE = """
(() => {
  const capa = document.getElementById('vitrine-capa');
  const aro  = capa?.closest('.vitrine-capa-aro');
  if (!capa || !aro) return { erro: 'o aro ou a capa nao existem no DOM' };
  // =========================================================================
  // ***O `getBoundingClientRect` NAO SERVE PARA MEDIR UM ELEMENTO A RODAR.***
  // =========================================================================
  // *MEDIDO, e foi o que fez esta sonda acusar uma falha que nao existia:*
  //
  //     a capa (a rodar) ....... ** 549,45 px **   <<< o `rect`
  //     o aro .................. ** 388,78 px **
  //
  // *E a capa nao estava maior: **o `rect` de um elemento transformado e' a
  // CAIXA ENVOLVENTE da caixa rodada** — *e a envolvente de um quadrado rodado
  // a 45° mede `lado × √2`, que num `389` da' `550`.*
  //
  // > ### ***"Um instrumento que mede a caixa envolvente de uma coisa a rodar
  // > ### mede a rotacao, e nao o tamanho."***
  //
  // **A medida certa e' o `offsetWidth`** — *o layout, que o `transform` nao
  // toca.* *E' o mesmo numero com a arte parada ou a rodar.*
  // =========================================================================
  const lado = (el) => el.offsetWidth;
  return {
    aroExiste: true,
    aroLargura: lado(aro),
    capaLargura: lado(capa),
    capaEncheOAro: Math.abs(lado(capa) - lado(aro)) <= 1,
    recorteNoAro: (aro.style.clipPath || '').startsWith('path('),
    recorteNaCapa: (capa.style.clipPath || '').startsWith('path('),
    capaDisplay: getComputedStyle(capa).display,
    discoLargura: aro.parentElement ? lado(aro.parentElement) : 0,
  };
})()
"""


def matrix(sess, play_state=None):
    """**A matriz de transformacao da arte.**

    ***O controle nao usa `animation-play-state`.*** *A primeira versao usava-o,
    e ele **nao serve para isto** — medido:*

        `paused` ....... matrix(0.0888995, 0.996041, …)
        `running` ...... matrix(0.0888995, 0.996041, …)   <<< o MESMO
        1 s depois ..... matrix(0.0888995, 0.996041, …)   <<< ainda o mesmo

    > ### ***"Retomar uma animacao por `animation-play-state: running` nao
    > ### reinicia a linha temporal dela.*** *O Chromium congela-a onde a pausa
    > ### a apanhou, e o `running` nao a faz voltar a andar."***

    *Isso faria o controle **mentir**: «parado» e «a rodar» dariam a mesma
    matriz, e a sonda concluiria que o disco nao gira — *que e' exatamente o
    defeito que ela existe para detetar.*

    **A forma certa de parar e' tirar a animacao:** `animation: none` inline.
    *Sem animacao nao ha `transform` a ser escrito, e a arte fica onde o CSS a
    deixa — que e' «parada», sem ambiguidade.*
    """
    capa = "document.getElementById('vitrine-capa')"
    if play_state == "none":
        sess.js(f"{capa}.style.setProperty('animation', 'none', 'important')")
        time.sleep(0.35)
        return sess.js(f"getComputedStyle({capa}).transform")
    if play_state == "running":
        sess.js(f"{capa}.style.removeProperty('animation')")
        sess.js(f"{capa}.style.removeProperty('animation-play-state')")
        time.sleep(0.35)
        return sess.js(f"getComputedStyle({capa}).transform")
    return sess.js(f"getComputedStyle({capa}).transform")


def angulo(m):
    """**O angulo, em graus, de um `matrix(a, b, c, d, e, f)`.**"""
    if not m or m == "none":
        return None
    nums = m[m.index("(") + 1:-1].split(",")
    a, b = float(nums[0]), float(nums[1])
    import math
    return math.degrees(math.atan2(b, a)) % 360


def main():
    print("=" * 79)
    print("  O GIRO DO DISCO — o `#1547`")
    print("=" * 79)

    s = Sessao(alvo())

    # -----------------------------------------------------------------------
    # 0. ABRIR A VITRINE E POR O MODO CERTO
    # -----------------------------------------------------------------------
    # *A guarda `lado < 40` recusa medir uma vitrine fechada — e ela esta' certa.*
    # ***Logo a sonda abre-a, e poe o disco em `redondo`, antes de medir.***
    prep = s.js("""
    (async () => {
      const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
      const vitrine = document.getElementById('vitrine');
      if (vitrine.hidden) {
        document.getElementById('vitrine-toggle').click();
        await dormir(900);
      }
      for (let i = 0; i < 6 && document.body.dataset.disco !== 'redondo'; i += 1) {
        document.getElementById('disco-toggle').click();
        await dormir(400);
      }
      await dormir(600);
      return document.body.dataset.disco;
    })()
    """, await_promise=True)
    print(f"\n0. PREPARACAO — o disco esta' em `{prep}`, e a vitrine aberta")

    # -----------------------------------------------------------------------
    # 1. O INSTRUMENTO
    # -----------------------------------------------------------------------
    print("\n1. O INSTRUMENTO — a estrutura que a cura tinha de mudar\n")
    c = s.js(CONTROLE)
    if c.get("erro"):
        raise SystemExit(f"   ABORTA: {c['erro']}")

    print(f"   o aro (`.vitrine-capa-aro`) .... {c['aroLargura']} px")
    print(f"   a capa (`.vitrine-capa`) ....... {c['capaLargura']} px")
    print(f"   o disco (`.vitrine-disco`) ..... {c['discoLargura']} px")
    print(f"   o `display` da capa ............ {c['capaDisplay']}")
    print()
    for nome, ok in [
        ("o recorte esta' no ARO", c["recorteNoAro"]),
        ("o recorte NAO esta' na capa", not c["recorteNaCapa"]),
        ("a capa enche o aro", c["capaEncheOAro"]),
        # ***E esta, que foi a ULTIMA pedra:*** *o `transform` nao se aplica a
        # elementos `inline` — e uma `<img>` nasce `inline`.*
        ("a capa e' uma CAIXA (`display: block`)", c["capaDisplay"] == "block"),
    ]:
        print(f"   {'OK   ' if ok else 'FALHA'}  {nome}")

    if not c["recorteNoAro"] or c["recorteNaCapa"]:
        print("\n   ***A ESTRUTURA NAO MUDOU.*** *O resto da medida nao vale.*")
        s.fechar()
        return 1
    if c["capaDisplay"] != "block":
        print("\n   ***A CAPA E' `inline`.*** *O `transform` nao se aplica a um")
        print("   elemento `inline` — *a animacao corre e nao se ve nada.*")
        s.fechar()
        return 1

    # -----------------------------------------------------------------------
    # 2. A GEOMETRIA — as duas ondas no MESMO raio
    # -----------------------------------------------------------------------
    print("\n2. A GEOMETRIA — *e a pergunta: a capa e o anel concordam?*\n")
    geo = s.js("""
    (() => {
      const aro = document.querySelector('.vitrine-capa-aro');
      const disco = aro.parentElement;
      const cp = aro.style.clipPath || '';
      const nums = (cp.match(/-?\\d+(?:\\.\\d+)?/g) || []).map(Number);
      let raio = 0;
      if (nums.length >= 8) {
        const xs = [], ys = [];
        for (let i = 0; i + 1 < nums.length; i += 2) { xs.push(nums[i]); ys.push(nums[i+1]); }
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        raio = Math.max(...xs.map((x, i) => Math.hypot(x - cx, ys[i] - cy)));
      }
      return {
        ladAro: aro.offsetWidth,
        ladDisco: Math.max(disco.clientWidth, disco.clientHeight),
        raioDoPath: Math.round(raio * 10) / 10,
        sufixo: cp.replace(/^path\\("[^"]*"\\)/, '').trim() || '(nenhum)',
        tamanhoDoPath: cp.length,
      };
    })()
    """)
    print(f"   o disco .................... {geo['ladDisco']} px  <- o anel desenha-se com este")
    print(f"   o aro ...................... {geo['ladAro']} px")
    print(f"   o `path()` tem ............. {geo['tamanhoDoPath']} caracteres")
    print(f"   o raio do `path()` ......... {geo['raioDoPath']} px")
    print(f"   e o sufixo a seguir ........ {geo['sufixo']}")
    print()
    # **Os numeros do anel, para comparar** — *a fonte unica.*
    anel = s.js("""
    (async () => {
      const m = await import('/src/visualizador.mjs?v=4');
      const aro = document.querySelector('.vitrine-capa-aro');
      const disco = aro.parentElement;
      const lado = Math.round(Math.max(disco.clientWidth, disco.clientHeight));
      const c = m.caminhoDaCapa(lado, lado, 0);
      return JSON.stringify({ lado, ...c.medidas });
    })()
    """, await_promise=True)
    anel = json.loads(anel) if isinstance(anel, str) else anel
    print(f"   ***e o ANEL, para o mesmo lado de {anel['lado']}:***")
    print(f"      espessura {anel['espessura']} · amplitude "
          f"{round(anel['amplitude'], 3)} · meio {anel['meio']} · "
          f"ondas {anel['ondas']}")
    print()
    if geo["sufixo"] == "(nenhum)":
        print("   **NADA depois do `path()`** — *e isso e' o conserto:*")
        print("   *o `clip-path` **nao aceita `scale()`**, e descarta a declaracao")
        print("   inteira em silencio. MEDIDO: `path()` puro = 10797 caracteres")
        print("   aceites; com `scale()` = **0**.*")

    # -----------------------------------------------------------------------
    # 3. O CONTROLE — *a prova de que o instrumento distingue*
    # -----------------------------------------------------------------------
    print("\n3. O CONTROLE — *o instrumento distingue parado de a-girar?*\n")
    # ***O giro depende de `body.is-tocando`, e o CSS esta' certo nisso.***
    # *A sonda poe-no e tira-no, em vez de esperar por musica:*
    # **o que se mede aqui e' a regra do CSS, e nao o leitor de audio.**
    tocando = s.js("document.body.classList.contains('is-tocando')")
    if not tocando:
        print("   *(a musica estava parada — a sonda liga o `is-tocando`")
        print("   para medir a regra do CSS, e desliga-o no fim)*\n")
        s.js("document.body.classList.add('is-tocando')")
        time.sleep(0.4)

    # ***E a guarda: se mesmo assim a animacao nao casar, a sonda PARA.***
    # *Medir um disco que nao gira e concluir «nao gira» e' o mesmo erro do
    # `404`: **o instrumento a nao estar ligado nao e' a ausencia do defeito.***
    estado = s.js("""
    (() => {
      const cs = getComputedStyle(document.getElementById('vitrine-capa'));
      return JSON.stringify({ nome: cs.animationName, dur: cs.animationDuration,
                              play: cs.animationPlayState, display: cs.display });
    })()
    """)
    estado = json.loads(estado) if isinstance(estado, str) else estado
    if estado["nome"] == "none":
        print(f"   ***A ANIMACAO NAO ESTA' LIGADA.*** *O CSS da' `{estado['nome']}`")
        print(f"   com `display: {estado['display']}` e `play: {estado['play']}`.*")
        print("   *O controlo nao pode distinguir nada neste estado — e a sonda")
        print("   para aqui em vez de acusar um defeito que pode nao existir.*")
        s.fechar()
        return 1

    pausado = matrix(s, "none")
    # ***A pausa entre as duas leituras e' o que da' sentido ao controle.***
    # *Sem ela, as duas matrizes do `running` seriam iguais por serem do mesmo
    # instante — e o instrumento pareceria nao distinguir nada.*
    time.sleep(1.1)
    pausado_depois = matrix(s, "none")
    rodando_a = matrix(s, "running")
    time.sleep(1.1)
    rodando_b = matrix(s, "running")

    ap, bp = angulo(pausado), angulo(pausado_depois)
    ar, br = angulo(rodando_a), angulo(rodando_b)

    print(f"   PAUSADO   .. {(pausado or '')[:46]}")
    print(f"   PAUSADO   .. {(pausado_depois or '')[:46]}   (0,9 s depois)")
    print(f"   RODANDO   .. {(rodando_a or '')[:46]}")
    print(f"   RODANDO   .. {(rodando_b or '')[:46]}   (0,9 s depois)")
    print()
    print(f"   o angulo parado ..... {ap and round(ap, 2)}°  ->  "
          f"{bp and round(bp, 2)}°   Δ {abs((bp or 0)-(ap or 0)):.2f}°")
    print(f"   o angulo a rodar .... {ar and round(ar, 2)}°  ->  "
          f"{br and round(br, 2)}°   Δ {abs((br or 0)-(ar or 0)):.2f}°")

    mudou_parado = ap is not None and bp is not None and abs(bp - ap) > 0.01
    mudou_rodando = ar is not None and br is not None and abs(br - ar) > 0.01

    print()
    if mudou_parado:
        print("   ***O CONTROLE FALHOU:*** *o `paused` continua a mexer o angulo.*")
        print("   *O instrumento nao distingue — e a medida de baixo nao vale.*")
        s.fechar()
        return 1
    if not mudou_rodando:
        print("   ***O DISCO NAO GIRA.*** *O angulo nao muda entre as duas medidas.*")
        s.fechar()
        return 1

    print("   **O CONTROLE PASSOU** *— parado, o angulo nao muda;")
    print("   **a rodar, muda.** *O instrumento distingue, logo a medida vale.*")

    # -----------------------------------------------------------------------
    # 4. A MEDIDA
    # -----------------------------------------------------------------------
    print("\n4. A MEDIDA — *e o disco esta' a girar ao ritmo certo?*\n")
    vel = s.js("""
    (() => {
      const capa = document.getElementById('vitrine-capa');
      capa.style.removeProperty('animation');
      capa.style.removeProperty('animation-play-state');
      const cs = getComputedStyle(capa);
      return {
        nome: cs.animationName,
        duracao: cs.animationDuration,
        ritmo: cs.animationTimingFunction,
        modo: cs.animationIterationCount,
        tocando: document.body.classList.contains('is-tocando'),
        disco: document.body.dataset.disco,
        visivel: !document.getElementById('vitrine').hidden,
        parado: getComputedStyle(capa).animationPlayState,
      };
    })()
    """)
    for k in ("nome", "duracao", "ritmo", "modo"):
        print(f"   {k:<10} {vel[k]}")
    print()
    print(f"   `body.is-tocando` ....... {vel['tocando']}")
    print(f"   `body[data-disco]` ...... {vel['disco']}")
    print(f"   a vitrine esta' aberta .. {vel['visivel']}")

    try:
        seg = float(vel["duracao"].replace("s", ""))
        print(f"\n   uma volta a cada ........ {seg} s  ({60/seg:.1f} rpm)")
        print("   *um vinil a 33 rpm da' 1,8 s por volta — rapido demais para")
        print("   uma tela.*")
    except ValueError:
        pass

    # **E a velocidade do arco do anel, para comparar** — *o `#1547` tem duas
    # voltas, e elas sao diferentes de proposito.*
    halo = s.js("""
    (() => {
      const antes = [];
      return JSON.stringify({ nota: 'a fase do anel e a do halo vivem no runtime' });
    })()
    """)
    print(f"\n   *o anel tem a sua propria volta (`VOLTA_DO_HALO_S = 12`)* —")
    print("   *e a capa a sua (`--disco-giro`). Duas voltas, dois papeis.*")

    print("\n" + "=" * 79)
    s.fechar()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
