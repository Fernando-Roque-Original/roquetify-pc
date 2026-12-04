"""A AUDITORIA UM POR UM — *todos os textos, *todos os icones, *todos os cartoes.*

=============================================================================
O QUE ELE PEDIU, *e é o pedido que mais pesa*
=============================================================================
> ### ***«muitos textos do apps estao desalinhado emojis e etc ao final fazer um
> ### auditoria **um por um** para melhorar isso»***

> ### ***"E o `#746`: *a auditoria **nao precisa** do Electron dele — *faz-se no
> ### **Chrome de sondas** (`9222`), *que esta aberto."***

=============================================================================
E O QUE ELA MEDE — *quatro familias, e cada uma por um criterio*
=============================================================================
   1. ** CONTROLES na mesma fila ** — *dois que deviam ter a mesma altura e nao tem
   2. ** ROTULOS ** — *um `label` e o seu campo, *com **respiro negativo**
   3. ** TEXTO A SAIR DO SITIO ** — *`scrollWidth > clientWidth` num texto `nowrap`
   4. ** ICONES ** — *um `svg` cujo `y` nao esta centrado no **pai**

> ### ***"E a PROVA NEGATIVA é o que a torna honesta: *ela diz **quantos** mediu
> ### em cada familia *— *e quantos **nao** pode medir."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  A AUDITORIA UM POR UM — *textos, icones e cartoes*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# O `#757` — *e o que FALTA era o resto do app*
# ===========================================================================
# ***MEDIDO na 1a corrida, *so na `#/library`:***
#
#     filas ... ** OK **  ·  rotulos ... ** nenhum **  ·  textos ... ** nenhum **  ·  icones ... ** nenhum **
#
# > ### ***"E o `#758`: *a auditoria tem agora a sua primeira fatia **limpa** — *a `#/library`."***
#
# > ### ***"E o que **falta**: *a `#/search`, *a `#/home`, *e os **dialogos** — *e a prova
# > ### negativa **dizia isso**."***
#
# ***Logo esta versao corre as TRES vistas — *e diz, em cada uma, o que mediu.***
# ===========================================================================
VISTAS = [
    ("#/library", "a biblioteca"),
    ("#/search", "a busca"),
    ("#/home", "o inicio"),
]

# ===========================================================================
# O `#773` — *e o que a prova negativa NOMEOU: *os DIALOGOS*
# ===========================================================================
# ***MEDIDO na 1a volta, *nas tres vistas:***
#
#     filas ** 0 **  ·  rotulos ** 0 **  ·  textos a sair ** 0 **  ·  icones ** 0 **
#
# > ### ***"E o `#773`: *os quatro `0` sao **medidos** — *e o que **nao** foi medido
# > ### esta **nomeado**: *os **dialogos** e o **player**."***
#
# ***Logo esta versao abre cada dialogo e repete as quatro familias la dentro.***
# ===========================================================================
DIALOGOS = [
    ("source-dialog", "o painel de preferencias (foto 2)"),
    ("playlist-import-dialog", "o importar playlist (foto 12)"),
]

alvo_id = None
ws = None
nmsg = {"n": 0}
resp = {}


def ligar():
    global ws, alvo_id
    abrir = f"{CDP}/json/new?{urllib.parse.quote('http://127.0.0.1:4173/#/library', safe='')}"
    req = urllib.request.Request(abrir, method="PUT")
    nova = json.loads(urllib.request.urlopen(req, timeout=15).read())
    alvo_id = nova.get("id")
    ws = create_connection(nova["webSocketDebuggerUrl"], timeout=60,
                           max_size=200 * 1024 * 1024, suppress_origin=True)
    threading.Thread(target=ler, daemon=True).start()


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m


ligar()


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
    if "value" not in (res.get("result") or {}):
        return "** SEM VALOR **"
    v = (res.get("result") or {}).get("value")
    return "** null **" if v is None else v


cmd("Runtime.enable")
for _ in range(30):
    if ev("document.readyState") == "complete":
        break
    time.sleep(0.6)
time.sleep(2.5)

# ***E a sessao de sonda, *para haver faixas e um cartao.***
ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("roquetify:playlists") || '[]');
    if (!l.some(function (p) { return p.id === 'sonda-auditoria'; })) {
      l.push({ id: 'sonda-auditoria', name: 'Playlist de sonda', trackIds: [] });
      localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    }
    localStorage.setItem('roquetify:favorites', JSON.stringify([
      { id: 'sonda-1', name: 'Faixa de sonda um', creator: 'Sonda',
        streamUrl: 'https://example.invalid/a.mp3', type: 'audio', source: 'sonda',
        sourceLabel: 'Sonda', artworkUrl: '', durationSeconds: 120, tags: [],
        playbackType: 'audio' },
      { id: 'sonda-2', name: 'Faixa de sonda dois', creator: 'Outra sonda',
        streamUrl: 'https://example.invalid/b.mp3', type: 'audio', source: 'sonda',
        sourceLabel: 'Sonda', artworkUrl: '', durationSeconds: 200, tags: [],
        playbackType: 'audio' }
    ]));
  } catch (e) {}
  return 'ok';
})()
""")
ev("window.location.reload()")
time.sleep(4)

