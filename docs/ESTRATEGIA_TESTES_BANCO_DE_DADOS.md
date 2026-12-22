# Estratégia de Testes de Banco de Dados

Planejamento da trilha de banco de dados (MariaDB do Practice Software Testing local). Este documento guarda **decisões e justificativas** e antecede a implementação. As regras de uso ficam na Skill `playwright-db-testing` e nas Diretrizes (§6, §9, §13), sem repetição aqui (§15).

## 1. Contexto levantado

| Item | Valor |
|---|---|
| Aplicação | Practice Software Testing local (`SPRINT=sprint5-with-bugs`, Docker Compose `pst`) |
| Loja / API / phpMyAdmin | `localhost:4200` / `localhost:8091` / `localhost:8080` |
| Banco | MariaDB 10.6.11, `localhost:3306`, base `toolshop`, contêiner `pst-mariadb-1` |
| Usuários do banco hoje | `root` (tudo) e `user` (`ALL` em `toolshop.*`) |
| Tabelas | `brands`, `categories`, `contact_requests`, `contact_request_replies`, `favorites`, `invoices`, `invoice_items`, `jobs`, `migrations`, `products`, `product_images`, `users` |
| Chaves estrangeiras | 11, todas com `ON DELETE RESTRICT`: a limpeza apaga os dependentes antes dos principais |
| Restrições relevantes | `users.email` UNIQUE; `invoices.status` ENUM (5 valores, padrão `AWAITING_FULFILLMENT`); `products.co2_rating` ENUM A–E; `users.enabled` padrão 1; `failed_login_attempts` padrão 0 |
| Reset oficial | `docker compose exec laravel-api php artisan migrate:fresh --seed --force` (`init-data.sh`) |

O site público (`with-bugs.practicesoftwaretesting.com`) não dá acesso ao banco. Os cenários que usam banco só rodam no ambiente local (`TEST_ENV=local`) ou em outro ambiente que você controle.

## 2. O que testar no banco

O banco entra nos testes de três formas. Cada cenário usa só a que precisa.

| Papel | Uso | Exemplo |
|---|---|---|
| **Oráculo de verificação** (híbrido) | A ação acontece pela loja ou pela API; o banco confirma o que foi gravado | Cadastro de cliente grava `role='user'`, `enabled=1` e a senha com hash |
| **Canal de massa** | O `Dado` cria no banco a massa que a loja e a API não conseguem criar (Regras 10 e 11) | Produto com `stock = 0` para verificar "fora de estoque" na loja |
| **Objeto de teste** (só banco, sem UI e sem API) | Restrições, integridade e contrato do schema | Excluir uma marca que tem produtos é recusado (FK `RESTRICT`) |

### Categorias de cobertura

As categorias mostram onde o banco tem risco. Elas **não** são casos aprovados: cada funcionalidade passa pela Skill `playwright-test-planning`, com a origem das regras definida, antes de virar um `.feature`.

| Cat. | Categoria | Risco coberto | Candidatos (dependem de requisito) | Técnica |
|---|---|---|---|---|
| A | Persistência ponta a ponta | A loja ou a API confirma a operação, mas o registro não é gravado ou é gravado errado | Cadastro de cliente → `users`; checkout → `invoices` + `invoice_items` com `total` = soma dos itens; mensagem de contato → `contact_requests`; favorito → `favorites` | Casos de uso |
| B | Integridade e restrições | Dados inválidos ou órfãos aceitos | E-mail duplicado recusado; status fora do ENUM recusado; NOT NULL; exclusão de principal com dependentes recusada | Particionamento, valor-limite |
| C | Estado e transição | O status ou o contador não muda como a regra diz | `failed_login_attempts` aumenta a cada login inválido; bloqueio (`enabled=0`); transições de `invoices.status` | Transição de estados |
| D | Segurança de dados | Senha ou dados sensíveis gravados em claro | `users.password` com hash bcrypt, nunca igual à senha digitada | Baseado em risco |
| E | Contrato do schema | Mudança de estrutura não planejada (por exemplo, outra versão da loja subiu) quebra os testes de forma confusa | Comparar tabelas, colunas, tipos, nulidade, índices e FKs com a linha de base aprovada (§5) | Regressão |
| F | Atomicidade | Uma falha no meio da operação deixa dados pela metade | Checkout recusado não deixa `invoice` sem itens | Negativo |

