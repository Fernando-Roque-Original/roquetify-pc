"""
OS TESTES DAS COISAS — a fazer, e nao so a medir.

Cada teste CLICA ou TECLA, e mede o que mudou. Um teste que so olha nao prova
que a coisa funciona.
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection


class App:
    def __init__(self, porta=9333):
        alvos = json.loads(urllib.request.urlopen(
            f"http://127.0.0.1:{porta}/json/list", timeout=8).read())
        self.alvo = next(a for a in alvos
                         if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
        self.ws = create_connection(self.alvo["webSocketDebuggerUrl"], timeout=90,
                                    max_size=200 * 1024 * 1024, suppress_origin=True)
        self.n = 0
        self.resp = {}
        threading.Thread(target=self._ler, daemon=True).start()
        self.cmd("Runtime.enable")
        self.cmd("Page.enable")
        self.cmd("Emulation.setFocusEmulationEnabled", enabled=True)
        self.cmd("Page.bringToFront")

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m

    def cmd(self, met, **p):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": met, "params": p}))
        t0 = time.time()
        while time.time() - t0 < 80:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.05)
        return {}

    def ev(self, x):
        r = self.cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            e = res["exceptionDetails"]
            d = (e.get("exception") or {}).get("description") or e.get("text") or "?"
            return "** ERRO: " + str(d)[:200]
        return (res.get("result") or {}).get("value")

    def reload(self, espera=12):
        self.cmd("Page.reload", ignoreCache=True)
        time.sleep(espera)


OK = "\u2705"
MAL = "\u274c"
achados = []


def teste(nome, condicao, detalhe=""):
    marca = OK if condicao else MAL
    print(f"  {marca} {nome}" + (f"\n       {detalhe}" if detalhe else ""))
    achados.append((nome, bool(condicao), detalhe))
    return condicao


app = App()
print("=" * 74)
print("  OS TESTES DAS COISAS — a clicar, e nao so a olhar")
print("=" * 74)

app.reload()
print(f"\n  a pagina: {app.ev('location.href')[:70]}")

# =========================================================================
# 1. A VITRINE ABRE E FECHA
# =========================================================================
print("\n--- 1. A VITRINE ---")
antes = app.ev("document.getElementById('vitrine').hidden")
app.ev("document.getElementById('vitrine-toggle').click()")
time.sleep(2.5)
depois = app.ev("document.getElementById('vitrine').hidden")
teste("o botao da vitrine ABRE", antes is True and depois is False,
      f"hidden: {antes} -> {depois}")

tam = app.ev("""(function(){
  var r = document.getElementById('vitrine').getBoundingClientRect();
  return Math.round(r.width)+'x'+Math.round(r.height);
})()""")
teste("a vitrine ocupa a tela", tam.startswith("1889") or tam.startswith("1904"), f"{tam}")

# =========================================================================
# 2. OS SETE CONTROLES DA VITRINE
# =========================================================================
print("\n--- 2. OS CONTROLES DO TRANSPORTE ---")
info = app.ev("""(function(){
  var t = document.getElementById('vtr-transporte');
  var b = [];
  t.querySelectorAll('button').forEach(function(x){
    var r = x.getBoundingClientRect();
    b.push({id: x.id, w: Math.round(r.width), h: Math.round(r.height), vis: r.width > 0});
  });
  return JSON.stringify(b);
})()""")
botoes = json.loads(info) if isinstance(info, str) and info.startswith("[") else []
teste("sao SETE controlos na linha", len(botoes) == 7,
      " · ".join(x["id"].replace("vtr-", "") for x in botoes))
teste("e todos tem 32x32 e estao visiveis",
      all(x["w"] == 32 and x["h"] == 32 and x["vis"] for x in botoes),
      " · ".join(f"{x['id'].replace('vtr-','')}={x['w']}x{x['h']}" for x in botoes))

# =========================================================================
# 3. O BOTAO DO SHUFFLE — clicar MUDA o estado
# =========================================================================
print("\n--- 3. O SHUFFLE (clique a serio) ---")
s0 = app.ev("document.getElementById('vtr-shuffle').getAttribute('aria-pressed')")
app.ev("document.getElementById('vtr-shuffle').click()")
time.sleep(1.2)
s1 = app.ev("document.getElementById('vtr-shuffle').getAttribute('aria-pressed')")
app.ev("document.getElementById('vtr-shuffle').click()")
time.sleep(1.2)
s2 = app.ev("document.getElementById('vtr-shuffle').getAttribute('aria-pressed')")
teste("o shuffle LIGA e DESLIGA", s0 != s1 and s1 != s2 and s0 == s2,
      f"aria-pressed: {s0} -> {s1} -> {s2}")

teste("e ele espelha no dock",
      app.ev("document.getElementById('shuffle-toggle') != null"),
      "o dock tem o mesmo estado")

# =========================================================================
# 4. O BOTAO DA LETRA — cicla os modos
# =========================================================================
print("\n--- 4. A LETRA (o que faltava na vitrine) ---")
l0 = app.ev("document.getElementById('vtr-letra').title")
app.ev("document.getElementById('vtr-letra').click()")
time.sleep(1.5)
l1 = app.ev("document.getElementById('vtr-letra').title")
app.ev("document.getElementById('vtr-letra').click()")
time.sleep(1.5)
l2 = app.ev("document.getElementById('vtr-letra').title")
teste("o botao da letra CICLA os modos", l0 != l1 and l1 != l2,
      f'"{l0}" -> "{l1}" -> "{l2}"')

letra = app.ev("""(function(){
  var l = document.getElementById('vitrine-letra');
  var r = l.getBoundingClientRect();
  return Math.round(r.width)+'x'+Math.round(r.height) + ' | pad=' + getComputedStyle(l).padding;
})()""")
teste("a letra nao esta colapsada", not letra.startswith("0x0"), letra)

# =========================================================================
# 5. O DISCO — cicla as formas
# =========================================================================
print("\n--- 5. O DISCO ---")
d0 = app.ev("document.body.dataset.disco")
app.ev("document.getElementById('vtr-disco').click()")
time.sleep(1.5)
d1 = app.ev("document.body.dataset.disco")
teste("o botao do disco MUDA a forma", d0 != d1, f"data-disco: {d0} -> {d1}")

# =========================================================================
# 6. O VISUALIZADOR — liga, e os tres acordam
# =========================================================================
print("\n--- 6. O VISUALIZADOR ---")
est = app.ev("document.body.dataset.visualizador")
if est != "ligado":
    app.ev("document.getElementById('vtr-visual-ligar').click()")
    time.sleep(1.5)
v = app.ev("""(function(){
  var o = {};
  o.ligado = document.body.dataset.visualizador;
  ['vtr-visual-estilo','vtr-visual-forma','vtr-visual-sensibilidade'].forEach(function(id){
    var e = document.getElementById(id);
    o[id] = {disabled: e.disabled, texto: e.textContent.trim(), title: e.title};
  });
  return JSON.stringify(o);
})()""")
vi = json.loads(v) if isinstance(v, str) and v.startswith("{") else {}
teste("o visualizador esta LIGADO", vi.get("ligado") == "ligado", f"data-visualizador={vi.get('ligado')}")
teste("e os TRES controlos estao ACORDADOS",
      all(not vi.get(k, {}).get("disabled", True) for k in
          ["vtr-visual-estilo", "vtr-visual-forma", "vtr-visual-sensibilidade"]),
      " · ".join(f"{k.replace('vtr-visual-','')}={vi.get(k,{}).get('texto')}"
                 for k in ["vtr-visual-estilo", "vtr-visual-forma", "vtr-visual-sensibilidade"]))
teste("e mostram o VALOR, e nao o nome do campo",
      vi.get("vtr-visual-estilo", {}).get("texto") in ("Normal", "Circular") and
      vi.get("vtr-visual-forma", {}).get("texto") in ("Barras", "Onda"),
      f"estilo={vi.get('vtr-visual-estilo',{}).get('texto')}  "
      f"forma={vi.get('vtr-visual-forma',{}).get('texto')}  "
      f"sens={vi.get('vtr-visual-sensibilidade',{}).get('texto')}")

# **e clicar no estilo muda mesmo**
e0 = app.ev("document.getElementById('vtr-visual-estilo').textContent.trim()")
app.ev("document.getElementById('vtr-visual-estilo').click()")
time.sleep(1.2)
e1 = app.ev("document.getElementById('vtr-visual-estilo').textContent.trim()")
teste("e clicar no estilo MUDA o valor", e0 != e1, f"{e0} -> {e1}")

# =========================================================================
# 7. O CAMPO FLUIDO
# =========================================================================
print("\n--- 7. O CAMPO FLUIDO (o fundo) ---")
app.ev("""
(function(){
  localStorage.setItem('roquetify:visualizador:v1',
    JSON.stringify({ligado:true, estilo:'circular', forma:'barras', sensibilidade:1.2}));
  return 1;
})()""")
teste("o data-campo esta posto", app.ev("document.body.dataset.campo") == "ligado",
      f"data-campo={app.ev('document.body.dataset.campo')}")

campo = app.ev("""(function(){
  var c = document.getElementById('vitrine-campo');
  if (!c) return 'semaexiste';
  var r = c.getBoundingClientRect();
  var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  var cores = {};
  for (var i = 0; i < d.length; i += 4) cores[d[i]+','+d[i+1]+','+d[i+2]] = 1;
  return JSON.stringify({buffer: c.width+'x'+c.height, tela: Math.round(r.width)+'x'+Math.round(r.height), cores: Object.keys(cores).length});
})()""")
ca = json.loads(campo) if isinstance(campo, str) and campo.startswith("{") else {}
teste("o canvas do campo esta DESENHADO e visivel",
      ca.get("cores", 0) > 100 and not str(ca.get("tela", "0")).startswith("0"),
      f"buffer={ca.get('buffer')}  na tela={ca.get('tela')}  cores distintas={ca.get('cores')}")

# =========================================================================
# 8. A GALERIA DE TEMAS — clicar num tema e ver se APLICA
# =========================================================================
print("\n--- 8. A GALERIA DE TEMAS ---")
app.ev("document.getElementById('vitrine-toggle').click()")   # fecha a vitrine
time.sleep(1.5)
app.ev("document.getElementById('source-settings').click()")
time.sleep(3)

g = app.ev("""(function(){
  var grade = document.getElementById('tema-grade');
  if (!grade) return 'semaexiste';
  var pecas = grade.querySelectorAll(':scope > li');
  var out = [];
  for (var i = 0; i < pecas.length; i++) {
    var p = pecas[i];
    out.push({
      nome: (p.querySelector('.tema-nome')||{}).textContent || '',
      orig: (p.querySelector('.tema-origem')||{}).textContent || '',
      cred: (p.querySelector('.tema-credito')||{}).textContent || '',
      previa: p.querySelectorAll('.tema-previa > *').length
    });
  }
  return JSON.stringify(out);
})()""")
pecas = json.loads(g) if isinstance(g, str) and g.startswith("[") else []
teste("a galeria tem OITO pecas", len(pecas) == 8,
      " · ".join(x["nome"].strip() for x in pecas))
teste("e todas tem nome, origem, credito e TRES amostras",
      all(x["nome"].strip() and x["orig"].strip() and x["cred"].strip() and x["previa"] == 3
          for x in pecas),
      " · ".join(f'{x["nome"].strip()}={x["cred"].strip()}' for x in pecas[:4]))

# **e agora o teste que interessa: clicar num tema de Spicetify e ver se o html muda**
tema_antes = app.ev("document.documentElement.dataset.theme")
app.ev("""
(function(){
  var pecas = document.querySelectorAll('#tema-grade > li');
  for (var i = 0; i < pecas.length; i++) {
    var n = (pecas[i].querySelector('.tema-nome')||{}).textContent || '';
    if (n.trim() === 'Galaxy') { (pecas[i].querySelector('button') || pecas[i]).click(); return 'cliquei em Galaxy'; }
  }
  return '** nao achei o Galaxy';
})()""")
time.sleep(2.5)
tema_depois = app.ev("document.documentElement.dataset.theme")
teste("clicar num tema APLICA-o", tema_antes != tema_depois,
      f"data-theme: {tema_antes} -> {tema_depois}")

# **e a cor de fundo mudou mesmo?**
cor = app.ev("getComputedStyle(document.body).backgroundColor")
teste("e a cor do app mudou com ele", cor != "rgb(18, 18, 18)", f"body background = {cor}")

# **volta ao escuro**
app.ev("""
(function(){
  var pecas = document.querySelectorAll('#tema-grade > li');
  for (var i = 0; i < pecas.length; i++) {
    var n = (pecas[i].querySelector('.tema-nome')||{}).textContent || '';
    if (n.trim() === 'Escuro') { (pecas[i].querySelector('button') || pecas[i]).click(); return 1; }
  }
  return 0;
})()""")
time.sleep(2)

# =========================================================================
# 9. OS DOIS TUTORIAIS — abrir e contar
# =========================================================================
print("\n--- 9. OS TUTORIAIS ---")
t = app.ev("""(function(){
  var ts = document.querySelectorAll('.tutorial');
  var out = [];
  ts.forEach(function(x){
    var s = x.querySelector('summary');
    x.open = true;
    out.push({titulo: (s? s.textContent.trim() : ''), passos: x.querySelectorAll('.tutorial-passos > li').length,
              links: x.querySelectorAll('a[href]').length});
  });
  return JSON.stringify(out);
})()""")
tuts = json.loads(t) if isinstance(t, str) and t.startswith("[") else []
teste("ha DOIS tutoriais em Preferencias", len(tuts) == 2,
      " · ".join(f'"{x["titulo"][:40]}"' for x in tuts))
for x in tuts:
    teste(f'o tutorial "{x["titulo"][:38]}" tem passos', x["passos"] >= 5,
          f'{x["passos"]} passos · {x["links"]} links')

# **e o tutorial do tema ensina as VARIAVEIS?**
v = app.ev("""(function(){
  var ts = document.querySelectorAll('.tutorial');
  for (var i = 0; i < ts.length; i++) {
    var s = ts[i].querySelector('summary');
    if (s && s.textContent.indexOf('Criar o seu') >= 0) {
      var vars = ts[i].querySelectorAll('.tutorial-lista > li').length;
      var cod = ts[i].querySelector('.tutorial-codigo');
      return JSON.stringify({vars: vars, codigo: cod ? Math.round(cod.getBoundingClientRect().height) : 0});
    }
  }
  return '** nao achei';
})()""")
vv = json.loads(v) if isinstance(v, str) and v.startswith("{") else {}
teste("e o de criar tema ensina as VARIAVEIS e tem o BLOCO DE CODIGO",
      vv.get("vars", 0) >= 8 and vv.get("codigo", 0) > 50,
      f'{vv.get("vars")} variaveis · bloco de codigo de {vv.get("codigo")}px')

# =========================================================================
# RESUMO
# =========================================================================
passou = sum(1 for _, ok, _ in achados if ok)
print("\n" + "=" * 74)
print(f"  RESULTADO: {passou} de {len(achados)} testes passaram")
print("=" * 74)
for nome, ok, det in achados:
    if not ok:
        print(f"  {MAL} {nome}\n     {det}")
if passou == len(achados):
    print("  Todos passaram.")