AUDITORIA = r"""
(function(){
  var out = { filas: [], rotulos: [], textos: [], icones: [], janela: null };
  out.janela = Math.round(window.innerWidth) + 'x' + Math.round(window.innerHeight);

  function visivel(el) {
    var r = el.getBoundingClientRect();
    return r.width >= 4 && r.height >= 4;
  }

  /** ** 1. CONTROLES na mesma fila: *so quando a fila é **HORIZONTAL**. ** **/
  // =========================================================================
  // O `#752` — *a minha 1a REGUA ACUSOU DUAS FILAS QUE ESTAO CERTAS*
  // =========================================================================
  // ***MEDIDO na 1a vez:***
  //
  //     `.library-toolbar` ... centros dif ** 0 **  e alturas [44, 16, 42, 42, 42]
  //     `.sidebar-library` ... centros dif ** 110 ** e alturas [44, 56, 56]
  //
  // > ### ***"E o `#752`: *a minha sonda media **duas** coisas juntas: *«alturas
  // > ### diferentes» *e «centros diferentes» — *e so a **segunda** é desalinho
  // > ### — *e so quando a fila é **HORIZONTAL**."***
  //
  // > ### ***"E é o `#243` pela **vigesima primeira** vez: *o criterio nao distingue
  // > ### «fila» de «coluna» — *e acusou **duas** coisas que estao **certas**."***
  //
  // ***A cura: *so mede se os filhos estiverem **lado a lado** (`x` diferentes), *
  // *e o criterio passa a ser o **centro** — *e nao a altura.***
  // =========================================================================
  var filas = ['.library-toolbar', '.library-filter', '.result-actions', '.track-actions',
               '.dialog-actions', '.sidebar-library', '.player-controls'];
  filas.forEach(function (sel) {
    var pai = document.querySelector(sel);
    if (!pai || !visivel(pai)) return;
    var filhos = Array.prototype.filter.call(pai.children, visivel);
    if (filhos.length < 2) return;
    /** ** E o `#752`: *so é FILA se os `x` forem diferentes *— *e nao COLUNA. ** **/
    var xs = filhos.map(function (f) { return Math.round(f.getBoundingClientRect().x); });
    var xsDistintos = xs.filter(function (v, i) { return xs.indexOf(v) === i; }).length;
    var centros = filhos.map(function (f) {
      var r = f.getBoundingClientRect();
      return Math.round(r.y + r.height / 2);
    });
    var alturas = filhos.map(function (f) { return Math.round(f.getBoundingClientRect().height); });
    var horizontal = xsDistintos > 1;
    var difCentro = Math.max.apply(null, centros) - Math.min.apply(null, centros);
    out.filas.push({
      sel: sel, n: filhos.length, alturas: alturas, centros: centros,
      xDistintos: xsDistintos, horizontal: horizontal,
      difAltura: Math.max.apply(null, alturas) - Math.min.apply(null, alturas),
      difCentro: difCentro,
      /** ** So é DESALINHO se for FILA e os centros nao baterem. ** **/
      desalinho: horizontal && difCentro > 1
    });
  });

  /** ** 2. ROTULOS: *o `label[for]` que **nao** contem o campo — *e o respiro. ** **/
  var campos = document.querySelectorAll('input:not([type=hidden]):not([type=file]):not([type=range]), select, textarea');
  Array.prototype.forEach.call(campos, function (e) {
    if (!e.id || !visivel(e)) return;
    var l = document.querySelector('label[for="' + e.id + '"]');
    if (!l || !visivel(l)) return;
    if (l.contains(e)) return;              // ***o `#575`***
    var re = e.getBoundingClientRect();
    var rl = l.getBoundingClientRect();
    var respiro = Math.round(Math.max(re.y - rl.bottom, rl.y - re.bottom));
    if (respiro < 4) {
      out.rotulos.push({ id: e.id, respiro: respiro,
                         caixa: Math.round(re.width) + 'x' + Math.round(re.height) });
    }
  });

  /** ** 3. TEXTO A SAIR: *e o `#766` — *so conta se **nao** houver `overflow: hidden`. ** **/
  // =========================================================================
  // O `#766` — *A MINHA 1a REGUA ACUSOU OITO INOCENTES*
  // =========================================================================
  // ***MEDIDO na 1a corrida: *`8` textos com `scrollWidth > clientWidth`***
  //
  //     `#source-status` .... «100 resultados em Audius, …»  *a sair **459px ***
  //     `.` ................. «Nao Mexe nas Minhas Gaveta…»  *a sair **131px ***
  //
  // ***E a CSS diz, *com todas as letras:***
  //
  //     L971  `.source-status` ....... `min-width: 0; max-width: 300px; ** overflow: hidden **; …`
  //     L5521 `.playlist-card-name` .. `** overflow: hidden **; ** text-overflow: ellipsis **; white-space: no…`
  //
  // > ### ***"E o `#764`: *os dois ja tem `overflow: hidden` — *logo o texto **nao sai**:
  // > ### *ele é **cortado** *ou **encurtado com `…`**."***
  //
  // > ### ***"E o `#765`: *e o `scrollWidth > clientWidth` **continua verdadeiro** mesmo
  // > ### com o texto cortado — *porque o `scrollWidth` mede o **conteudo**, *e nao o
  // > ### que se **ve**."***
  //
  // > ### ***"E é o `#107` outra vez: *o `459px` **nao é** «texto a sair da tela» — *
  // > ### *é «o conteudo é mais largo que a caixa, *e a caixa **corta-o**»."***
  //
  // ***A cura: *so acusa quando o `overflow` for **`visible`** — *porque é o unico
  // caso em que o texto **sai mesmo**.***
  // =========================================================================
  var textos = document.querySelectorAll('strong, small, span, p, h1, h2, h3, h4, label, button');
  Array.prototype.forEach.call(textos, function (n) {
    if (!visivel(n)) return;
    if (n.children.length > 1) return;      // *so folhas*
    var t = (n.textContent || '').trim();
    if (!t) return;
    var cs = getComputedStyle(n);
    var aSair = n.scrollWidth - n.clientWidth;
    if (aSair <= 2) return;
    /** ** O `#766`: *se o `overflow` **nao** for `visible`, *o texto esta CONTIDO. ** **/
    var contido = cs.overflow !== 'visible' || cs.overflowX !== 'visible';
    var temEllipsis = cs.textOverflow === 'ellipsis';
    out.textos.push({
      texto: t.slice(0, 26), id: n.id || null,
      classe: String(n.className).slice(0, 24),
      aSair: aSair,
      overflow: cs.overflow,
      ellipsis: temEllipsis,
      /** ** So é DEFEITO se o texto puder sair mesmo. ** **/
      sai: !contido
    });
  });

  /** ** 4. ICONES: *um `svg` cujo **centro** nao bate com o do pai. ** **/
  var svgs = document.querySelectorAll('svg');
  Array.prototype.forEach.call(svgs, function (s) {
    if (!visivel(s)) return;
    var pai = s.parentElement;
    if (!pai || !visivel(pai)) return;
    var rs = s.getBoundingClientRect();
    var rp = pai.getBoundingClientRect();
    var cs = Math.round(rs.y + rs.height / 2);
    var cp = Math.round(rp.y + rp.height / 2);
    var fora = Math.abs(cs - cp);
    if (fora > 2) {
      out.icones.push({
        icone: (s.getAttribute('data-icon') || s.parentElement.id || '?').slice(0, 22),
        pai: String(pai.className).slice(0, 22),
        fora: fora, iconeCaixa: Math.round(rs.width) + 'x' + Math.round(rs.height),
        paiCaixa: Math.round(rp.width) + 'x' + Math.round(rp.height)
      });
    }
  });

  return JSON.stringify(out);
})()
"""

