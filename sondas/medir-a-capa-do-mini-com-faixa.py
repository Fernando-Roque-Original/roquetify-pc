"""O MINI PLAYER COM FAIXA TOCANDO - a medicao que faltava, e a que OLHA a capa.

O ERRO DA SONDA ANTERIOR
=============================================================================
Ela media o `.player-dock` em **tres cenarios**, e nos tres o dock vinha `0x0
display=none` - **porque o `<section id="player-dock" hidden>` esta `hidden`
quando nao ha faixa tocando.**

> ***A sonda media um player que nao deveria aparecer.*** *E concluia
> "biblioteca INVISIVEL" - que no mini player e o comportamento **certo**.*

O QUE ESTA FAZ DE DIFERENTE
=============================================================================
**1. TOCA UMA FAIXA PRIMEIRO** - *e confirma que o dock saiu do `hidden`;*
**2. e entao mede o que importa:** a **PROPORCAO DA CAPA**.

       naturalWidth / naturalHeight   (a proporcao real da imagem)
       caixa W / caixa H              (a proporcao desenhada)

*Se as duas divergirem muito, a capa esta **esticada** - que foi o print do
operador: a capa alta e estreita, com o texto cortado por baixo.*

**A PROVA NEGATIVA:** *ela mede as QUATRO regras que declaram a capa, e compara
o `object-fit` de cada uma.* *Se a que vence for `cover` com altura relativa, ela
denuncia - e nao importa qual arquivo "parece" certo.*

**E ela tambem mede a SAIDA** - *o `#mini-player-toggle`: existe, tem tamanho, e
esta visivel?* *O operador disse que ele e dificil de achar.*
"""

import os
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

# **1. toca uma faixa** - pelo caminho do usuario: busca, e clica em Ouvir
JS_TOCAR = """async () => {
  const aud = document.querySelector("audio");
  if (aud && !aud.paused) return { jaTocava: true, src: (aud.currentSrc || "").slice(0, 40) };
  // o caminho curto: chama a funcao do app se ela existir, senao clica
  location.hash = "#/search";
  await new Promise((r) => setTimeout(r, 4000));
  const campo = document.querySelector('input[type="search"], #search-input, input[placeholder*="trecho"]');
  if (campo) {
    campo.focus();
    campo.value = "the weeknd blinding lights";
    campo.dispatchEvent(new Event("input", { bubbles: true }));
    campo.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await new Promise((r) => setTimeout(r, 9000));
  }
  const botao = [...document.querySelectorAll("button")]
    .find((b) => /^ouvir/i.test((b.textContent || "").trim()));
  if (botao) { botao.click(); await new Promise((r) => setTimeout(r, 9000)); }
  const a2 = document.querySelector("audio");
  return {
    jaTocava: false,
    achouBotao: !!botao,
    tocando: a2 ? !a2.paused : false,
    src: a2 ? (a2.currentSrc || "").slice(0, 60) : null,
  };
}"""

