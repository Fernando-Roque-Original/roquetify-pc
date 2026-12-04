"""
A AUDITORIA DOS ICONES DO SPOTIFY - o `outerHTML` de cada um, e a comparacao.

==============================================================================
O QUE O OPERADOR AUTORIZOU, palavra por palavra
==============================================================================
    "pode fazer auditorias dentro do app do spotify para obter os icones com
     rea e tbm tem a versao apk na pasta
     C:\\Users\\ferna\\Desktop\\03 - Projetos e Codigo\\Roquetify\\downloadsapp"

**E a porta e a `9222`** - *o instrumento que ele indicou.*

==============================================================================
O QUE ESTA SONDA FAZ
==============================================================================
1. **Abre a barra do Spotify** pela `9222` e pega o **`outerHTML` do `<svg>`** de
   cada botao - *o desenho cru, com o `viewBox` e o `d`.*
2. **Le os nosos** - *os `<svg>` do `index.html` e do `app.js`.*
3. **Compara** - *e diz quais sao IGUAIS, quais DIFEREM, e quais nos NAO TEM.*

> ***E ela NAO troca nada.*** *Ela mede, e imprime.*
> ***A troca e uma decisao, e o numero vem antes.***

==============================================================================
E POR QUE ISSO IMPORTA
==============================================================================
*Os nossos icones sao 61 `<path>` inline num `viewBox="0 0 16 16"`.*
*E os do Spotify tambem sao `0 0 16 16`.*

> ***E tres deles nos ja temos IGUAIS*** - *medido:*
>
>     Letra ......  M13.426 2.574a2.831 2.831 0 0 0-4.797 1.55l3.247 3.247a2.831
>     Fila .......  M15 15H1v-1.5h14zm0-4.5H1V9h14zm-14-7A2.5 2.5 0 0 1 3.5 1h9
>     miniplayer .  M16 2.45c0-.8-.65-1.45-1.45-1.45H1.45C.65 1 0 1.65 0 2.45v11
>
> ***Ou seja: estes VIERAM dele*** - *e o item (17) ja foi feito em parte, sem eu
> ter registrado.*
"""

import io
import json
import os
import re
import sys
import threading
import time
import urllib.request

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
SPOTIFY = "http://127.0.0.1:9222"

# ===========================================================================
# 1. O que pegar do Spotify
# ===========================================================================
# **MEDIDO em 22/10/2026, e o defeito era o VOLUME da resposta:**
#
#     pedindo os 13 icones DE UMA VEZ .... ** `{}` ** (sem resposta)
#     pedindo um a um ................... funciona
#
# > ***E eu testei em partes para descobrir:***
# >
# >     a barra ....... achou testid          <<< o seletor esta certo
# >     os botoes ..... 13                    <<< os 13 botoes
# >     os svg ........ 13                    <<< e 13 <svg>
# >     um rotulo ..... "Tela Tocando agora"  <<< os rotulos vem
#
# ***Tudo o que a sonda pedia funciona quando pedido em partes.***
#
# > ***E o `{}` nao e um erro: e a AUSENCIA de resposta a fingir-se de resposta.***
# > *Ele vem do meu `cmd`, quando o prazo estoura.*
#
# **A correcao:** *a sonda pede **um icone por chamada**, e imprime o progresso.*
# ===========================================================================
PEGAR_UM = r"""
(function (indice) {
  var barra = document.querySelector('[data-testid="now-playing-bar"]')
           || document.querySelector('.Root__now-playing-bar')
           || document.querySelector('footer');
  if (!barra) return { erro: 'sem barra' };
  var bt = barra.querySelectorAll('button');
  var vistos = 0;
  for (var i = 0; i < bt.length; i++) {
    var b = bt[i];
    var r = b.getBoundingClientRect();
    if (!r.width) continue;
    var svg = b.querySelector('svg');
    if (!svg) continue;
    if (vistos !== indice) { vistos++; continue; }
    var ds = [];
    var ps = svg.querySelectorAll('path');
    for (var k = 0; k < ps.length; k++) {
      var d = ps[k].getAttribute('d');
      if (d) ds.push(d);
    }
    return {
      indice: indice,
      rotulo: b.getAttribute('aria-label') || b.getAttribute('title') || '',
      vista: svg.getAttribute('viewBox') || '',
      d: ds.join(' '),
      tamanho: Math.round(r.width) + 'x' + Math.round(r.height)
    };
  }
  return null;   /* **acabaram** */
})
"""