Prioridade: **A e D** (fluxo principal e segurança), depois **B e C**, por último **F** e **E**.

## 3. Arquitetura

### 3.1 Driver

`mysql2/promise` é a única dependência nova. O Playwright não traz cliente de banco, e o `mysql2` atende MariaDB, tem pool de conexões e queries parametrizadas. Não usar ORM nem query builder: seria uma segunda camada de abstração, o que vai contra o §2 das Diretrizes. `multipleStatements` fica desligado, para reduzir o risco de injeção.

### 3.2 Estrutura

```
config/banco-politica.json  política versionada (§4.1), lida pelos testes e pelos scripts (JSON: o Node puro não carrega os .ts do projeto)
config/banco.ts             bancoDe(app, modo): lê PRODUTOS_DB_* e aplica as travas estáticas da política
support/db/
  db-client.ts              fixtures `db` (pool por worker, verificação de ambiente) e `dbMassa` (registro e limpeza)
  limpeza.ts                ordem de exclusão respeitando as FKs (dependentes → principais)
features/db/**/*.feature    cenários só de banco (categorias B e E)
steps/db/**/*.steps.ts      steps da trilha db
scripts/db-consulta.mjs     consulta de exploração, somente leitura por construção (§3.4)
scripts/db-usuarios.mjs     cria qa_leitura e qa_escrita (com PRODUTOS_DB_ADMIN_*, sob demanda; idempotente)
scripts/db-reset.mjs        reset sob demanda, bloqueado fora dos ambientes liberados
```

- `support/db/` fica **fora** de `steps/**`, para não ser carregado como step pelas trilhas. Cada trilha junta as fixtures ao seu `test` com `mergeTests`, e os cenários híbridos Web e API reaproveitam a mesma fixture.
- Novo project `db` em `playwright.config.ts`, sem navegador e no mesmo formato do `api` (`defineBddProject`, saída em `.features-gen/db`). O glob de steps dele inclui `support/db/db-client.ts`: o playwright-bdd só acha o `test` com as fixtures dentro desse glob (recomendação da própria ferramenta, no lugar de `importTestFrom`). Um arquivo de steps Web que use o banco exige o mesmo na configuração da Web.
- A trilha Web passa a excluir `!features/db/**` e `!steps/db/**` nos globs, como já faz com `api`. Sem isso, os cenários de banco rodariam também em chromium, firefox e webkit.
- Os cenários híbridos ficam na trilha da ação (`features/` ou `features/api/`), com o step de banco usando a fixture `db`.
- As fixtures não são automáticas: só são criadas quando um step do cenário as usa.
- Tag `@db` automática em todo cenário que acessa o banco (exceção do §9 das Diretrizes). É só uma opção de seleção (`--grep @db`); nenhum cenário depende dela para rodar. `@db-escrita` fica reservada até existir um ambiente com banco somente leitura.

### 3.3 Configuração e ambientes

A loja e o banco do Practice Software Testing usam o prefixo `PRODUTOS_`, o mesmo da aplicação já registrada em `config/ambiente.ts`. Nada é renomeado.

```
PRODUTOS_BASE_URL=http://localhost:4200   # loja local (no .env padrão continua o site público)
PRODUTOS_DB_HOST=localhost
PRODUTOS_DB_PORT=3306
PRODUTOS_DB_NAME=toolshop
PRODUTOS_DB_USER=qa_leitura
PRODUTOS_DB_PASSWORD=...
PRODUTOS_DB_WRITE_USER=qa_escrita        # só para cenários que gravam no banco
PRODUTOS_DB_WRITE_PASSWORD=...
PRODUTOS_DB_ESCRITA=permitida            # ausente = somente leitura
PRODUTOS_DB_ADMIN_USER=...               # só para scripts/db-usuarios.mjs
PRODUTOS_DB_ADMIN_PASSWORD=...
LIMPEZA_MASSA=sim                        # obrigatória, global, todas as trilhas (Diretrizes §6)
```

