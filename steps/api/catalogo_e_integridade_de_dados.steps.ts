import { expect, type APIResponse } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import type { RowDataPacket } from 'mysql2/promise';
import { urlDe } from '../../config/ambiente';
import type { Banco, MassaDeBanco } from '../../support/db/db-client';
import { test as testApi } from './support/api-client';

/** Estado do cenário: marcador único, dados enviados ou gravados e a resposta da API. */
type Catalogo = {
  sufixo: string;
  marca: { id?: number; name: string; slug: string };
  produto: { name: string; brand_id?: number; category_id?: number; product_image_id?: number };
  resposta?: APIResponse;
};

/**
 * `test` da trilha de API (com as fixtures de banco) mais o estado do catálogo.
 * Exportado para o playwright-bdd achar a instância.
 */
export const test = testApi.extend<{ catalogo: Catalogo }>({
  catalogo: async ({}, use) => {
    const sufixo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await use({
      sufixo,
      marca: { name: `QA-${sufixo}`, slug: `qa-${sufixo}` },
      produto: { name: `QA-${sufixo}` },
    });
  },
});

const { Given, When, Then } = createBdd(test);

/** Registros do cenário numa tabela, localizados pelo marcador (`QA-<sufixo>` / `qa-<sufixo>`). */
async function doCenario(db: Banco, tabela: 'brands' | 'products', sufixo: string): Promise<RowDataPacket[]> {
  const colunas = tabela === 'brands' ? 'id, name, slug' : 'id, name, brand_id, category_id';
  const filtro = tabela === 'brands' ? 'name LIKE ? OR slug LIKE ?' : 'name LIKE ? OR name LIKE ?';
  return db.consulta(`SELECT ${colunas} FROM ?? WHERE ${filtro}`, [tabela, `QA-${sufixo}%`, `qa-${sufixo}%`]);
}

/** Registra para a limpeza (Diretrizes §6) o que a aplicação criou neste cenário. */
async function registrarCriados(db: Banco, dbMassa: MassaDeBanco, tabela: 'brands' | 'products', sufixo: string) {
  for (const { id } of await doCenario(db, tabela, sufixo)) dbMassa.registrar(tabela, id);
}

// ---------- Dado ----------

Given('que não existe marca cadastrada com o identificador que vou informar', async ({ db, catalogo, $testInfo }) => {
  let existentes: RowDataPacket[] | undefined;
  try {
    existentes = await doCenario(db, 'brands', catalogo.sufixo);
  } catch {
    existentes = undefined;
  }
  $testInfo.skip(
    existentes === undefined || existentes.length > 0,
    'Não foi possível confirmar a ausência de marca com o identificador do cenário — impedimento de execução, não falha de comportamento.',
  );
});

Given('que existe uma marca gravada', async ({ dbMassa, catalogo, $testInfo }) => {
  try {
    catalogo.marca.id = await dbMassa.inserir('brands', { name: catalogo.marca.name, slug: catalogo.marca.slug });
  } catch {
    catalogo.marca.id = undefined;
  }
  $testInfo.skip(
    catalogo.marca.id === undefined,
    'Não foi possível gravar a marca usada como massa de teste — impedimento de execução, não falha de comportamento.',
  );
});

Given('que existem uma marca e uma categoria cadastradas', async ({ db, catalogo, $testInfo }) => {
  // Reaproveitadas só para leitura (Regra 11): não são registradas para limpeza.
  let referencias: RowDataPacket | undefined;
  try {
    [referencias] = await db.consulta(
      `SELECT (SELECT id FROM brands ORDER BY id LIMIT 1) AS brand_id,
              (SELECT id FROM categories ORDER BY id LIMIT 1) AS category_id,
              (SELECT id FROM product_images ORDER BY id LIMIT 1) AS product_image_id`,
    );
  } catch {
    referencias = undefined;
  }
  $testInfo.skip(
    !referencias?.brand_id || !referencias?.category_id || !referencias?.product_image_id,
    'Marca, categoria ou imagem de produto não encontrada para o cadastro — impedimento de execução, não falha de comportamento.',
  );
  Object.assign(catalogo.produto, {
    brand_id: Number(referencias!.brand_id),
    category_id: Number(referencias!.category_id),
    product_image_id: Number(referencias!.product_image_id),
  });
});

// ---------- Quando ----------

When('cadastro uma marca informando o nome e o identificador', async ({ request, db, dbMassa, catalogo }) => {
  catalogo.resposta = await request.post(urlDe('produtosApi', 'brands'), {
    data: { name: catalogo.marca.name, slug: catalogo.marca.slug },
  });
  await registrarCriados(db, dbMassa, 'brands', catalogo.sufixo);
});

When('consulto essa marca', async ({ request, catalogo }) => {
  catalogo.resposta = await request.get(urlDe('produtosApi', `brands/${catalogo.marca.id}`));
});

When('cadastro um produto informando essa marca e essa categoria', async ({ request, db, dbMassa, catalogo }) => {
  catalogo.resposta = await request.post(urlDe('produtosApi', 'products'), {
    data: {
      name: catalogo.produto.name,
      description: 'Produto de teste automatizado',
      price: 9.99,
      brand_id: catalogo.produto.brand_id,
      category_id: catalogo.produto.category_id,
      product_image_id: catalogo.produto.product_image_id,
      is_location_offer: 0,
      is_rental: 0,
    },
  });
  await registrarCriados(db, dbMassa, 'products', catalogo.sufixo);
});

// ---------- Então ----------

Then('a marca é gravada com o nome e o identificador informados', async ({ db, catalogo }) => {
  const gravadas = await doCenario(db, 'brands', catalogo.sufixo);
  expect(gravadas.map(({ name, slug }) => ({ name, slug }))).toEqual([
    { name: catalogo.marca.name, slug: catalogo.marca.slug },
  ]);
});

Then('a marca retornada tem o nome e o identificador gravados', async ({ db, catalogo }) => {
  const [gravada] = await db.consulta('SELECT id, name, slug FROM brands WHERE id = ?', [catalogo.marca.id]);
  expect(catalogo.resposta!.status()).toBe(200);
  expect(await catalogo.resposta!.json()).toEqual(
    expect.objectContaining({ id: Number(gravada.id), name: gravada.name, slug: gravada.slug }),
  );
});

Then('o produto é gravado ligado a essa marca e a essa categoria', async ({ db, catalogo }) => {
  const gravados = await doCenario(db, 'products', catalogo.sufixo);
  expect(gravados.map((p) => ({ brand_id: Number(p.brand_id), category_id: Number(p.category_id) }))).toEqual([
    { brand_id: catalogo.produto.brand_id, category_id: catalogo.produto.category_id },
  ]);
});
