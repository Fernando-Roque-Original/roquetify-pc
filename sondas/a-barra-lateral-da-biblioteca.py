"""A FOTO 1 — *na BARRA LATERAL, que e onde o titulo «Sua biblioteca» vive.*

=============================================================================
O QUE ME ENGANOU DURANTE TRES RONDAS
=============================================================================
***Eu medi a **pagina** da biblioteca (`#/library`) — *onde as playlists sao
**cartoes**.* E a FOTO 1 dele nao e essa pagina.***

***MEDIDO no `index.html`:***

    L105  `<section class="** sidebar-library **" aria-labelledby="sidebar-library-title">`
    L107  `<strong id="sidebar-library-title">** Sua biblioteca **</strong>`   <<< ** O TITULO DA FOTO 1 **
    L125  `<span><strong>** Musicas curtidas **</strong> <small><b id="sidebar-liked-count">0</b> fai…`
    L127  `<div id="sidebar-favorites" class="sidebar-favorites">`

> ### ***"E o `#422`: *«Sua biblioteca» **é o título da barra lateral** — *e a foto 1
> ### **é a barra**, *não a página da biblioteca."***
>
> ### ***"E é por isso que eu não a reproduzia: *eu estava a medir o sítio **errado**."***
>
> ### ***"E é o `#151` outra vez: *a vista certa, *a **página** errada."***

=============================================================================
E O QUE ESTA SONDA MEDE
=============================================================================
   1. ** as duas linhas da barra: *«Musicas curtidas» e a playlist **
   2. ** o `x`, o `y` e a **capa** de cada uma **
   3. ** e a **primeira** — *que na foto 1 **nao tem capa nenhuma** *
   4. ** e compara: *é isso o «desalinho»? ** *

> ### ***"E a prova negativa: *a barra **pode estar escondida** num ecrã estreito
> ### — *e aí o `0` é «não há barra», *e não «está bem»."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"
CHAVE = "roquetify:playlists"

print("=" * 100, flush=True)
print("  A FOTO 1 — NA BARRA LATERAL", flush=True)
print("=" * 100, flush=True)

abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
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
    fim = time.time() + 60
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
        return "** EXCECAO: " + str(d)[:150]
    if "value" not in (res.get("result") or {}):
        return "** SEM VALOR **"
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2)

# ***A playlist de sonda, para a barra ter as DUAS linhas.***
ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("CHAVE_AQUI") || '[]');
    if (!l.some(function (p) { return p.id === 'sonda-barra'; })) {
      l.push({ id: 'sonda-barra', name: 'Minha playlist', trackIds: [] });
      localStorage.setItem("CHAVE_AQUI", JSON.stringify(l));
    }
  } catch (e) {}
  return 'ok';
})()
""".replace("CHAVE_AQUI", CHAVE))
ev("window.location.reload()")
time.sleep(4)

