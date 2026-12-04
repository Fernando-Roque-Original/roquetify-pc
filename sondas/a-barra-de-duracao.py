"""O `(2)` — A BARRA DE DURACAO, com o Spotify ao lado (a regua).

***As palavras do operador:***
    "a barra de duraçao da musica acho que nao esta tao premium que nem a do spotfy"

***E ele deu-me a REGUA: o Spotify na porta 9222.***

***Esta sonda mede os DOIS, com as MESMAS perguntas:***
    - a altura da faixa e a altura do polegar
    - onde esta o tempo (dentro, colado, ou fora)
    - a cor do preenchimento e do resto
    - o `border-radius` e o `accent-color`
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

PERGUNTAS = """(function(){
  function ficha(sel, nome) {
    var e = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!e) return { nome: nome, existe: false };
    var cs = getComputedStyle(e), r = e.getBoundingClientRect();
    return {
      nome: nome, existe: true,
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      x: Math.round(r.x), y: Math.round(r.y),
      altura: cs.height, raio: cs.borderRadius,
      fundo: cs.backgroundColor, accent: cs.accentColor,
      aparencia: cs.appearance, display: cs.display,
      cor: cs.color, tamanhoFonte: cs.fontSize
    };
  }
  var out = [];
  // **O nosso:** a barra, o polegar, e os dois tempos.
  out.push(ficha('#player-progress', 'NOSSA barra'));
  out.push(ficha('.timeline', 'NOSSA .timeline'));
  out.push(ficha('#player-current', 'NOSSO tempo atual'));
  out.push(ficha('#player-duration', 'NOSSA duracao'));
  // **E o polegar, em cada browser ele e um pseudo-elemento.**
  var p = document.getElementById('player-progress');
  if (p) {
    try {
      var th = getComputedStyle(p, '::-webkit-slider-thumb');
      out.push({ nome: 'NOSSO polegar', existe: true, altura: th.height + ' x ' + th.width,
                 raio: th.borderRadius, fundo: th.backgroundColor, margem: th.marginTop });
    } catch (e) { out.push({ nome: 'NOSSO polegar', existe: false, erro: String(e).slice(0,60) }); }
    try {
      var tr = getComputedStyle(p, '::-webkit-slider-runnable-track');
      out.push({ nome: 'NOSSA faixa', existe: true, altura: tr.height, raio: tr.borderRadius,
                 fundo: tr.backgroundColor });
    } catch (e) {}
  }
  return JSON.stringify(out, null, 1);
})()"""

SPOTIFY = """(function(){
  function ficha(sel, nome) {
    var e = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!e) return { nome: nome, existe: false };
    var cs = getComputedStyle(e), r = e.getBoundingClientRect();
    return {
      nome: nome, existe: true,
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      x: Math.round(r.x), y: Math.round(r.y),
      altura: cs.height, raio: cs.borderRadius,
      fundo: cs.backgroundColor, cor: cs.color, tamanhoFonte: cs.fontSize
    };
  }
  var out = [];
  // **A barra do Spotify, pelos `data-testid` que ele expoe.**
  out.push(ficha('[data-testid="playback-progressbar"]', 'SPOTIFY barra'));
  out.push(ficha('[data-testid="progress-bar"]', 'SPOTIFY progress-bar'));
  out.push(ficha('[data-testid="playback-position"]', 'SPOTIFY tempo atual'));
  out.push(ficha('[data-testid="playback-duration"]', 'SPOTIFY duracao'));
  // **E os filhos da barra: a faixa e o preenchimento.**
  var b = document.querySelector('[data-testid="playback-progressbar"]');
  if (b) {
    var filhos = [];
    b.querySelectorAll('*').forEach(function(f, i){
      if (i > 5) return;
      var r = f.getBoundingClientRect(), c = getComputedStyle(f);
      filhos.push({ tag: f.tagName, testid: f.getAttribute('data-testid') || '',
                    rect: Math.round(r.width) + 'x' + Math.round(r.height),
                    fundo: c.backgroundColor, raio: c.borderRadius });
    });
    out.push({ nome: 'SPOTIFY filhos da barra', filhos: filhos });
  }
  return JSON.stringify(out, null, 1);
})()"""


def sonda(porta, expr, rotulo):
    try:
        alvos = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{porta}/json/list", timeout=8).read())
    except Exception as e:
        return f"** porta {porta} sem resposta: {e}"
    paginas = [a for a in alvos if a.get("type") == "page"]
    if not paginas:
        return f"** porta {porta}: nenhuma pagina"
    alvo = paginas[0]
    try:
        ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
                               max_size=80 * 1024 * 1024, suppress_origin=True)
    except Exception as e:
        return f"** porta {porta}: sem ligacao ({e})"
    n = [0]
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
        n[0] += 1
        i = n[0]
        ws.send(json.dumps({"id": i, "method": met, "params": p}))
        t0 = time.time()
        while time.time() - t0 < 50:
            if i in resp:
                return resp.pop(i)
            time.sleep(0.05)
        return {}

    cmd("Runtime.enable")
    r = cmd("Runtime.evaluate", expression=expr, returnByValue=True)
    ws.close()
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
    return (res.get("result") or {}).get("value")


print("=" * 88)
print("  (2) A BARRA DE DURACAO — com o Spotify ao lado")
print("=" * 88)

print("\n  --- A NOSSA (porta 9333) ---")
v = sonda(9333, PERGUNTAS, "nosso")
try:
    for f in json.loads(v):
        if not f.get("existe"):
            print(f"    {f['nome']:22} ** nao existe")
            continue
        if "filhos" in f:
            continue
        print(f"    {f['nome']:22} {str(f.get('rect','')):10} raio={str(f.get('raio',''))[:10]:11} "
              f"altura={str(f.get('altura',''))[:9]:10} fundo={str(f.get('fundo',''))[:22]}")
        if f.get("margem"):
            print(f"        polegar: {f.get('altura')} raio={f.get('raio')} fundo={f.get('fundo')}")
except Exception:
    print("    " + str(v)[:400])

print("\n  --- A DO SPOTIFY (porta 9222, a regua) ---")
s = sonda(9222, SPOTIFY, "spotify")
try:
    for f in json.loads(s):
        if not f.get("existe"):
            print(f"    {f['nome']:26} ** nao existe")
            continue
        if "filhos" in f:
            for k in f["filhos"]:
                print(f"      filho {k['tag']:6} testid={k['testid'][:22]:23} {k['rect']:10} "
                      f"fundo={str(k['fundo'])[:22]} raio={str(k['raio'])[:8]}")
            continue
        print(f"    {f['nome']:26} {str(f.get('rect','')):10} raio={str(f.get('raio',''))[:10]:11} "
              f"fundo={str(f.get('fundo',''))[:22]} cor={str(f.get('cor',''))[:18]}")
except Exception:
    print("    " + str(s)[:400])

print("\n  --- PROVA NEGATIVA ---")
print("    - nao testei o hover nem o arrasto")
print("    - e o Spotify so foi lido no estado em que ele estava")
