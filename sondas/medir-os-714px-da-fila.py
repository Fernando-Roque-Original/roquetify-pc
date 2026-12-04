"""A FILA - por que cada item tem 714px, e por que nada rola.

O NUMERO QUE DENUNCIA
=============================================================================
    com a FILA ABERTA:  .is-desktop = **62106px**   (a janela tem 993)
    itens na fila ....  87
    quantos rolam ....  **0**

**E a conta fecha exata:**

    62106 / 87 = **713,8px por item**

> ***Setecentos e quatorze pixels por LINHA DE FILA.***
> *E `714` e o tamanho de uma **capa de album** - nao de uma linha.*

**Duas hipoteses, e elas sao distinguiveis:**

    1. o painel NAO ROLA           -> o `overflow` esta errado
    2. cada item tem 714px de ALTO -> o item esta com a altura da capa

> ***A (2) explica o `62106`. A (1) sozinha nao explicaria.***
> *Mas as duas podem ser verdade, e provavelmente sao.*

ESTA SONDA MEDE AS DUAS
=============================================================================
    1. a `.queue-panel`: posicao, altura, `overflow`
    2. a `.queue-item`: **a altura de 3 itens**, e o que tem DENTRO
    3. **e qual filho puxa a altura** - *o `elementFromPoint` e as medidas
       de cada filho*

**A PROVA NEGATIVA:** *ela imprime a altura do item E a altura de cada filho
dele.* *Se um filho medir 700 e o item 714, o culpado esta nomeado.*
"""

import io
import json
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"

EXPR = r"""
(function () {
  try {
    var s = [];
    var q = document.getElementById('queue-panel');
    if (!q) return 'queue-panel=AUSENTE';
    var aberto = !q.hidden && q.getBoundingClientRect().width > 0;
    var bq = q.getBoundingClientRect();
    var cq = getComputedStyle(q);
    s.push('O PAINEL DA FILA:');
    s.push('  aberto=' + aberto);
    s.push('  caixa=' + Math.round(bq.width) + 'x' + Math.round(bq.height) +
      '  em(' + Math.round(bq.x) + ',' + Math.round(bq.y) + ')');
    s.push('  position=' + cq.position + '  top=' + cq.top + '  bottom=' + cq.bottom +
      '  height=' + cq.height);
    s.push('  display=' + cq.display + '  flex-direction=' + cq.flexDirection +
      '  overflow=' + cq.overflow + '  overflowY=' + cq.overflowY);
    s.push('  scrollHeight=' + q.scrollHeight + '  clientHeight=' + q.clientHeight);
    s.push('');

    /* **os filhos diretos do painel** */
    s.push('OS FILHOS DIRETOS DO PAINEL:');
    for (var i = 0; i < q.children.length; i++) {
      var f = q.children[i];
      var bf = f.getBoundingClientRect();
      var cf = getComputedStyle(f);
      s.push('  [' + i + '] ' + (f.id ? '#' + f.id : (f.className ? '.' + String(f.className).trim().split(/\s+/)[0] : f.tagName)) +
        '  ' + Math.round(bf.width) + 'x' + Math.round(bf.height) +
        '  overflowY=' + cf.overflowY + '  flex=' + cf.flex +
        '  min-height=' + cf.minHeight + '  height=' + cf.height +
        '  scrollHeight=' + f.scrollHeight);
    }
    s.push('');

    /* **e os itens** */
    var itens = q.querySelectorAll('.queue-item');
    s.push('OS ITENS: ' + itens.length);
    for (var j = 0; j < Math.min(3, itens.length); j++) {
      var it = itens[j];
      var bi = it.getBoundingClientRect();
      var ci = getComputedStyle(it);
      s.push('  --- item ' + j + ' ---');
      s.push('    caixa=' + Math.round(bi.width) + 'x' + Math.round(bi.height) +
        '  em(' + Math.round(bi.x) + ',' + Math.round(bi.y) + ')');
      s.push('    display=' + ci.display + '  grid-rows=[' + ci.gridTemplateRows + ']' +
        '  grid-cols=[' + ci.gridTemplateColumns + ']');
      s.push('    height=' + ci.height + '  min-height=' + ci.minHeight +
        '  align-items=' + ci.alignItems);
      /* **e cada filho do item** */
      for (var k = 0; k < it.children.length; k++) {
        var g = it.children[k];
        var bg = g.getBoundingClientRect();
        var cg = getComputedStyle(g);
        s.push('      filho[' + k + '] ' + (g.tagName.toLowerCase()) +
          '  ' + Math.round(bg.width) + 'x' + Math.round(bg.height) +
          '  height=' + cg.height + '  max-height=' + cg.maxHeight +
          '  object-fit=' + cg.objectFit +
          (bg.height > 200 ? '   <<< ** ESTE PUXA A ALTURA **' : ''));
      }
    }
    return s.join('\n');
  } catch (e) { return 'ERRO: ' + String(e).slice(0, 250); }
})()
"""


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=25, max_size=80 * 1024 * 1024,
                                    suppress_origin=True)
        self.n, self.resp = 0, {}
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m

    def cmd(self, metodo, **params):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 20:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr, await_p=False):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     awaitPromise=await_p, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            partes = [str(ex.get("text") or "")]
            if ex.get("exception"):
                partes.append(str(ex["exception"].get("description") or ""))
            return "** " + " | ".join(p for p in partes if p)[:200]
        return (res.get("result") or {}).get("value")


def main():
    print("=" * 78)
    print("  A FILA — por que cada item tem 714px, e por que nada rola")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos
                 if a.get("type") == "page" and "sw.js" not in a.get("url", "")), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    for _ in range(25):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.6)
    print("  instrumento ok")

    # **fecha tudo, e abre SO a fila — conferindo**
    c.ev("""(function(){
      ['vitrine','queue-panel','lyrics-panel','eq-panel'].forEach(function(id){
        var e = document.getElementById(id); if (e) e.hidden = true; });
      return 1; })()""")
    time.sleep(1.5)
    c.ev("(function(){var b=document.getElementById('queue-toggle'); if(b) b.click(); return 1;})()")
    time.sleep(2.5)

    aberto = c.ev("(function(){var q=document.getElementById('queue-panel');"
                  " return q ? (!q.hidden && q.getBoundingClientRect().width>0) : false;})()")
    print(f"  a fila abriu: {aberto}")
    if aberto is not True:
        print("  ** NAO ABRIU — nao concluo")
        c.ws.close()
        return 1
    print()

    for linha in str(c.ev(EXPR)).split("\n"):
        print(f"  {linha}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
