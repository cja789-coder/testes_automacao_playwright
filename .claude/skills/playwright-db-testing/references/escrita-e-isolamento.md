# Escrita no banco e isolamento

Leia antes de escrever um step que grava no banco (INSERT/UPDATE/DELETE).

## Travas (implementadas em `config/banco.ts` (política em `config/banco-politica.json`) e na fixture; nunca as contorne)

- A escrita exige `PRODUTOS_DB_ESCRITA=permitida` no `.env`, e o ambiente (`TEST_ENV`) e o host precisam estar liberados na política versionada (`config/banco-politica.json`).
- Antes da primeira gravação do worker, a fixture confere `CURRENT_USER()` (só o nome, `qa_escrita`) e `DATABASE()` contra a política, e `SHOW GRANTS` sem DDL, `ALL`, `FILE` nem `GRANT`. Se algo não conferir, o teste falha com mensagem clara (configuração, nunca `skip`). Conectado como `root`, a escrita é recusada.
- A escrita usa `PRODUTOS_DB_WRITE_USER` (`qa_escrita`: só DML). A leitura usa `PRODUTOS_DB_USER` (`qa_leitura`: só `SELECT`), com a sessão em `READ ONLY`.
- Só grava nas tabelas da lista permitida da política.
- Tags: `@db` sim (ver SKILL.md); `@db-escrita` está reservada e não é usada (Diretrizes §9).

## Limpeza: configuração, não decisão do step

`LIMPEZA_MASSA=sim|nao` (obrigatória e global, `limpezaDeMassaAtiva()` — Diretrizes §6). O step só registra o que criou e nunca apaga nem lê essa variável. A fixture, no teardown: com `sim`, apaga ou faz rollback; com `nao`, mantém ou faz commit e anexa a lista ao relatório.

## Escolha da estratégia (use a primeira que resolve)

1. **Transação**: `dbMassa.emTransacao(async (tx) => ...)`, com conexão fixa do pool. Tudo dentro dela usa `tx`, nunca `db` nem `dbMassa` (pegariam outra conexão do pool e rodariam fora da transação). Com `LIMPEZA_MASSA=sim` termina em ROLLBACK; com `nao`, em COMMIT, e o que `tx.inserir` criou é listado no relatório. Só serve quando todas as alterações saem da conexão do teste (sem UI e sem API: restrições, valores padrão). A sessão usa `innodb_lock_wait_timeout` curto. Sem DDL dentro da transação, porque o MariaDB faz commit implícito.
2. **Massa única + registro** (padrão para cenários híbridos): `dbMassa.inserir(tabela, dados)` grava com o marcador (`qa.<sufixo>@exemplo.test`, nome `QA-<sufixo>`) e registra o `insertId`. O que a aplicação criar durante o cenário entra com `dbMassa.registrar(tabela, id)`, com o id da resposta da API ou localizado pelo marcador único do cenário. A limpeza, quando ativa, apaga os dependentes pela FK de um registro da lista, antes dele (ver a ordem em `consultas-exploracao.md`).
3. **Reset** (`scripts/db-reset.mjs`) ou banco descartável: só a pedido do usuário. Nunca dentro de um cenário.

## Proibido

- Alterar ou apagar registros do seed. Um cenário que precisa alterar um registro cria o seu.
- Registrar para limpeza um registro só reaproveitado para leitura, ou um id obtido por consulta global ("o último id", `MAX(id)`).
- `DELETE`/`UPDATE` sem `WHERE` pelo id ou pelo marcador da própria massa.
- Varredura de sobras sem filtrar pelo marcador.
- Falha na limpeza mudar o resultado do cenário: anexe o erro ao relatório e siga.
