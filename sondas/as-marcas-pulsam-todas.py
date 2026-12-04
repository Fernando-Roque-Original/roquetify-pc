"""O `#2618` — *o bug das marcas que pulsam — *medido, *nao lido.*

=============================================================================
O QUE O RELATORIO DISSE — *e como o qualificou*
=============================================================================
> ### ***«`desenharOSeletorDePlaylists` reconstroi a lista inteira, *logo TODAS
> ### as outras marcas sao recriadas e voltam a pulsar a cada clique. *Vale a
> ### pena confirmar na pratica — *marca `2` playlists e clica numa terceira.»***
>
> ### ***"E ele foi **honesto**: *«nao corri o app *— *o bug das marcas a pulsar
> ### e' **leitura de codigo, nao observacao**»."***

***Logo o primeiro passo e' **medir**, *nao corrigir.*** *Se nao pulsar, *nao ha'
bug, *e eu nao vou "corrigir" o que nao existe.

=============================================================================
O QUE ESTA SONDA FAZ — *a observacao que faltava*
=============================================================================
    ** 1. ** *abre o seletor numa faixa que esta' numa playlist*
    ** 2. ** *le' a `animation-name` **computada** da marca da linha marcada*
    ** 3. ** *e a `animation-start-time` / o estado — *mas o que interessa e'*
              ***se o no' da marca foi RECRIADO*** *— *e isso mede-se pelo
              **no' em si**: *um `WeakRef`? *Nao. *Mede-se pelo **`animation`**
              *`currentTime`, *que reinicia quando o elemento e' novo*
    ** 4. ** *e conta **quantas** marcas existem na lista*
    ** 5. ** *e clica numa linha **diferente*** *— *e mede as marcas **outras**
    ** 6. ** *e compara: *a marca da linha clicada **deve** animar;
              *as outras **nao** devem*

> ### ***"E a `#610`: *o teste do relatorio, *feito como ele o descreveu —
> ### *marca duas, *clica numa terceira."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

CDP = "http://127.0.0.1:9333"

print("=" * 100, flush=True)
print("  O `#2618` — *as marcas pulsam todas? *(*a observacao que faltava*) *", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
n = {"i": 0}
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


def ev(expressao):
    r = cmd("Runtime.evaluate", expression=expressao, returnByValue=True, userGesture=True)
    res = r.get("result", {})
    if res.get("exceptionDetails"):
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:250]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
ev("location.hash = '#/home'")
time.sleep(3)

# ===========================================================================
# 1. ABRIR — *e marcar DUAS playlists, *como o relatorio pede*
# ===========================================================================
ABRIR = """(function(){
  var c = document.querySelector('.album-card');
  if (!c) return JSON.stringify({erro: 'sem cartao'});
  var r = c.getBoundingClientRect();
  c.dispatchEvent(new MouseEvent('contextmenu', {bubbles:true, cancelable:true, composed:true,
    clientX: Math.round(r.x + 60), clientY: Math.round(r.y + 60), view: window}));
  var m = document.getElementById('track-context-menu');
  if (!m || m.hidden) return JSON.stringify({erro: 'o menu nao abriu'});
  var a = null;
  m.querySelectorAll('button').forEach(function(b){
    if ((b.textContent || '').trim() === 'Adicionar a uma playlist') a = b; });
  if (!a) return JSON.stringify({erro: 'sem a accao'});
  a.click();
  var d = document.getElementById('seletor-de-playlists');
  return JSON.stringify({abriu: d ? d.open : null});
})()"""

print("\n  === 1. abro o seletor ===", flush=True)
print("     " + str(ev(ABRIR)), flush=True)

# ***marco mais uma playlist, *para haver DUAS marcadas***
MARCAR_MAIS = """(function(){
  var lista = document.getElementById('seletor-lista');
  var alvo = null;
  lista.querySelectorAll('.seletor-item').forEach(function(b){
    if (!alvo && b.dataset.jaTem === 'nao') alvo = b; });
  if (!alvo) return JSON.stringify({erro: 'todas ja marcadas, ou nenhuma livre'});
  var nome = (alvo.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 30);
  alvo.click();
  var lista2 = document.getElementById('seletor-lista');
  var marcadas = [];
  lista2.querySelectorAll('.seletor-item').forEach(function(b){
    if (b.dataset.jaTem === 'sim') marcadas.push(
      (b.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 26)); });
  return JSON.stringify({marquei: nome, marcadas: marcadas});
})()"""

print("\n  === 2. marco mais uma, *para haver DUAS ===", flush=True)
print("     " + str(ev(MARCAR_MAIS)), flush=True)

# ===========================================================================
# 2. AS MARCAS — *e a idade de cada uma*
# ===========================================================================
# ***Um no' RECRIADO tem `getAnimations()` com `currentTime` a reiniciar.***
# ***E a forma directa: *marco cada `<span>` com um simbolo em `dataset`***
# ***quando o leio — *se ele sobrevive, *o no' NAO foi recriado.***
IDADE = """(function(){
  var lista = document.getElementById('seletor-lista');
  var out = [];
  lista.querySelectorAll('.seletor-item').forEach(function(b){
    var marca = b.querySelector('.seletor-marca');
    if (!marca) return;
    var anims = marca.getAnimations ? marca.getAnimations() : [];
    out.push({
      linha: (b.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24),
      temMarca: true,
      animacoes: anims.length,
      animationName: getComputedStyle(marca).animationName,
      fillMode: getComputedStyle(marca).animationFillMode,
      opacity: getComputedStyle(marca).opacity,
      // ***o no' foi visto antes?* — *a marca que eu deixei sobrevive?***
      jaVisto: marca.dataset.sondaVisto === '1' ? true : false
    });
    marca.dataset.sondaVisto = '1';
  });
  return JSON.stringify(out, null, 1);
})()"""

print("\n  === 3. as marcas e o estado delas ===", flush=True)
print("     " + str(ev(IDADE)), flush=True)

print("\n  === 4. leio OUTRA VEZ, *sem clicar em nada ===", flush=True)
print("     *(*se `jaVisto` der `true`, *o no' SOBREVIVEU; *se `false`, *foi recriado*)", flush=True)
print("     " + str(ev(IDADE)), flush=True)

# ***e agora clico numa TERCEIRA, *e vejo se as outras foram recriadas***
CLICAR_OUTRA = """(function(){
  var lista = document.getElementById('seletor-lista');
  var alvo = null;
  lista.querySelectorAll('.seletor-item').forEach(function(b){
    if (!alvo && b.dataset.jaTem === 'nao') alvo = b; });
  if (!alvo) return JSON.stringify({erro: 'sem linha livre'});
  var nome = (alvo.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 26);
  alvo.click();
  return JSON.stringify({cliqueiEm: nome});
})()"""

print("\n  === 5. clico numa TERCEIRA ===", flush=True)
print("     " + str(ev(CLICAR_OUTRA)), flush=True)

print("\n  === 6. e as marcas das OUTRAS — *foram recriadas?* ===", flush=True)
print("     *(*`jaVisto: false` numa marca que ja' existia = o no' foi **recriado** = **pulsou de novo**)", flush=True)
print("     " + str(ev(IDADE)), flush=True)

ev("(function(){var d=document.getElementById('seletor-de-playlists'); if(d&&d.open)d.close(); return 1;})()")
ws.close()

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** e' uma OBSERVACAO, *nao leitura de codigo *** *— *que era o que faltava", flush=True)
print("    - e o teste e' o que o relatorio descreveu: *marcar duas, *clicar numa terceira", flush=True)
print("    - e mede o **no' em si** *(`dataset`), *nao o CSS *— *um no' recriado perde a marca", flush=True)
print("    - e **nao** corrijo nada antes de medir", flush=True)
