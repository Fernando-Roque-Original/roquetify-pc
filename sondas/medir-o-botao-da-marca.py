"""Mede o botao do Spotify em TODOS os destaques — antes e depois."""
import json
import threading
import time
import urllib.request

from websocket import create_connection

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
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
    while time.time() - t0 < 75:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        d = (e.get("exception") or {}).get("description") or e.get("text") or "?"
        return "** ERRO: " + str(d)[:200]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
cmd("Emulation.setFocusEmulationEnabled", enabled=True)
cmd("Page.bringToFront")

print("=== O BOTAO DO SPOTIFY, em cada destaque ===")
print("  (o botao e o `.spotify-button`, e a cor que ele PINTA e o `background`)")
print()

for destaque in ["green", "blue", "amber", "custom"]:
    # **muda o destaque e recarrega** - *o bootstrap so corre no arranque.*
    valor = "#7c3aed" if destaque == "custom" else destaque
    ev(f"""
    (function(){{
      var p = JSON.parse(localStorage.getItem('roquetify:appearance:v1') || '{{}}');
      p.accent = '{valor}';
      localStorage.setItem('roquetify:appearance:v1', JSON.stringify(p));
      return 1;
    }})()""")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(8)

    r = ev("""(function(){
      var cs = getComputedStyle(document.documentElement);
      var b = document.querySelector('.spotify-button');
      var out = {
        brand: cs.getPropertyValue('--brand').trim(),
        sobre: cs.getPropertyValue('--sobre-marca').trim(),
        fg: cs.getPropertyValue('--brand-foreground').trim(),
        dados: document.documentElement.dataset.theme
      };
      if (b) {
        var cb = getComputedStyle(b);
        out.fundo = cb.backgroundColor;
        out.texto = cb.color;
        var rb = b.getBoundingClientRect();
        out.tam = Math.round(rb.width)+'x'+Math.round(rb.height);
      } else {
        out.fundo = '(sem botao nesta tela)';
      }
      return JSON.stringify(out);
    })()""")
    try:
        d = json.loads(r)
    except Exception:
        print(f"  {destaque:8} ** {r}")
        continue

    # **a conta do contraste, aqui mesmo**
    def lum(css):
        import re
        m = re.findall(r"\d+", css)
        if len(m) < 3:
            return None
        v = [int(x) / 255 for x in m[:3]]
        f = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
        return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]

    fundo, texto = d.get("fundo", ""), d.get("texto", "")
    lf, lt = lum(fundo), lum(texto)
    contraste = "-"
    if lf is not None and lt is not None:
        contraste = f"{(max(lf, lt) + 0.05) / (min(lf, lt) + 0.05):.2f}:1"

    if destaque == "green":
        verde = d.get("fundo")
        print(f"  {destaque:8} --brand={d['brand']:9} fundo={d.get('fundo','?'):22} "
              f"texto={d.get('texto','?'):22} contraste={contraste}")
    else:
        mudou = "MUDOU" if d.get("fundo") != verde else "** NAO MUDOU"
        print(f"  {destaque:8} --brand={d['brand']:9} fundo={d.get('fundo','?'):22} "
              f"texto={d.get('texto','?'):22} contraste={contraste}  {mudou}")

print()
print("  e o `--sobre-marca` acompanha?")
r = ev("""(function(){
  var cs = getComputedStyle(document.documentElement);
  return 'sobre-marca=' + cs.getPropertyValue('--sobre-marca').trim() +
         '  brand-foreground=' + cs.getPropertyValue('--brand-foreground').trim() +
         '  brand=' + cs.getPropertyValue('--brand').trim();
})()""")
print("    " + str(r))
ws.close()
