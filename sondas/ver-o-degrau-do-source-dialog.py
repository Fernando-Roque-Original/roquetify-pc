"""O DEGRAU DE 4 PX — *ver o rotulo e a caixa, lado a lado, com a regra que os pos.*

A PERGUNTA
=============================================================================
*A medida anterior deu isto, dentro do `#source-dialog`:*

    Nome do visual ................. Δy 34   sobra 58
    Chave da YouTube Data API ...... Δy 38   sobra 62
    Link ou URI do Spotify ......... Δy 38   sobra 62
    Destaque / Verde / Azul / ... .. Δy 30   sobra  0

***Mesmo `<fieldset>`, campos do mesmo tipo, e `Δy` de 30, 34 e 38.***
*E a `sobra` de 0, 58 e 62 diz que o label e a caixa terminam a alturas
diferentes em cada um deles.*

**Mas `Δy` so' diz ONDE a caixa comeca. Nao diz QUAL REGRA a poem la'.** *E sem
saber a regra eu nao corrijo — *adivinhar CSS e' como adivinhar um numero.*

O QUE ESTA SONDA FAZ
=============================================================================
*Para cada campo suspeito, ela imprime:*

    1. a ARVORE — *quem e' filho de quem, e em que `display`*
    2. a REGRA que venceu — *`getMatchedCSSRules` nao existe mais; uso o
       `getComputedStyle` de PAI e FILHO, e leio as diferencas*
    3. o que cada um PEDE — *`margin`, `padding`, `align-items`, `gap`*

***E sobretudo: mostra se o degrau vem do ESPACO ENTRE IRMAOS ou do TAMANHO
DO PROPRIO CAMPO.*** *Sao defeitos diferentes e corrigem-se em sitios
diferentes.*
"""
import json
import sys
import threading
import time
import urllib.request

from websocket import create_connection

for _f in (sys.stdout, sys.stderr):
    try:
        _f.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

CDP = "http://127.0.0.1:9333"

