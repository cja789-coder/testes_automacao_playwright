# Visão Geral do Projeto
---

## 1. Para que serve

Este é um serviço de criação e automação de testes com suporte de IA (Agente Claude Code + Skills) onde é possivel:

Solicitar que seja criado um plano de teste e os respectivos casos de teste em BDD, informando os detalhes da funcionalidade (Caso de Uso, requisitos, estorias de usuário, critérios de aceite, etc). Desta forma, o Agente cria todos os cenários, considerando a cobertura necessaria e apresenta uma Matriz de Rastreabilidade de Requisitos, bem como os testes no padrão Gherkin (Dado/Quando/Então)

ou,

Escrever/anexar os cenários/casos de teste em português de forma natural (não necessariamente em BDD) e solicitar ao Agente que implemente a automação e execução (opcional) → o Playwright executa → gera Relatório do Playwright contendo os resultados `passed` ou `failed` e, se falhar, incorpora vídeo/screenshot de evidência.

## 2. O mapa mental: as pastas que importam

De tudo que existe no repositório, estas pastas concentram o que é relevante para quem pensa
em termos de negócio:

| Pasta | O que é |
|---|---|
| `planos-de-teste/` | **O que você planeja (opcional).** A cobertura de testes planejada e priorizada, com os casos já identificados e numerados (`CT-01`, `CT-02`...), antes de virar cenário executável. |
| `features/` | **O que você escreve.** Os cenários em português (`.feature`), o único lugar onde a intenção de negócio vive. |
| `steps/` | **O vocabulário que o robô entende.** Cada frase do cenário (`Dado`, `Quando`, `Então`) tem uma implementação aqui, em TypeScript, escondida do lado funcional. |
| `reports/` | **O que você recebe.** Uma pasta por execução, com data e hora, contendo os relatórios e as evidências dessa execução específica. |

Tudo o mais (`playwright.config.ts`, `config/`, `.features-gen/`, `node_modules/`, `package.json`) é
infraestrutura de suporte — necessária, mas não é onde a intenção de negócio é expressa nem
onde o resultado é lido. A pasta `.claude/skills/` também é de suporte: guarda os procedimentos
que o Claude segue em cada etapa (ver seção 5).

## 3. Como um teste nasce e roda

```mermaid
flowchart LR
    P["Plano de testes (opcional)<br/>planos-de-teste/"] -->|"vira cenário"| A["Cenário em português<br/>features/*.feature"]
    A -->|"bddgen traduz"| B["Teste técnico gerado<br/>.features-gen/"]
    B -->|"Playwright executa"| C{"Resultado oficial"}
    C -->|passed| D["reports/AAAA-MM-DD_HH-mm-ss/"]
    C -->|failed| D
    D --> F["Playwright<br/>passo a passo · trace · vídeo · screenshot"]
```

Passo a passo:

0. Opcionalmente, por solicitação, é construido um
   plano em `planos-de-teste/`, produzido pela Skill `playwright-test-planning`.
1. A partir do Plano de Teste ou a partir de solicitação do usuário contendo os cenarios/casos de teste, cada teste é escrito (ou ajustado) em um arquivo `.feature`, em português, com
   `Dado` / `Quando` / `Então`. Quando é preciso conhecer a página ou o endpoint antes de escrever
   o step, as Skills de exploração (`playwright-ui-exploration` e `playwright-api-exploration`) fazem esse reconhecimento.
2. O `bddgen` traduz esse português para um teste técnico executável, guardado em
   `.features-gen/` — uma pasta gerada automaticamente, nunca editada à mão.
3. O Playwright executa esse teste, contra o site ou serviço alvo, conduzido pela Skill `run-playwright-tests`.
4. Cada execução grava seus relatórios e evidências em uma pasta própria, nomeada com a data
   e hora exatas (`reports/2026-09-04_11-10-37/`, por exemplo) — a execução anterior nunca é
   apagada ou sobrescrita.
5. Por fim, e somente quando o usuário pede, a Skill `git-repository-update` leva o trabalho
   para o GitHub (branch, commit, push e Pull Request).

## 4. As duas trilhas: Web e API

O projeto automatiza dois tipos de coisa, mantidos propositalmente separados:

