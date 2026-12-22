import { expect, type Page, type TestInfo } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import type { RowDataPacket } from 'mysql2/promise';
import { urlDe } from '../config/ambiente';
import { testComBanco, type Banco, type MassaDeBanco } from '../support/db/db-client';

/** Dados que o cadastro informa e que o banco deve gravar (colunas de `users`). */
type DadosDoCliente = {
  first_name: string;
  last_name: string;
  dob: string;
  address: string;
  postcode: string;
  city: string;
  state: string;
  country: string;
  phone: string;
};

/** Estado por cenário: os dados informados e o e-mail com o marcador único do cenário. */
type Cadastro = { sufixo: string; email: string; dados: DadosDoCliente };

/**
 * `test` da trilha Web com as fixtures de banco (`db`, `dbMassa`) e o estado do cadastro.
 * Exportado para o playwright-bdd achar a instância (Skill `playwright-db-testing`).
 */
export const test = testComBanco.extend<{ cadastro: Cadastro }>({
  cadastro: async ({}, use) => {
    const sufixo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await use({ sufixo, email: `qa.${sufixo}@exemplo.test`, dados: dadosDoCliente() });
  },
});

const { Given, When, Then } = createBdd(test);

const SENHA = 'Senha@Forte123';
const TEMPO_DO_CADASTRO = 10_000;

function dadosDoCliente(): DadosDoCliente {
  return {
    first_name: 'Ana',
    last_name: 'Souza',
    dob: '1990-05-17',
    address: 'Rua das Flores 10',
    postcode: '12345',
    city: 'Lisboa',
    state: 'Lisboa',
    country: 'PT',
    phone: '912345678',
  };
}

/**
 * E-mail válido pela RFC com o tamanho pedido: parte local de até 64 caracteres, rótulos
 * de domínio de até 63, terminando no domínio reservado `exemplo.test`. A parte local
 * começa com o marcador do cenário (`qa.<sufixo>`), usado para localizar a conta.
 */
function emailComTamanho(sufixo: string, tamanho: number): string {
  const local = `qa.${sufixo}.${'x'.repeat(64)}`.slice(0, 64);
  const rotulos: string[] = [];
  let restante = tamanho - local.length - 1 - 'exemplo.test'.length;
  while (restante > 0) {
    const rotulo = Math.min(63, restante - 1);
    rotulos.push('d'.repeat(rotulo));
    restante -= rotulo + 1;
  }
  return `${local}@${[...rotulos, 'exemplo.test'].join('.')}`;
}

/** Contas do cenário, localizadas pelo marcador (inclusive se o e-mail for gravado cortado). */
async function contasDoCenario(db: Banco, sufixo: string): Promise<RowDataPacket[]> {
  return db.consulta('SELECT id, email FROM users WHERE email LIKE ?', [`qa.${sufixo}%`]);
}

/** Registra para a limpeza (Diretrizes §6) as contas que a aplicação criou neste cenário. */
async function registrarContasDoCenario(db: Banco, dbMassa: MassaDeBanco, sufixo: string): Promise<RowDataPacket[]> {
  const contas = await contasDoCenario(db, sufixo);
  for (const { id } of contas) dbMassa.registrar('users', id);
  return contas;
}

/** `Dado` de massa: confirma a ausência da conta sem asserção própria; se houver, é impedimento (Regra 10). */
async function garantirAusenciaDeConta(db: Banco, sufixo: string, testInfo: TestInfo): Promise<void> {
  let existentes: RowDataPacket[] | undefined;
  try {
    existentes = await contasDoCenario(db, sufixo);
  } catch {
    existentes = undefined;
  }
  testInfo.skip(
    existentes === undefined || existentes.length > 0,
    'Não foi possível confirmar a ausência de conta com o e-mail do cenário — impedimento de execução, não falha de comportamento.',
  );
}

/** Preenche e envia o formulário de cadastro e aguarda a resposta da aplicação, quando houver envio. */
async function cadastrar(page: Page, { email, dados }: Cadastro): Promise<void> {
  await page.goto(urlDe('produtos', '#/auth/register'));
  await page.getByPlaceholder('Your first name *').fill(dados.first_name);
  await page.getByPlaceholder('Your last name *').fill(dados.last_name);
  await page.getByPlaceholder('YYYY-MM-DD').fill(dados.dob);
  await page.getByPlaceholder('Your address *').fill(dados.address);
  await page.getByPlaceholder('Your postcode *').fill(dados.postcode);
  await page.getByPlaceholder('Your city *').fill(dados.city);
  await page.getByPlaceholder('Your state *').fill(dados.state);
  // Única caixa de seleção do formulário (país). Os rótulos de estado e país estão trocados na with-bugs.
  await page.locator('form').getByRole('combobox').selectOption(dados.country);
  await page.getByPlaceholder('Your phone *').fill(dados.phone);
  await page.getByPlaceholder('Your e-mail *').fill(email);
  await page.locator('app-password-input').getByPlaceholder('Your password *').fill(SENHA);

  const resposta = page
    .waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/users/register'), {
      timeout: TEMPO_DO_CADASTRO,
    })
    .catch(() => undefined); // sem envio (formulário recusado na tela): o `Então` verifica o banco
  await page.getByRole('button', { name: 'Register' }).click();
  await resposta;
}

