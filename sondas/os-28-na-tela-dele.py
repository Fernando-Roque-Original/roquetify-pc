"""A DEMANDA B, *a segunda metade* — *os 28, *na TELA DELE.*

=============================================================================
E O `#672` — *A REGRA DESTA SONDA, *e ela é a mais importante*
=============================================================================
> ### ***"E o `#672`: *a sonda no Electron dele é **so de leitura** — *nada de
> ### `setItem`, *nada de `reload`, *nada de cliques."***
>
> ### ***"E é o oposto da sonda da biblioteca de sondas: *la eu **escrevo e limpo**;
> ### *aqui eu **so olho**."***

***E o que ela faz, *e so isso:***

   1. ** le os `aria-pressed` da pagina **  (*o `#669`: *a `page` do `5.1.0`*)
   2. ** e troca o `aria-pressed` ** NA MEMORIA** *— *e repoe logo a seguir*
      *(*o `#672`: *isto **nao** grava nada, *e nao toca no estado do app*)
   3. ** e conta quantos mudam de cara **

> ### ***"E a prova negativa: *se ele **nao tiver musica a tocar**, *os `28`
> ### nao estao la *— *e a sonda diz **quantos** encontrou."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

print("=" * 100, flush=True)
print("  A DEMANDA B — *os 28, *na TELA DELE*  (porta 9333, so de leitura)", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# E O ALVO — *a `page` do Electron dele*
# ===========================================================================
alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
paginas = [a for a in alvos if a.get("type") == "page"]
if not paginas:
    print("  ** nao ha `page` no Electron dele **", flush=True)
    raise SystemExit(0)

alvo = paginas[0]
print(f"\n  === o alvo ===", flush=True)
print(f"    «{alvo.get('title', '?')[:56]}»", flush=True)
print(f"    e a URL: {alvo.get('url', '?')[:72]}", flush=True)

ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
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
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=False,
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
time.sleep(1)

# ===========================================================================
# E O ESTADO DELE — *sem tocar em nada*
# ===========================================================================
print(f"\n  === o estado dele, *lido (sem escrever)* ===", flush=True)
estado = ev("""
(function(){
  var nome = document.getElementById('player-current-name');
  var dock = document.getElementById('player-dock');
  var audio = document.querySelector('audio');
  return JSON.stringify({
    faixa: nome ? nome.textContent.trim().slice(0, 30) : null,
    dockVisivel: dock ? !dock.hidden : null,
    audioExiste: !!audio,
    audioPausado: audio ? audio.paused : null,
    audioTempo: audio ? Math.round(audio.currentTime) : null,
    temMusica: !!(nome && nome.textContent.trim() && audio && !audio.paused)
  });
})()
""")
if estado and estado.startswith("{"):
    e = json.loads(estado)
    print(f"    a faixa ........ ** «{e['faixa']}» **", flush=True)
    print(f"    o dock visivel?  ** {e['dockVisivel']} **", flush=True)
    print(f"    ha `<audio>`? ... ** {e['audioExiste']} **", flush=True)
    print(f"    esta pausado? ... ** {e['audioPausado']} **", flush=True)
    print(f"    o tempo ........ ** {e['audioTempo']} s **", flush=True)
    print(f"    ** tem musica a tocar? ** {e['temMusica']} ** **", flush=True)
else:
    print(f"    {estado}", flush=True)

# ===========================================================================
# E OS `aria-pressed` — *a medida*
# ===========================================================================
MEDIR = """
(function(){
  var alvos = document.querySelectorAll('[aria-pressed]');
  var out = { total: alvos.length, itens: [] };
  function cara(el) {
    var cs = getComputedStyle(el);
    return ['cor=' + cs.color, 'fundo=' + cs.backgroundColor,
            'borda=' + cs.borderColor,
            'sombra=' + (cs.boxShadow === 'none' ? '-' : 'tem')].join(' | ');
  }
  Array.prototype.forEach.call(alvos, function (el) {
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    var antes = el.getAttribute('aria-pressed');
    var cf, ct;
    // ***O `#672`: *troca NA MEMORIA, *e repoe logo a seguir. *Nao grava nada.***
    el.setAttribute('aria-pressed', 'false'); cf = cara(el);
    el.setAttribute('aria-pressed', 'true');  ct = cara(el);
    el.setAttribute('aria-pressed', antes === null ? 'false' : antes);
    out.itens.push({
      rotulo: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 28),
      id: el.id || null,
      caixa: Math.round(r.width) + 'x' + Math.round(r.height),
      antes: antes, muda: cf !== ct
    });
  });
  return JSON.stringify(out);
})()
"""

print(f"\n  === e os `aria-pressed`, um a um ===", flush=True)
r = ev(MEDIR)
if r and r.startswith("{"):
    d = json.loads(r)
    print(f"    ** {d['total']} ** com `aria-pressed`  ·  "
          f"** {len(d['itens'])} ** visiveis agora", flush=True)
    for i in d["itens"]:
        marca = "** MUDA **" if i["muda"] else "** NAO MUDA **"
        print(f"      «{i['rotulo'] or i['id']}»  {i['caixa']:9}  antes={str(i['antes']):5}"
              f"  ->  {marca}", flush=True)
    mudam = [i for i in d["itens"] if i["muda"]]
    nao = [i for i in d["itens"] if not i["muda"]]
    print(flush=True)
    print(f"    ** e o resultado: ** {len(mudam)} ** mudam  ·  ** {len(nao)} ** NAO mudam **",
          flush=True)
    if nao:
        print(flush=True)
        print(f"    ** OS QUE MENTEM («activo falso»): ***", flush=True)
        for i in nao:
            print(f"      «{i['rotulo'] or i['id']}»  (*{i['id']}*)  {i['caixa']}", flush=True)
else:
    print(f"    {r}", flush=True)

# ===========================================================================
# E O `#664` — *«baixadas em nuvem» vs «baixadas local em nuvem»*
# ===========================================================================
# ***A pergunta dele: *como saber qual esta baixado **local** e qual esta **so
# na nuvem**. *E o que a TELA dele mostra sobre isso.***
# ===========================================================================
print(f"\n  === e a MARCA do download, na tela dele ===", flush=True)
marca = ev("""
(function(){
  var marcas = document.querySelectorAll('[data-downloaded], .is-downloaded, [class*=download]');
  var textos = [];
  Array.prototype.forEach.call(document.querySelectorAll('*'), function (n) {
    if (n.children.length) return;
    var t = (n.textContent || '').trim();
    if (/baixad|local|nuvem|cache/i.test(t) && t.length < 40) textos.push(t);
  });
  return JSON.stringify({
    quantasMarcas: marcas.length,
    classes: Array.prototype.map.call(marcas, function (m) {
      return String(m.className).slice(0, 34);
    }).slice(0, 6),
    textos: textos.slice(0, 10)
  });
})()
""")
if marca and marca.startswith("{"):
    m = json.loads(marca)
    print(f"    elementos com marca de download .. ** {m['quantasMarcas']} **", flush=True)
    for c in m["classes"]:
        print(f"      .{c}", flush=True)
    print(f"    e os textos que falam de download/local/nuvem:", flush=True)
    for t in m["textos"]:
        print(f"      «{t}»", flush=True)
else:
    print(f"    {marca}", flush=True)

# ***E o filtro da biblioteca — *as opcoes que ele tem hoje***
print(f"\n  === e os FILTROS da biblioteca, na tela dele ===", flush=True)
filtros = ev("""
(function(){
  var botoes = document.querySelectorAll('#library-filters button, #library-filters a, [id*=filter] button');
  var out = [];
  Array.prototype.forEach.call(botoes, function (b) {
    out.push((b.textContent || '').trim().slice(0, 20)
      + '  pressed=' + b.getAttribute('aria-pressed'));
  });
  return JSON.stringify(out.slice(0, 8));
})()
""")
print(f"    {filtros}", flush=True)

ws.close()
print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so LEITURA: *nenhum `setItem`, *nenhum `reload`, *nenhum clique ***", flush=True)
print("    - e a troca de `aria-pressed` é **na memoria**, *e reposta a seguir", flush=True)
print("    - ** logo isto NAO muda o estado do app dele ***", flush=True)