print(f"\n  === a auditoria, vista por vista ===", flush=True)

TOTAL = {"filas": 0, "rotulos": 0, "textos": 0, "sai": 0, "icones": 0}

for rota, nome in VISTAS:
    ev(f"window.location.hash = '{rota}'")
    time.sleep(2.5)

    # ***E na busca, *uma pesquisa a serio — *para os resultados existirem.***
    if rota == "#/search":
        ev("""
(function(){
  var c = document.getElementById('search-input');
  if (!c) return 'sem caixa';
  c.value = 'funk brasileiro';
  c.dispatchEvent(new Event('input', { bubbles: true }));
  var f = c.form;
  if (f) f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  return 'busquei';
})()
""")
        time.sleep(7)

    r = ev(AUDITORIA)
    if not (r and r.startswith("{")):
        print(f"\n  --- {nome} (`{rota}`) ---\n    {r}", flush=True)
        continue

    d = json.loads(r)
    print(f"\n  --- {nome} (`{rota}`) — janela ** {d['janela']} ** ---", flush=True)

    if not d["filas"]:
        print(f"    1. filas ..... ** nenhuma fila visivel **", flush=True)
    for f in d["filas"]:
        if not f["horizontal"]:
            print(f"    1. `{f['sel']}`  ** COLUNA **  ->  *nao se mede*", flush=True)
            continue
        marca = "  ** <<< DESALINHADO **" if f.get("desalinho") else "  OK"
        print(f"    1. `{f['sel']}`  ** FILA **  alturas {f['alturas']}  "
              f"centros dif ** {f['difCentro']} **{marca}", flush=True)

    TOTAL["filas"] += sum(1 for f in d["filas"] if f.get("desalinho"))
    TOTAL["rotulos"] += len(d["rotulos"])
    TOTAL["textos"] += len(d["textos"])
    TOTAL["sai"] += sum(1 for x in d["textos"] if x.get("sai"))
    TOTAL["icones"] += len(d["icones"])

    print(f"    2. rotulos ... ** {len(d['rotulos'])} **", flush=True)
    for x in d["rotulos"]:
        print(f"         `#{x['id']}`  respiro ** {x['respiro']} **  {x['caixa']}", flush=True)

    # ***E o `#766`: *os que passam da caixa sao separados em CONTIDOS e A SAIR.***
    contidos = [x for x in d["textos"] if not x.get("sai")]
    saem = [x for x in d["textos"] if x.get("sai")]
    print(f"    3. textos .... ** {len(d['textos'])} ** passam da caixa  ->  "
          f"** {len(contidos)} ** CONTIDOS (`overflow` corta)  ·  "
          f"** {len(saem)} ** A SAIR (defeito)", flush=True)
    for x in saem:
        quem = f"#{x['id']}" if x["id"] else f".{x['classe']}"
        print(f"         ** A SAIR ** {quem:24} «{x['texto']}»  {x['aSair']}px  "
              f"`overflow: {x['overflow']}`", flush=True)
    if contidos:
        print(f"         (*e os {len(contidos)} contidos: *`overflow: hidden` — "
              f"*o desenho a funcionar*)", flush=True)

    print(f"    4. icones .... ** {len(d['icones'])} **", flush=True)
    for x in d["icones"]:
        print(f"         «{x['icone']}» em `{x['pai']}`  fora ** {x['fora']}px **", flush=True)

