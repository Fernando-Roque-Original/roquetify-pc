// Revisor isolado: usa o transporte Cassandra sem shell e sem a conversa Web.
// Apenas código selecionado é enviado ao provedor já configurado localmente.
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const app = new URL('../', import.meta.url);
const reviewDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date());
const sources = await Promise.all(['src/offline-audio.mjs', 'src/lyrics.mjs'].map(async (path) => `FILE ${path}\n${await readFile(new URL(path, app), 'utf8')}`));
const prompt = `Revise estas alterações do Roquetify. Responda em português com até 800 palavras. Você é um revisor sem ferramentas e não deve propor execução shell. Distinga defeitos demonstráveis de sugestões. Verifique cache de áudio explícito (chave estável, bytes completos, quota browser, sem exclusão silenciosa), parser LRC e próximos passos QoL. App já possui LRCLIB, miniplayer, sleep timer e compatibilidade Spicetify parcial. A integração atual já tem importadores paginados e temas; este recorte contém somente os módulos offline e letras, então não conclua ausência de algo que pode estar em outro módulo. Ofereça critérios de aceite. Não trate fonte disponível como evidência de execução; REA só para artefato/runtime e Ghidra só pergunta nativa específica. Liner tem licença source-available restritiva: não sugerir copiar algoritmos.\n\n${sources.join('\n\n')}`;
const code = `
import sys, os
sys.dont_write_bytecode = True
from pathlib import Path
from dotenv import load_dotenv
root = Path(sys.argv[1])
load_dotenv(root / 'cassandra-agent' / '.env', override=False)
os.environ['CASSANDRA_LOG_DIR'] = str(root / 'APP' / 'sondas')
os.environ['CASSANDRA_SKILLOGY'] = str(root / 'cassandra-agent' / 'skills')
os.environ['CASSANDRA_API_STREAM_TIMEOUT'] = '60'
sys.path.insert(0, str(root / 'cassandra-agent'))
from agent import Agent
reviewer = Agent.__new__(Agent)
stream = None
try:
    stream = reviewer._openai_stream([{'role':'system','content':'Você é um revisor de código. Sem ferramentas, sem execução e sem acesso a sessões anteriores.'},{'role':'user','content':sys.stdin.read()}], os.environ.get('CASSANDRA_MODEL','default'), reasoning_effort='low')
    for chunk in stream:
        sys.stdout.write(chunk)
        sys.stdout.flush()
except Exception as error:
    sys.stderr.write('CASSANDRA_REVIEW_FAILED: ' + type(error).__name__ + '\\n')
    sys.exit(1)
finally:
    if stream: stream.close()
`;
const child = spawn(`${root}cassandra-agent/.venv/Scripts/python.exe`, ['-X', 'utf8', '-c', code, root], { cwd: fileURLToPath(app), env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
let output = '', error = '';
child.stdout.on('data', (chunk) => { output += chunk.toString('utf8'); });
child.stderr.on('data', (chunk) => { error += chunk.toString('utf8'); });
child.stdin.end(prompt);
const timer = setTimeout(() => child.kill(), 180000);
const result = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', (code) => resolve(code)); }).finally(() => clearTimeout(timer));
if (result !== 0 || !output.trim()) throw new Error(error.match(/CASSANDRA_REVIEW_FAILED: \w+/)?.[0] || 'Revisão indisponível ou prazo esgotado');
const destination = new URL('cassandra-qol-review.md', import.meta.url);
await writeFile(destination, `# Revisão auxiliar Cassandra — ${reviewDate}\n\nAnálise gerada por modelo; validar cada sugestão com código e testes. Processo isolado, sem shell e sem conversa Web compartilhada.\n\n${output}`, 'utf8');
console.log(JSON.stringify({ ok: true, chars: output.length, report: fileURLToPath(destination), isolated: true, shell: false }));
