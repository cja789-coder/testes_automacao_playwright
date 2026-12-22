// Base comum dos scripts de banco (db-consulta, db-usuarios). Política única:
// config/banco-politica.json. Credenciais: .env.<ambiente> e .env (Regra 7) —
// nunca argumento de linha de comando.
import { existsSync, readFileSync } from 'node:fs';
import { createConnection } from 'mysql2/promise';
import dotenv from 'dotenv';

export const politica = JSON.parse(
  readFileSync(new URL('../config/banco-politica.json', import.meta.url), 'utf8'),
);

export function encerrar(mensagem) {
  console.error(`ERRO: ${mensagem}`);
  process.exit(1);
}

/** Lê `--env`, `--app` e os demais argumentos (posicionais). Falha se faltar ou for desconhecido. */
export function lerArgumentos(argv) {
  const opcoes = {};
  const posicionais = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--env' || argv[i] === '--app') opcoes[argv[i].slice(2)] = argv[++i];
    else posicionais.push(argv[i]);
  }
  const { env, app } = opcoes;
  if (!env) encerrar(`--env é obrigatório (${politica.ambientes.join(', ')}).`);
  if (!politica.ambientes.includes(env)) {
    encerrar(`--env "${env}" desconhecido. Ambientes da política: ${politica.ambientes.join(', ')}.`);
  }
  if (!app) encerrar(`--app é obrigatório (${Object.keys(politica.aplicacoes).join(', ')}).`);
  const p = politica.aplicacoes[app];
  if (!p) encerrar(`--app "${app}" sem banco na política (${Object.keys(politica.aplicacoes).join(', ')}).`);
  return { env, app, p, posicionais };
}

/** Carrega `.env.<env>` (obrigatório, sem padrão silencioso) e depois `.env`, como config/ambiente.ts. */
export function carregarAmbiente(env) {
  const arquivo = `.env.${env}`;
  if (!existsSync(arquivo)) encerrar(`${arquivo} não existe. Crie-o a partir de .env.example.`);
  dotenv.config({ path: arquivo, quiet: true });
  dotenv.config({ quiet: true });
}

export function variavel(nome) {
  const valor = process.env[nome];
  if (!valor) encerrar(`variável obrigatória "${nome}" não definida no .env do ambiente.`);
  return valor;
}

/** Dados de conexão `<PREFIXO>_DB_*` com o par usuário/senha indicado. */
export function dadosDeConexao(p, varUsuario, varSenha) {
  const database = variavel(`${p.prefixo}_DB_NAME`);
  if (database !== p.base) encerrar(`${p.prefixo}_DB_NAME="${database}" difere da base da política ("${p.base}").`);
  return {
    host: variavel(`${p.prefixo}_DB_HOST`),
    port: Number(variavel(`${p.prefixo}_DB_PORT`)),
    database,
    user: variavel(varUsuario),
    password: variavel(varSenha),
  };
}

/** Conecta sem multipleStatements e com tempo limite curto. Erros não expõem a senha. */
export async function conectar(dados) {
  try {
    return await createConnection({
      ...dados,
      multipleStatements: false,
      connectTimeout: 5000,
      dateStrings: true,
      decimalNumbers: true,
    });
  } catch (erro) {
    if (erro.code === 'ER_ACCESS_DENIED_ERROR' || erro.code === 'ER_DBACCESS_DENIED_ERROR') {
      encerrar(`credenciais recusadas pelo banco ${dados.database} em ${dados.host}:${dados.port} para o usuário "${dados.user}". Confira o .env do ambiente (configuração, não impedimento).`);
    }
    encerrar(`Impedimento de ambiente: banco ${dados.database} inacessível em ${dados.host}:${dados.port} (${erro.code ?? erro.message}).`);
  }
}