# ===========================================================================
# A MEDIDA DA BARRA
# ===========================================================================
BARRA = """
(function(){
  var aside = document.querySelector('.sidebar');
  if (!aside) return JSON.stringify({ erro: 'nao ha `.sidebar`' });
  var ra = aside.getBoundingClientRect();
  if (ra.width < 20) return JSON.stringify({ erro: 'a barra esta escondida', caixa: Math.round(ra.width) + 'x' + Math.round(ra.height) });

  var secao = document.querySelector('.sidebar-library');
  var out = {
    barra: Math.round(ra.width) + 'x' + Math.round(ra.height),
    // =====================================================================
    // O `#479` A `#483` — *e eu tenho de saber EM QUE LAYOUT estou a medir*
    // =====================================================================
    // ***MEDIDO: ha SETE regras para `.liked-shortcut`, em TRES sitios, e
    // duas delas dentro de media queries:***
    //
    //     L4183  `.liked-shortcut > span:last-child { display: none }`
    //     L4184  `.liked-shortcut { grid-template-columns: 48px; justify-content: center }`
    //
    // > ### ***"E o `#482`: *a minha sonda pode estar a medir um **layout
    // > ### diferente** do dele — *e isso explicaria os `72` que nao descem."***
    //
    // > ### ***"E é o `#107` outra vez: *o `72` **nao é** «a linha esta alta» —
    // > ### *é «a janela é estreita»."***
    // =====================================================================
    janela: Math.round(window.innerWidth) + 'x' + Math.round(window.innerHeight),
    /** ** E as duas colunas computadas, *que dizem QUAL regra ganhou. ** **/
    curtidasColunas: (function () {
      var l = document.querySelector('a.liked-shortcut');
      return l ? getComputedStyle(l).gridTemplateColumns : null;
    })(),
    curtidasTextoVisivel: (function () {
      var s = document.querySelector('.liked-shortcut > span:last-child');
      return s ? getComputedStyle(s).display : null;
    })(),
    // =====================================================================
    // O `#490` — *em vez de mais uma cura, *uma PERGUNTA ao browser*
    // =====================================================================
    // ***MEDIDO: os netos somam `18 + 3 + 15 = 36`, *e o `<span>` mede `60`.***
    //
    // > ### ***"E o `#489`: *eu estou a tentar **deduzir** de onde vem o `24px`
    // > ### — *em vez de o **perguntar ao browser**."***
    //
    // ***Logo: *as sete propriedades que podem dar altura a um filho de `grid`.***
    // =====================================================================
    spanDoTexto: (function () {
      var s = document.querySelector('.liked-shortcut > span:last-child');
      if (!s) return null;
      var cs = getComputedStyle(s);
      var r = s.getBoundingClientRect();
      return {
        caixa: Math.round(r.width) + 'x' + Math.round(r.height),
        display: cs.display,
        gridTemplateRows: cs.gridTemplateRows,
        gridAutoRows: cs.gridAutoRows,
        alignContent: cs.alignContent,
        alignItems: cs.alignItems,
        alignSelf: cs.alignSelf,
        justifySelf: cs.justifySelf,
        lineHeight: cs.lineHeight,
        fontSize: cs.fontSize,
        padding: cs.padding,
        minHeight: cs.minHeight,
        height: cs.height
      };
    })(),
    temSecao: !!secao,
    linhas: []
  };

  /** ** 1. a LINHA das curtidas — *o `<a class="liked-shortcut">`, *e nao o `<span>` de dentro. ** **/
  // ***O `#436`/`#438`: medir o FILHO em vez da LINHA compara coisas diferentes.***
  var curtidasLinha = document.querySelector('a.liked-shortcut');
  if (curtidasLinha) {
    var r = curtidasLinha.getBoundingClientRect();
    var badge = curtidasLinha.querySelector('.liked-badge');
    var rb = badge ? badge.getBoundingClientRect() : null;
    /** ** O `#450`: *os FILHOS, *um a um. ** **/
    var filhosC = [];
    Array.prototype.forEach.call(curtidasLinha.children, function (f) {
      var rf = f.getBoundingClientRect();
      filhosC.push(f.className + '=' + Math.round(rf.width) + 'x' + Math.round(rf.height));
      /** ** O `#472`: *e os NETOS — *porque o `60` esta la dentro. ** **/
      Array.prototype.forEach.call(f.children, function (n) {
        var rn = n.getBoundingClientRect();
        var cn = getComputedStyle(n);
        filhosC.push('   neto `' + n.tagName.toLowerCase() + '`='
          + Math.round(rn.width) + 'x' + Math.round(rn.height)
          + '  nowrap=`' + cn.whiteSpace + '`  display=`' + cn.display + '`');
      });
      /** ** E o TEXTO do filho, *que pode ter nos que nao sao elementos. ** **/
      if (f.children.length === 0 || f.tagName === 'SPAN') {
        filhosC.push('   texto: «' + (f.textContent || '').trim().slice(0, 30) + '»');
      }
    });
    out.linhas.push({
      qual: 'Musicas curtidas (a LINHA)',
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      x: Math.round(r.x), y: Math.round(r.y),
      temCapa: !!badge,
      capa: rb ? Math.round(rb.width) + 'x' + Math.round(rb.height) : null,
      filhos: filhosC
    });
  }

  /** ** 2. as PLAYLISTS da barra ** **/
  var fav = document.getElementById('sidebar-favorites');
  if (fav) {
    Array.prototype.forEach.call(fav.children, function (c, i) {
      if (i > 2) return;
      var r = c.getBoundingClientRect();
      if (r.width < 10) return;
      var img = c.querySelector('img');
      var ri = img ? img.getBoundingClientRect() : null;
      /** ** O `#450`: *e os FILHOS, *para ver de onde vem a altura. ** **/
      var filhos = [];
      Array.prototype.forEach.call(c.children, function (f) {
        var rf = f.getBoundingClientRect();
        filhos.push(f.className + '=' + Math.round(rf.width) + 'x' + Math.round(rf.height));
      });
      out.linhas.push({
        qual: (c.textContent || '').trim().slice(0, 24) || ('item ' + i),
        caixa: Math.round(r.width) + 'x' + Math.round(r.height),
        x: Math.round(r.x), y: Math.round(r.y),
        temCapa: !!img,
        capa: ri ? Math.round(ri.width) + 'x' + Math.round(ri.height) : null,
        filhos: filhos
      });
    });
  }
  return JSON.stringify(out);
})()
"""

