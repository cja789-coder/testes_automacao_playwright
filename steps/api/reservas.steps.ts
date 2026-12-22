import { expect, type APIRequestContext, type APIResponse, type TestInfo } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { credencial, urlDe } from '../../config/ambiente';
import {
  basicAuthHeaders,
  credenciaisDeAcesso,
  gerarToken,
  idDaReservaCriada,
  registrarReserva,
  test,
  tokenCookieHeaders,
  type ApiState,
  type Booking,
} from './support/api-client';

const { Given, When, Then } = createBdd(test);

const CAMPOS_DA_RESERVA = [
  'firstname',
  'lastname',
  'totalprice',
  'depositpaid',
  'bookingdates',
  'additionalneeds',
];

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

function sufixoUnico(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function dadosDeReserva(): Booking {
  const sufixo = sufixoUnico();
  return {
    firstname: `Ana${sufixo}`,
    lastname: `Souza${sufixo}`,
    totalprice: 150,
    depositpaid: true,
    bookingdates: { checkin: '2027-03-10', checkout: '2027-03-15' },
    additionalneeds: 'Cafe da manha',
  };
}

function novosDadosDeReserva(): Booking {
  const sufixo = sufixoUnico();
  return {
    firstname: `Bruno${sufixo}`,
    lastname: `Lima${sufixo}`,
    totalprice: 320,
    depositpaid: false,
    bookingdates: { checkin: '2027-04-01', checkout: '2027-04-05' },
    additionalneeds: 'Almoco',
  };
}

function diaSeguinte(data: string): string {
  const dia = new Date(`${data}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + 1);
  return dia.toISOString().slice(0, 10);
}

function emXml(dados: Record<string, unknown>): string {
  const elemento = (tag: string, valor: unknown): string =>
    valor !== null && typeof valor === 'object'
      ? `<${tag}>${Object.entries(valor).map(([t, v]) => elemento(t, v)).join('')}</${tag}>`
      : `<${tag}>${valor}</${tag}>`;
  return elemento('booking', dados);
}

/** Lê os campos de uma reserva de um corpo XML do restful-booker. */
function reservaDoXml(xml: string): Partial<Booking> {
  const valor = (tag: string) => xml.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1];
  const totalprice = valor('totalprice');
  const depositpaid = valor('depositpaid');
  return {
    firstname: valor('firstname'),
    lastname: valor('lastname'),
    totalprice: totalprice === undefined ? undefined : Number(totalprice),
    depositpaid: depositpaid === undefined ? undefined : depositpaid === 'true',
    bookingdates: { checkin: valor('checkin') ?? '', checkout: valor('checkout') ?? '' },
    additionalneeds: valor('additionalneeds'),
  };
}

function jsonOuIndefinido(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}

async function idsDaResposta(resposta: APIResponse): Promise<number[]> {
  const lista = (await resposta.json()) as { bookingid: number }[];
  return lista.map((item) => item.bookingid);
}

async function listarIds(
  request: APIRequestContext,
  filtros?: Record<string, string>,
): Promise<number[]> {
  return idsDaResposta(await request.get(urlDe('reservas', 'booking'), { params: filtros }));
}

async function consultarReserva(request: APIRequestContext, id: number): Promise<unknown> {
  const resposta = await request.get(urlDe('reservas', `booking/${id}`), {
    headers: { Accept: 'application/json' },
  });
  return resposta.json();
}

async function esperarXml(resposta: APIResponse): Promise<string> {
  const texto = await resposta.text();
  expect(texto).toMatch(/^\s*<\?xml/);
  return texto;
}

/**
 * Prepara a massa do cenário (Regra 11): cadastra uma reserva própria. Se não
 * conseguir, é impedimento de execução — `skip` com motivo, nunca `failed`
 * (Regra 10 do `CLAUDE.md`).
 */
async function cadastrarReservaDoCenario(
  request: APIRequestContext,
  apiState: ApiState,
  testInfo: TestInfo,
): Promise<void> {
  const dados = dadosDeReserva();
  const url = urlDe('reservas', 'booking'); // fora do try: configuração ausente falha com mensagem clara
  let id: number | undefined;
  try {
    const resposta = await request.post(url, {
      data: dados,
      headers: JSON_HEADERS,
    });
    if (resposta.ok()) id = (await resposta.json()).bookingid;
  } catch {
    id = undefined;
  }
  registrarReserva(apiState, id);
  testInfo.skip(
    typeof id !== 'number',
    'Não foi possível cadastrar a reserva usada como massa de teste — impedimento de execução, ' +
      'não falha de comportamento.',
  );
  apiState.bookingId = id;
  apiState.booking = dados;
}

type OpcoesDeEnvio = { autenticacao?: Record<string, string>; xmlNoEnvio?: boolean; xmlNaResposta?: boolean };

async function enviarAlteracao(
  request: APIRequestContext,
  apiState: ApiState,
  metodo: 'put' | 'patch',
  dados: Partial<Booking>,
  { autenticacao = {}, xmlNoEnvio = false, xmlNaResposta = false }: OpcoesDeEnvio,
): Promise<void> {
  apiState.alteracoes = dados;
  apiState.response = await request[metodo](urlDe('reservas', `booking/${apiState.bookingId}`), {
    data: xmlNoEnvio ? emXml(dados) : dados,
    headers: {
      'Content-Type': xmlNoEnvio ? 'text/xml' : 'application/json',
      Accept: xmlNaResposta ? 'application/xml' : 'application/json',
      ...autenticacao,
    },
  });
}

async function excluirReserva(
  request: APIRequestContext,
  apiState: ApiState,
  autenticacao: Record<string, string>,
): Promise<void> {
  apiState.response = await request.delete(urlDe('reservas', `booking/${apiState.bookingId}`), {
    headers: { 'Content-Type': 'application/json', ...autenticacao },
  });
}

async function criarReserva(
  request: APIRequestContext,
  apiState: ApiState,
  { xmlNoEnvio = false, xmlNaResposta = false } = {},
): Promise<void> {
  const dados = apiState.novaReserva!;
  apiState.response = await request.post(urlDe('reservas', 'booking'), {
    data: xmlNoEnvio ? emXml(dados) : dados,
    headers: {
      'Content-Type': xmlNoEnvio ? 'text/xml' : 'application/json',
      Accept: xmlNaResposta ? 'application/xml' : 'application/json',
    },
  });
  // Registra qualquer reserva que a API tenha criado, inclusive a criada indevidamente
  // num cenário negativo, para a limpeza do fim do cenário (Diretrizes §6).
  registrarReserva(apiState, await idDaReservaCriada(apiState.response));
}

// ---------- Dado ----------

Given('que possuo credenciais válidas de acesso à API de reservas', async ({ apiState }) => {
  apiState.authCredentials = credenciaisDeAcesso('reservas');
});

Given('que possuo um usuário de acesso e uma senha que não corresponde a ele', async ({ apiState }) => {
  apiState.authCredentials = {
    username: credencial('reservas', 'AUTH_USERNAME'),
    password: `${credencial('reservas', 'AUTH_PASSWORD')}-nao-corresponde`,
  };
});

Given('que possuo um token de autenticação válido', async ({ request, apiState, $testInfo }) => {
  apiState.authToken = await gerarToken(request, 'reservas');
  $testInfo.skip(
    !apiState.authToken,
    'Não foi possível obter um token de autenticação para preparar o cenário — impedimento de ' +
      'execução, não falha de comportamento.',
  );
});

// Diretrizes §3 (Reuso): a reserva do Dado já nasce com primeiro nome e sobrenome
// exclusivos e datas determinadas — uma preparação, várias frases de cenário.
for (const frase of [
  'que existe uma reserva cadastrada',
  'que existe uma reserva cadastrada com um primeiro nome exclusivo',
  'que existe uma reserva cadastrada com um sobrenome exclusivo',
  'que existe uma reserva cadastrada com uma determinada data de check-in',
  'que existe uma reserva cadastrada com uma determinada data de check-out',
]) {
  Given(frase, async ({ request, apiState, $testInfo }) => {
    await cadastrarReservaDoCenario(request, apiState, $testInfo);
  });
}

Given('que existe um ID que não corresponde a nenhuma reserva', async ({ request, apiState, $testInfo }) => {
  urlDe('reservas'); // fora do try: configuração ausente falha com mensagem clara
  let ids: number[] | undefined;
  try {
    ids = await listarIds(request);
  } catch {
    ids = undefined;
  }
  $testInfo.skip(
    !ids,
    'Não foi possível obter a lista de reservas para escolher um ID inexistente — impedimento de ' +
      'execução, não falha de comportamento.',
  );
  apiState.bookingId = Math.max(0, ...ids!) + 1_000_000;
});

Given('que tenho os dados completos e válidos de uma nova reserva', async ({ apiState }) => {
  apiState.novaReserva = dadosDeReserva();
});

Given('que tenho os dados completos e válidos de uma nova reserva em XML', async ({ apiState }) => {
  apiState.novaReserva = dadosDeReserva();
});

Given(
  'que tenho os dados de uma nova reserva com um sobrenome exclusivo e sem o primeiro nome',
  async ({ apiState }) => {
    const { firstname: _semPrimeiroNome, ...dados } = dadosDeReserva();
    apiState.novaReserva = dados;
  },
);

Given(
  'que tenho os dados de uma nova reserva com um sobrenome exclusivo e o preço total em texto',
  async ({ apiState }) => {
    apiState.novaReserva = { ...dadosDeReserva(), totalprice: 'cento e cinquenta' };
  },
);

Given('que desejo confirmar a disponibilidade da API de reservas', async () => {
  // Nenhuma massa é necessária: a verificação de disponibilidade não depende de reserva.
});

// ---------- Quando ----------

When(
  'solicito a geração de um token de autenticação com essas credenciais',
  async ({ request, apiState }) => {
    apiState.response = await request.post(urlDe('reservas', 'auth'), {
      data: apiState.authCredentials,
      headers: { 'Content-Type': 'application/json' },
    });
  },
);

When('solicito a lista de reservas sem filtros', async ({ request, apiState }) => {
  apiState.response = await request.get(urlDe('reservas', 'booking'));
});

const FILTROS: Record<string, (reserva: Booking) => Record<string, string>> = {
  'solicito a lista de reservas filtrando por esse primeiro nome': (r) => ({ firstname: r.firstname }),
  'solicito a lista de reservas filtrando por esse sobrenome': (r) => ({ lastname: r.lastname }),
  'solicito a lista de reservas filtrando pela mesma data de check-in': (r) => ({
    checkin: r.bookingdates.checkin,
  }),
  'solicito a lista de reservas filtrando por uma data de check-in posterior à da reserva': (r) => ({
    checkin: diaSeguinte(r.bookingdates.checkin),
  }),
  'solicito a lista de reservas filtrando pela mesma data de check-out': (r) => ({
    checkout: r.bookingdates.checkout,
  }),
  'solicito a lista de reservas filtrando por uma data de check-out posterior à da reserva': (r) => ({
    checkout: diaSeguinte(r.bookingdates.checkout),
  }),
};

for (const [frase, filtro] of Object.entries(FILTROS)) {
  When(frase, async ({ request, apiState }) => {
    apiState.response = await request.get(urlDe('reservas', 'booking'), {
      params: filtro(apiState.booking!),
    });
  });
}

When('consulto essa reserva pelo seu ID', async ({ request, apiState }) => {
  apiState.response = await request.get(urlDe('reservas', `booking/${apiState.bookingId}`), {
    headers: { Accept: 'application/json' },
  });
});

When('consulto a reserva por esse ID', async ({ request, apiState }) => {
  apiState.response = await request.get(urlDe('reservas', `booking/${apiState.bookingId}`), {
    headers: { Accept: 'application/json' },
  });
});

When('consulto essa reserva pelo seu ID solicitando a resposta em XML', async ({ request, apiState }) => {
  apiState.response = await request.get(urlDe('reservas', `booking/${apiState.bookingId}`), {
    headers: { Accept: 'application/xml' },
  });
});

When('solicito a criação da reserva', async ({ request, apiState }) => {
  await criarReserva(request, apiState);
});

When('solicito a criação da reserva enviando os dados em XML', async ({ request, apiState }) => {
  await criarReserva(request, apiState, { xmlNoEnvio: true });
});

When('solicito a criação da reserva pedindo a resposta em XML', async ({ request, apiState }) => {
  await criarReserva(request, apiState, { xmlNaResposta: true });
});

When('atualizo todos os dados dessa reserva informando o token', async ({ request, apiState }) => {
  await enviarAlteracao(request, apiState, 'put', novosDadosDeReserva(), {
    autenticacao: tokenCookieHeaders(apiState.authToken!),
  });
});

When(
  'atualizo todos os dados dessa reserva autenticando com credencial Basic',
  async ({ request, apiState }) => {
    await enviarAlteracao(request, apiState, 'put', novosDadosDeReserva(), {
      autenticacao: basicAuthHeaders(apiState.authCredentials!),
    });
  },
);

When(
  'tento atualizar todos os dados dessa reserva sem informar autenticação',
  async ({ request, apiState }) => {
    await enviarAlteracao(request, apiState, 'put', novosDadosDeReserva(), {});
  },
);

When(
  'atualizo essa reserva informando o token, mas sem o primeiro nome',
  async ({ request, apiState }) => {
    const { firstname: _semPrimeiroNome, ...dados } = novosDadosDeReserva();
    await enviarAlteracao(request, apiState, 'put', dados, {
      autenticacao: tokenCookieHeaders(apiState.authToken!),
    });
  },
);

When(
  'atualizo todos os dados dessa reserva enviando os novos dados em XML e informando o token',
  async ({ request, apiState }) => {
    await enviarAlteracao(request, apiState, 'put', novosDadosDeReserva(), {
      autenticacao: tokenCookieHeaders(apiState.authToken!),
      xmlNoEnvio: true,
    });
  },
);

When(
  'atualizo todos os dados dessa reserva informando o token e pedindo a resposta em XML',
  async ({ request, apiState }) => {
    await enviarAlteracao(request, apiState, 'put', novosDadosDeReserva(), {
      autenticacao: tokenCookieHeaders(apiState.authToken!),
      xmlNaResposta: true,
    });
  },
);

When(
  'atualizo somente o primeiro nome e o sobrenome dessa reserva informando o token',
  async ({ request, apiState }) => {
    const { firstname, lastname } = novosDadosDeReserva();
    await enviarAlteracao(request, apiState, 'patch', { firstname, lastname }, {
      autenticacao: tokenCookieHeaders(apiState.authToken!),
    });
  },
);

When(
  'atualizo somente as necessidades adicionais dessa reserva autenticando com credencial Basic',
  async ({ request, apiState }) => {
    await enviarAlteracao(request, apiState, 'patch', { additionalneeds: 'Jantar' }, {
      autenticacao: basicAuthHeaders(apiState.authCredentials!),
    });
  },
);

When(
  'tento atualizar somente o primeiro nome dessa reserva sem informar autenticação',
  async ({ request, apiState }) => {
    await enviarAlteracao(request, apiState, 'patch', { firstname: novosDadosDeReserva().firstname }, {});
  },
);

When(
  'atualizo somente o primeiro nome dessa reserva enviando o dado em XML e informando o token',
  async ({ request, apiState }) => {
    await enviarAlteracao(request, apiState, 'patch', { firstname: novosDadosDeReserva().firstname }, {
      autenticacao: tokenCookieHeaders(apiState.authToken!),
      xmlNoEnvio: true,
    });
  },
);

When(
  'atualizo somente o primeiro nome dessa reserva informando o token e pedindo a resposta em XML',
  async ({ request, apiState }) => {
    await enviarAlteracao(request, apiState, 'patch', { firstname: novosDadosDeReserva().firstname }, {
      autenticacao: tokenCookieHeaders(apiState.authToken!),
      xmlNaResposta: true,
    });
  },
);

When('excluo essa reserva informando o token', async ({ request, apiState }) => {
  await excluirReserva(request, apiState, tokenCookieHeaders(apiState.authToken!));
});

When('excluo essa reserva autenticando com credencial Basic', async ({ request, apiState }) => {
  await excluirReserva(request, apiState, basicAuthHeaders(apiState.authCredentials!));
});

When('tento excluir essa reserva sem informar autenticação', async ({ request, apiState }) => {
  await excluirReserva(request, apiState, {});
});

When('faço a verificação de disponibilidade', async ({ request, apiState }) => {
  apiState.response = await request.get(urlDe('reservas', 'ping'));
});

// ---------- Então ----------

Then('a resposta tem status {int}', async ({ apiState }, status: number) => {
  expect(apiState.response!.status()).toBe(status);
});

Then('um token de autenticação é retornado', async ({ apiState }) => {
  const corpo = await apiState.response!.json();
  expect(corpo.token).toEqual(expect.stringMatching(/\S/));
});

Then('nenhum token de autenticação é retornado', async ({ apiState }) => {
  const corpo = jsonOuIndefinido(await apiState.response!.text()) as { token?: unknown } | undefined;
  expect(corpo?.token).toBeUndefined();
});

Then('a lista contém o ID dessa reserva', async ({ apiState }) => {
  expect(await idsDaResposta(apiState.response!)).toContain(apiState.bookingId);
});

Then('a lista não contém o ID dessa reserva', async ({ apiState }) => {
  expect(await idsDaResposta(apiState.response!)).not.toContain(apiState.bookingId);
});

for (const [frase, campo] of [
  ['todas as reservas retornadas possuem esse primeiro nome', 'firstname'],
  ['todas as reservas retornadas possuem esse sobrenome', 'lastname'],
] as const) {
  Then(frase, async ({ request, apiState }) => {
    const ids = await idsDaResposta(apiState.response!);
    const valores = await Promise.all(
      ids.map(async (id) => ((await consultarReserva(request, id)) as Booking)[campo]),
    );
    expect(valores).toEqual(ids.map(() => apiState.booking![campo]));
  });
}

Then(
  'a reserva retornada contém o primeiro nome, o sobrenome, o preço total, a indicação de depósito pago, as datas de check-in e check-out e as necessidades adicionais cadastradas',
  async ({ apiState }) => {
    expect(await apiState.response!.json()).toEqual(apiState.booking);
  },
);

Then('os dados cadastrados da reserva são retornados em XML', async ({ apiState }) => {
  const xml = await esperarXml(apiState.response!);
  expect(reservaDoXml(xml)).toEqual(apiState.booking);
});

Then('nenhum dado de reserva é retornado', async ({ apiState }) => {
  const corpo = jsonOuIndefinido(await apiState.response!.text());
  const camposRetornados =
    corpo !== null && typeof corpo === 'object'
      ? CAMPOS_DA_RESERVA.filter((campo) => campo in corpo)
      : [];
  expect(camposRetornados).toEqual([]);
});

Then('um ID é gerado para a reserva', async ({ apiState }) => {
  const { bookingid } = await apiState.response!.json();
  expect(bookingid).toEqual(expect.any(Number));
  expect(bookingid).toBeGreaterThan(0);
});

Then('a reserva retornada contém exatamente os dados enviados', async ({ apiState }) => {
  const { booking } = await apiState.response!.json();
  expect(booking).toEqual(apiState.novaReserva);
});

Then('a consulta da reserva criada retorna os dados enviados', async ({ request, apiState }) => {
  const { bookingid } = await apiState.response!.json();
  expect(await consultarReserva(request, bookingid)).toEqual(apiState.novaReserva);
});

Then('o ID gerado e os dados da reserva são retornados em XML', async ({ apiState }) => {
  const xml = await esperarXml(apiState.response!);
  expect(xml).toMatch(/<created-booking>\s*<bookingid>[1-9]\d*<\/bookingid>/);
  expect(reservaDoXml(xml)).toEqual(apiState.novaReserva);
});

Then(
  'a lista de reservas filtrada por esse sobrenome não contém nenhuma reserva',
  async ({ request, apiState }) => {
    const lastname = apiState.novaReserva!.lastname as string;
    expect(await listarIds(request, { lastname })).toEqual([]);
  },
);

Then('a reserva retornada contém exatamente os novos dados', async ({ apiState }) => {
  expect(await apiState.response!.json()).toEqual(apiState.alteracoes);
});

Then('a consulta da reserva retorna os dados originais', async ({ request, apiState }) => {
  expect(await consultarReserva(request, apiState.bookingId!)).toEqual(apiState.booking);
});

Then('a consulta da reserva retorna os novos dados', async ({ request, apiState }) => {
  expect(await consultarReserva(request, apiState.bookingId!)).toEqual(apiState.alteracoes);
});

Then('os novos dados da reserva são retornados em XML', async ({ apiState }) => {
  const xml = await esperarXml(apiState.response!);
  expect(reservaDoXml(xml)).toEqual(apiState.alteracoes);
});

Then('a reserva retornada contém o novo primeiro nome e o novo sobrenome', async ({ apiState }) => {
  const { firstname, lastname } = apiState.alteracoes!;
  expect(await apiState.response!.json()).toMatchObject({ firstname, lastname });
});

Then('a reserva retornada contém as novas necessidades adicionais', async ({ apiState }) => {
  const { additionalneeds } = apiState.alteracoes!;
  expect(await apiState.response!.json()).toMatchObject({ additionalneeds });
});

Then('a consulta da reserva retorna o novo primeiro nome', async ({ request, apiState }) => {
  const { firstname } = apiState.alteracoes!;
  expect(await consultarReserva(request, apiState.bookingId!)).toMatchObject({ firstname });
});

Then('os demais dados da reserva permanecem iguais aos originais', async ({ request, apiState }) => {
  expect(await consultarReserva(request, apiState.bookingId!)).toEqual({
    ...apiState.booking,
    ...apiState.alteracoes,
  });
});

Then(
  'a reserva retornada em XML contém o novo primeiro nome e os demais dados originais',
  async ({ apiState }) => {
    const xml = await esperarXml(apiState.response!);
    expect(reservaDoXml(xml)).toEqual({ ...apiState.booking, ...apiState.alteracoes });
  },
);

Then('a lista de reservas não contém mais o ID dessa reserva', async ({ request, apiState }) => {
  expect(await listarIds(request)).not.toContain(apiState.bookingId);
});

Then('a lista de reservas continua contendo o ID dessa reserva', async ({ request, apiState }) => {
  expect(await listarIds(request)).toContain(apiState.bookingId);
});
