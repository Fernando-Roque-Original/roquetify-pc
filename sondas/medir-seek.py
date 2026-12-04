"""Mede o seek no YouTube via proxy, como a Cassandra pediu.

Ela levantou a hipotese: eu anunciei Content-Range /917504 em vez de
/3751853. Isso e seguro para a duracao (que vem do container ou do meu
fallback), mas pode afetar o seek. A previsao dela: o seek funciona ate
~917 KB (~45 s) e falha depois, com ou sem a troca.

Mede os tres itens que ela listou:
  1. seek para 30 s (dentro dos 917 KB) -> deve tocar
  2. seek para 90 s (fora)              -> travar limpo ou sujo?
  3. as requisicoes de Range disparadas em cada seek
"""
import json
import sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4173"
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"

# Faixa do YouTube resolvida pelo proxy. QU8wLdomMv0 tem 2446912 bytes,
# teto de 917504, duracao 149,4 s.
VIDEO = "QU8wLdomMv0"


def main():
    with sync_playwright() as p:
        navegador = p.chromium.launch(
            executable_path=CHROME,
            headless=False,
            args=["--autoplay-policy=no-user-gesture-required"],
        )
        pagina = navegador.new_page()

        requisicoes = []
        pagina.on(
            "request",
            lambda r: requisicoes.append((r.url, r.headers.get("range", "")))
            if "/api/ytmusic-stream" in r.url
            else None,
        )
        erros = []
        pagina.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)

        pagina.goto(BASE, wait_until="networkidle")
        pagina.wait_for_timeout(2000)

        print("=== montando o player direto na rota do proxy ===")
        pagina.evaluate(
            """(vid) => {
                let a = document.querySelector('audio');
                if (!a) { a = document.createElement('audio'); document.body.appendChild(a); }
                a.src = `/api/ytmusic-stream?videoId=${vid}`;
                a.play().catch(() => {});
            }""",
            VIDEO,
        )
        pagina.wait_for_timeout(8000)

        base = pagina.evaluate(
            """() => { const a = document.querySelector('audio');
                return { dur: a.duration, ct: a.currentTime, rs: a.readyState, err: a.error?.message ?? null }; }"""
        )
        print(f"   estado inicial: {json.dumps(base, ensure_ascii=False)}")

        for alvo in (30, 90, 130):
            print(f"\n=== SEEK para {alvo}s ===")
            requisicoes.clear()
            erros.clear()
            pagina.evaluate(
                """(t) => { const a = document.querySelector('audio'); a.currentTime = t; a.play().catch(()=>{}); }""",
                alvo,
            )
            pagina.wait_for_timeout(9000)
            depois = pagina.evaluate(
                """() => { const a = document.querySelector('audio');
                    return { ct: Math.round(a.currentTime*10)/10, rs: a.readyState,
                             paused: a.paused, err: a.error?.message ?? null,
                             seekable: a.seekable.length ? [a.seekable.start(0), a.seekable.end(0)] : null }; }"""
            )
            print(f"   depois: ct={depois['ct']}s  readyState={depois['rs']}  paused={depois['paused']}")
            print(f"   seekable: {depois['seekable']}")
            print(f"   erro do elemento: {depois['err']}")
            avancou = abs(depois["ct"] - alvo) < 15
            print(f"   {'[OK] chegou perto do alvo' if avancou else '[FALHOU] nao chegou ao alvo'}")
            print(f"   requisicoes de Range disparadas: {len(requisicoes)}")
            for url, rng in requisicoes[:6]:
                print(f"     {rng or '(sem Range)'}")
            if erros:
                print(f"   erros de console: {erros[:3]}")

        navegador.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