# ***E OS DIALOGOS — *o que a 1a volta nao mediu.***
print(f"\n  === e os DIALOGOS ===", flush=True)
ev("window.location.hash = '#/library'")
time.sleep(1.5)

for did, dnome in DIALOGOS:
    abriu = ev(f"""
(function(){{
  var d = document.getElementById('{did}');
  if (!d) return 'nao existe';
  if (typeof d.showModal === 'function') {{ try {{ d.showModal(); }} catch (e) {{ d.open = true; }} }}
  else d.open = true;
  return 'abri';
}})()
""")
    time.sleep(1.5)
    print(f"\n  --- {dnome} (`#{did}`) — {abriu} ---", flush=True)

    r = ev(AUDITORIA)
    if not (r and r.startswith("{")):
        print(f"    {r}", flush=True)
        continue
    d = json.loads(r)
    for f in d["filas"]:
        if not f["horizontal"]:
            continue
        marca = "  ** <<< DESALINHADO **" if f.get("desalinho") else "  OK"
        print(f"    1. `{f['sel']}`  ** FILA **  alturas {f['alturas']}  "
              f"centros dif ** {f['difCentro']} **{marca}", flush=True)
    TOTAL["filas"] += sum(1 for f in d["filas"] if f.get("desalinho"))

    contidos = [x for x in d["textos"] if not x.get("sai")]
    saem = [x for x in d["textos"] if x.get("sai")]
    TOTAL["rotulos"] += len(d["rotulos"])
    TOTAL["textos"] += len(d["textos"])
    TOTAL["sai"] += len(saem)
    TOTAL["icones"] += len(d["icones"])

    print(f"    2. rotulos ... ** {len(d['rotulos'])} **", flush=True)
    for x in d["rotulos"]:
        print(f"         ** APERTADO ** `#{x['id']}`  respiro ** {x['respiro']} **  "
              f"{x['caixa']}", flush=True)
    print(f"    3. textos .... ** {len(contidos)} ** contidos  ·  ** {len(saem)} ** A SAIR",
          flush=True)
    for x in saem:
        quem = f"#{x['id']}" if x["id"] else f".{x['classe']}"
        print(f"         ** A SAIR ** {quem:24} «{x['texto']}»  {x['aSair']}px  "
              f"`overflow: {x['overflow']}`", flush=True)
    print(f"    4. icones .... ** {len(d['icones'])} **", flush=True)
    for x in d["icones"]:
        print(f"         «{x['icone']}» em `{x['pai']}`  fora ** {x['fora']}px **", flush=True)

    ev(f"(function(){{ var d = document.getElementById('{did}');"
       f" if (d) d.close(); return 'fechei'; }})()")
    time.sleep(0.8)

