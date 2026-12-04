"""O MINI PLAYER NA TELA - o defeito do print, medido e OLHADO.

O RELATO, LITERAL
=============================================================================
    "a tela fica preta, sobra uma tarja de ~120px no topo,
     a tela da biblioteca fica EM BRANCO,
     e o player fica espremido no canto DIREITO"

**Isso e um print de `127.0.0.1:4173/#/library` com o mini player ligado.**

O QUE ESTA SONDA MEDE - e ela OLHA, nao so pergunta
=============================================================================
1. **abre a biblioteca** numa janela do tamanho do mini player;
2. **liga o `body.is-mini-player`** - *a mesma classe que o botao liga;*
3. **le o `data-mini`** que o app calcula;
4. e mede **cada elemento que o CSS deveria tratar**:

       .desktop-shell · .player-dock · .now-playing · .timeline
       a CAPA · a BIBLIOTECA · o fundo do body

**O numero que decide:** *o `clientWidth` contra o `scrollWidth` de cada um, a
posicao (`getBoundingClientRect`), e a COR de fundo.*

**A PROVA NEGATIVA:** *ela roda os **tres** estados lado a lado:*

       A) SEM mini player, janela grande      -> o app normal
       B) SEM mini player, janela MINUSCULA   -> **o defeito sem a classe**
       C) COM mini player, janela minuscula   -> **o defeito que o operador viu**

*Se A, B e C forem iguais, a sonda esta cega.*
*Se B for ruim e C for bom, a classe esta fazendo o trabalho dela.*
"""

import os
import socket
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

JS_MEDIR = """() => {
  const r = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      x: Math.round(b.x), y: Math.round(b.y),
      w: Math.round(b.width), h: Math.round(b.height),
      display: cs.display, position: cs.position,
      overflowX: cs.overflowX, overflowY: cs.overflowY,
      visivel: b.width > 0 && b.height > 0,
      rolaX: el.scrollWidth > el.clientWidth + 1,
    };
  };
  return {
    dataMini: document.body.dataset.mini || null,
    isMini: document.body.classList.contains("is-mini-player"),
    fundoBody: getComputedStyle(document.body).backgroundColor,
    janela: { w: innerWidth, h: innerHeight },
    corpo: { scrollW: document.documentElement.scrollWidth,
             scrollH: document.documentElement.scrollHeight },
    shell: r(".desktop-shell"),
    dock: r(".player-dock"),
    nowPlaying: r(".now-playing"),
    timeline: r(".timeline"),
    capa: r(".player-dock .cover, .now-playing .cover, .player-cover"),
    biblioteca: r("#view-library, .library-view, main"),
    // **as regras que o CSS deveria aplicar** - o que o navegador calculou
    regrasShell: (() => {
      const e = document.querySelector(".desktop-shell");
      if (!e) return null;
      const cs = getComputedStyle(e);
      return { grid: cs.gridTemplateColumns, inset: cs.inset, padding: cs.padding };
    })(),
    regrasDock: (() => {
      const e = document.querySelector(".player-dock");
      if (!e) return null;
      const cs = getComputedStyle(e);
      return { grid: cs.gridTemplateColumns, inset: cs.inset,
               bottom: cs.bottom, left: cs.left, right: cs.right };
    })(),
  };
}"""

JS_LIGAR = """(ligar) => {
  document.body.classList.toggle("is-mini-player", ligar);
  window.dispatchEvent(new Event("resize"));
  return document.body.classList.contains("is-mini-player");
}"""


