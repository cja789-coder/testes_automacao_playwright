# Plano de Testes — Reservas (API Restful-booker)

## Contexto
- Origem das regras: documento indicado pelo usuário — documentação da API em https://restful-booker.herokuapp.com/apidoc/index.html (a página carrega o conteúdo de https://restful-booker.herokuapp.com/apidoc/api_data.js, versão 1.0.0 de todos os endpoints).
- Aplicação/URL alvo: Restful-booker — https://restful-booker.herokuapp.com
- Classificação: API
- Escopo: geração de token de autenticação, listagem de reservas com filtros, consulta, criação, atualização completa, atualização parcial e exclusão de reserva, e verificação de disponibilidade da API. Fora de escopo: desempenho, limites de requisição e corpo de requisição no formato URL-encoded (ver Pendências).
- Requisitos (derivados da documentação de cada endpoint):
  - RQ01 — Gerar token de autenticação a partir de usuário e senha
  - RQ02 — Listar os IDs das reservas, com filtros opcionais por primeiro nome, sobrenome, data de check-in e data de check-out
  - RQ03 — Consultar uma reserva pelo ID, com resposta em JSON ou XML
  - RQ04 — Criar reserva com todos os campos obrigatórios, com envio e resposta em JSON ou XML
  - RQ05 — Atualizar todos os dados de uma reserva, com autenticação por token ou credencial Basic
  - RQ06 — Atualizar parte dos dados de uma reserva, com autenticação por token ou credencial Basic
  - RQ07 — Excluir uma reserva, com autenticação por token ou credencial Basic
  - RQ08 — Verificar se a API está no ar
- Técnicas aplicadas: casos de uso por endpoint (fluxo principal); análise de valor limite nos filtros de data (regra "maior ou igual"); particionamento de equivalência nos formatos aceitos (JSON e XML), nas formas de autenticação (token, Basic e nenhuma) e nos dados de entrada (completos, com campo ausente, com tipo inválido); testes negativos de acesso sem autenticação.

Este documento cobre o planejamento e os cenários em BDD (`Dado`/`Quando`/`Então`) de cada caso. A implementação em `features/api/` e `steps/api/` é uma etapa posterior, ainda não realizada. Cada caso obtém a própria massa no `Dado` e não depende de outro caso.

## Cenários de Teste