def quantos_icones(ws, resp, n):
    r = cmd(ws, resp, n, "Runtime.evaluate",
            expression="""(function(){
              var b = document.querySelector('[data-testid="now-playing-bar"]')
                   || document.querySelector('footer');
              if (!b) return { erro: 'sem barra' };
              var bt = b.querySelectorAll('button'), c = 0;
              for (var i=0;i<bt.length;i++){
                var r = bt[i].getBoundingClientRect();
                if (r.width && bt[i].querySelector('svg')) c++;
              }
              return { botoes: bt.length, comSvg: c };
            })()""",
            returnByValue=True, userGesture=True)
    return (r.get("result") or {}).get("result", {}).get("value") if r else None


def cmd(ws, resp, estado, met, **p):
    """
    **O prazo subiu de `30` para `90` segundos** - e a medicao explicou por que.

    *A primeira execucao desta sonda devolveu `{}`* - *o mesmo sintoma do print
    que falhou na vitrine.*

    > ***O Spotify e um app grande e ocupado:*** *um bundle de `74 MB`, com
    > musicas a tocar.* ***O `Runtime.evaluate` nele leva mais que os `30s` do
    > meu prazo.***

    ***E o `{}` significa exactamente isto:*** *o prazo estourou, e a funcao
    devolveu um dicionario vazio - *sem erro, sem dado.*

    > ***"Um `{}` nao e uma resposta: e a ausencia de resposta a fingir-se de
    > resposta."***
    """
    estado[0] += 1
    i = estado[0]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    t0 = time.time()
    while time.time() - t0 < 90:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def le_do_spotify():
    from websocket import create_connection

    alvos = json.loads(urllib.request.urlopen(f"{SPOTIFY}/json/list", timeout=8).read())
    cand = [a for a in alvos if a.get("type") == "page"
            and "spotify" in (a.get("url") or "").lower()]
    if not cand:
        print("  ** o Spotify nao respondeu na 9222")
        return None
    alvo = cand[0]
    print(f"  quem respondeu: {str(alvo.get('title'))[:64]}")
    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=40,
                           max_size=200 * 1024 * 1024, suppress_origin=True)
    n = [0]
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
    cmd(ws, resp, n, "Runtime.enable")
    # -----------------------------------------------------------------------
    # **UM ICONE POR CHAMADA** - e o progresso aparece, para eu ver onde para
    # -----------------------------------------------------------------------
    contagem = quantos_icones(ws, resp, n)
    if not contagem:
        print("  ** o Spotify nao respondeu")
        ws.close()
        return None
    total = contagem.get("comSvg") or 0
    print(f"  botoes na barra: {contagem.get('botoes')}   com <svg>: {total}")
    icones = []
    for i in range(total):
        r = cmd(ws, resp, n, "Runtime.evaluate",
                expression=f"({PEGAR_UM})({i})", returnByValue=True, userGesture=True)
        valor = (r.get("result") or {}).get("result", {}).get("value") if r else None
        if not valor:
            print(f"    ** o icone {i} nao voltou")
            continue
        icones.append(valor)
        # **O progresso: sem isto eu nao sei se travou ou se acabou.**
        print(f"    [{i + 1:2}/{total}] {str(valor.get('rotulo'))[:38]}")
    ws.close()
    return {"botao": contagem.get("botoes"), "icones": icones}


# ===========================================================================
# 2. Os nossos
# ===========================================================================
def le_os_nossos():
    """*Os nossos `<svg>` estao no `index.html` e no `app.js` - inline.*"""
    achados = []
    for arq in ("index.html", r"src\app.js"):
        p = os.path.join(APP, arq)
        if not os.path.exists(p):
            continue
        t = io.open(p, encoding="utf-8", errors="replace").read()
        for m in re.finditer(r"<svg([^>]*)>(.*?)</svg>", t, re.S):
            attrs, dentro = m.group(1), m.group(2)
            v = re.search(r'viewBox="([^"]+)"', attrs)
            ds = re.findall(r'<path[^>]*\sd="([^"]+)"', dentro)
            if not ds:
                ds = re.findall(r'setAttribute\("d",\s*"([^"]+)"', dentro)
            if not ds:
                continue
            linha = t[:m.start()].count("\n") + 1
            achados.append({"arq": f"{arq}:{linha}", "vista": v.group(1) if v else "", "d": " ".join(ds)})
    return achados


def normaliza(d):
    """*Compara o comeco e o fim, que e o que identifica um desenho.*"""
    d = re.sub(r"\s+", " ", (d or "").strip())
    return d