# ***E a limpeza.***
ev("""
(function(){
  try {
    var l = JSON.parse(localStorage.getItem("roquetify:playlists") || '[]');
    l = l.filter(function (p) { return p.id !== 'sonda-auditoria'; });
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    localStorage.removeItem('roquetify:favorites');
    return 'limpei';
  } catch (e) { return 'erro'; }
})()
""")

print(flush=True)
print("  === E A CONTA, nas tres vistas ===", flush=True)
print(f"    filas desalinhadas ................. ** {TOTAL['filas']} **", flush=True)
print(f"    rotulos apertados .................. ** {TOTAL['rotulos']} **", flush=True)
print(f"    textos que passam da caixa ......... ** {TOTAL['textos']} **", flush=True)
print(f"      dos quais ** A SAIR (defeito) ** .. ** {TOTAL['sai']} **  "
      f"(*o resto tem `overflow: hidden`*)", flush=True)
print(f"    icones fora ........................ ** {TOTAL['icones']} **", flush=True)

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o que FOI medido: *as TRES vistas (`#/library`, `#/search`, `#/home`)", flush=True)
print("      *e os DOIS dialogos (`#source-dialog`, `#playlist-import-dialog`) ***", flush=True)
print("    - ** e o que ** NAO ** foi medido: *o **PLAYER** (`#player-dock`) ***", flush=True)
print("      *porque ele so aparece com **musica a tocar** — *e isso exige o Electron aberto", flush=True)
print("    - e as filas sao as **documentadas** (`library-toolbar`, `dialog-actions`, …)", flush=True)
print("    - ** logo isto NAO é «o app inteiro»: *sao cinco vistas, *e o player falta ***",
      flush=True)