| ID    | Caso | Requisito | Regra coberta | Risco | Classificação | Prioridade | Observação/Pendência |
|-------|------|-----------|---------------|-------|---------------|------------|----------------------|
| CT-01 | Credenciais válidas geram um token de autenticação | RQ01 | Usuário e senha válidos retornam status 200 e um token | Sem token não é possível alterar nem excluir reservas | Positivo | Alta | — |
| CT-02 | Credenciais inválidas não geram token de autenticação | RQ01 | O token é emitido a partir de usuário e senha válidos | Token emitido para credencial inválida anula o controle de acesso | Negativo | Alta | Status e mensagem da recusa não definidos — ver PEND-01. |
| CT-03 | Listagem sem filtros retorna os IDs das reservas existentes | RQ02 | Sem filtros, retorna status 200 e os IDs de todas as reservas | Fluxo principal de localização de reservas | Positivo | Alta | — |
| CT-04 | Filtro por primeiro nome retorna somente reservas com esse primeiro nome | RQ02 | O filtro por primeiro nome retorna as reservas com o primeiro nome informado | Filtro incorreto expõe ou omite reservas de hóspedes | Positivo | Média | — |
| CT-05 | Filtro por sobrenome retorna somente reservas com esse sobrenome | RQ02 | O filtro por sobrenome retorna as reservas com o sobrenome informado | Filtro incorreto expõe ou omite reservas de hóspedes | Positivo | Média | — |
| CT-06 | Filtro por data de check-in igual à da reserva inclui a reserva | RQ02 | O filtro de check-in retorna reservas com check-in maior ou igual à data informada | Valor limite: a comparação estrita exclui reservas que deveriam ser retornadas | Positivo | Média | — |
| CT-07 | Filtro por data de check-in posterior à da reserva não inclui a reserva | RQ02 | Reservas com check-in anterior à data informada ficam fora do resultado | Filtro sem efeito retorna reservas fora do período | Negativo | Média | — |
| CT-08 | Filtro por data de check-out igual à da reserva inclui a reserva | RQ02 | O filtro de check-out retorna reservas com check-out maior ou igual à data informada | Valor limite: a comparação estrita exclui reservas que deveriam ser retornadas | Positivo | Média | — |
| CT-09 | Filtro por data de check-out posterior à da reserva não inclui a reserva | RQ02 | Reservas com check-out anterior à data informada ficam fora do resultado | Filtro sem efeito retorna reservas fora do período | Negativo | Média | — |
| CT-10 | Consulta de reserva existente retorna todos os seus dados | RQ03 | Pelo ID, retorna status 200 com primeiro nome, sobrenome, preço total, depósito pago, datas de check-in e check-out e necessidades adicionais | Fluxo principal de consulta | Positivo | Alta | — |
| CT-11 | Consulta de reserva com resposta solicitada em XML retorna os dados em XML | RQ03 | A resposta pode ser solicitada em JSON (padrão) ou XML | Consumidores que usam XML ficam sem atendimento | Positivo | Baixa | — |
| CT-12 | Consulta de reserva inexistente não retorna dados de reserva | RQ03 | A consulta retorna a reserva correspondente ao ID informado | Retorno de dados para um ID inexistente induz o consumidor a erro | Negativo | Média | Status e conteúdo da resposta não definidos — ver PEND-04. |
| CT-13 | Criação de reserva com todos os dados válidos registra a reserva | RQ04 | Retorna status 200, o ID gerado e a reserva com os dados enviados | Fluxo principal de negócio | Positivo | Alta | — |
| CT-14 | Criação de reserva com os dados enviados em XML registra a reserva | RQ04 | Os dados podem ser enviados em JSON (padrão) ou XML | Consumidores que enviam XML não conseguem reservar | Positivo | Baixa | — |
| CT-15 | Criação de reserva com resposta solicitada em XML retorna a reserva criada em XML | RQ04 | A resposta pode ser solicitada em JSON (padrão) ou XML | Consumidores que usam XML ficam sem atendimento | Positivo | Baixa | — |
| CT-16 | Criação de reserva sem um campo obrigatório não registra a reserva | RQ04 | Todos os campos da reserva são obrigatórios na criação | Reserva incompleta registrada gera dados inconsistentes | Negativo | Média | Status e mensagem da recusa não definidos — ver PEND-05. |
| CT-17 | Criação de reserva com preço total não numérico não registra a reserva | RQ04 | O preço total é numérico | Valor financeiro inválido registrado compromete a cobrança | Negativo | Média | Status e mensagem da recusa não definidos — ver PEND-06. |
| CT-18 | Atualização completa de reserva autenticada por token substitui os dados | RQ05 | Com token válido, retorna status 200 e a reserva com todos os dados novos | Fluxo principal de alteração | Positivo | Alta | — |
| CT-19 | Atualização completa de reserva autenticada por credencial Basic substitui os dados | RQ05 | A credencial Basic é alternativa ao token | Consumidores que usam Basic não conseguem alterar reservas | Positivo | Média | — |
| CT-20 | Atualização completa de reserva sem autenticação não altera a reserva | RQ05 | A atualização completa exige token ou credencial Basic | Alteração de reserva por quem não está autenticado | Negativo | Alta | Status e mensagem da recusa não definidos — ver PEND-08. |
| CT-21 | Atualização completa de reserva sem um campo obrigatório não altera a reserva | RQ05 | Todos os campos são obrigatórios na atualização completa | Atualização incompleta aceita apaga ou corrompe dados | Negativo | Média | Status e mensagem da recusa não definidos — ver PEND-09. |
| CT-22 | Atualização completa de reserva com os dados enviados em XML substitui os dados | RQ05 | Os dados podem ser enviados em JSON (padrão) ou XML | Consumidores que enviam XML não conseguem alterar reservas | Positivo | Baixa | — |
| CT-23 | Atualização completa de reserva com resposta solicitada em XML retorna a reserva atualizada em XML | RQ05 | A resposta pode ser solicitada em JSON (padrão) ou XML | Consumidores que usam XML ficam sem atendimento | Positivo | Baixa | — |
| CT-24 | Atualização parcial de reserva autenticada por token altera somente os campos enviados | RQ06 | Com token válido, retorna status 200; os campos enviados mudam e os demais se mantêm | Atualização parcial que apaga campos não enviados corrompe a reserva | Positivo | Alta | — |
| CT-25 | Atualização parcial de reserva autenticada por credencial Basic altera somente os campos enviados | RQ06 | A credencial Basic é alternativa ao token | Consumidores que usam Basic não conseguem alterar reservas | Positivo | Média | — |
| CT-26 | Atualização parcial de reserva sem autenticação não altera a reserva | RQ06 | A atualização parcial exige token ou credencial Basic | Alteração de reserva por quem não está autenticado | Negativo | Alta | Status e mensagem da recusa não definidos — ver PEND-10. |
| CT-27 | Atualização parcial de reserva com os dados enviados em XML altera somente os campos enviados | RQ06 | Os dados podem ser enviados em JSON (padrão) ou XML | Consumidores que enviam XML não conseguem alterar reservas | Positivo | Baixa | — |
| CT-28 | Atualização parcial de reserva com resposta solicitada em XML retorna a reserva atualizada em XML | RQ06 | A resposta pode ser solicitada em JSON (padrão) ou XML | Consumidores que usam XML ficam sem atendimento | Positivo | Baixa | — |
| CT-29 | Exclusão de reserva autenticada por token remove a reserva | RQ07 | Com token válido, retorna status 201 e a reserva deixa de constar na listagem | Fluxo principal de cancelamento | Positivo | Alta | O título da seção de resposta é "Success 200" (padrão da ferramenta de documentação), mas a descrição do campo e o exemplo informam 201; o caso adota 201. |
| CT-30 | Exclusão de reserva autenticada por credencial Basic remove a reserva | RQ07 | A credencial Basic é alternativa ao token | Consumidores que usam Basic não conseguem cancelar reservas | Positivo | Média | Mesma observação de status de CT-29. |
| CT-31 | Exclusão de reserva sem autenticação mantém a reserva | RQ07 | A exclusão exige token ou credencial Basic | Exclusão de reserva por quem não está autenticado | Negativo | Alta | Status e mensagem da recusa não definidos — ver PEND-11. |
| CT-32 | Verificação de disponibilidade confirma que a API está no ar | RQ08 | A verificação de disponibilidade responde com status 201 | Indisponibilidade não detectada invalida os demais resultados | Positivo | Média | O título da seção de resposta é "Success 200" (padrão da ferramenta de documentação), mas a descrição do campo e o exemplo informam 201; o caso adota 201. |