| | Trilha Web | Trilha API |
|---|---|---|
| O que testa | Páginas e formulários de um site | Respostas de um serviço (chamadas HTTP) |
| O que você escreve | Cenário em `features/*.feature` | Cenário em `features/api/**/*.feature` |
| Vocabulário (steps) | `steps/*.ts` | `steps/api/**/*.ts` |
| Como é explorada | `playwright-ui-exploration` | `playwright-api-exploration` |
| Precisa de navegador? | Sim — chromium (default), firefox ou webkit sob pedido | Não |

As duas trilhas são compiladas e executadas de forma independente, para que um ajuste em uma
nunca interfira na outra. As Skills que atendem cada trilha estão descritas na próxima seção.

## 5. As Skills: quem conduz cada etapa

Cada etapa do caminho descrito na seção 3 tem uma Skill — um procedimento passo a passo que o
Claude segue ao receber o pedido. São cinco, na ordem em que entram no fluxo:

```mermaid
flowchart LR
    S1["Planejar<br/>playwright-test-planning"] --> S2["Explorar<br/>playwright-ui-exploration<br/>playwright-api-exploration"]
    S2 --> S3["Implementar<br/>features/ e steps/<br/>(CLAUDE.md + Diretrizes)"]
    S3 --> S4["Executar<br/>run-playwright-tests"]
    S4 --> S5["Publicar (só sob pedido)<br/>git-repository-update"]
```

| Skill | Etapa | Quando age | O que entrega |
|---|---|---|---|
| `playwright-test-planning` | Planejar | Quando o cenário ainda não está definido e é preciso identificar a cobertura a partir de uma funcionalidade ou requisito | Plano de testes em `planos-de-teste/` |
| `playwright-ui-exploration` | Explorar (Web) | Antes de escrever ou ajustar um step Web; ou, a pedido, para depurar ao vivo um cenário que falhou | Conhecimento da página e locators para o step |
| `playwright-api-exploration` | Explorar (API) | Antes de escrever ou ajustar um step de API | Conhecimento do endpoint (status, corpo, autenticação) para o step |
| `run-playwright-tests` | Executar | Quando se pede a suíte inteira, uma tag ou um cenário | Resultado (pass/fail/skip) e a pasta de evidências em `reports/` |
| `git-repository-update` | Publicar | Somente quando o usuário pede explicitamente a atualização do repositório | Branch, commit, push e Pull Request no GitHub |

### 5.1 `playwright-test-planning` — Planejar

Só planeja: não cria `.feature` nem `steps`, e não executa nada. Antes de começar, confirma de onde
vêm as regras de negócio — descritas no próprio pedido, em um documento anexado ou em uma exploração
pedida explicitamente — e, se nenhuma estiver clara, pergunta.

- **Como pensa:** busca o menor conjunto de casos que dê cobertura adequada, priorizado por risco.
  Cada caso tem um único objetivo e um resultado verificável. Não inventa requisito: lacunas viram
  pendência. Reaproveita planos e implementações que já existem e escolhe apenas as técnicas
  pertinentes (partição de equivalência, valor limite, tabela de decisão, transição de estados, testes negativos etc).
- **O que entrega:** `planos-de-teste/<web|api|hibrido>/<funcionalidade>.md`, com a tabela de casos
  (`CT-NN`, requisito, regra, risco, prioridade), a Matriz de Rastreabilidade de Requisitos, os cenários
  em BDD (todos com Dado, Quando e Então) e as pendências, quando houver. O plano não leva tags nem detalhe técnico.

### 5.2 `playwright-ui-exploration` — Explorar a trilha Web

Usa o `playwright-cli` para abrir a página, localizar elementos, inspecionar a estrutura e gerar
locators antes de escrever um step — preferindo buscas pontuais a snapshots grandes, e fechando
o navegador ao final.

- **Depuração ao vivo:** anexar-se a uma execução pausada para ver o estado real da página só
  acontece a pedido explícito — nunca porque um teste falhou.
- **Referências sob demanda:** atributos de elementos, sessões de navegador, cookies/localStorage e tracing.

### 5.3 `playwright-api-exploration` — Explorar a trilha API

Usa o `curl` para testar o endpoint antes do step: faz a requisição com os headers e o corpo
necessários, confere status e resposta e varia os parâmetros até confirmar o comportamento esperado
pelo cenário.

- **Do curl para o step:** o status vira a validação do código de retorno, o corpo vira a
  comparação da resposta, e a autenticação reaproveita o helper já existente.