- Os valores reais ficam em `.env.local`, fora do Git (Regra 7). O `.env` só tem credenciais e a chave liga/desliga da escrita. A política (ambientes, hosts, nomes esperados) fica versionada em `config/banco-politica.json`, para que um `.env` copiado errado não baste para liberar a escrita.
- `PRODUTOS_API_BASE_URL` (API local, `:8091`) entra como aplicação nova só quando algum cenário usar a API local.
- O relatório mostra host e base no cabeçalho, como já faz com as URLs, sem usuário nem senha.

### 3.4 Script de exploração

`node scripts/db-consulta.mjs --env <ambiente> --app <aplicacao> "<consulta>" ["<consulta>" ...]`

A permissão da Skill (`Bash(node scripts/db-consulta.mjs:*)`) aprova qualquer argumento, então a garantia de somente leitura é do script e do servidor, nunca de quem escreve o comando:

- `--env` é obrigatório e validado contra a política versionada, e o `.env.<ambiente>` precisa existir. Não há padrão silencioso.
- Conecta só com o usuário de leitura, com a senha lida do `.env`, nunca de argumento. Não existe opção de escrita.
- Abre a sessão com `SET SESSION TRANSACTION READ ONLY` e `max_statement_time`, com `multipleStatements` desligado. Um filtro inicial aceita só `SELECT`, `SHOW`, `DESCRIBE`, `EXPLAIN` e `WITH` (conveniência; a barreira real é o usuário `qa_leitura`).
- Saída em TSV, com limite de linhas ("N linhas omitidas"), colunas sensíveis mascaradas e nenhuma informação da conexão além de host e base.
- Várias consultas vão como argumentos separados, executadas em sequência.

A Skill não usa `docker exec`: ele daria acesso livre ao contêiner, por fora de todas as travas.

## 4. Estratégia para alterações no banco

Alterar o banco é o maior risco da trilha. As proteções ficam em camadas, e a primeira barreira é a configuração, não o cuidado de quem escreve o teste.

### 4.1 Travas

| Camada | Decisão | Por quê |
|---|---|---|
| Política versionada (`config/banco-politica.json`) | Ambientes com escrita liberada (`local`, `dev`, `ci`), hosts permitidos (`localhost`, `127.0.0.1`), base esperada (`toolshop`), usuário de escrita esperado (`qa_escrita`), tabelas em que o teste pode gravar | Política não é segredo: fica revisável no Git, separada das credenciais |
| Chave no `.env` | `PRODUTOS_DB_ESCRITA=permitida` | Liga/desliga por ambiente, sem mexer na política |
| Usuários com privilégio mínimo | `qa_leitura` (`SELECT`); `qa_escrita` (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, sem DDL, `FILE` nem `GRANT`), criados por `scripts/db-usuarios.mjs` | Mesmo um teste com defeito não consegue destruir o schema. O script recria os usuários após recriar o contêiner ou no CI |
| Leitura protegida pelo servidor | `SET SESSION TRANSACTION READ ONLY` em toda conexão nova do pool de leitura | O próprio servidor recusa DML, mesmo se o `.env` apontar para `root` |
| Identidade do banco antes de gravar | `CURRENT_USER()` (só o nome) e `DATABASE()` comparados com a política; `SHOW GRANTS` sem DDL, `ALL`, `FILE` nem `GRANT` | O host sozinho não prova qual banco responde (túnel, porta redirecionada). O usuário `qa_escrita` é exclusivo de bancos de teste e nunca existe em produção. Sem tabela-sentinela; `@@server_uuid` e `@@hostname` mudam quando o contêiner é recriado |

Violar uma trava é erro de configuração: o teste falha com mensagem clara, nunca `skipped`. Conectado como `root`, `CURRENT_USER()` não confere e a escrita é recusada; por isso os cenários que gravam só rodam depois que `qa_escrita` existir.

### 4.2 Isolamento dos dados alterados

A limpeza ao fim do cenário **não é fixa**: segue `LIMPEZA_MASSA=sim|nao` (obrigatória, sem padrão, Diretrizes §6), que vale para todas as trilhas. A massa é sempre registrada; a configuração decide só o teardown (`sim`: apaga ou faz rollback; `nao`: mantém ou faz commit e lista no relatório).