## Matriz de Rastreabilidade de Requisitos

| Desc. Critério | IDs dos Casos | Qtd. Casos |
|----------------|---------------|------------|
| RQ01 – Gerar token de autenticação a partir de usuário e senha | CT-01, CT-02 | 2 |
| RQ02 – Listar os IDs das reservas, com filtros por nome e datas | CT-03, CT-04, CT-05, CT-06, CT-07, CT-08, CT-09 | 7 |
| RQ03 – Consultar uma reserva pelo ID, em JSON ou XML | CT-10, CT-11, CT-12 | 3 |
| RQ04 – Criar reserva com todos os campos obrigatórios, em JSON ou XML | CT-13, CT-14, CT-15, CT-16, CT-17 | 5 |
| RQ05 – Atualizar todos os dados de uma reserva, com autenticação | CT-18, CT-19, CT-20, CT-21, CT-22, CT-23 | 6 |
| RQ06 – Atualizar parte dos dados de uma reserva, com autenticação | CT-24, CT-25, CT-26, CT-27, CT-28 | 5 |
| RQ07 – Excluir uma reserva, com autenticação | CT-29, CT-30, CT-31 | 3 |
| RQ08 – Verificar se a API está no ar | CT-32 | 1 |

## Cenários (BDD)

### CT-01 — Credenciais válidas geram um token de autenticação
Dado que possuo credenciais válidas de acesso à API de reservas
Quando solicito a geração de um token de autenticação com essas credenciais
Então a resposta tem status 200
E um token de autenticação é retornado

### CT-02 — Credenciais inválidas não geram token de autenticação
Dado que possuo um usuário de acesso e uma senha que não corresponde a ele
Quando solicito a geração de um token de autenticação com essas credenciais
Então nenhum token de autenticação é retornado

### CT-03 — Listagem sem filtros retorna os IDs das reservas existentes
Dado que existe uma reserva cadastrada
Quando solicito a lista de reservas sem filtros
Então a resposta tem status 200
E a lista contém o ID dessa reserva