- **Segredos fora do código:** qualquer variável de ambiente nova é registrada no `.env.example`, nunca com valor real.

### 5.4 `run-playwright-tests` — Executar

Roda a suíte inteira, uma tag ou um cenário. Pedido Web sem navegador indicado roda em `chromium`,
sem perguntar; só pergunta quando o pedido sugere mais de um navegador. Executa apenas o que foi
pedido e mantém o relatório HTML configurado.

- **Como reporta:** contagem de `passed`, `failed` e `skipped` e o nome dos cenários que falharam — não o log bruto. Um `skipped` nunca entra na contagem de falhas.
- **Falha da aplicação:** faz parte do resultado. O Claude não reexecuta nem investiga por conta própria.
- **Defeito técnico do teste** (locator ambíguo, step com lógica errada): o Claude corrige, apaga a pasta
  de relatório da execução inválida em `reports/` e executa de novo.

### 5.5 `git-repository-update` — Publicar

Só age quando o usuário pede explicitamente ("atualizar o repositório", "subir para o GitHub",
"commitar e criar PR"); nunca ao final de uma implementação ou execução. Antes de qualquer ação, pede
confirmação e a Descrição que será usada no commit e no Pull Request.

- **Fluxo:** cria uma branch nova (`atualizacao/<descrição>-<data-hora>`) a partir da `main` atualizada,
  inclui os arquivos por nome, faz um único commit, envia para o GitHub e abre o Pull Request.
- **Salvaguardas:** não há nada a fazer se não houver alterações; nunca usa `--force` nem `--no-verify`;
  nunca commita direto na `main` nem reaproveita uma branch anterior. Se o Pull Request não puder ser aberto, a branch e o push já feitos são mantidos e o usuário é avisado.

## 6. Como pedir uma execução

O pedido é feito em linguagem natural ao Claude — por exemplo, "rode os cenários CT01 e CT02 do Plano X" ou
"rode toda a suite de testes X". Um pedido Web que não especifica navegador roda em `chromium` por
padrão. O ambiente também pode ser pedido ("rode em hml"); sem indicação, vale o `.env` padrão e o Claude informa qual foi usado. Por trás, a Skill `run-playwright-tests` transforma o pedido em um comando Playwright equivalente a:

```
npx bddgen
npx playwright test --project=chromium --grep "@ferias"
```

Formas de escopar a execução:

- **Por trilha/navegador** — `chromium`, `firefox`, `webkit` (Web) ou `api`.
- **Por tag** — exemplo: `@ferias`, `@rescisao`, ou outra tag atribuída ao cenário. 
- **Por título do cenário** — pedindo exatamente o cenário desejado.
- **Tudo** — quando nenhum recorte é pedido, roda a suíte inteira.

## 7. Onde ver o resultado

Cada execução real grava um relatório em `reports/<data-hora>/playwright/index.html` — inclui o
passo a passo de cada cenário (`Dado`/`Quando`/`Então`), o diff de qualquer asserção que tenha
falhado, e trace/vídeo/screenshot de qualquer passo que tenha falhado.

Vídeo, screenshot e trace só são gravados quando o teste falha — é o comportamento
configurado para não acumular evidência desnecessária em execuções bem-sucedidas.

Um cenário também pode aparecer como `skipped` em vez de `passed`/`failed`. Isso acontece
quando um `Dado` depende de um registro de massa pré-existente ou criado por ele (por exemplo, um produto com
desconto ou sem estoque) e esse registro não é obtido no momento da execução —
o relatório registra o motivo.

## 8. Como o serviço se governa

As regras que orientam como o Claude Code trabalha neste projeto apresenta-se em três níveis, cada uma
com uma função diferente:

1. **`CLAUDE.md`** — as regras permanentes e inegociáveis do projeto (preservar o cenário
   como dado, não reexecutar por conta própria, BDD em português, credenciais fora do
   repositório, entre outras).
2. **Skills (`.claude/skills/`)** — o procedimento passo a passo para uma tarefa específica:
   planejar os cenários de teste, rodar a suíte, explorar uma página antes de escrever um step,
   explorar um endpoint de API, atualizar o repositório no GitHub (ver seção 5).
3. **Diretrizes (`docs/DIRETRIZES_AUTOMACAO_PLAYWRIGHT_BDD_CLAUDE.md`)** — o detalhamento
   técnico consultado apenas quando as regras e a Skill não bastam.

