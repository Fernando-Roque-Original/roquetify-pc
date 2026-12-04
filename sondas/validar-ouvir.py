"""Caca o 502 e clica em "Ouvir" — o botao real de tocar."""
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

        falhas = []
        pagina.on(
            "response",
            lambda r: falhas.append((r.status, r.url)) if r.status >= 400 else None,
        )
        erros = []
        pagina.on("console", lambda m: erros.append(f"{m.type}: {m.text}") if m.type == "error" else None)
        pagina.on("pageerror", lambda e: erros.append(f"pageerror: {e}"))

        pagina.goto(BASE, wait_until="networkidle")
        pagina.wait_for_timeout(2500)

        print("=== 1) requisicoes com falha ao abrir a home ===")
        for st, url in falhas:
            print(f"   {st}  {url[:150]}")
        if not falhas:
            print("   (nenhuma)")

        print("\n=== 2) busca ===")
        falhas.clear()
        pagina.evaluate("() => { location.hash = '#/search'; }")
        pagina.wait_for_timeout(2000)
        campo = pagina.query_selector("input")
        campo.fill("the weeknd blinding lights")
        campo.press("Enter")
        pagina.wait_for_timeout(14000)

        print("   requisicoes com falha durante a busca:")
        for st, url in falhas:
            print(f"   {st}  {url[:150]}")
        if not falhas:
            print("   (nenhuma)")

        print("\n=== 3) clicando em 'Ouvir' (o botao real) ===")
        falhas.clear()
        resultado = pagina.evaluate(
            """() => {
                const bs = [...document.querySelectorAll('button')]
                    .filter(b => /^ouvir$/i.test((b.textContent ?? '').trim()));
                if (!bs.length) return { achou: 0 };
                bs[0].click();
                return { achou: bs.length };
            }"""
        )
        print(f"   botoes 'Ouvir' encontrados: {resultado['achou']}")

        print("\n=== 4) 25 segundos de reproducao ===")
        pagina.wait_for_timeout(25000)
        estado = pagina.evaluate(
            """() => {
                const a = document.querySelector('audio');
                if (!a) return { erro: 'sem elemento audio' };
                return {
                    src: (a.currentSrc || a.src || '').replace(location.origin, '').slice(0, 60),
                    duration: Number.isFinite(a.duration) ? Math.round(a.duration * 10) / 10 : null,
                    currentTime: Math.round(a.currentTime * 10) / 10,
                    paused: a.paused,
                    readyState: a.readyState,
                    erro: a.error ? `${a.error.code}: ${a.error.message}` : null,
                    status: document.getElementById('source-status')?.textContent?.slice(0, 95) ?? null,
                };
            }"""
        )
        print(f"   {json.dumps(estado, ensure_ascii=False, indent=2)}")

        if falhas:
            print("\n   requisicoes com falha durante a reproducao:")
            for st, url in falhas:
                print(f"   {st}  {url[:150]}")

        avancou = estado.get("currentTime", 0) if isinstance(estado, dict) else 0
        print("")
        if avancou and avancou > 8:
            print(f"   [OK] o audio avancou {avancou}s tocando de verdade")
        else:
            print(f"   [FALHA] avancou apenas {avancou}s")

        print(f"\n=== erros de console: {len(erros)} ===")
        for e in erros[:10]:
            print(f"   - {e[:160]}")

        navegador.close()

    return 0 if (avancou and avancou > 8) else 1


if __name__ == "__main__":
    sys.exit(main())
