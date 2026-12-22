# language: pt

Funcionalidade: Catálogo e Integridade de Dados - API do Practice Software Testing

  @db
  Cenário: CT-02 — Marca cadastrada é gravada com o nome e o identificador (slug) informados
    Dado que não existe marca cadastrada com o identificador que vou informar
    Quando cadastro uma marca informando o nome e o identificador
    Então a marca é gravada com o nome e o identificador informados

  @db
  Cenário: CT-03 — Marca gravada é retornada na consulta com o nome e o identificador (slug) gravados
    Dado que existe uma marca gravada
    Quando consulto essa marca
    Então a marca retornada tem o nome e o identificador gravados

  @db
  Cenário: CT-04 — Produto cadastrado fica ligado à marca e à categoria informadas
    Dado que existem uma marca e uma categoria cadastradas
    Quando cadastro um produto informando essa marca e essa categoria
    Então o produto é gravado ligado a essa marca e a essa categoria