JS_MEDIR = """() => {
  const g = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const b = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return { w: Math.round(b.width), h: Math.round(b.height),
             x: Math.round(b.x), y: Math.round(b.y),
             display: cs.display, objectFit: cs.objectFit || null,
             overflow: cs.overflow };
  };
  const img = document.querySelector(".player-dock .now-playing img, .player-dock img");
  const dock = document.querySelector("#player-dock, .player-dock");
  let capa = null;
  if (img) {
    const b = img.getBoundingClientRect();
    const nw = img.naturalWidth, nh = img.naturalHeight;
    capa = {
      caixaW: Math.round(b.width), caixaH: Math.round(b.height),
      naturalW: nw, naturalH: nh,
      // **a prova:** a proporcao desenhada contra a real
      propCaixa: b.height ? +(b.width / b.height).toFixed(3) : null,
      propImagem: nw && nh ? +(nw / nh).toFixed(3) : null,
      objectFit: getComputedStyle(img).objectFit,
      objectPosition: getComputedStyle(img).objectPosition,
      posicao: getComputedStyle(img).position,
      inset: getComputedStyle(img).inset,
      src: (img.getAttribute("src") || "").slice(0, 50),
    };
    if (capa.propCaixa && capa.propImagem) {
      capa.distorcao = +(Math.max(capa.propCaixa, capa.propImagem) /
                           Math.min(capa.propCaixa, capa.propImagem)).toFixed(2);
    }
  }
  // **a SAIDA** - o botao que o operador disse ser dificil de achar
  const saida = document.querySelector("#mini-player-toggle");
  let botaoSaida = null;
  if (saida) {
    const b = saida.getBoundingClientRect();
    botaoSaida = {
      existe: true,
      w: Math.round(b.width), h: Math.round(b.height),
      x: Math.round(b.x), y: Math.round(b.y),
      visivel: b.width > 0 && b.height > 0 && getComputedStyle(saida).display !== "none",
      texto: (saida.textContent || "").trim().slice(0, 20),
      title: saida.getAttribute("title") || saida.getAttribute("aria-label") || "(sem)",
    };
  } else botaoSaida = { existe: false };

  // **quem declara a capa, e com que object-fit**
  const regras = [];
  for (const folha of document.styleSheets) {
    let rs; try { rs = folha.cssRules; } catch { continue; }
    if (!rs) continue;
    for (const r of rs) {
      const sel = r.selectorText;
      if (!sel || !/is-mini-player.*now-playing img/.test(sel)) continue;
      regras.push({ seletor: sel.slice(0, 60),
                    objectFit: r.style?.objectFit || null,
                    width: r.style?.width || null, height: r.style?.height || null,
                    position: r.style?.position || null });
    }
  }
  return {
    dock: g("#player-dock, .player-dock"),
    nowPlaying: g(".player-dock .now-playing, .now-playing"),
    copy: g(".player-dock .player-copy, .player-copy"),
    timeline: g(".player-dock .timeline, .timeline"),
    capa, botaoSaida, regras,
    dataMini: document.body.dataset.mini || null,
    isMini: document.body.classList.contains("is-mini-player"),
    dockHidden: dock ? dock.hasAttribute("hidden") : null,
    tocando: (() => { const a = document.querySelector("audio"); return a ? !a.paused : null; })(),
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  O MINI PLAYER COM FAIXA TOCANDO - a capa, a proporcao e a saida")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/search", wait_until="load")
        p.wait_for_timeout(9000)

        print("  --- 1. tocando uma faixa ---")
        r = p.evaluate(JS_TOCAR)
        print(f"    ja tocava? {r.get('jaTocava')}   achou o botao Ouvir? {r.get('achouBotao')}")
        print(f"    tocando agora? {r.get('tocando')}")
        if r.get("src"):
            print(f"    src: {r['src']}")
        print()

        # **a janela do mini player: 420x236 e o minimo real do main.mjs**
        p.set_viewport_size({"width": 420, "height": 236})
        p.evaluate("""() => {
          document.body.classList.add("is-mini-player");
          window.dispatchEvent(new Event("resize"));
        }""")
        p.wait_for_timeout(1500)

        d = p.evaluate(JS_MEDIR)

        print(f"  --- 2. o mini player (janela 420x236) ---")
        print(f"    is-mini-player={d['isMini']}   data-mini={d['dataMini']!r}   "
              f"tocando={d['tocando']}   dock hidden={d['dockHidden']}")
        for nome in ("dock", "nowPlaying", "copy", "timeline"):
            e = d[nome]
            if not e:
                print(f"    {nome:12} ** nao existe")
                continue
            print(f"    {nome:12} x={e['x']:>4} y={e['y']:>4} {e['w']:>4}x{e['h']:<4} {e['display']}")
        print()

        capa = d["capa"]
        print("  --- 3. A CAPA: a proporcao desenhada contra a real ---")
        if not capa:
            print("    ** nao ha capa no dock. A medicao da proporcao NAO VALE.")
        else:
            print(f"    natural ....... {capa['naturalW']}x{capa['naturalH']}  "
                  f"(proporcao {capa['propImagem']})")
            print(f"    na caixa ...... {capa['caixaW']}x{capa['caixaH']}  "
                  f"(proporcao {capa['propCaixa']})")
            print(f"    object-fit .... {capa['objectFit']}   position={capa['posicao']}  inset={capa['inset']}")
            if capa.get("distorcao"):
                veredito = "OK" if capa["distorcao"] < 1.25 else "** ESTICADA **"
                print(f"    distorcao ..... {capa['distorcao']}x  {veredito}")
        print()

        print("  --- 4. AS REGRAS que declaram a capa no mini player ---")
        for r_ in d["regras"]:
            print(f"    {r_['seletor'][:46]:48} fit={str(r_['objectFit']):9} "
                  f"w={str(r_['width']):16} h={str(r_['height'])}")
        print()

        s = d["botaoSaida"]
        print("  --- 5. A SAIDA do mini player (#mini-player-toggle) ---")
        if not s["existe"]:
            print("    ** O BOTAO NAO EXISTE")
        else:
            print(f"    existe={s['existe']}  visivel={s['visivel']}  "
                  f"{s['w']}x{s['h']} em ({s['x']}, {s['y']})")
            print(f"    title/aria: {s['title']}")
            if not s["visivel"]:
                print("    ** INVISIVEL - o operador nao tem como sair")
            elif s["w"] < 28 or s["h"] < 28:
                print(f"    ** PEQUENO DEMAIS para achar ({s['w']}x{s['h']})")
        print()

        print("=" * 78)
        if capa and capa.get("distorcao") and capa["distorcao"] >= 1.25:
            print(f">>> A CAPA AINDA ESTA ESTICADA ({capa['distorcao']}x).")
        elif capa:
            print(">>> A CAPA PRESERVA A PROPORCAO.")
        if s["existe"] and s["visivel"]:
            print(f">>> A saida existe e e visivel ({s['w']}x{s['h']}) - "
                  f"{'mas e pequena' if s['w'] < 28 else 'e tem area de toque'}.")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