### CT-04 — Filtro por primeiro nome retorna somente reservas com esse primeiro nome
Dado que existe uma reserva cadastrada com um primeiro nome exclusivo
Quando solicito a lista de reservas filtrando por esse primeiro nome
Então a resposta tem status 200
E a lista contém o ID dessa reserva
E todas as reservas retornadas possuem esse primeiro nome

### CT-05 — Filtro por sobrenome retorna somente reservas com esse sobrenome
Dado que existe uma reserva cadastrada com um sobrenome exclusivo
Quando solicito a lista de reservas filtrando por esse sobrenome
Então a resposta tem status 200
E a lista contém o ID dessa reserva
E todas as reservas retornadas possuem esse sobrenome

### CT-06 — Filtro por data de check-in igual à da reserva inclui a reserva
Dado que existe uma reserva cadastrada com uma determinada data de check-in
Quando solicito a lista de reservas filtrando pela mesma data de check-in
Então a resposta tem status 200
E a lista contém o ID dessa reserva

### CT-07 — Filtro por data de check-in posterior à da reserva não inclui a reserva
Dado que existe uma reserva cadastrada com uma determinada data de check-in
Quando solicito a lista de reservas filtrando por uma data de check-in posterior à da reserva
Então a resposta tem status 200
E a lista não contém o ID dessa reserva

### CT-08 — Filtro por data de check-out igual à da reserva inclui a reserva
Dado que existe uma reserva cadastrada com uma determinada data de check-out
Quando solicito a lista de reservas filtrando pela mesma data de check-out
Então a resposta tem status 200
E a lista contém o ID dessa reserva

### CT-09 — Filtro por data de check-out posterior à da reserva não inclui a reserva
Dado que existe uma reserva cadastrada com uma determinada data de check-out
Quando solicito a lista de reservas filtrando por uma data de check-out posterior à da reserva
Então a resposta tem status 200
E a lista não contém o ID dessa reserva

### CT-10 — Consulta de reserva existente retorna todos os seus dados
Dado que existe uma reserva cadastrada
Quando consulto essa reserva pelo seu ID
Então a resposta tem status 200
E a reserva retornada contém o primeiro nome, o sobrenome, o preço total, a indicação de depósito pago, as datas de check-in e check-out e as necessidades adicionais cadastradas

### CT-11 — Consulta de reserva com resposta solicitada em XML retorna os dados em XML
Dado que existe uma reserva cadastrada
Quando consulto essa reserva pelo seu ID solicitando a resposta em XML
Então a resposta tem status 200
E os dados cadastrados da reserva são retornados em XML

### CT-12 — Consulta de reserva inexistente não retorna dados de reserva
Dado que existe um ID que não corresponde a nenhuma reserva
Quando consulto a reserva por esse ID
Então nenhum dado de reserva é retornado

### CT-13 — Criação de reserva com todos os dados válidos registra a reserva
Dado que tenho os dados completos e válidos de uma nova reserva
Quando solicito a criação da reserva
Então a resposta tem status 200
E um ID é gerado para a reserva
E a reserva retornada contém exatamente os dados enviados

### CT-14 — Criação de reserva com os dados enviados em XML registra a reserva
Dado que tenho os dados completos e válidos de uma nova reserva em XML
Quando solicito a criação da reserva enviando os dados em XML
Então a resposta tem status 200
E a consulta da reserva criada retorna os dados enviados

### CT-15 — Criação de reserva com resposta solicitada em XML retorna a reserva criada em XML
Dado que tenho os dados completos e válidos de uma nova reserva
Quando solicito a criação da reserva pedindo a resposta em XML
Então a resposta tem status 200
E o ID gerado e os dados da reserva são retornados em XML

### CT-16 — Criação de reserva sem um campo obrigatório não registra a reserva
Dado que tenho os dados de uma nova reserva com um sobrenome exclusivo e sem o primeiro nome
Quando solicito a criação da reserva
Então a lista de reservas filtrada por esse sobrenome não contém nenhuma reserva

### CT-17 — Criação de reserva com preço total não numérico não registra a reserva
Dado que tenho os dados de uma nova reserva com um sobrenome exclusivo e o preço total em texto
Quando solicito a criação da reserva
Então a lista de reservas filtrada por esse sobrenome não contém nenhuma reserva

