# language: pt

Funcionalidade: Catálogo e Integridade de Dados - Banco do Practice Software Testing

  @db
  Cenário: CT-05 — Banco recusa uma segunda conta com e-mail já cadastrado
    Dado que já existe uma conta com um determinado e-mail
    Quando uma segunda conta com o mesmo e-mail é gravada diretamente no banco
    Então a gravação é recusada
    E continua existindo uma única conta com esse e-mail

  @db
  Cenário: CT-06 — Banco recusa item de fatura ligado a uma fatura inexistente
    Dado que existe um produto cadastrado e não existe a fatura indicada
    Quando um item de fatura desse produto, ligado a essa fatura, é gravado diretamente no banco
    Então a gravação é recusada
    E nenhum item é gravado para essa fatura
