"""QUAL REGRA ESCONDE O PLAYER - a pergunta que a sonda anterior nao fez.

O QUE A SONDA ANTERIOR MOSTROU
=============================================================================
    C) COM mini, janela 480x276:
       desktop-shell ... 0x0  display=none
       player-dock ..... 0x0  display=none     <<< POR QUE?
       now-playing ..... 0x0  display=block
       biblioteca ...... 0x0  display=block

**E o `index.html` diz que o `.now-playing` esta no BODY, FORA do
`.desktop-shell`.** *Entao a regra do shell nao explica o dock em `none`.*

> *Duas hipoteses, e elas se distinguem:*
>
>   A) o `.player-dock` E um filho do `.desktop-shell` - *e o que eu vi no
>      `body` e outro elemento;*
>   B) existe uma regra que esconde o dock DIRETAMENTE - *num dos dois blocos
>      antigos de `is-mini-player` (`L1055` e `L1442`).*

O QUE ESTA SONDA FAZ
=============================================================================
1. **a ARVORE real do DOM** - *onde o `.player-dock` vive, e quem e o pai dele;*
2. **as REGRAS que casam** - *`document.styleSheets` varrido, e para cada regra
   de `is-mini-player` que toca o dock/shell/now-playing: o seletor e se casou;*
3. **quem venceu** - *o `display` computado, e a regra que o produziu.*

**A PROVA NEGATIVA:** *ela roda com e sem o `is-mini-player`.*
*Uma regra que aparece nos dois nao e a causa.*
"""

import os
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

# **o que o navegador sabe e o arquivo nao conta** - a cascata resolvida
JS_ARVORE = """() => {
  const d = document.querySelector(".player-dock");
  const s = document.querySelector(".desktop-shell");
  const caminho = (el) => {
    const partes = [];
    let n = el;
    while (n && n !== document.body && partes.length < 6) {
      partes.unshift(n.tagName.toLowerCase() + (n.id ? "#" + n.id : "") +
        (n.className && typeof n.className === "string" ? "." + n.className.trim().split(/\\s+/)[0] : ""));
      n = n.parentElement;
    }
    return partes.join(" > ");
  };
  return {
    temDock: !!d,
    caminhoDock: d ? caminho(d) : null,
    paiDoDock: d?.parentElement?.className || null,
    dockDentroDoShell: !!(d && s && s.contains(d)),
    shellContemNowPlaying: !!(s && s.querySelector(".now-playing")),
    agoraNoShell: s ? s.querySelectorAll(".player-dock").length : null,
    // **as duas classes que o CSS cita** - existem no DOM?
    classes: {
      desktopShell: !!s,
      playerDock: !!d,
      nowPlaying: !!document.querySelector(".now-playing"),
      timeline: !!document.querySelector(".timeline"),
    },
  };
}"""

# **varrer as folhas de estilo: quem declara o que, e quem casou**
JS_REGRAS = """() => {
  const alvos = [".player-dock", ".desktop-shell", ".now-playing", ".timeline", "#view-library"];
  const achadas = [];
  for (const folha of document.styleSheets) {
    let regras;
    try { regras = folha.cssRules; } catch { continue; }
    if (!regras) continue;
    for (const r of regras) {
      const sel = r.selectorText;
      if (!sel || !sel.includes("is-mini-player")) continue;
      // **ela esconde?** - procura display:none no texto
      const esconde = /display\\s*:\\s*none/.test(r.style?.cssText || "");
      for (const alvo of alvos) {
        if (!sel.includes(alvo)) continue;
        let casou = null;
        try { casou = document.querySelector(sel) !== null; } catch { casou = "seletor invalido"; }
        achadas.push({
          alvo,
          seletor: sel.slice(0, 118),
          esconde,
          display: r.style?.display || null,
          casou,
        });
      }
      // **o `display` que ela pede, mesmo sem citar os alvos**
      if (/display/.test(r.style?.cssText || "")) {
        achadas.push({ alvo: "(geral)", seletor: sel.slice(0, 118),
                       esconde, display: r.style?.display || null, casou: null });
      }
    }
  }
  return achadas;
}"""