Cada regra existe em um único desses lugares — não há duplicação entre elas. 

## 9. Fundamentos da arquitetura

- **Superfície de edição realmente estreita.** No dia a dia, só é necessário mexer em
  arquivos `.feature`, em português — o resto é infraestrutura que o usuário funcional não
  precisa tocar.
- **Governança madura e sem duplicação**, nos três níveis descritos acima.
- **Uma Skill para cada etapa.** Planejar, explorar, executar e publicar têm procedimentos próprios
  e independentes; cada um é acionado só quando o pedido corresponde à sua etapa.
- **Ações sensíveis só sob pedido explícito.** Atualizar o repositório no GitHub, depurar ao vivo uma
  falha e reexecutar um teste que falhou por causa da aplicação não acontecem por iniciativa do Claude —
  dependem de pedido ou confirmação do usuário.
- **Evidência por execução, sem sobrescrita.** Cada execução tem sua própria pasta com
  timestamp; nada se perde entre uma execução e a próxima.
- **Um único relatório, sem redundância.** Um só formato para manter, sem dúvida sobre qual é
  a fonte de verdade.
- **Cenários independentes.** Cada cenário obtém a sua massa no `Dado` e nunca usa o resultado de outro; isso permite rodar qualquer cenário sozinho ou em paralelo.
- **Falha real e impedimento de execução não se confundem.** Quando uma pré-condição de massa
  não é encontrada, o cenário é marcado como `skipped`, com o motivo registrado — nunca como
  `failed` por uma exceção não tratada. Isso mantém o relatório confiável: um `failed` sempre
  aponta um comportamento real da aplicação que divergiu do esperado.
- **Trilhas Web e API isoladas** Evita que aja falhas e confusão de tratamento.
- **Ambientes e segredos fora do código.** A URL de cada aplicação (`<APP>_BASE_URL`) e as credenciais (`<APP>_AUTH_*`, conforme o modelo de autenticação da API) vêm de variáveis de ambiente; o ambiente é escolhido por `TEST_ENV` (`.env.<TEST_ENV>`). O
  repositório traz apenas um `.env.example` como modelo, nunca valores reais — o `.env` com as
  credenciais de verdade fica fora do controle de versão. Se uma variável obrigatória estiver
  ausente, a execução para com uma mensagem clara, nunca um erro técnico genérico.
- **Cenários organizados por funcionalidade, testando múltiplas aplicações lado a lado.**
  diferentes funcionalidades convivem
  em arquivos `.feature` separados sem interferir entre si, e a busca por cenários da trilha
  Web é recursiva — pronta para agrupar cada área de negócio em sua própria subpasta assim que
  a quantidade justificar.

## 10. Glossário

| Termo | Significado |
|---|---|
| Gherkin | A linguagem estruturada usada para escrever cenários com `Dado`/`Quando`/`Então`. |
| Cenário | Um caso de teste completo, escrito em português em um arquivo `.feature`. |
| Step | A implementação (em TypeScript) de uma frase do cenário. |
| Skill | Um procedimento passo a passo, guardado em `.claude/skills/`, que o Claude segue para uma tarefa específica (planejar, explorar, executar, publicar). |
| Matriz de Rastreabilidade | Tabela do plano de testes que liga cada requisito aos casos que o cobrem, mostrando que nada ficou sem cobertura. |
| Tag | Uma etiqueta (`@ferias`, `@rescisao`) usada para agrupar e selecionar cenários. |
| Trilha | Um agrupamento independente de execução — hoje, Web ou API. |
| `bddgen` | Ferramenta que traduz os arquivos `.feature` em testes executáveis pelo Playwright. |
| Trace | Um registro detalhado passo a passo de uma execução, usado para investigar uma falha. |
| Fixture | Um recurso preparado e isolado para um teste (por exemplo, o estado de uma chamada de API dentro de um cenário). |
| Project | Um agrupamento de configuração no Playwright (por exemplo, `chromium` ou `api`). |
| Aplicação | O sistema sob teste (por exemplo, 4Devs, Produtos, Reservas), com URL e credenciais próprias. |
| Ambiente | Onde a aplicação roda (dev, hml, prod...), escolhido por `TEST_ENV`. |
| `skipped` | Resultado de um cenário que não pôde ser executado por faltar uma pré-condição de massa (não por falha de comportamento da aplicação); o motivo fica registrado no relatório. |
