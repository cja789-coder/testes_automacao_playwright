import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import type { RowDataPacket } from 'mysql2/promise';
import { urlDe } from '../config/ambiente';
import { testComBanco } from '../support/db/db-client';

/** Produto gravado no banco, reaproveitado só para leitura (não é registrado para limpeza). */
type ProdutoGravado = { id: number; name: string; description: string; price: number; categoria: string; marca: string };

/**
 * `test` da trilha Web com as fixtures de banco e o produto do cenário.
 * Exportado para o playwright-bdd achar a instância (Skill `playwright-db-testing`).
 */
export const test = testComBanco.extend<{ produto: { gravado?: ProdutoGravado } }>({
  produto: async ({}, use) => {
    await use({});
  },
});

const { Given, When, Then } = createBdd(test);

Given('que existe um produto cadastrado sem oferta por localização e sem aluguel', async ({ db, produto, $testInfo }) => {
  let encontrados: RowDataPacket[] = [];
  try {
    encontrados = await db.consulta(
      `SELECT p.id, p.name, p.description, p.price, c.name AS categoria, b.name AS marca
         FROM products p
         JOIN categories c ON c.id = p.category_id
         JOIN brands b ON b.id = p.brand_id
        WHERE p.is_location_offer = 0 AND p.is_rental = 0
        ORDER BY p.id
        LIMIT 1`,
    );
  } catch {
    encontrados = [];
  }
  $testInfo.skip(
    encontrados.length === 0,
    'Nenhum produto sem oferta por localização e sem aluguel encontrado — impedimento de execução, não falha de comportamento.',
  );
  produto.gravado = encontrados[0] as ProdutoGravado;
});

When('acesso a página de detalhe desse produto', async ({ page, produto }) => {
  await page.goto(urlDe('produtos', `#/product/${produto.gravado!.id}`));
});

Then(
  'o nome, a descrição, o preço, a categoria e a marca exibidos são os gravados para esse produto',
  async ({ page, produto }) => {
    const gravado = produto.gravado!;
    await expect.soft(page.locator('[data-test="product-name"]')).toHaveText(gravado.name);
    await expect.soft(page.locator('[data-test="product-description"]')).toHaveText(gravado.description ?? '');
    await expect.soft(page.locator('[data-test="unit-price"]')).toHaveText(Number(gravado.price).toFixed(2));
    await expect.soft(page.getByLabel('category', { exact: true })).toHaveText(gravado.categoria);
    await expect.soft(page.getByLabel('brand', { exact: true })).toHaveText(gravado.marca);
  },
);