### CT-18 — Atualização completa de reserva autenticada por token substitui os dados
Dado que existe uma reserva cadastrada
E que possuo um token de autenticação válido
Quando atualizo todos os dados dessa reserva informando o token
Então a resposta tem status 200
E a reserva retornada contém exatamente os novos dados

### CT-19 — Atualização completa de reserva autenticada por credencial Basic substitui os dados
Dado que existe uma reserva cadastrada
E que possuo credenciais válidas de acesso à API de reservas
Quando atualizo todos os dados dessa reserva autenticando com credencial Basic
Então a resposta tem status 200
E a reserva retornada contém exatamente os novos dados

### CT-20 — Atualização completa de reserva sem autenticação não altera a reserva
Dado que existe uma reserva cadastrada
Quando tento atualizar todos os dados dessa reserva sem informar autenticação
Então a consulta da reserva retorna os dados originais

### CT-21 — Atualização completa de reserva sem um campo obrigatório não altera a reserva
Dado que existe uma reserva cadastrada
E que possuo um token de autenticação válido
Quando atualizo essa reserva informando o token, mas sem o primeiro nome
Então a consulta da reserva retorna os dados originais

### CT-22 — Atualização completa de reserva com os dados enviados em XML substitui os dados
Dado que existe uma reserva cadastrada
E que possuo um token de autenticação válido
Quando atualizo todos os dados dessa reserva enviando os novos dados em XML e informando o token
Então a resposta tem status 200
E a consulta da reserva retorna os novos dados

### CT-23 — Atualização completa de reserva com resposta solicitada em XML retorna a reserva atualizada em XML
Dado que existe uma reserva cadastrada
E que possuo um token de autenticação válido
Quando atualizo todos os dados dessa reserva informando o token e pedindo a resposta em XML
Então a resposta tem status 200
E os novos dados da reserva são retornados em XML

### CT-24 — Atualização parcial de reserva autenticada por token altera somente os campos enviados
Dado que existe uma reserva cadastrada
E que possuo um token de autenticação válido
Quando atualizo somente o primeiro nome e o sobrenome dessa reserva informando o token
Então a resposta tem status 200
E a reserva retornada contém o novo primeiro nome e o novo sobrenome
E os demais dados da reserva permanecem iguais aos originais

### CT-25 — Atualização parcial de reserva autenticada por credencial Basic altera somente os campos enviados
Dado que existe uma reserva cadastrada
E que possuo credenciais válidas de acesso à API de reservas
Quando atualizo somente as necessidades adicionais dessa reserva autenticando com credencial Basic
Então a resposta tem status 200
E a reserva retornada contém as novas necessidades adicionais
E os demais dados da reserva permanecem iguais aos originais

### CT-26 — Atualização parcial de reserva sem autenticação não altera a reserva
Dado que existe uma reserva cadastrada
Quando tento atualizar somente o primeiro nome dessa reserva sem informar autenticação
Então a consulta da reserva retorna os dados originais

### CT-27 — Atualização parcial de reserva com os dados enviados em XML altera somente os campos enviados
Dado que existe uma reserva cadastrada
E que possuo um token de autenticação válido
Quando atualizo somente o primeiro nome dessa reserva enviando o dado em XML e informando o token
Então a resposta tem status 200
E a consulta da reserva retorna o novo primeiro nome
E os demais dados da reserva permanecem iguais aos originais

### CT-28 — Atualização parcial de reserva com resposta solicitada em XML retorna a reserva atualizada em XML
Dado que existe uma reserva cadastrada
E que possuo um token de autenticação válido
Quando atualizo somente o primeiro nome dessa reserva informando o token e pedindo a resposta em XML
Então a resposta tem status 200
E a reserva retornada em XML contém o novo primeiro nome e os demais dados originais

### CT-29 — Exclusão de reserva autenticada por token remove a reserva
Dado que existe uma reserva cadastrada
E que possuo um token de autenticação válido
Quando excluo essa reserva informando o token
Então a resposta tem status 201
E a lista de reservas não contém mais o ID dessa reserva

### CT-30 — Exclusão de reserva autenticada por credencial Basic remove a reserva
Dado que existe uma reserva cadastrada
E que possuo credenciais válidas de acesso à API de reservas
Quando excluo essa reserva autenticando com credencial Basic
Então a resposta tem status 201
E a lista de reservas não contém mais o ID dessa reserva

