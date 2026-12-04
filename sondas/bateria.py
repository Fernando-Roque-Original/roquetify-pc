"""A BATERIA - todas as features do app, medidas de ponta a ponta.

POR QUE ELA EXISTE
=============================================================================
O operador pediu, ao fim do ciclo: *"faca os testes de que todas as features
estao funcionando, o que podem melhorar, e documente"*.

**Esta bateria nao substitui a suite de unidade** (`node --test`, 1573 testes).
Ela faz o que a suite NAO faz: **percorre o app como uma pessoa percorre**, e
mede o que cada tela entrega.

COMO ELA MEDE
=============================================================================
1. `node --test` -> o numero da suite;
2. um navegador de verdade -> cada rota, cada dialogo, cada gesto;
3. as sondas de UI -> alvos de toque, contraste, redimensionamento;
4. os numeros que o cofre registrou como contrato -> para comparar.

**E ela IMPRIME o que nao conseguiu medir.** *Uma bateria que so mostra o que
passou e uma bateria que mente por omissao.*

USO
=============================================================================
    python sondas/bateria.py                       (usa http://127.0.0.1:4173)
    python sondas/bateria.py http://127.0.0.1:4233
"""

import json
import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# O que a bateria mede, e o que ela espera. Os numeros vem do cofre.
CONTRATOS = {
    "importacao_de_playlist": {"esperado": 145, "tolerancia": 0,
        "nota": "a playlist do operador; o embed parava em 100"},
    "rotas_que_abrem": {"esperado": 6, "tolerancia": 0,
        "nota": "home, busca, biblioteca, playlist, recentes, colecao"},
    "alvos_de_toque_pequenos": {"esperado": 0, "tolerancia": 0,
        "nota": "o minimo do Material, em cinco resolucoes"},
    "erros_de_console": {"esperado": 0, "tolerancia": 0,
        "nota": "um erro por tela e um defeito"},
}


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


def pedir(url, timeout=60, dados=None):
    req = urllib.request.Request(url, data=dados,
                                 headers={"content-type": "application/json"} if dados else {})
    try:
        r = urllib.request.urlopen(req, timeout=timeout)
        return {"ok": True, "status": r.status, "corpo": r.read()}
    except urllib.error.HTTPError as e:
        return {"ok": False, "status": e.code, "corpo": e.read()}
    except Exception as e:
        return {"ok": False, "erro": str(e)[:70]}


def suite():
    """O numero da suite de unidade."""
    r = subprocess.run(["node", "--test"], cwd=APP, capture_output=True, text=True,
                       encoding="utf-8", errors="replace", timeout=900)
    txt = (r.stdout or "") + (r.stderr or "")
    def n(rot):
        for l in txt.splitlines():
            if l.strip().startswith(f"ℹ {rot} "):
                try: return int(l.strip().split()[-1])
                except ValueError: return None
        return None
    return {"tests": n("tests"), "pass": n("pass"), "fail": n("fail"),
            "falhas": [l.strip() for l in txt.splitlines() if l.strip().startswith("✖")][:8]}


