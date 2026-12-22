import { test as base } from 'playwright-bdd';
import { mergeTests, type APIRequestContext, type APIResponse, type TestInfo } from '@playwright/test';
import { credencial, limpezaDeMassaAtiva, urlDe, type Aplicacao } from '../../../config/ambiente';
import { testComBanco } from '../../../support/db/db-client';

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
  /** IDs das reservas criadas por este cenário (no `Dado` ou no `Quando`), para a limpeza (Diretrizes §6). */
  reservasCriadas: number[];
};

/** Registra uma reserva criada pelo cenário. Só o id devolvido pela API — nunca um id obtido por busca. */
export function registrarReserva(apiState: ApiState, id: unknown): void {
  if (typeof id === 'number' && id > 0 && !apiState.reservasCriadas.includes(id)) {
    apiState.reservasCriadas.push(id);
  }
}

/** ID de uma reserva criada, lido da resposta do `POST /booking` em JSON ou em XML. */
export async function idDaReservaCriada(resposta: APIResponse): Promise<number | undefined> {
  try {
    const corpo = await resposta.text();
    const id = corpo.match(/"bookingid"\s*:\s*(\d+)/)?.[1] ?? corpo.match(/<bookingid>(\d+)<\/bookingid>/)?.[1];
    return id === undefined ? undefined : Number(id);
  } catch {
    return undefined;
  }
}

/**
 * Teardown da massa do cenário, conforme `LIMPEZA_MASSA` (Diretrizes §6): com `sim`,
 * apaga as reservas registradas; com `nao`, mantém e lista no relatório. Falha ao
 * apagar é anexada e não muda o resultado do cenário; credencial ausente é erro de
 * configuração (§7) e falha com mensagem clara.
 */
async function limparReservas(
  request: APIRequestContext,
  ids: number[],
  testInfo: TestInfo,
): Promise<void> {
  if (ids.length === 0) return;

  if (!limpezaDeMassaAtiva()) {
    await testInfo.attach('massa-mantida', {
      body: JSON.stringify({ reservas: ids }, null, 2),
      contentType: 'application/json',
    });
    return;
  }

  // Configuração fora do try: credencial ausente falha com mensagem clara (§7).
  const autenticacao = basicAuthHeaders(credenciaisDeAcesso('reservas'));
  const resultado = { apagadas: [] as number[], jaRemovidas: [] as number[], falhas: [] as { id: number; erro: string }[] };

  for (const id of ids) {
    try {
      const resposta = await request.delete(urlDe('reservas', `booking/${id}`), { headers: autenticacao });
      if (resposta.ok()) resultado.apagadas.push(id);
      // A exclusão pode ter sido o próprio comportamento testado: o restful-booker responde 405 (ou 404) à reserva inexistente.
      else if ([404, 405].includes(resposta.status())) resultado.jaRemovidas.push(id);
      else resultado.falhas.push({ id, erro: `status ${resposta.status()}` });
    } catch (erro) {
      resultado.falhas.push({ id, erro: erro instanceof Error ? erro.message : String(erro) });
    }
  }

  await testInfo.attach('limpeza-de-massa', {
    body: JSON.stringify({ reservas: resultado }, null, 2),
    contentType: 'application/json',
  });
}

/**
 * Fixture `apiState`: estado por cenário; ao fim de cada cenário, limpa ou mantém as
 * reservas registradas (`limparReservas`).
 */
const testApi = base.extend<{ apiState: ApiState }>({
  apiState: async ({ request }, use, testInfo) => {
    const estado: ApiState = { reservasCriadas: [] };
    await use(estado);
    await limparReservas(request, estado.reservasCriadas, testInfo);
  },
});

/**
 * `test` da trilha de API: `apiState` mais as fixtures de banco (`db`, `dbMassa`), que só
 * são criadas quando um step as usa. Toda `steps/api/**\/*.steps.ts` deve chamar
 * `createBdd(test)` com este `test` — não `createBdd()` puro.
 */
export const test = mergeTests(testApi, testComBanco);
