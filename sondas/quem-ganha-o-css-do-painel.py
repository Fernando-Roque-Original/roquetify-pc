"""QUEM GANHA O CSS DO PAINEL — *porque a minha regra nao pegou, e eu nao adivinho.*

O FACTO
=============================================================================
*Escrevi uma regra para o `.vitrine-ajustes .pref-disco-e-eq`, e a medida
seguinte deu **exactamente os mesmos numeros de antes**:*

    Δy 30.5 ... 49.5 ... 31        (antes)
    Δy 30.5 ... 49.5 ... 31        (depois)

***Numeros identicos nao sao «quase igual» — sao a prova de que a regra NAO
foi aplicada.*** *Se tivesse sido, ao menos um deles mudava.*

AS TRES CAUSAS POSSIVEIS — *e uma sonda que as distingue*
=============================================================================
    (1) a FOLHA e' outra ......... *ha' mais que um `styles.css` a carregar*
    (2) a ESPECIFICIDADE ....... *outra regra ganha a minha*
    (3) o CACHE ................. *o Electron serviu a folha antiga*

***E a sonda mede as tres de uma vez, sem tocar em nada:***

    - LISTA as folhas de estilo, com `href` e quantas regras tem
    - para o elemento REAL, pergunta **qual regra venceu** — *percorrendo
      TODAS as folhas e comparando especificidade com a minha*
    - e DIZ o `href` de cada folha, *para eu saber se e' a que eu editei*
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

MEDIR = r"""JSON.stringify((() => {
  // =======================================================================
  // (1) AS FOLHAS — *todas, com nome e contagem*
  // =======================================================================
  const folhas = [];
  for (const f of document.styleSheets) {
    let n = null;
    try { n = f.cssRules.length; } catch (e) { n = '(bloqueada)'; }
    folhas.push({ href: f.href ? f.href.split('/').slice(-2).join('/') : '(inline)',
                  regras: n, media: f.media.mediaText || null });
  }

  // =======================================================================
  // (2) O PAINEL — *tenho de o abrir para ele ter estilo aplicado*
  // =======================================================================
  const painel = document.querySelector('#vtr-visual-ajustes');
  const vitrine = document.querySelector('.vitrine');
  const guardados = [];
  for (const e of [vitrine, painel]) {
    if (e) { guardados.push({ el: e, h: e.hidden, s: e.getAttribute('style') });
             e.hidden = false; }
  }
  const alvo = document.querySelector('#pref-eq-forma');
  const r = alvo ? alvo.closest('label').getBoundingClientRect() : { width: 0 };

  // =======================================================================
  // (3) QUEM GANHA — *a minha regra vs TODAS as outras*
  // =======================================================================
  // *O seletor exato que eu escrevi, e a declaracao que eu quero que ganhe.*
  const MINHA = '.vitrine-ajustes .pref-disco-e-eq label';
  const MINHA_DECL = 'align-content: start';
  const minhaEsp = [0, 2, 1];   // (ids, classes, tipos) — *2 classes, 1 tipo*

  const candidatas = [];
  const alvoEl = document.querySelector('.vitrine-ajustes .pref-disco-e-eq label');

  for (const f of document.styleSheets) {
    let rs;
    try { rs = f.cssRules; } catch (e) { continue; }
    const nome = f.href ? f.href.split('/').slice(-2).join('/') : '(inline)';
    const varrer = (lista) => {
      for (const reg of lista) {
        if (reg.cssRules && !reg.selectorText) { varrer(reg.cssRules); continue; }
        if (!reg.selectorText) continue;
        // *So' as regras que TOCAM no elemento alvo.*
        let bate = false;
        try { bate = alvoEl && alvoEl.matches(reg.selectorText); } catch (e) { continue; }
        if (!bate) continue;
        const txt = reg.style.cssText || '';
        if (!/(align-content|display|gap|min-height|height)/.test(txt)) continue;
        candidatas.push({
          folha: nome,
          seletor: reg.selectorText,
          // *A especificidade, contada a' mao — *`(a,b,c)` como a CSS define.*
          esp: (() => {
            const s = reg.selectorText;
            const ids = (s.match(/#[\w-]+/g) || []).length;
            const cls = (s.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g) || []).length;
            const tip = (s.match(/(^|[\s>+~])[a-zA-Z][\w-]*/g) || []).length;
            return [ids, cls, tip];
          })(),
          decl: txt.slice(0, 130),
          // *Ordem na folha — *o desempate final.*
          ordem: candidatas.length,
        });
      }
    };
    varrer(rs);
  }

  // *As que declaram `align-content` ou `height` no label, ordenadas por peso.*
  const pesadas = candidatas.filter((x) => /align-content|height/.test(x.decl));

  // =======================================================================
  // (4) E O QUE O BROWSER REALMENTE APLICOU — *a verdade, nao a teoria*
  // =======================================================================
  const cs = alvoEl ? getComputedStyle(alvoEl) : null;
  const efetivo = cs ? {
    alignContent: cs.alignContent,
    display: cs.display,
    gap: cs.gap,
    minHeight: cs.minHeight,
    height: cs.height,
    alignItems: cs.alignItems,
    gridTemplateRows: cs.gridTemplateRows,
  } : null;

  // *E se a MINHA regra esta' sequer na lista de regras da folha.*
  let minhaExiste = false, minhaOnde = null;
  for (const f of document.styleSheets) {
    let rs; try { rs = f.cssRules; } catch (e) { continue; }
    for (const reg of rs) {
      if (reg.selectorText === MINHA) {
        minhaExiste = true;
        minhaOnde = { folha: f.href ? f.href.split('/').slice(-2).join('/') : '(inline)',
                      decl: (reg.style.cssText || '').slice(0, 200) };
      }
    }
  }

  for (const g of guardados) {
    if (g.h) g.el.hidden = true;
    if (g.s === null) g.el.removeAttribute('style');
    else g.el.setAttribute('style', g.s);
  }
  if (vitrine) vitrine.hidden = true;

  return { folhas, candidatas, pesadas, efetivo, minhaExiste, minhaOnde,
           larguraDoLabel: +r.width.toFixed(1) };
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
    print("  QUEM GANHA O CSS DO PAINEL — *a minha regra nao pegou, e eu nao adivinho*")
    print("=" * 100)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    for _ in range(30):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.7)
    time.sleep(1)

    m = c.ev(MEDIR)
    if isinstance(m, str):
        try:
            m = json.loads(m)
        except Exception:
            print(f"  (nao-JSON) {m[:400]}")
            c.ws.close()
            return 1

    print("  (1) AS FOLHAS DE ESTILO CARREGADAS")
    print("-" * 100)
    for f in m["folhas"]:
        print(f"      {f['href']:<44} {str(f['regras']):>8} regras"
              f"{'   media: ' + f['media'] if f['media'] else ''}")
    print()

    print("  (3) A MINHA REGRA — *esta' sequer na folha?*")
    print("-" * 100)
    if m["minhaExiste"]:
        print(f"      ** SIM ** — em `{m['minhaOnde']['folha']}`")
        print(f"      {m['minhaOnde']['decl']}")
    else:
        print("      ** NAO ** — o seletor `.vitrine-ajustes .pref-disco-e-eq label`")
        print("      nao existe em folha nenhuma. ***A folha que o Electron carregou")
        print("      nao e' a que eu editei — *ou ha' um erro de sintaxe antes.***")
    print()

    print("  (3b) AS REGRAS QUE TOCAM NO ELEMENTO, por peso")
    print("-" * 100)
    if not m["pesadas"]:
        print("      *(nenhuma regra declara `align-content` ou `height` no label.)*")
    for x in sorted(m["pesadas"], key=lambda v: (v["esp"][0], v["esp"][1], v["esp"][2], v["ordem"]), reverse=True):
        print(f"      esp {x['esp']}  em `{x['folha']}`")
        print(f"        {x['seletor']}")
        print(f"        {x['decl']}")
        print()

    print("  (4) O QUE O BROWSER APLICOU — *a verdade, e nao a teoria*")
    print("-" * 100)
    for k, v in (m["efetivo"] or {}).items():
        print(f"      {k:<20} {v}")
    print()

    # =======================================================================
    # O VEREDITO
    # =======================================================================
    print("=" * 100)
    print("  O VEREDITO")
    print("=" * 100)
    print()
    if not m["minhaExiste"]:
        print("  >>> ** A MINHA REGRA NAO CHEGOU AO BROWSER. **")
        print("      *O problema nao e' especificidade — *e' que a folha que o")
        print("      Electron tem em memoria nao contem o que eu escrevi.*")
        print("      ***Hipoteses, em ordem: (a) cache da folha, (b) erro de")
        print("      sintaxe a meio do ficheiro, (c) outro ficheiro.***")
        print()
        print("      *O `(a)` resolve-se com um `Page.reload` com `ignoreCache`,")
        print("      que esta sonda NAO fez.* *O `(b)` resolve-se a ler o CSS")
        print("      entre as duas regras — *e o `(1)` ja' diz qual folha.*")
    else:
        aplicado = m["efetivo"] or {}
        if aplicado.get("alignContent") == "start":
            print("  >>> ** A REGRA VENCEU (`align-content: start` aplicado). **")
        else:
            print(f"  >>> ** A REGRA ESTA' LA' MAS NAO VENCEU. **")
            print(f"      *o browser aplicou `align-content: {aplicado.get('alignContent')}`*")
            print("      ***algo com mais peso declarou-o depois.***")
    print()
    print("=" * 100)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
