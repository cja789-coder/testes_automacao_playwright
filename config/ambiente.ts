import { existsSync } from 'node:fs';
import dotenv from 'dotenv';

/**
 * Aplicações testadas e o prefixo das variáveis de ambiente de cada uma
 * (`<PREFIXO>_BASE_URL`, `<PREFIXO>_AUTH_*`). Aplicação nova: uma linha aqui e
 * as variáveis em `.env.example` (Diretrizes §7).
 */
const APLICACOES = {
  fourdevs: 'FOURDEVS',
  produtos: 'PRODUTOS',
  reservas: 'RESERVAS',
} as const;

export type Aplicacao = keyof typeof APLICACOES;

/**
 * Ambiente selecionado por TEST_ENV (dev, hml, prod...). Precisa estar definido
 * no sistema, não dentro de um .env. Sem ele, vale o `.env` padrão.
 */
export const AMBIENTE = process.env.TEST_ENV;

/**
 * Carrega `.env.<TEST_ENV>` (quando TEST_ENV existe) e depois `.env`. O dotenv
 * não sobrescreve variável já definida, então a precedência é: variáveis do
 * sistema (CI) > `.env.<TEST_ENV>` > `.env`.
 */
export function carregarAmbiente(): void {
  if (AMBIENTE) {
    const arquivo = `.env.${AMBIENTE}`;
    if (!existsSync(arquivo)) {
      console.warn(
        `[ambiente] TEST_ENV="${AMBIENTE}", mas ${arquivo} não existe: valem apenas as variáveis do sistema e o .env.`,
      );
    }
    dotenv.config({ path: arquivo, quiet: true });
  }
  dotenv.config({ quiet: true });
}

/** Lê uma variável obrigatória; ausente, interrompe com mensagem clara (Diretrizes §7). */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Variável de ambiente obrigatória "${name}" não definida (ambiente: ${AMBIENTE ?? 'padrão'}). ` +
        `Configure-a em ${AMBIENTE ? `.env.${AMBIENTE}` : '.env'} (veja .env.example) ou no ambiente de execução.`,
    );
  }
  return value;
}

/** URL de uma aplicação (`<PREFIXO>_BASE_URL`) com o caminho opcional anexado. */
export function urlDe(app: Aplicacao, caminho = ''): string {
  const base = requireEnv(`${APLICACOES[app]}_BASE_URL`).replace(/\/+$/, '');
  return base + (caminho && !caminho.startsWith('/') ? '/' : '') + caminho;
}

/** Credencial de uma aplicação (`<PREFIXO>_AUTH_USERNAME`, `_AUTH_PASSWORD` ou `_AUTH_TOKEN`). */
export function credencial(
  app: Aplicacao,
  nome: 'AUTH_USERNAME' | 'AUTH_PASSWORD' | 'AUTH_TOKEN',
): string {
  return requireEnv(`${APLICACOES[app]}_${nome}`);
}

/**
 * URLs configuradas por aplicação, para registrar no relatório. Não exige as
 * variáveis (uma execução só da API não precisa das URLs Web) e remove
 * usuário/senha de URL, se houver. Nunca inclui credenciais.
 */
export function urlsConfiguradas(): Record<string, string> {
  const urls: Record<string, string> = {};
  for (const [app, prefixo] of Object.entries(APLICACOES)) {
    const bruto = process.env[`${prefixo}_BASE_URL`];
    if (!bruto) {
      urls[app] = '(não definida)';
      continue;
    }
    try {
      const url = new URL(bruto);
      url.username = '';
      url.password = '';
      urls[app] = url.toString();
    } catch {
      urls[app] = '(URL inválida)';
    }
  }
  return urls;
}
