"""O `#2429` — *onde vive o icone `Ouvir` que ainda esta torto.*

=============================================================================
E O `#2428` — *o `index.html` foi corrigido, *mas `12` continuam tortos*
=============================================================================
    ** depois da correccao ** ... ***`12` tortos*** *— *todos o mesmo: *«Ouvir»,
        margem `3/0,71`, *desvio **`+1,14`***
    ** o `path` do play no projecto ** ... *`index.html`: **`2`** *— *e mais **nada***

> ### ***"E o `#2428`: *e o `path` **nao esta** no `app.js` *— *logo as `12`
> ### ocorrencias nao vem de uma copia do `path` *— *vem de **outro** `viewBox`
> ### aplicado ao **mesmo** icone."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Procura, *em todo o projecto, *os `viewBox` que **nao** sejam os correntes*** —
*porque o icone torto tem de vir de algum `<svg>` com o `viewBox` **antigo**.*

*E verifica o `index.html` **como o browser o le**, *procurando todos os `<svg>`
cujo primeiro `path` seja o do play.*
"""
import io
import json
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = RAIZ

print("=" * 100, flush=True)
print("  O `#2429` — *onde vive o icone `Ouvir` torto*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. TODOS OS `viewBox` DO PROJECTO, *por ficheiro*
# ===========================================================================
print("\n  === 1. os `viewBox`, *ficheiro a ficheiro* ===", flush=True)
for raiz, pastas, ficheiros in os.walk(BASE):
    pastas[:] = [p for p in pastas if p not in ("node_modules", ".git", "backups", "re")]
    for f in ficheiros:
        if not f.endswith((".js", ".mjs", ".cjs", ".html")):
            continue
        p = os.path.join(raiz, f)
        try:
            txt = io.open(p, encoding="utf-8", errors="replace").read()
        except Exception:
            continue
        vbs = re.findall(r'viewBox="([^"]+)"', txt)
        if not vbs:
            continue
        from collections import Counter
        c = Counter(vbs)
        rel = os.path.relpath(p, BASE)
        # ***so' mostro os que tem `0 0 16 16` ou o antigo do play***
        interessantes = {k: v for k, v in c.items() if k in ("0 0 16 16", "0 0 24 24")}
        if interessantes:
            print(f"    {rel}", flush=True)
            for k, v in sorted(c.items(), key=lambda x: -x[1])[:8]:
                print(f"        {k:<28} ** {v} **", flush=True)

# ===========================================================================
# 2. O ICONE DO PLAY *— *todos os `<svg>` cujo `path` o contenha*
# ===========================================================================
print("\n  === 2. todos os `<svg>` cujo `path` e' o do play ===", flush=True)
CHAVE = "M3.3 1"
for raiz, pastas, ficheiros in os.walk(BASE):
    pastas[:] = [p for p in pastas if p not in ("node_modules", ".git", "backups", "re")]
    for f in ficheiros:
        if not f.endswith((".js", ".mjs", ".cjs", ".html")):
            continue
        p = os.path.join(raiz, f)
        try:
            txt = io.open(p, encoding="utf-8", errors="replace").read()
        except Exception:
            continue
        for m in re.finditer(r"<svg\b[^>]*>.*?</svg>", txt, re.S):
            bloco = m.group(0)
            if CHAVE not in bloco:
                continue
            vb = re.search(r'viewBox="([^"]+)"', bloco)
            linha = txt[: m.start()].count("\n") + 1
            rel = os.path.relpath(p, BASE)
            print(f"    {rel}:L{linha}  viewBox ** {vb.group(1) if vb else '(sem)'} **", flush=True)

# ===========================================================================
# 3. E O QUE O BROWSER VE *— *a lista viva*
# ===========================================================================
print("\n  === 3. e o que o browser ve, *no DOM vivo* ===", flush=True)
try:
    import threading
    import time
    import urllib.request

    from websocket import create_connection

    CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
    aba = next((a for a in alvos if a.get("type") == "page"), None)
    ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                           max_size=64 * 1024 * 1024, suppress_origin=True)
    n = {"i": 0}
    resp = {}

    def ler():
        while True:
            try:
                mm = json.loads(ws.recv())
            except Exception:
                return
            if "id" in mm:
                resp[mm["id"]] = mm

    threading.Thread(target=ler, daemon=True).start()

    def cmd(metodo, **params):
        n["i"] += 1
        i = n["i"]
        ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        limite = time.time() + 60
        while time.time() < limite:
            if i in resp:
                return resp.pop(i)
            time.sleep(0.05)
        return {}

    def ev(expr):
        r = cmd("Runtime.evaluate", expression=expr, returnByValue=True, userGesture=True)
        res = r.get("result", {})
        if res.get("exceptionDetails"):
            return "EXCECAO"
        return (res.get("result", {}) or {}).get("value")

    cmd("Runtime.enable")
    time.sleep(1.2)
    print("    " + str(ev("""(function(){
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll('svg'), function(s){
    var p = s.querySelector('path');
    if (!p) return;
    var d = p.getAttribute('d') || '';
    if (d.indexOf('M3.3 1') !== 0) return;
    out.push(s.getAttribute('viewBox'));
  });
  return JSON.stringify({quantos: out.length, viewBox: out.slice(0, 6)});
})()""")), flush=True)
    ws.close()
except Exception as e:
    print(f"    (nao consegui ler o DOM: {type(e).__name__})", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera nada: *procura e mostra ***", flush=True)
print("    - e se o `path` nao aparecer em nenhum ficheiro, *di-lo* *— *nao inventa", flush=True)
