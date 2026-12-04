"""O seek do YouTube Music esta morto? E nas fontes sem teto?

A Cassandra previu e eu confirmei: no YouTube o seek "trava limpo" porque o
teto corta em ~917 KB. Ela levantou que isso e o defeito de FUNDO — o
Content-Range so removeu o ruido.

Este teste mede a pergunta que importa para o usuario: das fontes que o app
oferece, em quais o seek FUNCIONA de verdade? Se o SoundCloud e o Audius
funcionam, a solucao e priorizar essas fontes na interface.
"""
import json
import sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4173"
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"


def medir_seek(pagina, rotulo, src, alvo, espera_ms=10000):
    pagina.evaluate(
        """(s) => {
            let a = document.querySelector('audio');
            if (!a) { a = document.createElement('audio'); document.body.appendChild(a); }
            a.pause(); a.removeAttribute('src'); a.load();
            a.src = s;
            a.play().catch(() => {});
        }""",
        src,
    )
    pagina.wait_for_timeout(6000)
    antes = pagina.evaluate(
        """() => { const a = document.querySelector('audio');
            return { dur: a.duration, ct: a.currentTime, rs: a.readyState }; }"""
    )
    pagina.evaluate(
        """(t) => { const a = document.querySelector('audio');
            a.currentTime = t; a.play().catch(()=>{}); }""",
        alvo,
    )
    pagina.wait_for_timeout(espera_ms)
    depois = pagina.evaluate(
        """() => { const a = document.querySelector('audio');
            return { ct: Math.round(a.currentTime*10)/10, rs: a.readyState,
                     paused: a.paused, err: a.error?.message ?? null }; }"""
    )
    chegou = abs(depois["ct"] - alvo) < 15
    print(f"\n  {rotulo}")
    print(f"    duracao {antes['dur']:.1f}s  |  seek pedido {alvo}s  |  parou em {depois['ct']}s")
    print(f"    readyState={depois['rs']}  paused={depois['paused']}  erro={depois['err']}")
    print(f"    {'[OK] o seek FUNCIONA' if chegou else '[FALHOU] o seek nao chega la'}")
    return chegou


def main():
    with sync_playwright() as p:
        navegador = p.chromium.launch(
            executable_path=CHROME,
            headless=False,
            args=["--autoplay-policy=no-user-gesture-required"],
        )
        pagina = navegador.new_page()
        pagina.goto(BASE, wait_until="networkidle")
        pagina.wait_for_timeout(2000)

        # Descobre uma faixa LONGA de cada fonte sem teto.
        #
        # A primeira tentativa escolheu uma faixa do Audius de 33,7s e pediu
        # seek para 120s — obviamente falhou, mas por ser faixa curta, nao
        # por o seek estar quebrado. Aqui filtramos por duracao minima de
        # 180s para o teste medir o que se propos a medir.
        alvos = pagina.evaluate(
            """async () => {
                const r = await fetch('/api/music-search?q=the%20weeknd%20blinding%20lights&limit=20');
                const j = await r.json();
                const longa = (i) => Number(i.durationSeconds ?? 0) >= 180;
                const sc = j.items.find(i => String(i.streamUrl||'').startsWith('soundcloud:') && longa(i));
                const au = j.items.find(i => String(i.streamUrl||'').startsWith('/api/music-stream/') && longa(i));
                const yt = j.items.find(i => String(i.streamUrl||'').startsWith('ytmusic:') && longa(i));
                return {
                    soundcloud: sc ? `/api/soundcloud-stream?trackId=${sc.streamUrl.split(':')[1]}` : null,
                    audius: au ? au.streamUrl : null,
                    youtube: yt ? `/api/ytmusic-stream?videoId=${yt.streamUrl.split(':')[1]}` : null,
                    duracoes: {
                        soundcloud: sc?.durationSeconds ?? null,
                        audius: au?.durationSeconds ?? null,
                        youtube: yt?.durationSeconds ?? null,
                    },
                };
            }"""
        )
        print("=== fontes encontradas (so faixas com 180s ou mais) ===")
        for k, v in alvos.items():
            if k != "duracoes":
                print(f"  {k:12} {v}")
        print(f"  duracoes: {json.dumps(alvos.get('duracoes', {}), ensure_ascii=False)}")

        resultados = {}
        if alvos.get("soundcloud"):
            resultados["SoundCloud"] = medir_seek(pagina, "SOUNDCLOUD — seek para 120s", alvos["soundcloud"], 120, 12000)
        if alvos.get("audius"):
            resultados["Audius"] = medir_seek(pagina, "AUDIUS — seek para 120s", alvos["audius"], 120, 12000)
        if alvos.get("youtube"):
            resultados["YouTube"] = medir_seek(pagina, "YOUTUBE MUSIC — seek para 90s", alvos["youtube"], 90, 10000)

        print("\n" + "=" * 60)
        print("  VEREDITO: em quais fontes o seek funciona?")
        print("=" * 60)
        for fonte, ok in resultados.items():
            print(f"  {fonte:12} {'FUNCIONA' if ok else 'NAO FUNCIONA'}")
        print("")
        boas = [f for f, ok in resultados.items() if ok]
        if boas:
            print(f"  >>> O seek funciona em: {', '.join(boas)}")
            print("  >>> A interface deveria preferir essas fontes.")
        navegador.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
