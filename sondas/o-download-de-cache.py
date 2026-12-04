"""O `(6)` — O DOWNLOAD DE CACHE. *O que existe, medido no vivo.*

***As palavras dele:***
    "as coisas do dowload de cache"
    "(duas formas: uma que fica em cache e outra que fica guardada)"

***E o que eu MEDI:***

    as caches abertas:
      ** roquetify-audio-v1 ** ...................... 1 entrada   <<< o AUDIO
      ** roquetify-shell-c265e877 ** ................ 60 entradas  <<< o SHELL do PWA

> ***"Logo ha DUAS caches, *mas NAO sao dois tipos de download: *uma e o audio
> que o utilizador guardou, *a outra e o shell do app (com hash de build)."***

***Esta sonda fecha a pergunta:***
    1. o que esta DENTRO da cache do audio (a meta, o tamanho, o tipo)
    2. ** e o que o `offline-audio.mjs` RECUSA guardar **
    3. ** e se a app diz ao utilizador QUAL e qual **
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))), flush=True)

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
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
    while time.time() - t0 < 60:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, awaitPromise=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:130])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


cmd("Runtime.enable")
print("=" * 100, flush=True)
print("  O `(6)` — O DOWNLOAD DE CACHE, e o que a app GUARDA", flush=True)
print("=" * 100, flush=True)

print("\n  1. o que esta DENTRO da cache do audio:", flush=True)
try:
    print(str(ev("""caches.open('roquetify-audio-v1').then(function(c){
      return c.keys().then(function(ks){
        return Promise.all(ks.map(function(r){
          return c.match(r.url).then(function(resp){
            // **A meta viaja num header** - *e o `offline-audio.mjs` le-a de la.*
            var m = null;
            try { m = JSON.parse(decodeURIComponent(resp.headers.get('x-roquetify-offline') || 'null')); } catch (e) {}
            var headers = {};
            resp.headers.forEach(function(v, k){ headers[k] = String(v).slice(0, 40); });
            return resp.blob().then(function(b){
              return { url: r.url.slice(0, 80), bytes: b.size, tipo: b.type,
                       status: resp.status, headers: Object.keys(headers),
                       meta: m ? { nome: m.name, criador: m.creator, bytes: m.offlineBytes,
                                   escopo: m.playbackScope, tipo: m.playbackType,
                                   fonte: m.source, id: m.id } : '(sem meta legivel)' };
            });
          });
        })).then(function(x){ return JSON.stringify(x, null, 1); });
      });
    })""")), flush=True)
except Exception as e:
    print("  ** " + str(e)[:130], flush=True)

print("\n  2. e o que a app RECUSA guardar (as regras do `save`):", flush=True)
print("""     L90  recusa `isLive`               -> radio ao vivo nao tem fim
     L90  recusa `preview`/`partial`     -> amostra nao e faixa
     L90  recusa `previewSeconds > 0`    -> previa
     L90  recusa `truncatedAt > 0`       -> faixa cortada
     L90  recusa `playbackType: youtube…` -> o YouTube toca por stream, nao por ficheiro
     L90  recusa `spotify-embed`          -> o embed nao da o audio
     L99  recusa se o `content-type` nao for audio
     L103 recusa se o `range` vier INCOMPLETO  <<< a verificacao de integridade
     L107 recusa se `blob.size !== declared`   <<< e a segunda""", flush=True)

print("\n  3. e o que a INTERFACE diz sobre ele:", flush=True)
print(str(ev("""JSON.stringify((function(){
  var out = {};
  var s = document.getElementById('offline-summary');
  out.resumo = s ? (s.textContent||'').trim() : '(sem)';
  var f = document.getElementById('offline-filter');
  out.filtro = f ? { texto: (f.textContent||'').trim(), title: f.getAttribute('title') } : '(sem)';
  var d = document.getElementById('player-download');
  out.botao = d ? { title: d.getAttribute('title'), aria: d.getAttribute('aria-label'),
                    icone: (function(){ var i = d.querySelector('[data-icon]:not([hidden])');
                                        return i ? i.getAttribute('data-icon') : '(sem)'; })() } : '(sem)';
  // **E a linha da Biblioteca, se houver faixa baixada.**
  var linhas = [];
  document.querySelectorAll('.library-row-source').forEach(function(e, i){
    if (i > 2) return;
    linhas.push((e.textContent||'').trim().slice(0, 60));
  });
  out.linhas = linhas;
  return out;
})())""")), flush=True)

print("\n  4. e a Cache API tem a API `usage()` do modulo?", flush=True)
print(str(ev("""JSON.stringify((function(){
  var r = window.Roquetify || {};
  return { chavesDeRoquetify: Object.keys(r).slice(0, 20),
           temOffline: typeof r.offline, temBaixadas: typeof r.downloadedTracks };
})())""")), flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - a meta viaja num header, e um header ilegivel da '(sem meta)'", flush=True)
print("    - e o `usage()` do modulo NAO e exposto ao `window`: nao o posso chamar daqui", flush=True)
ws.close()