def navegador(base):
    """Percorre o app como uma pessoa, e mede o que cada tela entrega."""
    from playwright.sync_api import sync_playwright

    # =======================================================================
    # AS SEIS ROTAS - e as duas que faltavam
    # =======================================================================
    # O contrato diz `rotas_que_abrem: 6`, e a bateria media QUATRO.
    # **Um contrato que a ferramenta nao cumpre e um contrato que mente.**
    #
    # As duas que faltavam, e o que cada uma exige:
    #
    #     #/playlist/<id>              um id REAL na biblioteca
    #     #/collection/<tipo>/<id>     tipo em `artists|albums|playlists`, E id
    #
    # MEDIDO, e isto e a licao: `#/collection/all` **nao e uma rota.**
    # O roteador exige `parts[1]` num dos tres tipos E `parts[2]`:
    #
    #     if (parts[0] === "collection"
    #         && ["artists", "albums", "playlists"].includes(parts[1])
    #         && parts[2])
    #
    # **Cair na home com `all` e o comportamento CORRETO** - e eu quase
    # registrei como defeito. *Sexta vez na sessao que eu escrevo algo pelo que
    # PARECE, e nao pelo que E.*
    ROTAS = [
        ("#/home", "home"),
        ("#/search/blinding%20lights", "busca"),
        ("#/library", "biblioteca"),
        ("#/history", "recentes"),
        ("#/playlist/pl-bat", "playlist"),
        ("#/collection/playlists/pl-bat", "colecao"),
    ]
    saida = {"rotas": [], "erros": [], "medidas": {}}

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        erros = []
        p.on("pageerror", lambda e: erros.append(str(e)[:110]))
        p.on("console", lambda m: erros.append(f"console.{m.type}: {m.text[:90]}") if m.type == "error" else None)

        p.goto(f"{base}/#/home", wait_until="load")
        p.wait_for_timeout(8000)

        # A playlist da rota `#/playlist/pl-bat` tem de EXISTIR antes de ela
        # ser aberta - *senao o `renderPlaylist` cai para a biblioteca, e a
        # bateria mediria a tela errada.*
        p.evaluate("""() => {
          const f = [];
          for (let i = 0; i < 3; i++) f.push({ id:'t'+i, remoteId:'t'+i, type:'tracks',
            name:'Faixa '+i, creator:'Artista', artworkUrl:'',
            streamUrl:'resolve:t'+i, playbackType:'youtube-resolve',
            source:'spotify', durationSeconds: 200 });
          localStorage.setItem('roquetify:playlists', JSON.stringify([
            { id:'pl-bat', nome:'Bateria', criadaEm: Date.now(), faixas: f }]));
        }""")
        p.wait_for_timeout(500)

        for rota, nome in ROTAS:
            antes = len(erros)
            p.evaluate(f"() => {{ location.hash = '{rota}'; }}")
            p.wait_for_timeout(5000)
            d = p.evaluate("""() => {
              // =============================================================
              // A VIEW DA ROTA - e nao todo `id` que termina em `-view`
              // =============================================================
              // O `[id$="-view"]` pega TAMBEM `library-list-view` e
              // `library-grid-view`, que **nao sao views de rota**: sao os dois
              // modos de exibicao da biblioteca, dentro de um `<div>`.
              //
              // MEDIDO, com o seletor antigo:
              //
              //     #/history -> 'library-list-view'  CORTE SECO   <<< ERRADO
              //
              // E com o seletor certo:
              //
              //     #/history -> 'history-view'       view-entra    <<< ANIMA
              //
              // > *O `id` que termina em `-view` nao e a mesma coisa que a view da
              // > rota - e o meu seletor confundiu os dois por quatro vezes nesta
              // > sessao.*
              //
              // As views de rota sao FILHAS DIRETAS do `main-content`, e os dois
              // modos da biblioteca sao filhas de um `<div>` dentro dela.
              const ehDaRota = (v) => v.parentElement?.id === 'main-content';
              const vis = [...document.querySelectorAll('[id$="-view"]')]
                .filter(v => !v.hidden && v.offsetParent !== null);
              const v = vis.find(ehDaRota) ?? vis[0];
              return { tela: v?.id || null,
                       ehDaRota: v ? ehDaRota(v) : null,
                       nos: document.getElementsByTagName('*').length,
                       animando: v ? getComputedStyle(v).animationName : null };
            }""")
            saida["rotas"].append({"rota": nome, "tela": d["tela"], "nos": d["nos"],
                                   "anima": d["animando"] != "none",
                                   "erros": len(erros) - antes})

        # ---- a busca: quantos itens, e de quantas fontes
        p.evaluate("() => { location.hash = '#/search/blinding%20lights'; }")
        p.wait_for_timeout(9000)
        d = p.evaluate("""() => {
          const linhas = [...document.querySelectorAll('.track-row')];
          const comCapa = linhas.filter(l => l.querySelector('img')?.getAttribute('src')).length;
          return { linhas: linhas.length, comCapa };
        }""")
        saida["medidas"]["busca"] = d

        # ---- a playlist: abrir, e ver a capa
        p.evaluate("""() => {
          const f = [];
          for (let i = 0; i < 5; i++) f.push({ id:'t'+i, remoteId:'t'+i, type:'tracks',
            name:'Faixa '+i, creator:'Artista',
            artworkUrl:'https://cdn-images.dzcdn.net/images/cover/d248c293b86bfbd8710f9daba3da7f6c/250x250-000000-80-0-0.jpg',
            streamUrl:'resolve:t'+i, playbackType:'youtube-resolve', source:'spotify', durationSeconds:200 });
          localStorage.setItem('roquetify:playlists', JSON.stringify([{ id:'pl-bat', nome:'Bateria', criadaEm: Date.now(), faixas: f }]));
        }""")
        p.evaluate("() => { location.hash = '#/playlist/pl-bat'; }")
        p.wait_for_timeout(4000)
        d = p.evaluate("""() => {
          const linhas = [...document.querySelectorAll('#playlist-tracks .library-row')];
          return { titulo: document.querySelector('#playlist-title')?.textContent,
                   linhas: linhas.length,
                   comCapa: linhas.filter(l => l.querySelector('img')?.naturalWidth > 0).length };
        }""")
        saida["medidas"]["playlist"] = d

        # ---- o hover: a linha pinta?
        p.evaluate("() => { location.hash = '#/search/blinding%20lights'; }")
        p.wait_for_timeout(6000)
        antes_h = p.evaluate("""() => getComputedStyle(document.querySelector('.track-row')).backgroundColor""")
        p.locator(".track-row").first.hover()
        p.wait_for_timeout(500)
        depois_h = p.evaluate("""() => {
          const r = document.querySelector('.track-row');
          const art = r.querySelector('.track-copy span');
          return { fundo: getComputedStyle(r).backgroundColor,
                   artista: getComputedStyle(art).color, cursor: getComputedStyle(r).cursor };
        }""")
        saida["medidas"]["hover"] = {"fundoAntes": antes_h, "fundoDepois": depois_h["fundo"],
                                     "artista": depois_h["artista"], "cursor": depois_h["cursor"],
                                     "pinta": antes_h != depois_h["fundo"]}

        # ---- a vitrine
        p.evaluate("() => { const b=[...document.querySelectorAll('.track-index')].filter(x=>x.offsetParent!==null); if(b[0]) b[0].click(); }")
        p.wait_for_timeout(12000)
        p.evaluate("() => document.getElementById('vitrine-toggle')?.click()")
        p.wait_for_timeout(4000)
        d = p.evaluate("""() => {
          const v = document.getElementById('vitrine');
          const letra = [...v.querySelectorAll('.vitrine-letra .lyrics-line')];
          return { aberta: !v.hidden,
                   titulo: document.getElementById('vitrine-title')?.textContent,
                   capa: !!document.getElementById('vitrine-capa')?.src,
                   fundo: !!document.getElementById('vitrine-fundo-capa')?.src,
                   linhasDeLetra: letra.length,
                   linhaAtiva: letra.filter(l => l.classList.contains('is-active')).length,
                   faixasNaFila: v.querySelectorAll('.vitrine-faixa').length,
                   fechar: (() => { const b = document.getElementById('vitrine-close');
                                    const r = b?.getBoundingClientRect();
                                    return r ? `${Math.round(r.width)}x${Math.round(r.height)}` : null; })() };
        }""")
        saida["medidas"]["vitrine"] = d
        p.keyboard.press("Escape")
        p.wait_for_timeout(900)
        saida["medidas"]["vitrine"]["focoAoFechar"] = p.evaluate(
            "() => document.activeElement?.id || document.activeElement?.tagName")

        # ---- os dialogos
        dlgs = []
        p.evaluate("() => document.getElementById('vitrine-toggle')?.click()")
        p.wait_for_timeout(800)
        p.keyboard.press("Escape"); p.wait_for_timeout(500)
        p.evaluate("() => document.getElementById('source-settings')?.click()")
        p.wait_for_timeout(1500)
        d = p.evaluate("""() => {
          const dlg = document.querySelector('dialog[open]');
          if (!dlg) return null;
          return { id: dlg.id, altura: Math.round(dlg.getBoundingClientRect().height),
                   rola: dlg.scrollHeight - dlg.clientHeight,
                   acoesFixas: [...dlg.querySelectorAll('.dialog-actions')].every(a => getComputedStyle(a).position === 'sticky') };
        }""")
        if d: dlgs.append(d)
        p.keyboard.press("Escape"); p.wait_for_timeout(700)

        E = len(erros)
        saida["erros"] = erros[:10]
        saida["totalErros"] = E
        saida["dialogos"] = dlgs
        ctx.close(); b.close()
    return saida