def main():
    print("=" * 78)
    print("  A AUDITORIA DOS ICONES DO SPOTIFY — o desenho cru, e a comparacao")
    print("=" * 78)
    print()

    sp = le_do_spotify()
    if not sp or sp.get("erro"):
        print("  ** " + str(sp))
        return 1
    icones = sp.get("icones") or []
    print()

    nossos = le_os_nossos()
    print(f"  os nossos: {len(nossos)} <svg> inline (no index.html e no app.js)")
    print()

    # -----------------------------------------------------------------------
    # A COMPARACAO
    # -----------------------------------------------------------------------
    # **MEDIDO: a primeira versao comparava a string JUNTA dos `path`, e deu
    # `0 iguais · 6 diferem · 7 nao temos`.**
    #
    # > ***E os "6 que diferem" comecavam IDENTICOS*** - *e os "7 que nao temos"
    # > incluiam o "Fila" e o "miniplayer", que eu **VI** no nosso HTML.*
    #
    # ***As duas causas:***
    #
    #     1. eu imprimia so os **70 primeiros caracteres** - e o `d` deles e maior
    #     2. e eu juntava os `<path>` com " " - *e o NOSSO "Fila" tem DOIS paths,
    #        e o deles tem UM*
    #
    # > ***Comparar `"a b"` com `"ab"` nao diz nada sobre os desenhos.***
    #
    # **A correcao: compara **por `path`**, normalizando o espaco de cada um.**
    # *Assim o nosso `<svg>` de dois `path` casa com o deles de um, quando os
    # desenhos batem - **e e isso que importa.***
    # -----------------------------------------------------------------------
    def caminhos(d):
        """*Os `d` de um `<svg>`, um por um, com o espaco normalizado.*"""
        return [re.sub(r"\s+", " ", x).strip() for x in re.split(r"(?=M)", d or "") if x.strip()]

    iguais, diferem, faltam = [], [], []
    for ic in icones:
        meus = set(caminhos(ic["d"]))
        achou = None
        for n in nossos:
            dele = set(caminhos(n["d"]))
            # **A IGUALDADE: todo caminho do Spotify esta no nosso.** *O nosso
            # pode ter mais (o `#baixada` tem dois desenhos), e continua igual.*
            if meus and meus <= dele:
                achou = ("igual", n)
                break
        if achou is None:
            # **O PARCIAL: o primeiro comando bate, e o desenho segue outro.**
            primeiro = caminhos(ic["d"])
            if primeiro:
                p0 = primeiro[0][:40]
                for n in nossos:
                    if any(c.startswith(p0) for c in caminhos(n["d"])):
                        achou = ("diferem", n)
                        break
        if achou is None:
            faltam.append(ic)
        elif achou[0] == "igual":
            iguais.append((ic, achou[1]))
        else:
            diferem.append((ic, achou[1]))

    print("  --- IGUAIS ao Spotify (os `d` batem) ---")
    for ic, n in iguais:
        print(f"    OK   {ic['rotulo'][:36].ljust(36)} nos: {n['arq']}")
    if not iguais:
        print("    (nenhum)")
    print()

    print("  --- DIFEREM (o desenho comeca igual, e segue outro) ---")
    for ic, n in diferem:
        print(f"    ~~   {ic['rotulo'][:36].ljust(36)} nos: {n['arq']}")
        a, b = caminhos(ic["d"]), caminhos(n["d"])
        print(f"         spotify: {len(a)} path, {sum(len(x) for x in a)} chars")
        print(f"         nosso:   {len(b)} path, {sum(len(x) for x in b)} chars")
        # **Onde eles divergem, exactamente.**
        if a and b:
            x, y = a[0], b[0]
            i = 0
            while i < min(len(x), len(y)) and x[i] == y[i]:
                i += 1
            print(f"         divergem no caractere {i}:")
            print(f"           spotify: ...{x[max(0,i-14):i+30]}")
            print(f"           nosso:   ...{y[max(0,i-14):i+30]}")
    if not diferem:
        print("    (nenhum)")
    print()

    print("  --- NAO TEMOS ---")
    for ic in faltam:
        print(f"    --   {ic['rotulo'][:36].ljust(36)} vista={ic['vista']}  {ic['tamanho']}")
        print(f"         {ic['d'][:100]}")
    if not faltam:
        print("    (nenhum)")
    print()

    print("=" * 78)
    print(f"  RESUMO: {len(iguais)} iguais · {len(diferem)} diferem · {len(faltam)} nao temos")
    print("=" * 78)

    # -----------------------------------------------------------------------
    # E O ARQUIVO COM OS DESENHOS DELES — para a troca ser possivel
    # -----------------------------------------------------------------------
    destino = os.path.join(APP, "icons", "do-spotify.json")
    with io.open(destino, "w", encoding="utf-8") as f:
        json.dump({"fonte": "o app do Spotify, pela porta 9222",
                   "icones": icones}, f, ensure_ascii=False, indent=1)
    print(f"  e os desenhos crus foram salvo em: {destino}")
    print("  (eles NAO foram aplicados - a troca e uma decisao)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
