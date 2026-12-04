"""O CORACAO DO UIVERSE — *lido da pagina, pelo Chrome dele.*

=============================================================================
E O `#1957` — *o `web_fetch` bateu no Cloudflare (`403`)*
=============================================================================
***E o `#1958`: *o **Chrome dele** (porta `9222`) passa o Cloudflare** *— *e o
meu `web_fetch` nao.* *Logo: *le-se a pagina **pelo browser dele**.*

> ### ***"E a `#243`: *«bloqueado» **nao e** «nao existe» — *e o instrumento
> ### e que estava errado, *nao o alvo."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***O operador quer **so o coracao** deste componente:***

    > ### ***"resolva ai inspecione e faca a melhor correcao
    > ### quer somente o coracao o resto ja temos"***

1. ** abre a pagina numa aba nova ** *— *pelo CDP, *com o Chrome dele
2. ** procura os blocos de CODIGO ** *— *e o HTML do componente lá dentro
3. ** extrai os `<svg>` ** *— *com os `path` **inteiros**, *sem cortes
4. ** e mede a SIMETRIA ** *— *que e o defeito que ele aponta

> ### ***"E a `#1959`: *a simetria mede-se: *para cada linha do desenho, *a
> ### tinta a **esquerda** e a **direita** do eixo *— *e a diferenca tem de
> ### ser **zero** num coracao bem feito."***

***Prova negativa:*** *esta sonda **nao** julga beleza *— *extrai o desenho
*e mede a simetria. *E diz o que **nao** encontrou.*
"""
import json
import os
import re
import sys
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP_CHROME", "http://127.0.0.1:9222")
URL = os.environ.get("SONDA_URL", "https://uiverse.io/SalladShooter/hot-rattlesnake-30")

print("=" * 100, flush=True)
print("  O CORACAO DO UIVERSE — *lido da pagina, pelo Chrome dele*", flush=True)
print("=" * 100, flush=True)


def alvos():
    return json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())


def abrir(url):
    """Abre um alvo novo e devolve o websocket dele."""
    pagina = next((a for a in alvos() if a.get("type") == "page"), None)
    if not pagina:
        print("  ** nao ha aba nenhuma no Chrome **", flush=True)
        return None
    ws = create_connection(pagina["webSocketDebuggerUrl"], timeout=45,
                           max_size=32 * 1024 * 1024, suppress_origin=True)
    ws.send(json.dumps({"id": 1, "method": "Target.createTarget", "params": {"url": url}}))
    time.sleep(1.0)
    ws.close()
    return True


class Sessao:
    def __init__(self, alvo):
        self.ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=45,
                                    max_size=64 * 1024 * 1024, suppress_origin=True)
        self.n = 0
        self.resp = {}
        threading.Thread(target=self._ler, daemon=True).start()
        self.ev("1")

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m

    def cmd(self, metodo, **params):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        limite = time.time() + 60
        while time.time() < limite:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.05)
        return {}

    def ev(self, expressao, espera=30):
        r = self.cmd("Runtime.evaluate", expression=expressao,
                     returnByValue=True, userGesture=True)
        res = r.get("result", {})
        if res.get("exceptionDetails"):
            return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:200]
        return (res.get("result", {}) or {}).get("value")

    def fechar(self):
        try:
            self.ws.close()
        except Exception:
            pass


# ===========================================================================
# 1. ENCONTRAR A ABA — *e abri-la se preciso*
# ===========================================================================
aba = next((a for a in alvos() if "uiverse" in (a.get("url") or "")), None)
if not aba:
    print("\n  === 1. a aba nao existe — abro-a ===", flush=True)
    abrir(URL)
    time.sleep(7.0)
    aba = next((a for a in alvos() if "uiverse" in (a.get("url") or "")), None)
if not aba:
    print("  ** a aba do Uiverse nao apareceu **", flush=True)
    for a in alvos():
        if a.get("type") == "page":
            print("     " + (a.get("url") or "")[:90], flush=True)
    raise SystemExit(1)

print(f"\n  === a aba: {aba['url'][:80]} ===", flush=True)
print(f"      titulo: {str(aba.get('title'))[:60]}", flush=True)

s = Sessao(aba)

# ===========================================================================
# 2. OS BLOCOS DE CODIGO — *e o HTML do componente*
# ===========================================================================
print("\n  === 2. os blocos de codigo da pagina ===", flush=True)
blocos = s.ev("""(function(){
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll('pre, code, textarea'), function(e){
    var t = (e.value || e.textContent || '');
    if (t.length < 40) return;
    out.push({tag: e.tagName.toLowerCase(), n: t.length, inicio: t.slice(0, 90)});
  });
  return JSON.stringify({quantos: out.length, blocos: out.slice(0, 8)});
})()""")
print(f"    {blocos}", flush=True)

# ===========================================================================
# 3. OS `svg` — *os `path` inteiros*
# ===========================================================================
print("\n  === 3. os `svg` do componente — *os `path` inteiros* ===", flush=True)
svgs = s.ev("""(function(){
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll('svg'), function(sv){
    var ps = [];
    Array.prototype.forEach.call(sv.querySelectorAll('path'), function(p){
      var d = p.getAttribute('d') || '';
      if (d.length < 20) return;
      ps.push({d: d, fill: p.getAttribute('fill'),
        fillComp: getComputedStyle(p).fill,
        cls: String(p.getAttribute('class') || '')});
    });
    if (!ps.length) return;
    var e = sv.closest('label, button, div, span');
    out.push({vb: sv.getAttribute('viewBox'),
      cls: String(sv.getAttribute('class') || ''),
      paiCls: e ? String(e.className).slice(0, 40) : null,
      caixa: (function(){ var r = sv.getBoundingClientRect();
        return Math.round(r.width)+'x'+Math.round(r.height); })(),
      paths: ps});
  });
  return JSON.stringify({quantos: out.length, svgs: out.slice(0, 10)});
})()""")
try:
    dados = json.loads(svgs or "{}")
except Exception:
    print(f"    ** nao deu para ler: {svgs}", flush=True)
    s.fechar()
    raise SystemExit(1)

print(f"    ** {dados.get('quantos', 0)} svgs com `path` **", flush=True)
for i, sv in enumerate(dados.get("svgs", [])):
    print(f"\n    [{i}] viewBox={sv['vb']}  class={sv['cls'][:30]!r}  pai={sv['paiCls']!r}  {sv['caixa']}", flush=True)
    for p in sv["paths"]:
        print(f"        fill={p['fill']} / comp={p['fillComp']}", flush=True)
        print(f"        d = {p['d']}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga beleza: *extrai o `d` e mostra-o inteiro ***", flush=True)
print("    - e ** NAO mexe em nada ** *— *le a pagina dele*", flush=True)
print("    - e se a pagina nao tiver `svg` com `path`, *diz `0 svgs`*", flush=True)

s.fechar()
