"""Valida a ordenacao por qualidade da fonte na interface real.

O servidor agora declara `prioridade` e `seekable`. A interface deve abrir a
lista pelas fontes que entregam a faixa inteira (SoundCloud, Audius) em vez
do YouTube Music, que trava em ~50 s por causa do teto do googlevideo.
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
        pagina.on("pageerror", lambda e: erros.append(str(e)))

        pagina.goto(BASE, wait_until="networkidle")
        pagina.wait_for_timeout(3000)

        print("=== 1) a interface leu prioridade/seekable? ===")
        leu = pagina.evaluate(
            """async () => {
                const r = await fetch('/api/providers');
                const j = await r.json();
                return {
                    total: j.providers.length,
                    temPrioridade: j.providers.filter(p => p.prioridade !== undefined).length,
                    temSeekable: j.providers.filter(p => p.seekable !== undefined).length,
                    temTeto: j.providers.filter(p => p.truncatedAt).map(p => p.id),
                };
            }"""
        )
        print(f"   {json.dumps(leu, ensure_ascii=False)}")

        print("\n=== 2) busca e ordem das fontes exibidas ===")
        pagina.evaluate("() => { location.hash = '#/search'; }")
        pagina.wait_for_timeout(2000)
        campo = pagina.query_selector("input")
        campo.fill("the weeknd blinding lights")
        campo.press("Enter")
        pagina.wait_for_timeout(15000)

        ordem = pagina.evaluate(
            """() => {
                const textos = [...document.querySelectorAll('.source-badge, .track-source, [class*=source]')]
                    .map(e => (e.textContent ?? '').trim())
                    .filter(t => t.length > 1 && t.length < 60);
                return [...new Set(textos)].slice(0, 14);
            }"""
        )
        print("   selos de fonte na ordem em que aparecem:")
        for i, t in enumerate(ordem):
            print(f"     {i+1:2}. {t}")

        print("\n=== 3) as fontes sem teto vem primeiro? ===")
        semTeto = ("soundcloud", "audius", "internet archive", "archive")
        comTeto = ("youtube", "toca ~")
        primeiraSemTeto = next((i for i, t in enumerate(ordem)
                                if any(s in t.lower() for s in semTeto)), None)
        primeiraComTeto = next((i for i, t in enumerate(ordem)
                                if any(s in t.lower() for s in comTeto)), None)
        print(f"   primeira fonte sem teto: indice {primeiraSemTeto}")
        print(f"   primeira fonte com teto: indice {primeiraComTeto}")
        if primeiraSemTeto is not None and (primeiraComTeto is None or primeiraSemTeto < primeiraComTeto):
            print("   [OK] a lista abre por uma fonte que entrega a faixa inteira")
        else:
            print("   [FALHA] a lista abre por uma fonte com teto")

        print("\n=== 4) o aviso de teto aparece no selo? ===")
        temAviso = any("toca ~" in t.lower() or "amostra" in t.lower() for t in ordem)
        print(f"   algum selo avisa limitacao: {temAviso}")
        for t in ordem:
            if "toca ~" in t.lower() or "amostra" in t.lower():
                print(f"     -> {t}")

        print(f"\n=== erros de pagina: {len(erros)} ===")
        for e in erros[:5]:
            print(f"   {e[:160]}")

        navegador.close()

    ok = primeiraSemTeto is not None and (primeiraComTeto is None or primeiraSemTeto < primeiraComTeto)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