# =============================================================================
# A MEDIDA — *o campo, o pai, e a regra*
# =============================================================================
MEDIR = r"""JSON.stringify((() => {
  const dlg = document.querySelector('#source-dialog');
  if (!dlg) return { erro: 'sem #source-dialog' };
  const jaAberto = dlg.open;
  if (!jaAberto) dlg.showModal();

  const r0 = dlg.getBoundingClientRect();
  if (r0.width < 4) {
    if (!jaAberto) dlg.close();
    return { bloqueada: true, rect: [+r0.width.toFixed(1), +r0.height.toFixed(1)] };
  }

  // =========================================================================
  // OS CAMPOS — *e o PAI de cada um, porque o degrau pode vir do pai*
  // =========================================================================
  const uteis = [];
  for (const lab of dlg.querySelectorAll('label')) {
    const cx = lab.querySelector('input:not([type=hidden]), select, textarea, output');
    if (!cx) continue;
    if (cx.classList.contains('sr-only')) continue;
    const rl = lab.getBoundingClientRect();
    const rc = cx.getBoundingClientRect();
    // *Descarto o falso positivo do slider vertical alto — *ja' o identifiquei.*
    const vertical = rc.height > rl.height * 0.9 && rc.height > 60;
    if (vertical) continue;
    if (rl.height < 4) continue;

    const sl = getComputedStyle(lab);
    const pai = lab.parentElement;
    const sp = getComputedStyle(pai);

    uteis.push({
      texto: (lab.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      tag: lab.tagName, classes: lab.className,
      pai: pai.tagName + (pai.className ? '.' + String(pai.className).split(/\s+/).join('.') : ''),
      avo: pai.parentElement ? pai.parentElement.tagName +
        (pai.parentElement.className ? '.' + String(pai.parentElement.className).split(/\s+/).join('.') : '') : null,
      // --- as ancoras ---
      y: +rl.top.toFixed(1), h: +rl.height.toFixed(1), x: +rl.left.toFixed(1), w: +rl.width.toFixed(1),
      caixaY: +rc.top.toFixed(1), caixaH: +rc.height.toFixed(1),
      caixaW: +rc.width.toFixed(1), caixaX: +rc.left.toFixed(1),
      deltaY: +(rc.top - rl.top).toFixed(1),
      // --- o que o LABEL pede ---
      labDisplay: sl.display, labAlign: sl.alignItems, labGap: sl.gap,
      labDir: sl.flexDirection, labWrap: sl.flexWrap,
      labMargem: sl.marginTop + '/' + sl.marginBottom,
      labPadding: sl.paddingTop + '/' + sl.paddingBottom,
      // --- o que a CAIXA pede ---
      cxMargem: getComputedStyle(cx).marginTop + '/' + getComputedStyle(cx).marginBottom,
      cxAlignSelf: getComputedStyle(cx).alignSelf,
      cxDisplay: getComputedStyle(cx).display,
      // --- e o que o PAI pede — *aqui e' que mora o degrau, muitas vezes* ---
      paiDisplay: sp.display, paiAlign: sp.alignItems, paiGap: sp.gap,
      paiDir: sp.flexDirection,
      paiMargem: sp.marginTop + '/' + sp.marginBottom,
    });
  }

  // =========================================================================
  // E O QUE INTERESSA SOBRE TUDO — *a diferenca entre o fim de um e o
  // inicio do proximo.* *O `gap` REAL, medido e nao pedido.*
  // =========================================================================
  const ordenados = [...uteis].sort((a, b) => a.y - b.y);
  const vaos = [];
  for (let i = 1; i < ordenados.length; i++) {
    const a = ordenados[i - 1], b = ordenados[i];
    vaos.push({
      de: a.texto.slice(0, 22), para: b.texto.slice(0, 22),
      fimDeA: +(a.y + a.h).toFixed(1), inicioDeB: +b.y.toFixed(1),
      vao: +(b.y - (a.y + a.h)).toFixed(1),
      // *E o mesmo para as CAIXAS — *o espaco entre o fim de uma caixa e o
      // comeco do rotulo seguinte.*
      fimDaCaixaA: +(a.caixaY + a.caixaH).toFixed(1),
      vaoAteARotulo: +(b.y - (a.caixaY + a.caixaH)).toFixed(1),
    });
  }

  if (!jaAberto) dlg.close();
  return { rect: [+r0.width.toFixed(1), +r0.height.toFixed(1)],
           campos: uteis, vaos };
})())"""


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=30, max_size=64 * 1024 * 1024,
                                    suppress_origin=True)
        self.n, self.resp, self.ctx = 0, {}, {}
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m
            elif m.get("method") == "Runtime.executionContextCreated":
                self.ctx[m["params"]["context"]["id"]] = m["params"]["context"]
            elif m.get("method") == "Runtime.executionContextsCleared":
                self.ctx.clear()

    def cmd(self, metodo, **params):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 70:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr):
        p = {"expression": expr, "returnByValue": True, "userGesture": True}
        for cid, cc in list(self.ctx.items()):
            if not cc.get("name"):
                p["contextId"] = cid
                break
        r = self.cmd("Runtime.evaluate", **p)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            e = res["exceptionDetails"]
            return "** " + str((e.get("exception") or {}).get("description", ""))[:250]
        return (res.get("result") or {}).get("value")


