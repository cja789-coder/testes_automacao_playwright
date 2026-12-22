# language: pt

Funcionalidade: Cadastro de Cliente - Practice Software Testing

  @db
  Cenário: CT-01 — Cadastro com todos os dados válidos grava a conta com os dados informados
    Dado que não existe conta cadastrada com o e-mail que vou informar
    Quando faço o cadastro informando todos os dados válidos
    Então a conta é criada com esse e-mail
    E a conta gravada contém exatamente o nome, o sobrenome, a data de nascimento, a rua, o código postal, a cidade, o estado, o país e o telefone informados

  @db
  Cenário: CT-02 — Cadastro com e-mail de 254 caracteres grava o e-mail completo
    Dado que não existe conta cadastrada com um e-mail válido de 254 caracteres
    Quando faço o cadastro informando esse e-mail e os demais dados válidos
    Então a conta é criada com o e-mail completo, com os 254 caracteres informados

  @db
  Cenário: CT-03 — Cadastro com e-mail de 257 caracteres não cria a conta
    Dado que não existe conta cadastrada com um e-mail de 257 caracteres
    Quando tento fazer o cadastro informando esse e-mail e os demais dados válidos
    Então nenhuma conta é criada com esse e-mail

  @db
  Cenário: CT-04 — Cadastro com e-mail já cadastrado é recusado e não duplica a conta
    Dado que já existe uma conta cadastrada com um determinado e-mail
    Quando tento fazer um novo cadastro com o mesmo e-mail e os demais dados válidos
    Então a mensagem "Email is already in use." é exibida
    E continua existindo uma única conta com esse e-mail
