"""COM RECARGA — porque trocar de tema 12 vezes seguidas mistura os estilos.

***MEDIDO em 22/10/2026, na sonda anterior:***

    tema `hazy`:  o cartao .... color rgb(20,24,31) sobre rgb(242,244,248)   ** CERTO (15.4) **
                  a nav ....... color ** rgb(44,74,67) **  <<< ** e o `--subtext` do `mint` **
    tema `paper`: o cartao .... fundo ** rgb(242,244,248) **  <<< ** e o `--raised` do `hazy` **

> ***"Valores de DOIS temas ao mesmo tempo: *isso nao e CSS, e CACHE DE ESTILO."***
>
> ***"Eu troco de tema 12 vezes em menos de um segundo, e o Chromium reusa a arvore
> de estilo. *A sonda mediu a mistura."***

***Esta sonda troca o tema, RECARREGA A PAGINA, e so entao mede.***

***E mede um tema de cada vez, num processo proprio - *que e o mais limpo que ha.***
"""
import io
import json
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

MEDIR = """(function(){
  function lum(cor) {
    var m = String(cor).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    var p = m[1].split(',').map(parseFloat);
    if (p.length > 3 && p[3] === 0) return null;
    function c(v){ v = v/255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }
    return 0.2126*c(p[0]) + 0.7152*c(p[1]) + 0.0722*c(p[2]);
  }
  function raz(f, b) {
    var a = lum(f), c = lum(b);
    if (a === null || c === null) return null;
    return Math.round(((Math.max(a,c)+0.05)/(Math.min(a,c)+0.05))*100)/100;
  }
  function fundoReal(e) {
    var n = e;
    while (n) {
      var c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
      n = n.parentElement;
    }
    return getComputedStyle(document.body).backgroundColor;
  }
  function par(sel) {
    var e = document.querySelector(sel);
    if (!e) return null;
    var f = fundoReal(e);
    return { cor: getComputedStyle(e).color, fundo: f, razao: raz(getComputedStyle(e).color, f) };
  }
  var raiz = getComputedStyle(document.documentElement);
  return JSON.stringify({
    attr: document.documentElement.getAttribute('data-theme'),
    vars: {
      text: raiz.getPropertyValue('--text').trim(),
      raised: raiz.getPropertyValue('--raised').trim(),
      base: raiz.getPropertyValue('--base').trim(),
      subtext: raiz.getPropertyValue('--subtext').trim()
    },
    nav: par('.primary-nav a'),
    cartao: par('.tema-peca'),
    dialogo: par('#source-dialog'),
    corpo: par('body'),
    topo: par('.topbar')
  });
})()"""


def com_recarga(tema):
    """Troca o tema, RECARREGA, e mede. Devolve um dict ou None."""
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
            return None
        return (res.get("result") or {}).get("value")

    cmd("Runtime.enable")
    cmd("Page.enable")
    # **Escrevo o tema, e RECARREGO.**
    ev(f"""try {{ localStorage.setItem('roquetify:appearance:v1',
        JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('roquetify:appearance:v1') || '{{}}'),
        {{ theme: '{tema}' }}))); }} catch(e) {{}}""")
    cmd("Page.reload", ignoreCache=True)
    time.sleep(13)
    # **Abro o dialogo, para o cartao existir.**
    ev("(function(){ var b = document.getElementById('source-settings'); if (b) b.click(); return 1; })()")
    time.sleep(1.4)
    d = ev(MEDIR)
    ws.close()
    try:
        return json.loads(d)
    except Exception:
        return None


TEMAS = ["dark", "hazy", "paper", "mint"]
print("=" * 100)
print("  COM RECARGA — um tema de cada vez")
print("=" * 100)
resultados = {}
for tema in TEMAS:
    o = com_recarga(tema)
    resultados[tema] = o
    if not o:
        print(f"\n  ** {tema}: nao consegui medir")
        continue
    print(f"\n  --- {tema} ---  attr={o.get('attr')}  vars={o.get('vars')}")
    for nome in ("nav", "cartao", "dialogo", "corpo", "topo"):
        v = o.get(nome)
        if not v:
            print(f"    {nome:10} ** nao existe")
            continue
        r = v.get("razao")
        aviso = "  ** ILEGIVEL" if (r is not None and r < 3) else ("  (fraco)" if (r is not None and r < 4.5) else "  ok")
        print(f"    {nome:10} cor={v['cor']:22} fundo={v['fundo']:22} razao={str(r):>7}{aviso}")

print()
print("  --- PROVA NEGATIVA ---")
print("    - so 4 temas, e com recarga: e o caminho mais lento e mais limpo")
print("    - e a recarga reinicia o app, logo nao vejo o estado 'a quente'")
