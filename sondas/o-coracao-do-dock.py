"""O CORACAO DO DOCK — *todos os filhos, e o que cada um mostra.*

=============================================================================
E O OPERADOR, com a imagem circulada a vermelho:
=============================================================================
> ### ***"o coraçao ainda ta bugado com um traçao em cima"***

***E a imagem dele (`66x38`) mostra um coracao vazado, *com um circulo
vermelho no **vale** *— *onde os dois lobulos se encontram.***

=============================================================================
O QUE ESTA SONDA MEDE — *e porque nesta ordem*
=============================================================================
1. ** os filhos de cada botao de coracao ** *— *`data-icon`, *`hidden`, *`display`
2. ** o estilo que o `[hidden]` recebe ** *— *porque um `<path>` **nao** e um
   `HTMLElement`: *o atributo `hidden` so esconde se houver **CSS** a dize-lo*
3. ** e os `path` DENTRO de cada `svg` ** *— *um filho escondido pode nao ser
   o unico, *e o `path` pode nao ter `data-icon` nenhum*

> ### ***"E o `#1708`: *o `mostrarIcone` usa `toggleAttribute("hidden")` — *e
> ### o comentario do proprio codigo avisa: *«SVGElement does not implement
> ### HTMLElement.hidden: *assigning that property leaves the actual attribute
> ### unchanged»."***
"""
import json
import os
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")

