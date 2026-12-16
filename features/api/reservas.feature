# language: pt

Funcionalidade: Reservas - API Restful-booker

  Cenário: CT-01 — Credenciais válidas geram um token de autenticação
    Dado que possuo credenciais válidas de acesso à API de reservas
    Quando solicito a geração de um token de autenticação com essas credenciais
    Então a resposta tem status 200
    E um token de autenticação é retornado

  Cenário: CT-02 — Credenciais inválidas não geram token de autenticação
    Dado que possuo um usuário de acesso e uma senha que não corresponde a ele
    Quando solicito a geração de um token de autenticação com essas credenciais
    Então nenhum token de autenticação é retornado

  Cenário: CT-03 — Listagem sem filtros retorna os IDs das reservas existentes
    Dado que existe uma reserva cadastrada
    Quando solicito a lista de reservas sem filtros
    Então a resposta tem status 200
    E a lista contém o ID dessa reserva

  Cenário: CT-04 — Filtro por primeiro nome retorna somente reservas com esse primeiro nome
    Dado que existe uma reserva cadastrada com um primeiro nome exclusivo
    Quando solicito a lista de reservas filtrando por esse primeiro nome
    Então a resposta tem status 200
    E a lista contém o ID dessa reserva
    E todas as reservas retornadas possuem esse primeiro nome

  Cenário: CT-05 — Filtro por sobrenome retorna somente reservas com esse sobrenome
    Dado que existe uma reserva cadastrada com um sobrenome exclusivo
    Quando solicito a lista de reservas filtrando por esse sobrenome
    Então a resposta tem status 200
    E a lista contém o ID dessa reserva
    E todas as reservas retornadas possuem esse sobrenome

  Cenário: CT-06 — Filtro por data de check-in igual à da reserva inclui a reserva
    Dado que existe uma reserva cadastrada com uma determinada data de check-in
    Quando solicito a lista de reservas filtrando pela mesma data de check-in
    Então a resposta tem status 200
    E a lista contém o ID dessa reserva

  Cenário: CT-07 — Filtro por data de check-in posterior à da reserva não inclui a reserva
    Dado que existe uma reserva cadastrada com uma determinada data de check-in
    Quando solicito a lista de reservas filtrando por uma data de check-in posterior à da reserva
    Então a resposta tem status 200
    E a lista não contém o ID dessa reserva

  Cenário: CT-08 — Filtro por data de check-out igual à da reserva inclui a reserva
    Dado que existe uma reserva cadastrada com uma determinada data de check-out
    Quando solicito a lista de reservas filtrando pela mesma data de check-out
    Então a resposta tem status 200
    E a lista contém o ID dessa reserva

  Cenário: CT-09 — Filtro por data de check-out posterior à da reserva não inclui a reserva
    Dado que existe uma reserva cadastrada com uma determinada data de check-out
    Quando solicito a lista de reservas filtrando por uma data de check-out posterior à da reserva
    Então a resposta tem status 200
    E a lista não contém o ID dessa reserva

  Cenário: CT-10 — Consulta de reserva existente retorna todos os seus dados
    Dado que existe uma reserva cadastrada
    Quando consulto essa reserva pelo seu ID
    Então a resposta tem status 200
    E a reserva retornada contém o primeiro nome, o sobrenome, o preço total, a indicação de depósito pago, as datas de check-in e check-out e as necessidades adicionais cadastradas

  Cenário: CT-11 — Consulta de reserva com resposta solicitada em XML retorna os dados em XML
    Dado que existe uma reserva cadastrada
    Quando consulto essa reserva pelo seu ID solicitando a resposta em XML
    Então a resposta tem status 200
    E os dados cadastrados da reserva são retornados em XML

  Cenário: CT-12 — Consulta de reserva inexistente não retorna dados de reserva
    Dado que existe um ID que não corresponde a nenhuma reserva
    Quando consulto a reserva por esse ID
    Então nenhum dado de reserva é retornado

  Cenário: CT-13 — Criação de reserva com todos os dados válidos registra a reserva
    Dado que tenho os dados completos e válidos de uma nova reserva
    Quando solicito a criação da reserva
    Então a resposta tem status 200
    E um ID é gerado para a reserva
    E a reserva retornada contém exatamente os dados enviados

  Cenário: CT-14 — Criação de reserva com os dados enviados em XML registra a reserva
    Dado que tenho os dados completos e válidos de uma nova reserva em XML
    Quando solicito a criação da reserva enviando os dados em XML
    Então a resposta tem status 200
    E a consulta da reserva criada retorna os dados enviados

  Cenário: CT-15 — Criação de reserva com resposta solicitada em XML retorna a reserva criada em XML
    Dado que tenho os dados completos e válidos de uma nova reserva
    Quando solicito a criação da reserva pedindo a resposta em XML
    Então a resposta tem status 200
    E o ID gerado e os dados da reserva são retornados em XML

  Cenário: CT-16 — Criação de reserva sem um campo obrigatório não registra a reserva
    Dado que tenho os dados de uma nova reserva com um sobrenome exclusivo e sem o primeiro nome
    Quando solicito a criação da reserva
    Então a lista de reservas filtrada por esse sobrenome não contém nenhuma reserva

  Cenário: CT-17 — Criação de reserva com preço total não numérico não registra a reserva
    Dado que tenho os dados de uma nova reserva com um sobrenome exclusivo e o preço total em texto
    Quando solicito a criação da reserva
    Então a lista de reservas filtrada por esse sobrenome não contém nenhuma reserva

  Cenário: CT-18 — Atualização completa de reserva autenticada por token substitui os dados
    Dado que existe uma reserva cadastrada
    E que possuo um token de autenticação válido
    Quando atualizo todos os dados dessa reserva informando o token
    Então a resposta tem status 200
    E a reserva retornada contém exatamente os novos dados

  Cenário: CT-19 — Atualização completa de reserva autenticada por credencial Basic substitui os dados
    Dado que existe uma reserva cadastrada
    E que possuo credenciais válidas de acesso à API de reservas
    Quando atualizo todos os dados dessa reserva autenticando com credencial Basic
    Então a resposta tem status 200
    E a reserva retornada contém exatamente os novos dados

  Cenário: CT-20 — Atualização completa de reserva sem autenticação não altera a reserva
    Dado que existe uma reserva cadastrada
    Quando tento atualizar todos os dados dessa reserva sem informar autenticação
    Então a consulta da reserva retorna os dados originais

  Cenário: CT-21 — Atualização completa de reserva sem um campo obrigatório não altera a reserva
    Dado que existe uma reserva cadastrada
    E que possuo um token de autenticação válido
    Quando atualizo essa reserva informando o token, mas sem o primeiro nome
    Então a consulta da reserva retorna os dados originais

  Cenário: CT-22 — Atualização completa de reserva com os dados enviados em XML substitui os dados
    Dado que existe uma reserva cadastrada
    E que possuo um token de autenticação válido
    Quando atualizo todos os dados dessa reserva enviando os novos dados em XML e informando o token
    Então a resposta tem status 200
    E a consulta da reserva retorna os novos dados

  Cenário: CT-23 — Atualização completa de reserva com resposta solicitada em XML retorna a reserva atualizada em XML
    Dado que existe uma reserva cadastrada
    E que possuo um token de autenticação válido
    Quando atualizo todos os dados dessa reserva informando o token e pedindo a resposta em XML
    Então a resposta tem status 200
    E os novos dados da reserva são retornados em XML

  Cenário: CT-24 — Atualização parcial de reserva autenticada por token altera somente os campos enviados
    Dado que existe uma reserva cadastrada
    E que possuo um token de autenticação válido
    Quando atualizo somente o primeiro nome e o sobrenome dessa reserva informando o token
    Então a resposta tem status 200
    E a reserva retornada contém o novo primeiro nome e o novo sobrenome
    E os demais dados da reserva permanecem iguais aos originais

  Cenário: CT-25 — Atualização parcial de reserva autenticada por credencial Basic altera somente os campos enviados
    Dado que existe uma reserva cadastrada
    E que possuo credenciais válidas de acesso à API de reservas
    Quando atualizo somente as necessidades adicionais dessa reserva autenticando com credencial Basic
    Então a resposta tem status 200
    E a reserva retornada contém as novas necessidades adicionais
    E os demais dados da reserva permanecem iguais aos originais

  Cenário: CT-26 — Atualização parcial de reserva sem autenticação não altera a reserva
    Dado que existe uma reserva cadastrada
    Quando tento atualizar somente o primeiro nome dessa reserva sem informar autenticação
    Então a consulta da reserva retorna os dados originais

  Cenário: CT-27 — Atualização parcial de reserva com os dados enviados em XML altera somente os campos enviados
    Dado que existe uma reserva cadastrada
    E que possuo um token de autenticação válido
    Quando atualizo somente o primeiro nome dessa reserva enviando o dado em XML e informando o token
    Então a resposta tem status 200
    E a consulta da reserva retorna o novo primeiro nome
    E os demais dados da reserva permanecem iguais aos originais

  Cenário: CT-28 — Atualização parcial de reserva com resposta solicitada em XML retorna a reserva atualizada em XML
    Dado que existe uma reserva cadastrada
    E que possuo um token de autenticação válido
    Quando atualizo somente o primeiro nome dessa reserva informando o token e pedindo a resposta em XML
    Então a resposta tem status 200
    E a reserva retornada em XML contém o novo primeiro nome e os demais dados originais

  Cenário: CT-29 — Exclusão de reserva autenticada por token remove a reserva
    Dado que existe uma reserva cadastrada
    E que possuo um token de autenticação válido
    Quando excluo essa reserva informando o token
    Então a resposta tem status 201
    E a lista de reservas não contém mais o ID dessa reserva

  Cenário: CT-30 — Exclusão de reserva autenticada por credencial Basic remove a reserva
    Dado que existe uma reserva cadastrada
    E que possuo credenciais válidas de acesso à API de reservas
    Quando excluo essa reserva autenticando com credencial Basic
    Então a resposta tem status 201
    E a lista de reservas não contém mais o ID dessa reserva

  Cenário: CT-31 — Exclusão de reserva sem autenticação mantém a reserva
    Dado que existe uma reserva cadastrada
    Quando tento excluir essa reserva sem informar autenticação
    Então a lista de reservas continua contendo o ID dessa reserva

  Cenário: CT-32 — Verificação de disponibilidade confirma que a API está no ar
    Dado que desejo confirmar a disponibilidade da API de reservas
    Quando faço a verificação de disponibilidade
    Então a resposta tem status 201