def medir(p, rotulo, largura, altura, ligar):
    p.set_viewport_size({"width": largura, "height": altura})
    p.evaluate(JS_LIGAR, ligar)
    p.wait_for_timeout(900)
    d = p.evaluate(JS_MEDIR)

    print(f"  ===== {rotulo} =====")
    print(f"    janela {d['janela']['w']}x{d['janela']['h']}   "
          f"is-mini-player={d['isMini']}   data-mini={d['dataMini']!r}")
    print(f"    fundo do body ..... {d['fundoBody']}")
    print(f"    documento ......... scroll {d['corpo']['scrollW']}x{d['corpo']['scrollH']}")

    for nome, chave in [("desktop-shell", "shell"), ("player-dock", "dock"),
                        ("now-playing", "nowPlaying"), ("timeline", "timeline"),
                        ("capa", "capa"), ("biblioteca", "biblioteca")]:
        e = d[chave]
        if not e:
            print(f"    {nome:16} ** NAO EXISTE na pagina")
            continue
        aviso = "  <<< ROLA NA HORIZONTAL" if e["rolaX"] else ""
        print(f"    {nome:16} x={e['x']:>5} y={e['y']:>5} {e['w']:>5}x{e['h']:<5} "
              f"{e['display']:>10} {e['position']:>8}{aviso}")

    if d["regrasShell"]:
        print(f"    shell: grid={d['regrasShell']['grid']}  inset={d['regrasShell']['inset']}")
    if d["regrasDock"]:
        g = d["regrasDock"]
        print(f"    dock:  left={g['left']} right={g['right']} bottom={g['bottom']}")
    print()

    # **o veredito por cenario** - o que o operador veria
    problemas = []
    if d["fundoBody"] in ("rgb(0, 0, 0)", "rgba(0, 0, 0, 0)"):
        problemas.append("fundo PRETO")
    if d["biblioteca"] and not d["biblioteca"]["visivel"]:
        problemas.append("biblioteca INVISIVEL")
    if d["capa"] and not d["capa"]["visivel"]:
        problemas.append("capa invisivel")
    if d["dock"] and d["dock"]["x"] > d["janela"]["w"] - 40:
        problemas.append("dock FORA da janela (a direita)")
    if d["corpo"]["scrollW"] > d["janela"]["w"] + 4:
        problemas.append(f"rolagem horizontal ({d['corpo']['scrollW']} > {d['janela']['w']})")
    return problemas, d


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  O MINI PLAYER NA TELA - os tres estados, lado a lado")
    print("=" * 78)
    print()
    print("  *o relato: 'a tela fica preta, a biblioteca fica em branco,")
    print("   e o player fica espremido no canto DIREITO'.*")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        erros = []
        p.on("pageerror", lambda e: erros.append(str(e)[:100]))
        p.goto(f"{base}/#/library", wait_until="load")
        p.wait_for_timeout(8000)

        # **as tres variantes do CSS** - a janela real do mini player e 480x276
        cenarios = [
            ("A) SEM mini, janela GRANDE  (o app normal)", 1400, 900, False),
            ("B) SEM mini, janela MINUSCULA (o defeito sem a classe)", 480, 276, False),
            ("C) COM mini, janela MINUSCULA (o que o operador viu)", 480, 276, True),
        ]
        resultados = []
        for rotulo, w, h, ligar in cenarios:
            problemas, d = medir(p, rotulo, w, h, ligar)
            resultados.append((rotulo, problemas, d))

        print("=" * 78)
        print("  --- O VEREDITO, por cenario ---")
        print()
        for rotulo, problemas, _ in resultados:
            if problemas:
                print(f"    {rotulo[:44]:46} ** {', '.join(problemas)}")
            else:
                print(f"    {rotulo[:44]:46} ok")
        print()

        a = resultados[0][1]
        bb = resultados[1][1]
        c = resultados[2][1]
        if not a and not bb and not c:
            print(">>> NENHUM PROBLEMA nos tres. *A sonda pode estar cega.*")
        elif c:
            print(f">>> O MINI PLAYER AINDA TEM DEFEITO: {', '.join(c)}")
        elif bb and not c:
            print(">>> A CLASSE ESTA FAZENDO O TRABALHO DELA:")
            print(f"    sem a classe, a janela pequena quebra ({', '.join(bb)});")
            print("    com a classe, nao quebra.")
        else:
            print(">>> O MINI PLAYER ESTA CERTO nesta janela.")
        if erros:
            print(f"    e {len(erros)} erro(s) de pagina: {erros[:2]}")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