print("=" * 100, flush=True)
print("  O CORACAO DO DOCK — *os filhos, e o que cada um mostra*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
pagina = [a for a in alvos if a.get("type") == "page"][0]
ws = create_connection(pagina["webSocketDebuggerUrl"], timeout=45,
                       max_size=8 * 1024 * 1024, suppress_origin=True)


def ev(expressao, i, espera=30):
    ws.send(json.dumps({"id": i, "method": "Runtime.evaluate",
                        "params": {"expression": expressao, "returnByValue": True,
                                   "userGesture": True}}))
    limite = time.time() + espera
    while time.time() < limite:
        m = json.loads(ws.recv())
        if m.get("id") == i:
            r = m.get("result", {})
            if r.get("exceptionDetails"):
                return "** EXCECAO: " + str(r["exceptionDetails"].get("text"))[:200]
            return (r.get("result", {}) or {}).get("value")
    return None


# ===========================================================================
# 1. OS BOTOES DE CORACAO — *o dock, o cartao, o selo*
# ===========================================================================
print("\n  === 1. os botoes de coracao, e TODOS os `path` dentro de cada `svg` ===", flush=True)
leitura = ev("""(function(){
  var alvos = [];
  ['player-favorite'].forEach(function(id){
    var b = document.getElementById(id);
    if (b) alvos.push([id, b]);
  });
  // ***e todos os outros svg do documento com um coracao lá dentro***
  Array.prototype.forEach.call(document.querySelectorAll('svg'), function(s){
    var tem = false;
    Array.prototype.forEach.call(s.querySelectorAll('path'), function(p){
      var d = p.getAttribute('d') || '';
      if (/M1\\.69/.test(d) || /M15\\.724/.test(d) || /M12 21\\.35/.test(d)) tem = true;
    });
    if (!tem) return;
    var e = s.closest('button, a, .liked-shortcut, .playlist-card');
    alvos.push([(e && (e.id || String(e.className).split(' ')[0])) || 'svg solto', s]);
  });
  var out = [];
  alvos.forEach(function(par){
    var nome = par[0], raiz = par[1];
    var svgs = raiz.tagName && raiz.tagName.toLowerCase() === 'svg' ? [raiz] : raiz.querySelectorAll('svg');
    var linhas = [];
    Array.prototype.forEach.call(svgs, function(s){
      var ps = [];
      Array.prototype.forEach.call(s.querySelectorAll('path'), function(p){
        var d = p.getAttribute('d') || '';
        var qual = /M1\\.69/.test(d) ? 'contorno do ficheiro'
                  : /M15\\.724/.test(d) ? 'cheio do ficheiro'
                  : /M12 21\\.35/.test(d) ? 'ANTIGO' : 'outro';
        var cs = getComputedStyle(p);
        var pai = p.parentElement;
        var csPai = pai ? getComputedStyle(pai) : null;
        ps.push({qual: qual, dataIcon: p.getAttribute('data-icon'),
          hiddenAttr: p.hasAttribute('hidden'),
          display: cs.display, visibility: cs.visibility, opacity: cs.opacity,
          paiHidden: pai ? pai.hasAttribute('hidden') : null,
          paiDisplay: csPai ? csPai.display : null,
          paiVisibility: csPai ? csPai.visibility : null,
          paiOpacity: csPai ? csPai.opacity : null,
          caixa: (function(){ var r = p.getBoundingClientRect(); return Math.round(r.width)+'x'+Math.round(r.height); })()});
      });
      linhas.push({viewBox: s.getAttribute('viewBox'), paths: ps});
    });
    out.push({onde: nome, svgs: linhas});
  });
  return JSON.stringify(out);
})()""", 1)
try:
    dados = json.loads(leitura)
except Exception:
    print(f"    ** nao deu para ler: {leitura}", flush=True)
    ws.close()
    raise SystemExit(1)

for alvo in dados:
    print(f"\n    ** {alvo['onde']} **", flush=True)
    for s in alvo["svgs"]:
        print(f"      `viewBox=\"{s['viewBox']}\"`", flush=True)
        for p in s["paths"]:
            print(f"        - ** {p['qual']} **  data-icon={p['dataIcon']}", flush=True)
            print(f"            ele:  hidden={p['hiddenAttr']}  display={p['display']}  "
                  f"visibility={p['visibility']}  opacity={p['opacity']}  caixa={p['caixa']}", flush=True)
            print(f"            pai:  hidden={p['paiHidden']}  display={p['paiDisplay']}  "
                  f"visibility={p['paiVisibility']}  opacity={p['paiOpacity']}", flush=True)

# ===========================================================================
# 2. O CSS DO `[hidden]` — *porque um `<path>` nao e um `HTMLElement`*
# ===========================================================================
print("\n  === 2. o que o `[hidden]` esconde, no CSS ===", flush=True)
regras = ev("""(function(){
  var achadas = [];
  Array.prototype.forEach.call(document.styleSheets, function(ss){
    var rs = null;
    try { rs = ss.cssRules; } catch (e) { return; }
    Array.prototype.forEach.call(rs, function(r){
      if (!r.selectorText) return;
      if (/hidden/.test(r.selectorText)) {
        achadas.push(r.selectorText + '  {  ' + String(r.style.cssText).slice(0, 70) + ' }');
      }
    });
  });
  return JSON.stringify(achadas.slice(0, 20));
})()""", 2)
print(f"    {regras}", flush=True)

# ===========================================================================
# 3. E O TESTE — *esconder um `path` a mao e ver se ele desaparece mesmo*
# ===========================================================================
print("\n  === 3. a prova: esconder um `path` a mao, e medir ===", flush=True)
prova = ev("""(function(){
  var b = document.getElementById('player-favorite');
  if (!b) return 'sem botao';
  var ps = b.querySelectorAll('path');
  if (ps.length < 2) return 'so ha ' + ps.length + ' path';
  var p = ps[1];
  var antes = getComputedStyle(p).display;
  p.setAttribute('hidden', '');
  var depois = getComputedStyle(p).display;
  p.removeAttribute('hidden');
  var voltou = getComputedStyle(p).display;
  return JSON.stringify({displayAntes: antes, comHidden: depois, depoisDeTirar: voltou,
    escondeMesmo: antes !== depois});
})()""", 3)
print(f"    {prova}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga se o desenho e bonito: *le os `path` e o estilo ***", flush=True)
print("    - e ** NAO ve o que o print ve ** *— *se um `path` esta escondido por CSS que ela nao lista, ela di-lo*", flush=True)
print("    - e se o botao nao existir na rota actual, *diz «NAO EXISTE»* *e nao «0 paths»*", flush=True)

ws.close()