// ---------- Dado ----------

Given('que não existe conta cadastrada com o e-mail que vou informar', async ({ db, cadastro, $testInfo }) => {
  await garantirAusenciaDeConta(db, cadastro.sufixo, $testInfo);
});

Given(
  'que não existe conta cadastrada com um e-mail válido de 254 caracteres',
  async ({ db, cadastro, $testInfo }) => {
    cadastro.email = emailComTamanho(cadastro.sufixo, 254);
    await garantirAusenciaDeConta(db, cadastro.sufixo, $testInfo);
  },
);

Given('que não existe conta cadastrada com um e-mail de 257 caracteres', async ({ db, cadastro, $testInfo }) => {
  cadastro.email = emailComTamanho(cadastro.sufixo, 257);
  await garantirAusenciaDeConta(db, cadastro.sufixo, $testInfo);
});

Given('que já existe uma conta cadastrada com um determinado e-mail', async ({ dbMassa, cadastro, $testInfo }) => {
  let id: number | undefined;
  try {
    id = await dbMassa.inserir('users', { ...cadastro.dados, email: cadastro.email, role: 'user' });
  } catch {
    id = undefined;
  }
  $testInfo.skip(
    id === undefined,
    'Não foi possível cadastrar a conta usada como massa de teste — impedimento de execução, não falha de comportamento.',
  );
});

// ---------- Quando ----------

for (const texto of [
  'faço o cadastro informando todos os dados válidos',
  'faço o cadastro informando esse e-mail e os demais dados válidos',
  'tento fazer o cadastro informando esse e-mail e os demais dados válidos',
  'tento fazer um novo cadastro com o mesmo e-mail e os demais dados válidos',
]) {
  When(texto, async ({ page, db, dbMassa, cadastro }) => {
    await cadastrar(page, cadastro);
    await registrarContasDoCenario(db, dbMassa, cadastro.sufixo);
  });
}

// ---------- Então ----------

/** Aguarda a conta do cenário aparecer no banco (gravação pela aplicação) e a registra para a limpeza. */
async function contaCriada(db: Banco, dbMassa: MassaDeBanco, sufixo: string): Promise<RowDataPacket | undefined> {
  await expect
    .poll(async () => (await registrarContasDoCenario(db, dbMassa, sufixo)).length, { timeout: TEMPO_DO_CADASTRO })
    .toBeGreaterThan(0);
  return (await contasDoCenario(db, sufixo))[0];
}

Then('a conta é criada com esse e-mail', async ({ db, dbMassa, cadastro }) => {
  const conta = await contaCriada(db, dbMassa, cadastro.sufixo);
  expect(conta?.email).toBe(cadastro.email);
});

Then(
  'a conta gravada contém exatamente o nome, o sobrenome, a data de nascimento, a rua, o código postal, a cidade, o estado, o país e o telefone informados',
  async ({ db, cadastro }) => {
    const colunas = Object.keys(cadastro.dados);
    const [conta] = await db.consulta(`SELECT ${colunas.map(() => '??').join(', ')} FROM users WHERE email = ?`, [
      ...colunas,
      cadastro.email,
    ]);
    expect(conta).toEqual(cadastro.dados);
  },
);

Then('a conta é criada com o e-mail completo, com os 254 caracteres informados', async ({ db, dbMassa, cadastro }) => {
  const conta = await contaCriada(db, dbMassa, cadastro.sufixo);
  expect(conta?.email).toBe(cadastro.email);
  expect(String(conta?.email).length).toBe(254);
});

Then('nenhuma conta é criada com esse e-mail', async ({ db, dbMassa, cadastro }) => {
  expect(await registrarContasDoCenario(db, dbMassa, cadastro.sufixo)).toHaveLength(0);
});

Then('a mensagem {string} é exibida', async ({ page }, mensagem: string) => {
  await expect(page.getByText(mensagem, { exact: true })).toBeVisible();
});

Then('continua existindo uma única conta com esse e-mail', async ({ db, dbMassa, cadastro }) => {
  expect(await registrarContasDoCenario(db, dbMassa, cadastro.sufixo)).toHaveLength(1);
});