def main():
    print("=" * 100)
    print("  O DEGRAU DE 4 PX — *o rotulo e a caixa, e a regra que os poe*")
    print("=" * 100)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.bringToFront")
    for _ in range(30):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.7)
    time.sleep(2)

    m = c.ev(MEDIR)
    if isinstance(m, str):
        try:
            m = json.loads(m)
        except Exception:
            print(f"  (nao-JSON) {m[:400]}")
            c.ws.close()
            return 1

    if m.get("erro") or m.get("bloqueada"):
        print(f"  ** {m}")
        c.ws.close()
        return 1

    print(f"  o dialogo mede {m['rect']} — *campos com rotulo + caixa: {len(m['campos'])}*")
    print()

    for campo in m["campos"]:
        print("-" * 100)
        print(f"  « {campo['texto']} »")
        print(f"    `{campo['tag']}`  classes: `{campo['classes'] or '(nenhuma)'}`")
        print(f"    pai: `{campo['pai']}`   avo: `{campo['avo']}`")
        print()
        print(f"    o LABEL  ... y {campo['y']:>8}  altura {campo['h']:>7}  x {campo['x']:>8}  largura {campo['w']:>7}")
        print(f"    a CAIXA  ... y {campo['caixaY']:>8}  altura {campo['caixaH']:>7}  x {campo['caixaX']:>8}  largura {campo['caixaW']:>7}")
        print(f"    ***Δy {campo['deltaY']} ***")
        print()
        print(f"    o que o LABEL pede .. display {campo['labDisplay']:<12} align {campo['labAlign']:<12} gap {campo['labGap']}")
        print(f"                          direcao {campo['labDir']:<12} wrap {campo['labWrap']}")
        print(f"                          margem {campo['labMargem']:<14} padding {campo['labPadding']}")
        print(f"    o que a CAIXA pede .. margem {campo['cxMargem']:<14} align-self {campo['cxAlignSelf']:<12} display {campo['cxDisplay']}")
        print(f"    o que o PAI pede .... display {campo['paiDisplay']:<12} align {campo['paiAlign']:<12} gap {campo['paiGap']}")
        print(f"                          direcao {campo['paiDir']:<12} margem {campo['paiMargem']}")
        print()

    # =======================================================================
    # OS VAOS — *e aqui esta' o degrau, se ele for de ESPACAMENTO*
    # =======================================================================
    print("=" * 100)
    print("  OS VAOS REAIS — *o espaco que sobra entre um campo e o seguinte*")
    print("=" * 100)
    print()
    if not m["vaos"]:
        print("  *(nao ha' dois campos empilhados para comparar.)*")
    else:
        print(f"  {'DE':<24} {'PARA':<24} {'vao':>8} {'vao ate o rotulo':>17}")
        for v in m["vaos"]:
            print(f"  {v['de']:<24} {v['para']:<24} {v['vao']:>8} {v['vaoAteARotulo']:>17}")
        print()
        vaos = [v["vao"] for v in m["vaos"]]
        distintos = sorted(set(vaos))
        if len(distintos) == 1:
            print(f"  >>> ** um so' vao ({distintos[0]}) ** — *o espacamento e' uniforme.*")
        else:
            print(f"  >>> ** {len(distintos)} vaos distintos: {distintos} **")
            print(f"      ***amplitude {max(vaos) - min(vaos):.1f} px — *e' aqui que o olho ve' o degrau.***")
            # *E digo QUAL e' o vao que destoa — *a moda e' o que a app quer.*
            from collections import Counter
            moda, quantas = Counter(round(v, 1) for v in vaos).most_common(1)[0]
            fora = [v for v in m["vaos"] if round(v["vao"], 1) != moda]
            print(f"      o vao que a app usa mais: ** {moda} ** ({quantas}x)")
            if fora:
                print(f"      ***e {len(fora)} vao(s) fora dele:***")
                for v in fora:
                    d = v["vao"] - moda
                    print(f"        {v['de'][:22]:<24} -> {v['para'][:22]:<24}"
                          f" {v['vao']:>7}  ({d:+.1f} px)")
    print()
    print("=" * 100)
    print("  --- PROVA NEGATIVA ---")
    print("    - o `rect 0x0` do `#vtr-visual-ajustes` NAO entra aqui como medida:")
    print("      *eu tenho o numero e sei que ele e' um nao-layout, logo nao o leio.*")
    print("    - os sliders verticais foram DESCARTADOS explicitamente (`altura > 0,9`")
    print("      do label) — *era o falso positivo que a primeira sonda produziu.*")
    print("    - e o `vao` e' MEDIDO (fim de um, inicio do outro), nao lido do `gap`")
    print("      pedido: *um `gap: 8px` com um `margin` pelo meio da' um vao de 16.*")
    print("=" * 100)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
