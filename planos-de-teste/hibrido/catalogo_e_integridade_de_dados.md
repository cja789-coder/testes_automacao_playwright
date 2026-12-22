# Plano de Testes — Catálogo e Integridade de Dados

## Contexto
- Origem das regras: documentos indicados pelo usuário — `docs/user-stories/v5.md` do repositório do Practice Software Testing (histórias "Product Detail" AC1, "Admin Dashboard" AC2 e AC4, "User Registration" AC5), o contrato da API (`storage/api-docs/api-docs.json` da `sprint5-with-bugs`: `POST /brands`, `GET /brands/{brandId}`, `POST /products`) e a estrutura do banco `toolshop` (índice único `users_email_unique` e chave estrangeira `invoice_items.invoice_id` → `invoices.id`), consultada só com leitura.
- Aplicação/URL alvo: Practice Software Testing local (`sprint5-with-bugs`) — loja em `localhost:4200`, API em `localhost:8091` — com conferência no banco de dados. Exige o ambiente local (`TEST_ENV=local`).
- Classificação: Híbrido (CT-01 a CT-04: a ação é feita pela tela ou pela API e o resultado é conferido no banco, ou o inverso) e Banco (CT-05 e CT-06: restrições de integridade do próprio banco).
- Escopo: as funcionalidades da with-bugs sem defeito catalogado que impeça o fluxo. Ficam fora: alteração e exclusão de marcas e produtos (a exclusão exige token e tem defeito de autorização catalogado, #74 e #76), gestão de categorias e a gestão pela tela de administração (o caso age pela API, que é o contrato documentado da mesma gestão).

## Cenários de Teste

| ID    | Caso | Requisito | Regra coberta | Risco | Classificação | Prioridade | Observação/Pendência |
|-------|------|-----------|---------------|-------|---------------|------------|----------------------|
| CT-01 | Página de detalhe exibe o nome, a descrição, o preço, a categoria e a marca gravados para o produto | Product Detail AC1 – Informações do produto | Na página de detalhe são exibidos imagem, nome, descrição, preço, categoria e marca do produto | Alto: o cliente vê e compra por um preço ou produto diferente do cadastrado | Positivo | Alta | Usa um produto já existente, sem oferta por localização e sem aluguel, porque o desconto por localização altera o preço exibido. A imagem não entra na comparação: o banco grava o arquivo, não o que a tela exibe |
| CT-02 | Marca cadastrada é gravada com o nome e o identificador (slug) informados | Admin Dashboard AC4 – Gestão de marcas; `POST /brands` | É possível criar marcas; o cadastro recebe nome e slug e responde 201 | Alto: a marca é aceita, mas gravada com dados diferentes ou não gravada | Positivo | Alta | O contrato da API não exige autenticação para o cadastro de marca; o caso segue o contrato |
| CT-03 | Marca gravada é retornada na consulta com o nome e o identificador (slug) gravados | Admin Dashboard AC4 – Gestão de marcas; `GET /brands/{brandId}` | É possível listar as marcas; a consulta por id retorna id, nome e slug | Médio: a aplicação exibe dados diferentes dos gravados | Positivo | Média | A marca é gravada direto no banco no `Dado`. Se a API guardar as marcas em cache, a marca pode não aparecer de imediato; isso se confirma na execução |
| CT-04 | Produto cadastrado fica ligado à marca e à categoria informadas | Admin Dashboard AC2 – Gestão de produtos; `POST /products` | É possível criar produtos; o cadastro recebe `brand_id` e `category_id` | Alto: o produto aparece em marca ou categoria erradas nos filtros do catálogo | Positivo | Alta | Reutiliza uma marca e uma categoria já existentes |
| CT-05 | Banco recusa uma segunda conta com e-mail já cadastrado | User Registration AC5 – E-mail duplicado; índice único `users_email_unique` | O e-mail de conta não se repete | Alto: duas contas com o mesmo e-mail, mesmo que a validação da aplicação falhe | Negativo | Alta | Complementa o CT-04 de `cadastro_cliente.md`, que hoje não chega ao banco por causa do DEF-01: este caso verifica a mesma regra na camada do banco |
| CT-06 | Banco recusa item de fatura ligado a uma fatura inexistente | Modelo de dados – chave estrangeira `invoice_items.invoice_id` → `invoices.id` | Todo item de fatura pertence a uma fatura existente | Médio: itens de fatura órfãos distorcem pedidos e relatórios de vendas | Negativo | Média | O produto do item existe, para que a única causa da recusa seja a fatura inexistente |

## Matriz de Rastreabilidade de Requisitos

| Desc. Critério | IDs dos Casos | Qtd. Casos |
|----------------|---------------|------------|
| Product Detail AC1 – Informações do produto exibidas na página de detalhe | CT-01 | 1 |
| Admin Dashboard AC4 – Gestão de marcas (criar e listar), conforme `POST /brands` e `GET /brands/{brandId}` | CT-02, CT-03 | 2 |
| Admin Dashboard AC2 – Gestão de produtos (criar), conforme `POST /products` | CT-04 | 1 |
| User Registration AC5 – E-mail duplicado, garantido pelo índice único `users_email_unique` | CT-05 | 1 |
| Modelo de dados – item de fatura pertence a uma fatura existente | CT-06 | 1 |

## Cenários (BDD)

### CT-01 — Página de detalhe exibe o nome, a descrição, o preço, a categoria e a marca gravados para o produto
Dado que existe um produto cadastrado sem oferta por localização e sem aluguel
Quando acesso a página de detalhe desse produto
Então o nome, a descrição, o preço, a categoria e a marca exibidos são os gravados para esse produto

### CT-02 — Marca cadastrada é gravada com o nome e o identificador (slug) informados
Dado que não existe marca cadastrada com o identificador que vou informar
Quando cadastro uma marca informando o nome e o identificador
Então a marca é gravada com o nome e o identificador informados

### CT-03 — Marca gravada é retornada na consulta com o nome e o identificador (slug) gravados
Dado que existe uma marca gravada
Quando consulto essa marca
Então a marca retornada tem o nome e o identificador gravados

### CT-04 — Produto cadastrado fica ligado à marca e à categoria informadas
Dado que existem uma marca e uma categoria cadastradas
Quando cadastro um produto informando essa marca e essa categoria
Então o produto é gravado ligado a essa marca e a essa categoria

### CT-05 — Banco recusa uma segunda conta com e-mail já cadastrado
Dado que já existe uma conta com um determinado e-mail
Quando uma segunda conta com o mesmo e-mail é gravada diretamente no banco
Então a gravação é recusada
E continua existindo uma única conta com esse e-mail

### CT-06 — Banco recusa item de fatura ligado a uma fatura inexistente
Dado que existe um produto cadastrado e não existe a fatura indicada
Quando um item de fatura desse produto, ligado a essa fatura, é gravado diretamente no banco
Então a gravação é recusada
E nenhum item é gravado para essa fatura

## Pendências
- Ambiente: os casos dependem do ambiente local com banco acessível (loja, API e MariaDB do Practice Software Testing em execução) e dos usuários de teste do banco já criados.
