import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import type { RowDataPacket } from 'mysql2/promise';
import { testComBanco, type MassaDeBanco } from '../../support/db/db-client';

/** Estado do cenário: marcador único, massa e o resultado da gravação tentada. */
type Integridade = {
  sufixo: string;
  email: string;
  productId?: number;
  invoiceId?: number;
  /** Erro devolvido pelo banco na gravação tentada (ausente se o banco aceitou). */
  erro?: { code?: string; message: string };
  /** Código de erro do MariaDB que corresponde à restrição verificada no cenário. */
  restricaoEsperada?: string;
};

/** Conta mínima válida (colunas obrigatórias de `users`), com o e-mail do cenário. */
function conta(sufixo: string, email: string): Record<string, unknown> {
  return {
    first_name: 'QA',
    last_name: `QA-${sufixo}`.slice(0, 20),
    address: 'Rua de Teste 1',
    city: 'Lisboa',
    country: 'PT',
    dob: '1990-01-01',
    email,
    role: 'user',
  };
}

/** `test` da trilha `db` com o estado do cenário. Exportado para o playwright-bdd achar a instância. */
export const test = testComBanco.extend<{ integridade: Integridade }>({
  integridade: async ({}, use) => {
    const sufixo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await use({ sufixo, email: `qa.${sufixo}@exemplo.test` });
  },
});

const { Given, When, Then } = createBdd(test);

// ---------- Dado ----------

Given('que já existe uma conta com um determinado e-mail', async ({ dbMassa, integridade, $testInfo }) => {
  let id: number | undefined;
  try {
    id = await dbMassa.inserir('users', conta(integridade.sufixo, integridade.email));
  } catch {
    id = undefined;
  }
  $testInfo.skip(
    id === undefined,
    'Não foi possível gravar a conta usada como massa de teste — impedimento de execução, não falha de comportamento.',
  );
});

Given('que existe um produto cadastrado e não existe a fatura indicada', async ({ db, integridade, $testInfo }) => {
  // Produto reaproveitado só para leitura; a fatura indicada é um id que o cenário confirma não existir.
  const invoiceId = 9_000_000_000 + Math.floor(Math.random() * 1_000_000);
  let produto: RowDataPacket | undefined;
  let faturas: RowDataPacket[] | undefined;
  try {
    [produto] = await db.consulta('SELECT id FROM products ORDER BY id LIMIT 1');
    faturas = await db.consulta('SELECT id FROM invoices WHERE id = ?', [invoiceId]);
  } catch {
    faturas = undefined;
  }
  $testInfo.skip(
    !produto || faturas === undefined || faturas.length > 0,
    'Não foi possível obter um produto existente e uma fatura inexistente — impedimento de execução, não falha de comportamento.',
  );
  integridade.productId = Number(produto!.id);
  integridade.invoiceId = invoiceId;
});

// ---------- Quando ----------

/** Tenta a gravação numa transação (desfeita ao final com `LIMPEZA_MASSA=sim`) e guarda o erro do banco. */
async function tentarGravar(
  dbMassa: MassaDeBanco,
  tabela: string,
  dados: Record<string, unknown>,
): Promise<Integridade['erro']> {
  return dbMassa.emTransacao(async (tx) => {
    try {
      await tx.inserir(tabela, dados);
      return undefined;
    } catch (e) {
      const { code, message } = e as { code?: string; message: string };
      return { code, message };
    }
  });
}

When('uma segunda conta com o mesmo e-mail é gravada diretamente no banco', async ({ dbMassa, integridade }) => {
  integridade.restricaoEsperada = 'ER_DUP_ENTRY';
  integridade.erro = await tentarGravar(dbMassa, 'users', conta(integridade.sufixo, integridade.email));
});

When(
  'um item de fatura desse produto, ligado a essa fatura, é gravado diretamente no banco',
  async ({ dbMassa, integridade }) => {
    integridade.restricaoEsperada = 'ER_NO_REFERENCED_ROW_2';
    integridade.erro = await tentarGravar(dbMassa, 'invoice_items', {
      invoice_id: integridade.invoiceId,
      product_id: integridade.productId,
      unit_price: 1.0,
      quantity: 1,
    });
  },
);

// ---------- Então ----------

Then('a gravação é recusada', async ({ integridade }) => {
  expect(integridade.erro, 'o banco aceitou a gravação').toBeDefined();
  expect(integridade.erro!.code, integridade.erro!.message).toBe(integridade.restricaoEsperada);
});

Then('continua existindo uma única conta com esse e-mail', async ({ db, integridade }) => {
  expect(await db.consulta('SELECT id FROM users WHERE email = ?', [integridade.email])).toHaveLength(1);
});

Then('nenhum item é gravado para essa fatura', async ({ db, integridade }) => {
  expect(await db.consulta('SELECT id FROM invoice_items WHERE invoice_id = ?', [integridade.invoiceId])).toHaveLength(0);
});