print(f"\n  === a barra lateral, linha a linha ===", flush=True)
r = ev(BARRA)
if r and r.startswith("{"):
    d = json.loads(r)
    if d.get("erro"):
        print(f"    ** {d['erro']} **  {d.get('caixa', '')}", flush=True)
    else:
        print(f"    a barra ....... ** {d['barra']} **   (*a JANELA: ** {d['janela']} ***)", flush=True)
        print(f"    as colunas das curtidas: ** {d['curtidasColunas']} **   "
              f"·  o texto: ** {d['curtidasTextoVisivel']} **", flush=True)
        st = d.get("spanDoTexto")
        if st:
            print(f"\n    ** o `<span>` do texto, perguntado ao browser **  ({st['caixa']})", flush=True)
            for k in ["display", "gridTemplateRows", "gridAutoRows", "alignContent",
                      "alignItems", "alignSelf", "lineHeight", "fontSize",
                      "minHeight", "height", "padding"]:
                print(f"      `{k}` = ** {st[k]} **", flush=True)
        for l in d["linhas"]:
            capa = ("capa ** " + l["capa"] + " **") if l.get("capa") else (
                "** sem capa **" if not l["temCapa"] else "tem icone")
            print(f"      «{l['qual']}»  {l['caixa']:10}  x={l['x']:5}  y={l['y']:5}"
                  f"   {capa}", flush=True)
            for f in l.get("filhos", []):
                print(f"         filho: {f}", flush=True)
        if len(d["linhas"]) >= 2:
            xs = [l["x"] for l in d["linhas"]]
            print(flush=True)
            print(f"    ** os `x` das linhas: {xs}  ->  diferenca ** {max(xs)-min(xs)} px ** **",
                  flush=True)
else:
    print(f"    {r}", flush=True)

# ***E a limpeza.***
ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("CHAVE_AQUI") || '[]');
    l = l.filter(function (p) { return p.id !== 'sonda-barra'; });
    localStorage.setItem("CHAVE_AQUI", JSON.stringify(l));
    return 'limpei';
  } catch (e) { return '** erro: ' + e.message + ' **'; }
})()
""".replace("CHAVE_AQUI", CHAVE))

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a barra PODE estar escondida num ecra estreito: *o `0` seria «nao ha barra» ***", flush=True)
print("    - e a playlist que eu crio **nao tem capa** (esta vazia) — *logo a capa nao se mede aqui*", flush=True)
print("    - ** a foto 1 dele mostra uma capa: *ela vem de uma playlist COM faixas ***", flush=True)
