"""Clica na faixa certa e prova que o audio toca.

O teste anterior clicou num botao cujo rotulo era "▰" — nao era o de tocar.
Aqui eu procuro o botao pelo aria-label, que e o que descreve a acao.
"""
import json
import sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4173"
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"


def main():
    with sync_playwright() as p:
        navegador = p.chromium.launch(
            executable_path=CHROME,
            headless=False,
            args=["--autoplay-policy=no-user-gesture-required"],
        )
        pagina = navegador.new_page()
        erros = []
        pagina.on("console", lambda m: erros.append(f"{m.type}: {m.text}") if m.type == "error" else None)
        pagina.on("pageerror", lambda e: erros.append(f"pageerror: {e}"))

        pagina.goto(BASE, wait_until="networkidle")
        pagina.wait_for_timeout(2500)

        print("=== 1) todos os botoes da tela, com aria-label ===")
        botoes = pagina.evaluate(
            """() => [...document.querySelectorAll('button')].map((b, i) => ({
                i,
                texto: (b.textContent ?? '').trim().slice(0, 30),
                aria: b.getAttribute('aria-label') ?? '',
                titulo: b.getAttribute('title') ?? '',
                classe: (b.className ?? '').toString().slice(0, 50),
            })).filter(b => b.aria || b.titulo || b.texto)"""
        )
        for b in botoes[:25]:
            print(f"   [{b['i']:2}] texto={b['texto']!r:32} aria={b['aria']!r:28} title={b['titulo']!r}")

        print("\n=== 2) busca ===")
        pagina.evaluate("() => { location.hash = '#/search'; }")
        pagina.wait_for_timeout(2000)
        campo = pagina.query_selector("input[type=search], input#search-input, input[placeholder*='usic' i], input[placeholder*='uscar' i], input")
        campo.fill("the weeknd blinding lights")
        campo.press("Enter")
        pagina.wait_for_timeout(14000)

        print("=== 3) botoes DEPOIS da busca ===")
        depois = pagina.evaluate(
            """() => [...document.querySelectorAll('button')].map((b, i) => ({
                i,
                texto: (b.textContent ?? '').trim().slice(0, 26),
                aria: b.getAttribute('aria-label') ?? '',
                titulo: b.getAttribute('title') ?? '',
            })).filter(b => /tocar|play|reproduzir/i.test(b.aria + ' ' + b.titulo + ' ' + b.texto))"""
        )
        for b in depois[:10]:
            print(f"   [{b['i']:2}] texto={b['texto']!r:28} aria={b['aria']!r:30}")

        if not depois:
            print("   [AVISO] nenhum botao de tocar encontrado; clicando no primeiro card")
            clicou = pagina.evaluate(
                """() => {
                    const card = document.querySelector('[data-track], .track-card, .card, li');
                    if (!card) return false;
                    card.click();
                    return true;
                }"""
            )
            print(f"   clicou no card: {clicou}")
        else:
            alvo = depois[0]["i"]
            clicou = pagina.evaluate(
                """(idx) => {
                    const bs = [...document.querySelectorAll('button')];
                    const b = bs.find((x, i) => i === idx);
                    if (!b) return false;
                    b.click();
                    return true;
                }""",
                alvo,
            )
            print(f"   clicou no botao [{alvo}] {depois[0]['aria']!r}: {clicou}")

        print("\n=== 4) 22 segundos de reproducao ===")
        pagina.wait_for_timeout(22000)
        estado = pagina.evaluate(
            """() => {
                const a = document.querySelector('audio');
                if (!a) return { erro: 'sem elemento audio' };
                return {
                    src: (a.currentSrc || a.src || '').replace(location.origin, '').slice(0, 70),
                    duration: Number.isFinite(a.duration) ? Math.round(a.duration * 10) / 10 : null,
                    currentTime: Math.round(a.currentTime * 10) / 10,
                    paused: a.paused,
                    readyState: a.readyState,
                    erro: a.error ? `${a.error.code}: ${a.error.message}` : null,
                    status: document.getElementById('source-status')?.textContent?.slice(0, 100) ?? null,
                };
            }"""
        )
        print(f"   {json.dumps(estado, ensure_ascii=False, indent=2)}")

        avancou = estado.get("currentTime", 0) if isinstance(estado, dict) else 0
        print("")
        if avancou and avancou > 8:
            print(f"   [OK] o audio avancou {avancou}s tocando de verdade")
        else:
            print(f"   [FALHA] avancou apenas {avancou}s")

        print(f"\n=== erros de console: {len(erros)} ===")
        for e in erros[:8]:
            print(f"   - {e}")

        navegador.close()

    return 0 if (avancou and avancou > 8) else 1


if __name__ == "__main__":
    sys.exit(main())
