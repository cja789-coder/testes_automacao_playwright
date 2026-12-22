---
name: playwright-db-testing
description: Use para explorar o banco de dados (MariaDB/MySQL) de uma aplicação testada e para escrever ou ajustar steps que leem, preparam massa ou verificam persistência no banco — trilha `db` ou step de cenário Web/API que consulta o banco.
allowed-tools: Bash(node scripts/db-consulta.mjs:*)
---

# Testes de banco de dados

`docs/ESTRATEGIA_TESTES_BANCO_DE_DADOS.md` é registro de decisões para pessoas; leia só quando o usuário pedir para implementar uma fase da estratégia.

## Regras

1. **Somente leitura por padrão.** Explorar é sempre leitura, e só pelo script (abaixo). Escrita (INSERT/UPDATE/DELETE) só num step de cenário que a exige; antes de escrevê-la, leia `references/escrita-e-isolamento.md`. Nunca DDL, `TRUNCATE`, reset ou `docker exec` por iniciativa própria.
2. **Conexão só por ambiente** (Regra 7): `bancoDe(app, modo)` de `config/banco.ts` lê `PRODUTOS_DB_*` e aplica a política versionada (`config/banco-politica.json`). Nunca escreva host, usuário ou senha no código, no comando ou no relatório.
3. **Fixture, não conexão avulsa**: use `db` (leitura) e `dbMassa` (escrita) de `support/db/db-client.ts`. Não abra conexão dentro do step. Onde já estão disponíveis:
   - trilha `db` (`steps/db/**`): `createBdd(testComBanco)`;
   - trilha de API: o `test` de `steps/api/support/api-client.ts` já as inclui;
   - trilha Web: o arquivo de steps usa `createBdd(testComBanco)`, e `support/db/db-client.ts` entra nos `steps` de `defineBddConfig` (o playwright-bdd só acha o `test` dentro do glob de steps).
4. **Queries parametrizadas** (`?`; `??` para identificador, só com `query()`), nunca concatenação.
5. **Verifique só a própria massa**: filtre pelo id registrado ou pelo marcador do cenário (`qa.<sufixo>@exemplo.test`, prefixo `QA-`). Nunca verifique ID de auto-increment nem `COUNT(*)` global.
6. **Assíncrono** (fila `jobs`, cron): `await expect.poll(() => consulta(...)).toBe(...)`; nunca `waitForTimeout`. Data/hora: compare com a tolerância e o fuso definidos no plano do caso.
7. **Impedimento × falha** (Diretrizes §13):
   - variável ausente ou trava violada → falha com mensagem de configuração (fora do `try`);
   - banco inacessível ou `DATABASE()` diferente do esperado → a fixture `db` falha o cenário com a anotação `impedimento-ambiente` e mensagem "Impedimento de ambiente: ..." (nunca `skip`);
   - massa não obtida no `Dado` com o banco disponível → `$testInfo.skip(true, motivo)` (Regra 10);
   - divergência no `Então` → `expect` normal.
8. **Evidência**: automática. Cada `db.consulta` anexa ao relatório a query, os parâmetros e até 50 linhas, com `password` e `payment_*` mascarados.
9. **Tag `@db` automática** (exceção do §9 das Diretrizes): todo cenário que acessa o banco, de qualquer trilha, recebe `@db` sem pedido. `@db-escrita` está reservada; não a use.
10. **Requisito ≠ schema**: o schema prova integridade, não regra de negócio. Não derive resultado esperado do código ou dos dados da `with-bugs` (Regra 2).

## Exploração econômica (poucos tokens)

Use só o script do projeto, pela ferramenta Bash. Ele é somente leitura por construção, lê o `.env.<ambiente>` e imprime TSV com limite de linhas:

```
node scripts/db-consulta.mjs --env local --app produtos "SELECT id,email,role FROM users LIMIT 5" "SELECT COUNT(*) FROM products WHERE stock = 0"
```

Economia:
- Sempre `LIMIT` e só as colunas necessárias; nunca `SELECT *` em tabela grande.
- Estrutura: consulte `information_schema` filtrando a tabela, não `SHOW CREATE TABLE` de tudo. Consultas prontas em `references/consultas-exploracao.md`.
- Várias consultas numa chamada, como argumentos separados (nunca juntas com `;`).
- Não repita a exploração de algo já registrado no plano ou na estratégia.

## Do SQL para o step

- `Dado` (massa): reutilize o registro existente que atende à condição e que o cenário só lê. Se o cenário altera ou consome o registro, crie o seu com `dbMassa.inserir(tabela, dados)`, que registra o `insertId`. O que a aplicação criar entra com `dbMassa.registrar(tabela, id)`. Sem canal → `skip` (Regra 10).
- `Quando`: age pela UI ou pela API; banco puro só nos cenários da trilha `db` (restrições, contrato do schema).
- `Então`: `const [linha] = await db.consulta('SELECT ... WHERE email = ?', [email]); expect(linha).toEqual(expect.objectContaining({...}))`.
- Restrição esperada (FK, UNIQUE, ENUM), sempre pela conexão da transação: `await dbMassa.emTransacao(async (tx) => { await expect(tx.executar(...)).rejects.toThrow(/Duplicate entry|foreign key|Data truncated/); })`.
- Validação: `npx bddgen`; execute só o que o usuário pedir (Regra 5), com `--project=db` ou a trilha do cenário híbrido e `TEST_ENV` do ambiente que tem banco.
