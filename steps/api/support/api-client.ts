import { test as base } from 'playwright-bdd';
import type { APIRequestContext, APIResponse } from '@playwright/test';
import { credencial, urlDe, type Aplicacao } from '../../../config/ambiente';

/**
 * Cabeçalho Authorization Bearer a partir de `<APP>_AUTH_TOKEN` (modelo de token
 * fixo — Diretrizes §11). Use somente nos steps que efetivamente exigem esse
 * modelo de autenticação.
 */
export function authHeaders(app: Aplicacao): Record<string, string> {
  return { Authorization: `Bearer ${credencial(app, 'AUTH_TOKEN')}` };
}

/** Usuário e senha do modelo de login por credenciais (`<APP>_AUTH_USERNAME`/`_AUTH_PASSWORD`). */
export type Credenciais = { username: string; password: string };

export function credenciaisDeAcesso(app: Aplicacao): Credenciais {
  return {
    username: credencial(app, 'AUTH_USERNAME'),
    password: credencial(app, 'AUTH_PASSWORD'),
  };
}

/** Cabeçalho Authorization Basic montado a partir de usuário e senha. */
export function basicAuthHeaders({ username, password }: Credenciais): Record<string, string> {
  return { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}` };
}

/** Token de sessão enviado no cookie `token`, como o restful-booker exige. */
export function tokenCookieHeaders(token: string): Record<string, string> {
  return { Cookie: `token=${token}` };
}

/**
 * Obtém um token por login (`POST /auth`) para preparar um cenário. Retorna
 * `undefined` em vez de lançar exceção: quem prepara massa decide o `skip`
 * (Regra 10 do `CLAUDE.md`).
 */
export async function gerarToken(
  request: APIRequestContext,
  app: Aplicacao,
): Promise<string | undefined> {
  // Configuração (URL, credenciais) lida fora do try: variável ausente falha com
  // mensagem clara (Diretrizes §13); só a chamada de rede é impedimento.
  const url = urlDe(app, 'auth');
  const credenciais = credenciaisDeAcesso(app);
  try {
    const resposta = await request.post(url, { data: credenciais });
    if (!resposta.ok()) return undefined;
    const { token } = await resposta.json();
    return typeof token === 'string' && token ? token : undefined;
  } catch {
    return undefined;
  }
}

/** Corpo (payload) de uma reserva do restful-booker. */
export type Booking = {
  firstname: string;
  lastname: string;
  totalprice: number;
  depositpaid: boolean;
  bookingdates: { checkin: string; checkout: string };
  additionalneeds?: string;
};

/** Estado por cenário, isolado entre testes (fixture com escopo "test"). */
export type ApiState = {
  response?: APIResponse;
  bookingId?: number;
  /** Reserva cadastrada no `Dado`, com os dados originais. */
  booking?: Booking;
  /** Dados de uma nova reserva a criar, inclusive inválidos (campo ausente, tipo errado). */
  novaReserva?: Record<string, unknown>;
  /** Dados enviados numa atualização completa ou parcial. */
  alteracoes?: Partial<Booking>;
  authToken?: string;
  authCredentials?: Credenciais;
};

/**
 * `test` estendido com o fixture `apiState`. Toda `steps/api/**\/*.steps.ts`
 * deve chamar `createBdd(test)` com este `test` — não `createBdd()` puro —,
 * do mesmo jeito que `steps/hooks.ts` já faz para a trilha Web.
 */
export const test = base.extend<{ apiState: ApiState }>({
  apiState: async ({}, use) => {
    await use({});
  },
});