JS_LIGAR = """(ligar) => {
  document.body.classList.toggle("is-mini-player", ligar);
  window.dispatchEvent(new Event("resize"));
  return document.body.classList.contains("is-mini-player");
}"""

JS_ESTADO = """() => {
  const g = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const cs = getComputedStyle(e);
    const b = e.getBoundingClientRect();
    return { display: cs.display, vis: cs.visibility, w: Math.round(b.width),
             h: Math.round(b.height), pos: cs.position };
  };
  return {
    shell: g(".desktop-shell"), dock: g(".player-dock"),
    now: g(".now-playing"), time: g(".timeline"),
    fundo: getComputedStyle(document.body).backgroundColor,
    mini: document.body.classList.contains("is-mini-player"),
    dataMini: document.body.dataset.mini || null,
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  QUAL REGRA ESCONDE O PLAYER")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 480, "height": 276})
        p = ctx.new_page()
        p.goto(f"{base}/#/library", wait_until="load")
        p.wait_for_timeout(8000)

        # -------------------------------------------------------------------
        # 1. A ARVORE
        # -------------------------------------------------------------------
        a = p.evaluate(JS_ARVORE)
        print("  --- 1. onde o `.player-dock` VIVE, no DOM real ---")
        print(f"    existe? ................ {a['temDock']}")
        print(f"    caminho ................ {a['caminhoDock']}")
        print(f"    pai .................... {a['paiDoDock']}")
        print(f"    DENTRO do desktop-shell? {a['dockDentroDoShell']}   <<< a resposta")
        print(f"    o shell contem now-playing? {a['shellContemNowPlaying']}")
        print(f"    `.player-dock` dentro do shell: {a['agoraNoShell']}")
        print()
        print(f"    as classes que o CSS cita:")
        for k, v in a["classes"].items():
            print(f"      {k:16} existe no DOM? {v}")
        print()

        # -------------------------------------------------------------------
        # 2. AS REGRAS, com e sem a classe
        # -------------------------------------------------------------------
        for ligar in (False, True):
            p.evaluate(JS_LIGAR, ligar)
            p.wait_for_timeout(700)
            est = p.evaluate(JS_ESTADO)
            rot = "COM is-mini-player" if ligar else "SEM is-mini-player"
            print(f"  --- 2. {rot} (janela 480x276) ---")
            for nome in ("shell", "dock", "now", "time"):
                e = est[nome]
                if e:
                    print(f"    {nome:6} display={e['display']:>10}  {e['w']:>4}x{e['h']:<4} pos={e['pos']}")
                else:
                    print(f"    {nome:6} ** nao existe")
            print(f"    fundo={est['fundo']}  data-mini={est['dataMini']!r}")
            print()

        # -------------------------------------------------------------------
        # 3. QUEM CASOU
        # -------------------------------------------------------------------
        p.evaluate(JS_LIGAR, True)
        p.wait_for_timeout(500)
        regras = p.evaluate(JS_REGRAS)
        print("  --- 3. as regras de `is-mini-player` que citam os alvos ---")
        print(f"    {len(regras)} regras encontradas nas folhas de estilo")
        print()
        print(f"    {'alvo':14} {'esconde?':9} {'casou?':8} seletor")
        for r in regras:
            esc = "SIM" if r["esconde"] else "-"
            cas = {True: "SIM", False: "nao", None: "-"}.get(r["casou"], str(r["casou"]))
            marca = "  <<<" if (r["esconde"] and r["casou"] is True) else ""
            print(f"    {r['alvo']:14} {esc:9} {cas:8} {r['seletor'][:66]}{marca}")
        print()

        print("=" * 78)
        print("  *a linha com `SIM` nas duas colunas e a CULPADA.*")
        print("  *e ela tem de aparecer SO com a classe ligada.*")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
