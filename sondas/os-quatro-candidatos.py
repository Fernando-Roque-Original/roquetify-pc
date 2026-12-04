"""A AUDITORIA — *os QUATRO candidatos que so o PRINT viu.*

=============================================================================
E O `#520`: *e nenhum deles vem da lista dele — *vem da auditoria que ele pediu*
=============================================================================
***MEDIDO ao olhar os dois prints, *em 23/10/2026:***

```
1. o ** `+` ** sozinho a direita de «Sua biblioteca» .... *um botao sem rotulo visivel*
2. o ** `↕ 0` ** a direita de «Biblioteca» na navegacao ... *um icone colado ao numero*
3. «Ver tudo (79)» ** cortado na margem direita ** ....... *o `(79)` quase a sair do ecra*
4. «Pesquisar tambem» + os tres links ................... *colados ao rotulo, sem `gap`*
```

> ### ***"E o `#527`: *medir **um por um**, *como ele pediu — *e nao os quatro de uma vez."***

=============================================================================
E O QUE ESTA SONDA MEDE
=============================================================================
   1. ** o `+` : *tem `aria-label`? *tem `title`? *que tamanho tem? *e a que distancia do titulo?
   2. ** o `↕ 0` : *o `0` e um contador? *e o «icone» e o que?
   3. ** o «Ver tudo» : *o `x` mais a largura passa da margem?
   4. ** o «Pesquisar tambem» : *o `gap` entre o rotulo e o primeiro link

> ### ***"E a prova negativa: *cada um destes e um **candidato**, *e nao um defeito
> ### provado — *e so o que **mede mal** fica."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A AUDITORIA — *os quatro candidatos dos prints*", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/search', safe='')}"
req = urllib.request.Request(abrir, method="PUT")
nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
alvo_id = nova.get("id")

ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
nmsg = {"n": 0}
resp = {}


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m


threading.Thread(target=ler, daemon=True).start()


def cmd(met, **p):
    nmsg["n"] += 1
    i = nmsg["n"]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    fim = time.time() + 90
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True,
            awaitPromise=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e2 = res["exceptionDetails"]
        d = ((e2.get("exception") or {}).get("description") or e2.get("text") or "?")
        return "** EXCECAO: " + str(d)[:160]
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

# ===========================================================================
# O `#531` — *os candidatos 3 e 4 so existem COM RESULTADOS*
# ===========================================================================
# ***MEDIDO na 1a versao, na `#/library`:***
#
#     «Ver tudo» ........... ** nao existe nesta pagina **
#     «Pesquisar tambem» ... `display: ** none **`  ·  pai `catalog-links` ** 0x0 **
#
# > ### ***"E a prova negativa funcionou: *a sonda **disse** que nao achou — *em vez
# > ### de devolver `0` e eu ler «esta bem»."***
#
# > ### ***"E é o `#222`/`#403`: *um `0x0` **nao é** «nada a corrigir»; *é
# > ### «nao medi isto»."***
# ===========================================================================
print(f"\n  === e a BUSCA, *para os candidatos 3 e 4 existirem* ===", flush=True)
ev("""
(function(){
  var caixa = document.getElementById('search-input');
  if (!caixa) return 'sem caixa';
  caixa.value = 'funk brasileiro';
  caixa.dispatchEvent(new Event('input', { bubbles: true }));
  var f = caixa.form;
  if (f) f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  return 'busquei';
})()
""")
time.sleep(8)

MEDIR = """
(function(){
  var out = {};

  /** ** 1. O `+` do cabecalho da barra. ** **/
  var cab = document.querySelector('.sidebar-library-heading');
  if (cab) {
    var rc = cab.getBoundingClientRect();
    out.cabecalho = { caixa: Math.round(rc.width) + 'x' + Math.round(rc.height),
                      x: Math.round(rc.x), y: Math.round(rc.y) };
    var mais = cab.querySelector('a, button');
    if (mais) {
      var rm = mais.getBoundingClientRect();
      out.oMais = {
        caixa: Math.round(rm.width) + 'x' + Math.round(rm.height),
        x: Math.round(rm.x), y: Math.round(rm.y),
        texto: (mais.textContent || '').trim().slice(0, 12),
        ariaLabel: mais.getAttribute('aria-label'),
        title: mais.getAttribute('title'),
        href: mais.getAttribute('href')
      };
    }
  }

  /** ** 2. O `0` na navegacao, *ao lado de «Biblioteca». ** **/
  var nav = document.querySelector('.sidebar nav, nav.sidebar-nav, .sidebar-nav');
  if (!nav) nav = document.querySelector('.sidebar');
  if (nav) {
    var itens = nav.querySelectorAll('a, button');
    Array.prototype.forEach.call(itens, function (a) {
      var t = (a.textContent || '').trim();
      if (t.indexOf('Biblioteca') < 0) return;
      var r = a.getBoundingClientRect();
      out.aBiblioteca = {
        caixa: Math.round(r.width) + 'x' + Math.round(r.height),
        texto: t.slice(0, 24),
        filhos: []
      };
      Array.prototype.forEach.call(a.children, function (f) {
        var rf = f.getBoundingClientRect();
        var cs = getComputedStyle(f);
        out.aBiblioteca.filhos.push({
          tag: f.tagName.toLowerCase(),
          classe: String(f.className).slice(0, 26),
          caixa: Math.round(rf.width) + 'x' + Math.round(rf.height),
          x: Math.round(rf.x),
          texto: (f.textContent || '').trim().slice(0, 12),
          ariaLabel: f.getAttribute('aria-label'),
          title: f.getAttribute('title'),
          display: cs.display, bg: cs.backgroundColor, raio: cs.borderRadius
        });
      });
    });
  }

  /** ** 3. O «Ver tudo» *e a margem direita. ** **/
  var verTudo = null;
  var todos = document.querySelectorAll('a, button, summary');
  Array.prototype.forEach.call(todos, function (b) {
    var t = (b.textContent || '').trim();
    if (t.indexOf('Ver tudo') === 0 && !verTudo) verTudo = b;
  });
  if (verTudo) {
    var rv = verTudo.getBoundingClientRect();
    out.oVerTudo = {
      caixa: Math.round(rv.width) + 'x' + Math.round(rv.height),
      x: Math.round(rv.x),
      direita: Math.round(rv.right),
      janela: Math.round(window.innerWidth),
      texto: (verTudo.textContent || '').trim().slice(0, 18)
    };
  }

  /** ** 4. O «Pesquisar tambem» *e o `gap` ate ao primeiro link. ** **/
  var rotulos = document.querySelectorAll('p, span, strong, div');
  var pesquisa = null;
  Array.prototype.forEach.call(rotulos, function (n) {
    if (pesquisa) return;
    var t = (n.textContent || '').trim();
    if (t === 'Pesquisar também' || t === 'Pesquisar tambem') pesquisa = n;
  });
  if (pesquisa) {
    var rp = pesquisa.getBoundingClientRect();
    var pai = pesquisa.parentElement;
    var rpa = pai.getBoundingClientRect();
    var cs = getComputedStyle(pai);
    out.oPesquisar = {
      caixa: Math.round(rp.width) + 'x' + Math.round(rp.height),
      x: Math.round(rp.x), direita: Math.round(rp.right),
      pai: String(pai.className).slice(0, 28),
      display: cs.display, gap: cs.gap, alignItems: cs.alignItems,
      paiCaixa: Math.round(rpa.width) + 'x' + Math.round(rpa.height),
      filhos: []
    };
    Array.prototype.forEach.call(pai.children, function (f) {
      var rf = f.getBoundingClientRect();
      out.oPesquisar.filhos.push(
        (f.tagName.toLowerCase() + '.' + String(f.className).slice(0, 18))
        + '=' + Math.round(rf.width) + 'x' + Math.round(rf.height)
        + ' x=' + Math.round(rf.x) + ' y=' + Math.round(rf.y));
    });
  }

  out.janela = Math.round(window.innerWidth) + 'x' + Math.round(window.innerHeight);
  return JSON.stringify(out);
})()
"""

print(f"\n  === os quatro, um a um ===", flush=True)
r = ev(MEDIR)
if r and r.startswith("{"):
    d = json.loads(r)
    print(f"\n    a janela: ** {d.get('janela')} **", flush=True)

    print(f"\n  --- 1. o `+` do cabecalho da barra ---", flush=True)
    if d.get("oMais"):
        m = d["oMais"]
        print(f"    caixa ......... ** {m['caixa']} **   x={m['x']}  y={m['y']}", flush=True)
        print(f"    texto ......... ** {m['texto']!r} **", flush=True)
        print(f"    `aria-label` .. ** {m['ariaLabel']} **", flush=True)
        print(f"    `title` ....... ** {m['title']} **", flush=True)
        print(f"    `href` ........ {m['href']}", flush=True)
        sem_rotulo = not m["ariaLabel"] and not m["title"]
        print(f"    ** e sem rotulo nenhum? ** {sem_rotulo} ** **", flush=True)
    else:
        print(f"    ** nao achei o `+` **", flush=True)

    print(f"\n  --- 2. o `0` ao lado de «Biblioteca» ---", flush=True)
    if d.get("aBiblioteca"):
        b = d["aBiblioteca"]
        print(f"    o item ......... ** {b['caixa']} **   «{b['texto']}»", flush=True)
        for f in b["filhos"]:
            print(f"      filho `{f['tag']}`.{f['classe']}", flush=True)
            print(f"         {f['caixa']:10}  x={f['x']:5}  «{f['texto']}»", flush=True)
            print(f"         display={f['display']}  bg={f['bg']}  raio={f['raio']}", flush=True)
            print(f"         `aria-label`=** {f['ariaLabel']} **  `title`=** {f['title']} **",
                  flush=True)
    else:
        print(f"    ** nao achei o item «Biblioteca» **", flush=True)

    print(f"\n  --- 3. o «Ver tudo» e a margem direita ---", flush=True)
    if d.get("oVerTudo"):
        v = d["oVerTudo"]
        print(f"    caixa ......... ** {v['caixa']} **   x={v['x']}  direita=** {v['direita']} **",
              flush=True)
        print(f"    e a janela .... ** {v['janela']} **", flush=True)
        sobra = v["janela"] - v["direita"]
        print(f"    ** e a sobra ate a margem: ** {sobra} ** px **", flush=True)
    else:
        print(f"    ** nao achei o «Ver tudo» — *so aparece com resultados* **", flush=True)

    print(f"\n  --- 4. o «Pesquisar tambem» ---", flush=True)
    if d.get("oPesquisar"):
        p = d["oPesquisar"]
        print(f"    o rotulo ...... ** {p['caixa']} **  x={p['x']}  direita={p['direita']}", flush=True)
        print(f"    o pai ......... `{p['pai']}`  ** {p['paiCaixa']} **", flush=True)
        print(f"    display ....... ** {p['display']} **   gap ** {p['gap']} **   "
              f"align-items ** {p['alignItems']} **", flush=True)
        for f in p["filhos"]:
            print(f"      {f}", flush=True)
    else:
        print(f"    ** nao achei o «Pesquisar tambem» **", flush=True)
else:
    print(f"    {r}", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** cada um destes e um CANDIDATO, *e nao um defeito provado ***", flush=True)
print("    - e o «Ver tudo» e o «Pesquisar tambem» so existem com RESULTADOS", flush=True)
print("    - ** logo so o que MEDE MAL fica ***", flush=True)
