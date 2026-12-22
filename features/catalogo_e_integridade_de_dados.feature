# language: pt

Funcionalidade: Catálogo e Integridade de Dados - Practice Software Testing

  @db
  Cenário: CT-01 — Página de detalhe exibe o nome, a descrição, o preço, a categoria e a marca gravados para o produto
    Dado que existe um produto cadastrado sem oferta por localização e sem aluguel
    Quando acesso a página de detalhe desse produto
    Então o nome, a descrição, o preço, a categoria e a marca exibidos são os gravados para esse produto