### CT-31 — Exclusão de reserva sem autenticação mantém a reserva
Dado que existe uma reserva cadastrada
Quando tento excluir essa reserva sem informar autenticação
Então a lista de reservas continua contendo o ID dessa reserva

### CT-32 — Verificação de disponibilidade confirma que a API está no ar
Dado que desejo confirmar a disponibilidade da API de reservas
Quando faço a verificação de disponibilidade
Então a resposta tem status 201

## Pendências
- A documentação não descreve nenhuma resposta de erro (status ou conteúdo). Os casos abaixo dependem dessa definição pelo responsável pela API para virarem cenários.
- O envio de dados no formato URL-encoded aparece em exemplos da documentação, mas não está na lista de formatos aceitos (só JSON e XML). Ficou fora do escopo até a confirmação de que é suportado.
- A documentação não informa por quanto tempo um token vale nem por quanto tempo as reservas permanecem. A API é um ambiente público compartilhado, então a massa criada por cada caso pode ser alterada ou removida por terceiros durante a execução.

### PEND-01 — Resposta da geração de token com credenciais inválidas
Dado que possuo um usuário de acesso e uma senha que não corresponde a ele
Quando solicito a geração de um token de autenticação com essas credenciais
Então falta definir o status e a mensagem da resposta que indica a recusa das credenciais

### PEND-02 — Listagem com filtros por primeiro nome e sobrenome combinados
Dado que existem reservas com o mesmo primeiro nome e sobrenomes diferentes
Quando solicito a lista de reservas filtrando ao mesmo tempo por um primeiro nome e um sobrenome
Então falta definir se o resultado deve atender às duas condições ou a qualquer uma delas

### PEND-03 — Listagem com filtro de data fora do formato AAAA-MM-DD
Dado que desejo listar reservas por data de check-in
Quando solicito a lista de reservas informando a data de check-in fora do formato AAAA-MM-DD
Então falta definir se a requisição é recusada (com qual status e mensagem) ou se o filtro é ignorado

### PEND-04 — Resposta da consulta de reserva inexistente
Dado que existe um ID que não corresponde a nenhuma reserva
Quando consulto a reserva por esse ID
Então falta definir o status e o conteúdo da resposta para reserva não encontrada

### PEND-05 — Resposta da criação de reserva sem um campo obrigatório
Dado que tenho os dados de uma nova reserva sem o primeiro nome
Quando solicito a criação da reserva
Então falta definir o status e a mensagem da resposta que indica o campo obrigatório ausente

### PEND-06 — Resposta da criação de reserva com preço total não numérico
Dado que tenho os dados de uma nova reserva com o preço total em texto
Quando solicito a criação da reserva
Então falta definir o status e a mensagem da resposta que indica o tipo de dado inválido

### PEND-07 — Criação de reserva com data de check-out anterior à data de check-in
Dado que tenho os dados de uma nova reserva com a data de check-out anterior à data de check-in
Quando solicito a criação da reserva
Então falta definir se essa combinação de datas é permitida e, se não for, o status e a mensagem da recusa

### PEND-08 — Resposta da atualização completa de reserva sem autenticação
Dado que existe uma reserva cadastrada
Quando tento atualizar todos os dados dessa reserva sem informar autenticação
Então falta definir o status e a mensagem da resposta que indica a falta de autenticação

### PEND-09 — Resposta da atualização completa de reserva sem um campo obrigatório
Dado que existe uma reserva cadastrada
E que possuo um token de autenticação válido
Quando atualizo essa reserva informando o token, mas sem o primeiro nome
Então falta definir o status e a mensagem da resposta que indica o campo obrigatório ausente

### PEND-10 — Resposta da atualização parcial de reserva sem autenticação
Dado que existe uma reserva cadastrada
Quando tento atualizar somente o primeiro nome dessa reserva sem informar autenticação
Então falta definir o status e a mensagem da resposta que indica a falta de autenticação

### PEND-11 — Resposta da exclusão de reserva sem autenticação
Dado que existe uma reserva cadastrada
Quando tento excluir essa reserva sem informar autenticação
Então falta definir o status e a mensagem da resposta que indica a falta de autenticação

### PEND-12 — Exclusão de reserva inexistente
Dado que existe um ID que não corresponde a nenhuma reserva
E que possuo um token de autenticação válido
Quando excluo a reserva com esse ID informando o token
Então falta definir o status e o conteúdo da resposta para reserva não encontrada