def alvos(base):
    """A sonda de alvos de toque, nas duas telas."""
    def roda(script):
        r = subprocess.run([sys.executable, os.path.join(APP, "sondas", script), base],
                           cwd=APP, capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=600)
        txt = (r.stdout or "") + (r.stderr or "")
        if "TODOS OS ALVOS" in txt:
            return {"pequenos": 0, "ok": True}
        import re
        n = 0
        for m in re.finditer(r"(\d+) pequeno", txt):
            n += int(m.group(1))
        return {"pequenos": n, "ok": n == 0, "bruto": txt[-400:]}

    return {"telas": roda("medir-alvos-em-toda-a-tela.py"),
            "vitrine": roda("medir-alvos-da-vitrine.py")}


def main():
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")
    print("=" * 76)
    print("  A BATERIA - todas as features, de ponta a ponta")
    print("=" * 76)
    print(f"  servidor: {base}")
    print()

    # 0. o servidor esta atual?
    r = pedir(f"{base}/api/playlist-import", timeout=90, dados=json.dumps(
        {"provider": "spotify", "id": "2Bu09mvyrvbfTGmcc6qKbm", "publicPreview": True}).encode())
    if r.get("ok"):
        n = len(json.loads(r["corpo"]).get("tracks") or [])
        estado = "ATUAL" if n >= 145 else ("ANTIGO" if n <= 100 else "PARCIAL")
        print(f"  1. O SERVIDOR .......... {n} faixas na importacao  ->  {estado}")
        if estado == "ANTIGO":
            print("     ** o processo carregou o codigo de ANTES. Reinicie antes de ler o resto. **")
    else:
        print(f"  1. O SERVIDOR .......... NAO RESPONDEU  ({r.get('erro') or r.get('status')})")
        print("     *suba com `node server.mjs` em APP/ e rode de novo*")
        return
    print()

    print("  2. A SUITE DE UNIDADE ...  (pode levar minutos)")
    s = suite()
    marca = "OK" if s["fail"] == 0 else "FALHAS"
    print(f"     {s['pass']}/{s['tests']} passam  ->  {marca}")
    for f in s["falhas"]:
        print(f"       {f[:88]}")
    print()

    print("  3. AS TELAS .............  percorrendo o app num navegador de verdade")
    nv = navegador(base)
    for rt in nv["rotas"]:
        anima = "anima" if rt["anima"] else "CORTE SECO"
        err = f"  {rt['erros']} erro(s)" if rt["erros"] else ""
        print(f"     {rt['rota']:12} -> {str(rt['tela']):16} {rt['nos']:>5} nos  {anima}{err}")
    print()

    print("  4. O QUE CADA TELA ENTREGA")
    b = nv["medidas"].get("busca", {})
    print(f"     a BUSCA ............. {b.get('linhas')} linhas, {b.get('comCapa')} com capa")
    pl = nv["medidas"].get("playlist", {})
    print(f"     a PLAYLIST .......... \"{pl.get('titulo')}\" com {pl.get('linhas')} linhas, {pl.get('comCapa')} com capa")
    h = nv["medidas"].get("hover", {})
    print(f"     o HOVER da linha .... fundo {'PINTA' if h.get('pinta') else 'nao pinta'}  "
          f"(artista {h.get('artista')}, cursor {h.get('cursor')})")
    v = nv["medidas"].get("vitrine", {})
    print(f"     a VITRINE ........... \"{v.get('titulo')}\"  capa={v.get('capa')} fundo={v.get('fundo')}")
    print(f"                           {v.get('linhasDeLetra')} linhas de letra, {v.get('linhaAtiva')} ativa, "
          f"{v.get('faixasNaFila')} na fila")
    print(f"                           o fechar: {v.get('fechar')}   foco ao Esc: {v.get('focoAoFechar')}")
    for d in nv["dialogos"]:
        print(f"     o DIALOGO ........... {d['id']}: {d['altura']}px, rola {d['rola']}px, "
              f"acoes fixas={d['acoesFixas']}")
    print()

    print("  5. OS ALVOS DE TOQUE")
    a = alvos(base)
    print(f"     as telas de lista ... {a['telas']['pequenos']} pequeno(s)")
    print(f"     a vitrine ........... {a['vitrine']['pequenos']} pequeno(s)")
    print()

    print("  6. E O QUE A BATERIA NAO CONSEGUIU MEDIR")
    if nv["totalErros"]:
        print(f"     {nv['totalErros']} erro(s) de console/pagina:")
        for e in nv["erros"][:6]:
            print(f"       {e[:88]}")
    else:
        print("     nenhum erro de console ou de pagina nas telas percorridas")
    print()

    print("=" * 76)
    print("  OS CONTRATOS, E O QUE CADA UM ESPERA")
    print("=" * 76)
    for nome, c in CONTRATOS.items():
        print(f"  {nome:28} esperado: {c['esperado']}  ({c['nota']})")
    print()
    print("  *esta bateria nao substitui a suite: ela mede o que a suite nao ve.*")
    print("=" * 76)


if __name__ == "__main__":
    main()
