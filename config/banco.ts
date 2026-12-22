import politica from './banco-politica.json';
import { AMBIENTE, requireEnv } from './ambiente';

/**
 * Acesso a banco de dados das aplicações testadas. A política (ambientes, hosts,
 * base e usuários esperados, tabelas com escrita) vem de `banco-politica.json`,
 * versionado; credenciais e a chave de escrita vêm do `.env` (Regra 7).
 */
export type AplicacaoComBanco = keyof typeof politica.aplicacoes;
export type PoliticaBanco = (typeof politica.aplicacoes)[AplicacaoComBanco];
export type ModoBanco = 'leitura' | 'escrita';

export type ConexaoBanco = {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
};

export function politicaDe(app: AplicacaoComBanco): PoliticaBanco {
  return politica.aplicacoes[app];
}

function erroDeConfiguracao(app: AplicacaoComBanco, motivo: string): Error {
  return new Error(
    `Configuração do banco de "${app}" recusada (ambiente: ${AMBIENTE ?? 'padrão'}): ${motivo}. ` +
      `Veja config/banco-politica.json e ${AMBIENTE ? `.env.${AMBIENTE}` : '.env'} (modelo em .env.example).`,
  );
}

/**
 * Dados de conexão de uma aplicação (`<PREFIXO>_DB_*`). Variável ausente interrompe
 * com mensagem clara (§7). Em modo `escrita`, aplica as travas estáticas da política:
 * chave `<PREFIXO>_DB_ESCRITA=permitida`, ambiente e host liberados e usuário de escrita
 * esperado. A identidade real do banco (`CURRENT_USER()`, `DATABASE()`, `SHOW GRANTS`)
 * é conferida pela fixture ao conectar.
 */
export function bancoDe(app: AplicacaoComBanco, modo: ModoBanco = 'leitura'): ConexaoBanco {
  const p = politicaDe(app);
  const v = (nome: string) => requireEnv(`${p.prefixo}_DB_${nome}`);

  const host = v('HOST');
  const portaBruta = v('PORT');
  const port = Number(portaBruta);
  if (!Number.isInteger(port) || port <= 0) {
    throw erroDeConfiguracao(app, `${p.prefixo}_DB_PORT inválida ("${portaBruta}")`);
  }
  const database = v('NAME');
  if (database !== p.base) {
    throw erroDeConfiguracao(app, `${p.prefixo}_DB_NAME="${database}" difere da base da política ("${p.base}")`);
  }

  if (modo === 'leitura') {
    return { host, port, database, user: v('USER'), password: v('PASSWORD') };
  }

  if (process.env[`${p.prefixo}_DB_ESCRITA`] !== 'permitida') {
    throw erroDeConfiguracao(app, `escrita desligada (${p.prefixo}_DB_ESCRITA diferente de "permitida")`);
  }
  if (!AMBIENTE || !p.ambientesComEscrita.includes(AMBIENTE)) {
    throw erroDeConfiguracao(app, `ambiente sem escrita liberada (liberados: ${p.ambientesComEscrita.join(', ')})`);
  }
  if (!p.hostsPermitidos.includes(host)) {
    throw erroDeConfiguracao(app, `host "${host}" fora dos permitidos (${p.hostsPermitidos.join(', ')})`);
  }
  const user = v('WRITE_USER');
  if (user !== p.usuarioEscrita) {
    throw erroDeConfiguracao(app, `${p.prefixo}_DB_WRITE_USER deve ser "${p.usuarioEscrita}"`);
  }
  return { host, port, database, user, password: v('WRITE_PASSWORD') };
}

/**
 * Banco configurado por aplicação, para o cabeçalho do relatório: base, host e porta,
 * nunca usuário nem senha. Não exige as variáveis (só os cenários de banco exigem).
 */
export function bancosConfigurados(): Record<string, string> {
  const bancos: Record<string, string> = {};
  for (const [app, { prefixo }] of Object.entries(politica.aplicacoes)) {
    const host = process.env[`${prefixo}_DB_HOST`];
    bancos[app] = host
      ? `${process.env[`${prefixo}_DB_NAME`] ?? '?'} em ${host}:${process.env[`${prefixo}_DB_PORT`] ?? '?'}`
      : '(não definido)';
  }
  return bancos;
}

/** Host, porta e base para o relatório e mensagens — nunca usuário nem senha. */
export function descreverBanco({ host, port, database }: ConexaoBanco): string {
  return `${database} em ${host}:${port}`;
}
