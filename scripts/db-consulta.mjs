// Consulta de exploração, somente leitura por construção (ESTRATEGIA §3.4).
// Uso: node scripts/db-consulta.mjs --env <ambiente> --app <aplicacao> "<consulta>" ["<consulta>" ...]
//
// Barreiras: usuário de leitura do .env (nunca o de escrita, sem opção para mudar);
// sessão READ ONLY com max_statement_time; multipleStatements desligado; filtro
// inicial de comandos de leitura (conveniência — a barreira real é o usuário).
// Saída: TSV com limite de linhas e colunas sensíveis mascaradas.
import { carregarAmbiente, conectar, dadosDeConexao, encerrar, lerArgumentos } from './db-comum.mjs';

const LIMITE_DE_LINHAS = 50;
const COMANDOS_DE_LEITURA = /^\s*(select|show|describe|desc|explain|with)\b/i;
const COLUNA_SENSIVEL = /password|payment_/i;

const { env, p, posicionais: consultas } = lerArgumentos(process.argv.slice(2));
if (consultas.length === 0) encerrar('informe ao menos uma consulta entre aspas.');
for (const sql of consultas) {
  if (!COMANDOS_DE_LEITURA.test(sql)) encerrar(`somente leitura (SELECT, SHOW, DESCRIBE, EXPLAIN, WITH): "${sql}".`);
}

carregarAmbiente(env);
const conexao = await conectar(dadosDeConexao(p, `${p.prefixo}_DB_USER`, `${p.prefixo}_DB_PASSWORD`));

const celula = (valor) =>
  valor === null ? 'NULL' : String(typeof valor === 'object' ? JSON.stringify(valor) : valor).replace(/[\t\r\n]+/g, ' ');

try {
  await conexao.query('SET SESSION TRANSACTION READ ONLY');
  await conexao.query('SET SESSION max_statement_time = 10');
  const [[{ base }]] = await conexao.query('SELECT DATABASE() AS base');
  if (base !== p.base) encerrar(`Impedimento de ambiente: base esperada ${p.base}, encontrada ${base}.`);

  for (const sql of consultas) {
    if (consultas.length > 1) console.log(`-- ${sql}`);
    const [linhas, campos] = await conexao.query(sql);
    if (!Array.isArray(linhas) || !campos) {
      console.log('(sem linhas)');
      continue;
    }
    const nomes = campos.map((c) => c.name);
    console.log(nomes.join('\t'));
    for (const linha of linhas.slice(0, LIMITE_DE_LINHAS)) {
      console.log(nomes.map((n) => (COLUNA_SENSIVEL.test(n) && linha[n] !== null ? '***' : celula(linha[n]))).join('\t'));
    }
    if (linhas.length > LIMITE_DE_LINHAS) console.log(`... ${linhas.length - LIMITE_DE_LINHAS} linhas omitidas`);
  }
} catch (erro) {
  encerrar(erro.sqlMessage ?? erro.message);
} finally {
  await conexao.end();
}