| # | Estratégia | Quando usar | Limitação |
|---|---|---|---|
| 1 | **Transação** numa conexão fixa | Testes só de banco (cat. B): tudo passa pela conexão do teste | Não cobre o que a aplicação grava pela conexão dela. DDL faz commit implícito. Usa `innodb_lock_wait_timeout` curto, para um bloqueio entre teste e aplicação falhar logo |
| 2 | **Massa única + registro** (padrão para híbridos) | Registros com marcador único (`qa.<sufixo>@exemplo.test`, prefixo `QA-`); cada `(tabela, id)` é registrado no momento da criação, inclusive o que a aplicação cria | Exige registrar os ids. A limpeza que falhar é anexada ao relatório e não altera o resultado |
| 3 | **Varredura por marcador** | Sob demanda: sobras de execuções interrompidas ou mantidas com `LIMPEZA_MASSA=nao` | Só apaga o que tem o marcador |
| 4 | **Reset completo** (`migrate:fresh --seed`) | Sob demanda, antes de uma rodada local ou no início de um pipeline | Lento e destrutivo. Bloqueado fora dos ambientes liberados. Nunca automático |
| 5 | **Banco descartável por execução** (contêiner novo no CI) | Pipeline: `docker compose up`, seed, criação dos usuários, testes, `down -v` | Custo de infraestrutura. É a opção recomendada para CI |

**Critério do que é apagado:** a identidade, nunca uma busca. Apaga-se o que o cenário registrou, com o id devolvido pela API ou pelo próprio `INSERT` (`insertId`). Os dependentes são encontrados pela FK de um registro da lista. Nunca entram registros do seed, registros reaproveitados só para leitura ou ids obtidos por consulta global ("o último id").

O domínio `exemplo.test` é reservado para testes (RFC 2606). O `.local` foi descartado por ser reservado ao mDNS.

## 5. Contrato do schema (categoria E)

- **Linha de base:** a estrutura da `sprint5-with-bugs`, a versão testada, declarada e aprovada pelo usuário (`toMatchSnapshot`). O cenário verifica "a estrutura corresponde à linha de base aprovada", não "a estrutura está correta".
- **Por que não o `sprint5`:** as duas versões são produtos diferentes (14 contra 31 migrations; a `with-bugs` não tem carrinho nem pagamentos). Comparar com o `sprint5` geraria ruído permanente, não defeitos.
- **Valor:** diagnóstico. Se outra versão da loja subir, o teste diz logo qual tabela ou coluna diverge, em vez de vários testes quebrarem de forma confusa.
- **Prioridade:** a última. Só é implementado quando a categoria for priorizada.

## 6. Disponibilidade do banco

- **Sem preflight global** e sem dependência entre projects. A exigência de banco é por cenário: só o cenário cujos steps usam a fixture `db` exige as variáveis e a conexão. Os demais nunca são afetados, em nenhum ambiente, sem filtro na linha de comando (§7 das Diretrizes: interromper a execução *que depende* da variável).
- A fixture `db`, ao ser criada (uma vez por worker, com tempo limite de conexão curto), confere as variáveis, conecta, roda `SELECT 1` e compara `DATABASE()` com a política.
- **Banco fora do ar ou diferente do esperado** é impedimento de ambiente, não defeito do produto. O Playwright não tem o status "bloqueado", então o cenário fica `failed` (a execução tem de ficar vermelha), com a anotação `impedimento-ambiente`, a mensagem "Impedimento de ambiente: ..." e o resumo separado das falhas de produto (Diretrizes §13).
- **Queda no meio da execução:** no `Dado`, `skipped` com motivo (Regra 10); no `Então`, `failed`.

### 6.1 Experimento da fase 2 (confirmado)

Cenários temporários na trilha `db` (removidos depois, com os relatórios):

