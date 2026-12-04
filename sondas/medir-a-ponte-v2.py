"""A PONTE DO ELECTRON - versao 2, que MOSTRA a resposta crua antes de concluir.

O ERRO DA v1
=============================================================================
Ela devolveu `None` em todos os campos e **imprimiu uma conclusao firme**:

    >>> A PONTE NAO ESTA LA.

**`None` NAO e `False`.** *Significa que a avaliacao nao devolveu nada — e a
sonda nao tinha como distinguir "o valor e falso" de "nao houve resposta".*

> ***"A ausencia de evidencia nao e evidencia de ausencia"** — escrito no cofre
> hoje, duas vezes, e eu fiz de novo.*

O QUE ESTA FAZ DE DIFERENTE
=============================================================================
1. **imprime a resposta CRUA** do CDP, antes de interpretar;
2. **distingue os quatro casos:** *sem resposta · excecao · `undefined` · valor*;
3. **so conclui** quando o valor chegou.

**A PROVA NEGATIVA:** *ela avalia uma expressao que **sabe** o resultado
(`1 + 1`) antes de avaliar a pergunta.* **Se nem isso voltar, o problema e a
conexao — e nao a ponte.**
"""

import json
import sys
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"


def main():
    with urllib.request.urlopen(f"{CDP}/json/list", timeout=8) as r:
        alvos = json.loads(r.read())
    alvo = next((a for a in alvos if a.get("type") == "page" and "41730" in (a.get("url") or "")), None)
    if not alvo:
        print("  ** nenhuma pagina do app na 9333")
        return 1

    print("=" * 78)
    print("  A PONTE DO ELECTRON - v2, com a resposta CRUA")
    print("=" * 78)
    print()

    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=25,
                           max_size=100 * 1024 * 1024, suppress_origin=True)
    seq = [0]

    def cmd(metodo, **params):
        seq[0] += 1
        ws.send(json.dumps({"id": seq[0], "method": metodo, "params": params}))
        while True:
            m = json.loads(ws.recv())
            if m.get("id") == seq[0]:
                return m

    print("  --- 0. a conexao funciona? (1+1) ---")
    cru = cmd("Runtime.evaluate", expression="1+1", returnByValue=True)
    print(f"    resposta crua: {json.dumps(cru)[:200]}")
    valor = (cru.get("result") or {}).get("result", {}).get("value")
    print(f"    valor lido ... {valor!r}")
    if valor != 2:
        print("    ** A CONEXAO NAO DEVOLVE VALOR. Nada abaixo vale.")
        return 1
    print("    ok: a conexao entrega valor.")
    print()

    def avaliar(rotulo, expressao, await_p=False):
        r = cmd("Runtime.evaluate", expression=expressao, returnByValue=True,
                awaitPromise=await_p, userGesture=True)
        res = r.get("result") or {}
        exc = res.get("exceptionDetails")
        v = (res.get("result") or {}).get("value")
        tipo = (res.get("result") or {}).get("type")
        print(f"  --- {rotulo} ---")
        print(f"    tipo devolvido: {tipo}   (undefined=nao respondeu, object=valor)")
        if exc:
            print(f"    ** EXCECAO: {str(exc.get('text'))[:100]}")
        print(f"    valor: {json.dumps(v)[:300] if v is not None else v!r}")
        print()
        return v

    # -----------------------------------------------------------------------
    # 1. A PONTE - com o valor cru
    # -----------------------------------------------------------------------
    p = avaliar("1. `window.roquetifyDesktop`", """() => {
      const d = window.roquetifyDesktop;
      return {
        existe: !!d,
        tipo: typeof d,
        metodos: d ? Object.keys(d) : null,
        setMiniPlayer: d ? typeof d.setMiniPlayer : "ausente",
        chaves: Object.keys(window).filter((k) => /roquetify|electron|desktop/i.test(k)),
        userAgentTemElectron: /Electron/.test(navigator.userAgent),
      };
    }""")

    if isinstance(p, dict):
        print(f"    >>> A PONTE {'EXISTE' if p.get('existe') else 'NAO EXISTE'}")
        print(f"        Electron no UA? {p.get('userAgentTemElectron')}")
        if p.get("metodos"):
            print(f"        metodos: {', '.join(p['metodos'])}")
        print()

    # -----------------------------------------------------------------------
    # 2. O ESTADO, e o toggle
    # -----------------------------------------------------------------------
    e = avaliar("2. o estado da tela", """() => {
      const t = document.querySelector("#mini-player-toggle");
      const dock = document.querySelector("#player-dock, .player-dock");
      const tools = document.querySelector(".player-tools");
      const bx = (el) => { if (!el) return null; const b = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return { w: Math.round(b.width), h: Math.round(b.height),
                 x: Math.round(b.x), y: Math.round(b.y),
                 display: cs.display, visibility: cs.visibility, opacity: cs.opacity }; };
      return {
        janela: { w: innerWidth, h: innerHeight },
        isMini: document.body.classList.contains("is-mini-player"),
        dataMini: document.body.dataset.mini || null,
        dockHidden: dock ? dock.hasAttribute("hidden") : "sem dock",
        dock: bx(dock),
        toggleExiste: !!t,
        toggle: bx(t),
        toggleDentroDoDock: dock && t ? dock.contains(t) : null,
        tools: bx(tools),
        toolsFilhos: tools ? [...tools.children].map((c) => c.id || c.className.split(" ")[0]) : null,
      };
    }""")

    if isinstance(e, dict):
        print(f"    janela {e['janela']['w']}x{e['janela']['h']}   is-mini={e['isMini']}   "
              f"data-mini={e['dataMini']!r}")
        print(f"    dock hidden={e['dockHidden']}  {e['dock']}")
        print(f"    toggleExiste={e['toggleExiste']}  {e['toggle']}")
        print(f"    toggle dentro do dock? {e['toggleDentroDoDock']}")
        print(f"    .player-tools {e['tools']}")
        print(f"    filhos das ferramentas: {e['toolsFilhos']}")
    print()

    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
