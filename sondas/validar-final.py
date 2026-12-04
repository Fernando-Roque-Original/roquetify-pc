"""Verificacao final no navegador: o app abre e toca depois das correcoes.

Roda o app de verdade no Chrome, clica em tocar e mede o que acontece.
Nao substitui os testes, mas prova o caminho que o usuario percorre.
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

        print("=== 1) o app abre? ===")
        pagina.goto(BASE, wait_until="networkidle")
        titulo = pagina.title()
        print(f"   titulo: {titulo}")
        print(f"   erros de console ate agora: {len(erros)}")
        for e in erros[:5]:
            print(f"     - {e}")

        print("\n=== 2) o selo de amostra aparece? (audioScope chegou ao front) ===")
        # Espera o redesenho por causa de /api/providers.
        pagina.wait_for_timeout(3000)
        selos = pagina.evaluate(
            """() => {
                const t = document.body.innerText;
                return {
                    temSelo: /amostra \\d+s/i.test(t),
                    temProviders: !!window.Roquetify,
                    versao: window.Roquetify?.version ?? null,
                };
            }"""
        )
        print(f"   {json.dumps(selos, ensure_ascii=False)}")

        print("\n=== 3) busca e clica em tocar na interface real ===")
        pagina.evaluate("() => { location.hash = '#/search'; }")
        pagina.wait_for_timeout(2500)
        campo = pagina.query_selector("input[type=search], input#search-input, input[placeholder*='usic' i], input[placeholder*='uscar' i]")
        if not campo:
            print("   [AVISO] nao achei o campo de busca")
        else:
            campo.fill("the weeknd blinding lights")
            campo.press("Enter")
            print("   busca enviada, esperando resultados...")
            pagina.wait_for_timeout(12000)

        clicados = pagina.evaluate(
            """() => {
                const botoes = [...document.querySelectorAll('button')].filter(b =>
                    /tocar|play|reproduzir/i.test(b.textContent ?? '') ||
                    /tocar|play/i.test(b.getAttribute('aria-label') ?? ''));
                if (!botoes.length) return { achou: 0 };
                botoes[0].click();
                return { achou: botoes.length, rotulo: botoes[0].textContent?.trim().slice(0, 40) };
            }"""
        )
        print(f"   botoes de tocar: {json.dumps(clicados, ensure_ascii=False)}")

        print("\n=== 4) 20 segundos de reproducao ===")
        pagina.wait_for_timeout(20000)
        estado = pagina.evaluate(
            """() => {
                const a = document.querySelector('audio');
                if (!a) return { erro: 'sem elemento audio' };
                return {
                    src: a.currentSrc || a.src || null,
                    duration: Number.isFinite(a.duration) ? Math.round(a.duration * 10) / 10 : null,
                    currentTime: Math.round(a.currentTime * 10) / 10,
                    paused: a.paused,
                    readyState: a.readyState,
                    networkState: a.networkState,
                    erro: a.error ? `${a.error.code}: ${a.error.message}` : null,
                    status: document.getElementById('source-status')?.textContent?.slice(0, 110) ?? null,
                };
            }"""
        )
        print(f"   {json.dumps(estado, ensure_ascii=False, indent=2)}")

        print("\n=== 5) o audio avancou de verdade? ===")
        avancou = estado.get("currentTime", 0) if isinstance(estado, dict) else 0
        if avancou and avancou > 5:
            print(f"   [OK] avancou {avancou}s — o audio toca de verdade")
        else:
            print(f"   [FALHA] so avancou {avancou}s")

        print(f"\n=== erros de console no total: {len(erros)} ===")
        for e in erros[:8]:
            print(f"   - {e}")

        pagina.screenshot(path="../validacao-final.png", full_page=False)
        print("\n   screenshot: validacao-final.png")
        navegador.close()

    return 0 if (avancou and avancou > 5) else 1


if __name__ == "__main__":
    sys.exit(main())
