"""QUEM GANHA A CASCATA — *e qual é o canal que muda, *de verdade.*

=============================================================================
E O `#842` — *a minha cura foi RECUSADA pela medida*
=============================================================================
    o `link` ....... `./styles.css?v=223`        <<< ** o CSS novo ESTA a ser servido **
    a regra nova ... `.player-tools .icon-button[aria-pressed="true"] {`
                      `  color: var(--text); background: var(--highlight); }`  <<< ** esta la **

    botoes no `.player-tools` .. ** 7 **   e ** MUDAM ** .. ** 0 **
       «Alternar miniplayer»   rgba(0,0,0,0)  ->  rgba(0,0,0,0)   NAO MUDA

> ### ***"E o `#842`: *a regra **existe** e **chega** — *e o `background` continua
> ### **transparente** — *logo algo **vence** a minha regra."***
>
> ### ***"E o `#845`: *antes de escrever mais CSS, *preciso de saber **quem ganha**."***

=============================================================================
E O QUE ESTA SONDA MEDE — *TODOS os canais, *e nao so o `background`*
=============================================================================
   1. ** quem ganha ** — *as regras que casam, *por ordem de especificidade
   2. ** TODOS os canais ** — *cor, fundo, borda, sombra, opacidade, transform
   3. ** e o `outline` ** — *que é como muitos botoes marcam o estado

> ### ***"E a prova negativa: *se **nenhum** dos canais mudar, *o defeito nao é
> ### de CSS *— *é do **atributo** que o app escreve."***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9222"

print("=" * 100, flush=True)
print("  QUEM GANHA A CASCATA — *e qual o canal que muda*", flush=True)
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
        return "** EXCECAO: " + str(d)[:200]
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

ev("""
(function(){
  try {
    localStorage.setItem('roquetify:favorites', JSON.stringify([
      { id: 'sonda-canal', name: 'Faixa do canal', creator: 'Sonda',
        streamUrl: 'https://example.invalid/d.mp3', type: 'audio', source: 'sonda',
        sourceLabel: 'Sonda', artworkUrl: '', durationSeconds: 90, tags: [],
        playbackType: 'audio' }
    ]));
  } catch (e) {}
  return 'ok';
})()
""")
ev("window.location.reload()")
time.sleep(4)

# ===========================================================================
# 1. O BOTAO — *e todos os canais*
# ===========================================================================
TODOS = r"""
(function(){
  /** ** O `#860` — *a 1a versao escolheu `document.querySelector('.player-tools .icon-button')`
   ** e apanhou o `#mini-player-toggle`, *que **NAO TEM** `aria-pressed` (index.html L373).
   ** Logo media um botao que nao tem o atributo — *e tirava conclusoes sobre os outros.* ** **/
  var lista = document.querySelectorAll('.player-tools [aria-pressed]');
  if (!lista.length) return JSON.stringify({ erro: 'nao ha `.player-tools [aria-pressed]`' });

  /** ** TODOS os canais que podem marcar estado. ** **/
  var CANAIS = ['color','backgroundColor','borderColor','borderWidth','boxShadow',
                'outline','outlineColor','outlineWidth','opacity','transform','filter',
                'backgroundImage','textShadow','fontWeight'];
  function cara(x) {
    var cs = getComputedStyle(x), o = {};
    CANAIS.forEach(function (c) { o[c] = cs[c]; });
    return o;
  }

  var out = [];
  Array.prototype.forEach.call(lista, function (el) {
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;

    var antes = el.getAttribute('aria-pressed');
    el.setAttribute('aria-pressed', 'false');
    var cf = cara(el);
    el.setAttribute('aria-pressed', 'true');
    var ct = cara(el);
    el.setAttribute('aria-pressed', antes === null ? 'false' : antes);

    var mudam = CANAIS.filter(function (c) { return cf[c] !== ct[c]; });

    var casam = [];
    for (var i = 0; i < document.styleSheets.length; i++) {
      var s = document.styleSheets[i], regras;
      try { regras = s.cssRules; } catch (e) { continue; }
      if (!regras) continue;
      for (var j = 0; j < regras.length; j++) {
        var rr = regras[j];
        if (!rr.selectorText || rr.selectorText.indexOf('aria-pressed') < 0) continue;
        var casa = false;
        try { casa = el.matches(rr.selectorText); } catch (e) { casa = false; }
        if (casa) casam.push(rr.selectorText + '  { ' + rr.style.cssText.slice(0, 64) + ' }');
      }
    }

    out.push({
      id: el.id || null, classe: String(el.className),
      rotulo: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24),
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      canaisMudam: mudam, antes: cf, depois: ct, casam: casam
    });
  });
  return JSON.stringify({ total: lista.length, itens: out });
})()
"""

print(f"\n  === 1. os botoes com `aria-pressed`, *e TODOS os canais ===", flush=True)
r = ev(TODOS)
if r and r.startswith("{"):
    d = json.loads(r)
    if d.get("erro"):
        print(f"    ** {d['erro']} **", flush=True)
    else:
        print(f"    ** {d['total']} ** com `aria-pressed` no `.player-tools`", flush=True)
        mudam = 0
        for i in d["itens"]:
            marca = "** MUDA **" if i["canaisMudam"] else "** NAO MUDA **"
            if i["canaisMudam"]:
                mudam += 1
            print(f"\n      «{i['rotulo']}»  `#{i['id']}`  `.`{i['classe']}`  {i['caixa']}",
                  flush=True)
            print(f"        canais que mudam .. ** {i['canaisMudam'] or '(*NENHUM*)'} **  {marca}",
                  flush=True)
            for c in i["canaisMudam"]:
                print(f"          {c:14} {i['antes'][c]}  ->  {i['depois'][c]}", flush=True)
            for x in i["casam"]:
                print(f"        casa: {x}", flush=True)
        print(flush=True)
        print(f"    ** e o resultado: ** {mudam} ** mudam  ·  "
              f"** {len(d['itens']) - mudam} ** NAO mudam **", flush=True)
else:
    print(f"    {r}", flush=True)

# ===========================================================================
# 2. E O CONTRASTE — *o `#offline-filter`, que MUDA*
# ===========================================================================
print(f"\n  === 2. e o CONTRASTE: *o filtro da biblioteca (que MUDA)* ===", flush=True)
CONTRASTE = r"""
(function(){
  var el = document.getElementById('offline-filter');
  if (!el) return JSON.stringify({ erro: 'nao ha `#offline-filter`' });
  var antes = el.getAttribute('aria-pressed');
  el.setAttribute('aria-pressed', 'false');
  var cf = getComputedStyle(el);
  var f = { cor: cf.color, fundo: cf.backgroundColor };
  el.setAttribute('aria-pressed', 'true');
  var ct = getComputedStyle(el);
  var t = { cor: ct.color, fundo: ct.backgroundColor };
  el.setAttribute('aria-pressed', antes === null ? 'false' : antes);
  return JSON.stringify({ f: f, t: t, muda: JSON.stringify(f) !== JSON.stringify(t) });
})()
"""
r2 = ev(CONTRASTE)
if r2 and r2.startswith("{"):
    d2 = json.loads(r2)
    if d2.get("erro"):
        print(f"    ** {d2['erro']} **", flush=True)
    else:
        print(f"    `#offline-filter`  cor {d2['f']['cor']} -> {d2['t']['cor']}", flush=True)
        print(f"                       fundo {d2['f']['fundo']} -> {d2['t']['fundo']}", flush=True)
        print(f"    ** MUDA? ** {d2['muda']} **", flush=True)
else:
    print(f"    {r2}", flush=True)

# ===========================================================================
# 4. E A ULTIMA HIPOTESE — *o app REMOVE o `aria-pressed` quando eu o mudo?*
# ===========================================================================
# ***MEDIDO ate aqui:***
#
#     ✅ o `#lyrics-toggle` esta no `.player-tools` *(`closest` = verdadeiro*)
#     ✅ o `matches('.player-tools .icon-button[aria-pressed="true"]')` = ** `True` **
#     ✅ `--highlight` = `#242424` (*solido*) *e `--text` = `#ffffff`
#     ❌ ** e os `14` canais NAO mudam **
#
# > ### ***"E o `#886`: *sobra **uma** hipotese que eu posso testar: *o `app.js`
# > ### **reescreve** o `aria-pressed` *— *e o meu valor dura **microssegundos**."***
#
# ***E o teste é directo:*** *ponho `true`, *leio o atributo **e** a cara na
# mesma linha, *e vejo se ele **sobreviveu**.*
# ===========================================================================
print(f"\n  === 4. e o `aria-pressed` SOBREVIVE ao meu disparo? ===", flush=True)
SOBREVIVE = r"""
(function(){
  var el = document.getElementById('lyrics-toggle');
  if (!el) return JSON.stringify({ erro: 'nao ha `#lyrics-toggle`' });

  var out = { id: el.id, passos: [] };

  // ***1. o valor de agora***
  out.passos.push({ quando: 'antes', attr: el.getAttribute('aria-pressed'),
                    fundo: getComputedStyle(el).backgroundColor });

  // ***2. ponho `true` e leio IMEDIATAMENTE***
  el.setAttribute('aria-pressed', 'true');
  out.passos.push({ quando: 'logo apos', attr: el.getAttribute('aria-pressed'),
                    fundo: getComputedStyle(el).backgroundColor,
                    matches: el.matches('.player-tools .icon-button[aria-pressed="true"]') });

  // ***3. e leio NUM FRAME SEGUINTE — *para ver se o app o apaga***
  var guardado = el;
  return new Promise(function (resolve) {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        out.passos.push({ quando: '2 frames depois', attr: guardado.getAttribute('aria-pressed'),
                          fundo: getComputedStyle(guardado).backgroundColor,
                          cor: getComputedStyle(guardado).color });
        guardado.setAttribute('aria-pressed', 'false');
        resolve(JSON.stringify(out));
      });
    });
  });
})()
"""
r4 = ev(SOBREVIVE)
if r4 and r4.startswith("{"):
    d4 = json.loads(r4)
    if d4.get("erro"):
        print(f"    ** {d4['erro']} **", flush=True)
    else:
        for p in d4["passos"]:
            extra = ""
            if "matches" in p:
                extra += f"   `matches` = ** {p['matches']} **"
            if "cor" in p:
                extra += f"   cor = {p['cor']}"
            print(f"    {p['quando']:16} `aria-pressed` = ** {p['attr']} **   "
                  f"fundo = {p['fundo']}{extra}", flush=True)
else:
    print(f"    {r4}", flush=True)
# ***MEDIDO: os `6` botoes do `.player-tools` **tem** `aria-pressed` *e **nenhuma**
# regra com `aria-pressed` aparece a casar — *nem a minha (`L3409`).*
#
# > ### ***"E o `#866`: *a contradicao é real *e esta **medida nos dois lados** —
# > ### *e o `#192` diz: *nao insiro uma **segunda** correccao sobre uma que
# > ### **nao** se provou."***
#
# ***E o que falta é a leitura do DOM ao vivo:*** *o `outerHTML`, *o `matches()`
# **literal** da minha regra, *e o `parentElement`.
# ===========================================================================
print(f"\n  === 3. e a CONTRADICAO: *porque a minha regra nao casa? ===", flush=True)
CONTRADICAO = r"""
(function(){
  var el = document.getElementById('lyrics-toggle') || document.querySelector('.player-tools [aria-pressed]');
  if (!el) return JSON.stringify({ erro: 'nao ha botao' });

  var SEL = '.player-tools .icon-button[aria-pressed="true"]';
  var pai = el.parentElement;

  /** ** E o `matches` LITERAL, *com o atributo posto e tirado.* **/
  var comFalse = null, comTrue = null;
  var guardado = el.getAttribute('aria-pressed');
  el.setAttribute('aria-pressed', 'false');
  try { comFalse = el.matches(SEL); } catch (e) { comFalse = 'erro: ' + e.message; }
  el.setAttribute('aria-pressed', 'true');
  try { comTrue = el.matches(SEL); } catch (e) { comTrue = 'erro: ' + e.message; }
  el.setAttribute('aria-pressed', guardado === null ? 'false' : guardado);

  return JSON.stringify({
    id: el.id,
    outerHTML: el.outerHTML.slice(0, 220),
    classe: String(el.className),
    paiTag: pai ? pai.tagName : null,
    paiClasse: pai ? String(pai.className) : null,
    /** ** o `.player-tools` esta mesmo no caminho? ** **/
    temPlayerTools: !!el.closest('.player-tools'),
    matchesFalse: comFalse,
    matchesTrue: comTrue
  });
})()
"""
r3 = ev(CONTRADICAO)
if r3 and r3.startswith("{"):
    d3 = json.loads(r3)
    if d3.get("erro"):
        print(f"    ** {d3['erro']} **", flush=True)
    else:
        print(f"    o botao .......... `#{d3['id']}`  `.`{d3['classe']}`", flush=True)
        print(f"    o pai ............ `<{d3['paiTag']} class=\"{d3['paiClasse']}\">`", flush=True)
        print(f"    esta no `.player-tools`? ** {d3['temPlayerTools']} **", flush=True)
        print(f"    `matches` com false .. ** {d3['matchesFalse']} **", flush=True)
        print(f"    `matches` com true ... ** {d3['matchesTrue']} **", flush=True)
        print(f"    o `outerHTML` ..... {d3['outerHTML']}", flush=True)
else:
    print(f"    {r3}", flush=True)

ev("(function(){ try { localStorage.removeItem('roquetify:favorites'); } catch(e){} return 'ok'; })()")

ws.close()
try:
    urllib.request.urlopen(f"{CDP}/json/close/{alvo_id}", timeout=10).read()
    print("\n  e a aba foi FECHADA.", flush=True)
except Exception:
    pass

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** se NENHUM canal mudar, *o defeito **nao é de CSS** ***", flush=True)
print("    - *é do **atributo** que o app escreve, *ou de uma regra que nao casa", flush=True)
print("    - e corre no **meu** `9222` — *e nao na tela dele", flush=True)