| Rodada | Resultado |
|---|---|
| Ambiente padrão, sem variáveis de banco | O cenário sem banco passou; os três com banco falharam com "Variável de ambiente obrigatória PRODUTOS_DB_HOST" |
| `TEST_ENV=local` | Todos passaram; a limpeza apagou a categoria registrada e a subcategoria criada fora do registro (achada pela FK, apagada antes); nenhuma sobra no banco |
| `TEST_ENV=local`, porta errada | O cenário sem banco passou; os três com banco falharam com "Impedimento de ambiente: ... inacessível" e a anotação `impedimento-ambiente` |
| `TEST_ENV=local`, `LIMPEZA_MASSA=nao` | Massa mantida e listada no anexo `massa-mantida`; a transação com inclusão recusada não deixou registro |

No código gerado pelo `bddgen`, cada cenário pede só as fixtures que seus steps usam, e os 32 cenários da trilha de API não pedem `db` nem `dbMassa`.

## 7. Outras decisões de implementação

- **Tipos:** conectar com `dateStrings: true` e `decimalNumbers: true`.
- **Datas e horas:** o servidor da aplicação pode gravar em outro fuso (o Laravel costuma usar UTC) e ter o relógio levemente diferente do da máquina de teste. Toda comparação de data ou hora precisa de tolerância e fuso definidos no planejamento do caso.
- **Consistência eventual:** a aplicação tem fila (`jobs`) e cron; verificações assíncronas usam `expect.poll`.
- **Pool por worker:** `connectionLimit` de 2 a 3, fechado no teardown da fixture com escopo `worker`.

## 8. Plano de implementação (fases)

| Fase | Entrega | Validação |
|---|---|---|
| 1 ✅ | `mysql2`; `config/banco-politica.json` e `config/banco.ts` (`bancoDe()`); `.env.example`; `scripts/db-usuarios.mjs` e criação de `qa_leitura`/`qa_escrita` no local (a pedido); `scripts/db-consulta.mjs` | `npx bddgen` + consulta de exploração |
| 2 ✅ | `support/db/` (fixtures `db` e `dbMassa`, limpeza, verificação de ambiente); project `db` e exclusões nos globs da trilha Web; §16 das Diretrizes; Skill `run-playwright-tests` (project `db`, tag `@db`, impedidos reportados à parte); experimento para confirmar o comportamento das fixtures do playwright-bdd | `npx bddgen` + experimento (§6.1) |
| 3 ✅ | Plano de testes da primeira funcionalidade (cadastro de cliente: `planos-de-teste/hibrido/cadastro_cliente.md`) pela Skill `playwright-test-planning` | Revisão do usuário |
| 4 ✅ | `features/cadastro_cliente.feature` e `steps/cadastro_cliente.steps.ts` (CT-01 a CT-04) | Execução solicitada pelo usuário |
| 5 | `scripts/db-reset.mjs` e pipeline com banco descartável | Sob demanda |

## 9. Pendências

- ~~**Ajuste da trilha de reservas**~~: resolvido — as reservas criadas são registradas e apagadas conforme `LIMPEZA_MASSA`.

## 10. Registro de decisões

| Item | Decisão |
|---|---|
| Limpeza | Configurável por `LIMPEZA_MASSA=sim|nao`, obrigatória, para todas as trilhas |
| Permissões da Skill | Só o script de consulta; sem `docker exec` |
| Script de consulta | Somente leitura por construção, `--env` validado, senha só do `.env` |
| Isolamento da trilha `db` | Exclusão nos globs da trilha Web |
| Trava de escrita | Política versionada separada do `.env`; identidade por `CURRENT_USER()` + `DATABASE()` + `SHOW GRANTS`; leitura com `READ ONLY` |
| Tags | `@db` automática (§9); `@db-escrita` reservada |
| Transação | Conexão fixa (`tx`) e `innodb_lock_wait_timeout` curto |
| Escrita de massa | Lista de tabelas permitidas na política |
| Banco indisponível | Verificação por cenário na fixture; `failed` com anotação `impedimento-ambiente` |
| Linha de base do schema | `sprint5-with-bugs`, aprovada, prioridade baixa |
| Marcador de massa | Domínio `exemplo.test` |
| Prefixo das variáveis | `PRODUTOS_` para loja e banco; `PRODUTOS_API_` quando a API local for usada |
| Fixtures no playwright-bdd | `support/db/db-client.ts` incluído no glob de steps da trilha que usa banco; cada cenário pede só as fixtures que seus steps usam (confirmado no experimento) |
