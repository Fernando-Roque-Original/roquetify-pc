"""O QUE EXISTE NA VITRINE — os nomes reais, antes de medir seja o que for.

POR QUE ESTA SONDA EXISTE
=============================================================================
Cinco combinacoes medidas deram **o mesmo desenho ao pixel**:

    circular+barras   tinta 7029   raio 230.02..335.17   margens E0 T457 D0 B0
    circular+onda     tinta 7029   ** identico **
    normal+barras     tinta 7014   ** identico **
    normal+onda       tinta 7014   ** identico **
    curva+barras      tinta 7014   ** identico **

**Cinco desenhos diferentes nao podem dar o mesmo numero.** *E o aviso estava
la', em cima:*

    a combinacao LIDA: {"viz":"ligado"}

***Nem `estilo` nem `forma` aparecem*** — *porque eu pedi `vtr-visual-estilo` e
`vtr-visual-forma`, e esses elementos nao existem nessa pagina.*

> ### ***"O `undefined` no topo da coluna era o aviso mais alto que havia, e eu
> ### li-o como ruido de formatacao."***

O QUE ESTA SONDA FAZ
=============================================================================
    **NAO mede nada.** *Lista.* *Os `id` e as `class` que existem mesmo na
    vitrine, e os `select` com as suas opcoes.*

**E diz explicitamente o que NAO encontrou** — *porque o valor desta sonda e'
o que esta' em falta, e nao o que esta' presente.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

# *Uma listagem, e nao uma medicao. Nao ha' veredito aqui.*
LISTAR = r"""JSON.stringify((() => {
  const out = { erro: null };

  // === 1. Os elementos da vitrine, por id ===
  const v = document.getElementById('vitrine');
  out.vitrineExiste = !!v;
  out.vitrineHidden = v ? v.hidden : null;

  const raiz = v || document;
  out.idsNaVitrine = [...raiz.querySelectorAll('[id]')].map(e => e.id);

  // === 2. TODOS os select e input da vitrine, com as opcoes ===
  out.controles = [...raiz.querySelectorAll('select, input, button')].map(e => ({
    tag: e.tagName.toLowerCase(),
    id: e.id || '(sem id)',
    classe: (e.className || '').toString().slice(0, 60),
    tipo: e.type || null,
    valor: e.value !== undefined ? String(e.value).slice(0, 30) : null,
    opcoes: e.tagName === 'SELECT'
      ? [...e.options].map(o => o.value)
      : null,
    texto: (e.textContent || '').trim().slice(0, 40),
  }));

  // === 3. E o canvas: quem sao os pais, e que irmaos tem ===
  const cs = [...document.querySelectorAll('canvas')];
  out.canvases = cs.map(c => {
    const r = c.getBoundingClientRect();
    const st = getComputedStyle(c);
    return {
      id: c.id || '(sem id)',
      classe: (c.className || '').toString().slice(0, 60),
      bitmap: c.width + 'x' + c.height,
      css: Math.round(r.width) + 'x' + Math.round(r.height),
      // **A posicao na pagina** — *e' isto que denuncia o canvas errado.*
      naTela: Math.round(r.left) + ',' + Math.round(r.top),
      opacity: st.opacity,
      visibility: st.visibility,
      display: st.display,
      paiId: c.parentElement ? (c.parentElement.id || c.parentElement.className || '(sem)') : null,
    };
  });

  // === 4. Os botoes e etiquetas com texto, que sao a interface real ===
  out.botoesComTexto = [...raiz.querySelectorAll('button, [role=button]')]
    .map(b => ({
      id: b.id || '(sem id)',
      classe: (b.className || '').toString().slice(0, 50),
      texto: (b.textContent || '').trim().slice(0, 30),
      titulo: (b.title || '').slice(0, 40),
      aria: (b.getAttribute('aria-label') || '').slice(0, 40),
    }))
    .filter(b => b.texto || b.titulo || b.aria);

  // === 5. O `document.body.dataset` — o que o app usa como estado ===
  out.bodyDataset = Object.assign({}, document.body.dataset);

  return out;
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
        while time.time() - t0 < 60:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr, await_p=False):
        p = {"expression": expr, "returnByValue": True, "awaitPromise": await_p,
             "userGesture": True}
        for cid, cc in list(self.ctx.items()):
            if not cc.get("name"):
                p["contextId"] = cid
                break
        r = self.cmd("Runtime.evaluate", **p)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            e = res["exceptionDetails"]
            return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
        return (res.get("result") or {}).get("value")


def main():
    print("=" * 90)
    print("  O QUE EXISTE NA VITRINE — os nomes reais")
    print("=" * 90)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    r = c.cmd("Browser.getWindowForTarget")
    wid = (r.get("result") or {}).get("windowId")
    if wid:
        c.cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
        time.sleep(2)
    c.cmd("Page.bringToFront")
    c.cmd("Page.reload", ignoreCache=True)
    c.ctx.clear()
    for _ in range(40):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.7)
    time.sleep(6)

    # *Abro a vitrine — e digo se consegui.*
    abriu = c.ev("(function(){ var v=document.getElementById('vitrine');"
                 " if (!v) return 'SEM #vitrine';"
                 " if (v.hidden) { var t=document.getElementById('vitrine-toggle');"
                 "   if (!t) return 'SEM #vitrine-toggle e a vitrine esta fechada';"
                 "   t.click(); }"
                 " return v.hidden ? 'NAO ABRIU' : 'aberta'; })()")
    time.sleep(3)
    print(f"  a vitrine: {abriu}")
    print()

    m = c.ev(LISTAR)
    if isinstance(m, str):
        try:
            m = json.loads(m)
        except Exception:
            print(f"  (nao-JSON) {m[:300]}")
            return 1
    if m.get("erro"):
        print(f"  ** {m['erro']}")
        return 1

    print("=" * 90)
    print("  1. OS `id` QUE EXISTEM NA VITRINE")
    print("=" * 90)
    ids = m["idsNaVitrine"]
    if not ids:
        print("  ** NENHUM id dentro da vitrine **")
    else:
        for i in ids:
            print(f"    {i}")
    print()

    print("=" * 90)
    print("  2. OS CONTROLES — *e este e' o ponto: ha' um `select` de estilo?*")
    print("=" * 90)
    achouEstilo = False
    achouForma = False
    for ctl in m["controles"]:
        linha = f"    <{ctl['tag']}> id={ctl['id']:<28} valor={ctl['valor']}"
        if ctl["opcoes"]:
            linha += f"\n          opcoes: {ctl['opcoes']}"
            if any('circul' in o or 'norm' in o or 'curv' in o for o in ctl["opcoes"]):
                achouEstilo = True
            if any('barr' in o or 'ond' in o for o in ctl["opcoes"]):
                achouForma = True
        elif ctl["texto"]:
            linha += f"   texto='{ctl['texto']}'"
        print(linha)
    print()
    if not achouEstilo:
        print("    >>> ** NAO HA' NENHUM `select` COM AS OPCOES DE ESTILO **")
    if not achouForma:
        print("    >>> ** NAO HA' NENHUM `select` COM AS OPCOES DE FORMA **")
    print()

    print("=" * 90)
    print("  3. OS CANVAS — *e qual deles esta' mesmo na tela*")
    print("=" * 90)
    for cv in m["canvases"]:
        print(f"    #{cv['id']}  .{cv['classe']}")
        print(f"        bitmap {cv['bitmap']}   css {cv['css']}   na tela em ({cv['naTela']})")
        print(f"        opacity {cv['opacity']}  visibility {cv['visibility']}  display {cv['display']}")
        print(f"        pai: {cv['paiId']}")
        print()

    print("=" * 90)
    print("  4. OS BOTOES COM TEXTO — a interface que o operador ve")
    print("=" * 90)
    for b in m["botoesComTexto"]:
        partes = [f"#{b['id']}"]
        if b["texto"]:
            partes.append(f"«{b['texto']}»")
        if b["titulo"]:
            partes.append(f"title={b['titulo']}")
        if b["aria"]:
            partes.append(f"aria={b['aria']}")
        print(f"    {'  '.join(partes)}")
    print()

    print("=" * 90)
    print(f"  5. O `body.dataset`: {m['bodyDataset']}")
    print("=" * 90)
    print()
    print("  --- PROVA NEGATIVA ---")
    print("    - esta sonda NAO mede. Se um id esperado nao aparecer nesta")
    print("      lista, ele NAO EXISTE — e foi por isso que a sonda anterior")
    print("      mediu cinco vezes o mesmo desenho.")
    print("=" * 90)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
