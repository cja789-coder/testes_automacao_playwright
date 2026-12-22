# Plano de Testes — Cadastro de Cliente

## Contexto
- Origem das regras: documento indicado pelo usuário — `docs/user-stories/v5.md` do repositório do Practice Software Testing, história "User Registration" (AC1 a AC6).
- Aplicação/URL alvo: Practice Software Testing local (`sprint5-with-bugs`), loja em `localhost:4200`, com conferência no banco de dados da aplicação. Exige o ambiente local (`TEST_ENV=local`); o site público não dá acesso ao banco.
- Classificação: Híbrido — o cadastro é feito pela tela da loja e o resultado é conferido no banco de dados.
- Escopo: o que o cadastro grava no banco (AC1, AC5 e AC6). Fora do escopo deste plano, por não terem efeito no banco: a exibição dos campos do formulário (AC1), a lista de requisitos da senha e a validação em tempo real (AC2, AC3), o indicador de força da senha (AC4), o envio do e-mail de confirmação e o redirecionamento para o login (AC6). Esses comportamentos cabem num plano da trilha Web.

## Cenários de Teste

| ID    | Caso | Requisito | Regra coberta | Risco | Classificação | Prioridade | Observação/Pendência |
|-------|------|-----------|---------------|-------|---------------|------------|----------------------|
| CT-01 | Cadastro com todos os dados válidos grava a conta com os dados informados | AC6 – Cadastro com sucesso | Com todos os campos válidos, a conta é criada | Alto: a loja confirma o cadastro, mas a conta não é gravada ou é gravada com dados diferentes dos informados | Positivo | Alta | A senha não entra na comparação: a forma de armazenamento não é definida pela história (PEND-01) |
| CT-02 | Cadastro com e-mail de 254 caracteres grava o e-mail completo | AC1 – Campos do formulário | O e-mail aceita até 256 caracteres, em formato válido pela RFC | Alto: um e-mail válido e longo é aceito na tela, mas gravado cortado ou recusado pelo banco | Positivo | Alta | 254 é o maior tamanho que atende às duas condições do AC1 ao mesmo tempo (limite de 256 e formato da RFC, que admite até 254). Os tamanhos 255 e 256 dependem de esclarecimento (PEND-03) |
| CT-03 | Cadastro com e-mail de 257 caracteres não cria a conta | AC1 – Campos do formulário | O e-mail aceita até 256 caracteres | Médio: um e-mail acima do limite gera uma conta | Negativo | Média | A história não define a mensagem exibida nesse caso; o caso verifica apenas que a conta não é criada |
| CT-04 | Cadastro com e-mail já cadastrado é recusado e não duplica a conta | AC5 – E-mail duplicado | Com e-mail já cadastrado, o cadastro exibe "Email is already in use." | Alto: duas contas com o mesmo e-mail | Negativo | Alta | A não duplicação decorre da recusa pelo e-mail já em uso; confirmar com o responsável pela história |

## Matriz de Rastreabilidade de Requisitos

| Desc. Critério | IDs dos Casos | Qtd. Casos |
|----------------|---------------|------------|
| AC6 – Cadastro com sucesso: com todos os campos válidos, a conta é criada | CT-01 | 1 |
| AC1 – Campos do formulário: e-mail com até 256 caracteres, em formato válido pela RFC | CT-02, CT-03 | 2 |
| AC5 – E-mail duplicado: o erro "Email is already in use." é exibido | CT-04 | 1 |

## Cenários (BDD)

### CT-01 — Cadastro com todos os dados válidos grava a conta com os dados informados
Dado que não existe conta cadastrada com o e-mail que vou informar
Quando faço o cadastro informando todos os dados válidos
Então a conta é criada com esse e-mail
E a conta gravada contém exatamente o nome, o sobrenome, a data de nascimento, a rua, o código postal, a cidade, o estado, o país e o telefone informados

### CT-02 — Cadastro com e-mail de 254 caracteres grava o e-mail completo
Dado que não existe conta cadastrada com um e-mail válido de 254 caracteres
Quando faço o cadastro informando esse e-mail e os demais dados válidos
Então a conta é criada com o e-mail completo, com os 254 caracteres informados

### CT-03 — Cadastro com e-mail de 257 caracteres não cria a conta
Dado que não existe conta cadastrada com um e-mail de 257 caracteres
Quando tento fazer o cadastro informando esse e-mail e os demais dados válidos
Então nenhuma conta é criada com esse e-mail

### CT-04 — Cadastro com e-mail já cadastrado é recusado e não duplica a conta
Dado que já existe uma conta cadastrada com um determinado e-mail
Quando tento fazer um novo cadastro com o mesmo e-mail e os demais dados válidos
Então a mensagem "Email is already in use." é exibida
E continua existindo uma única conta com esse e-mail

## Pendências
- Ambiente: os casos dependem do ambiente local com banco acessível (loja, API e MariaDB do Practice Software Testing em execução) e dos usuários de teste do banco já criados.

### PEND-01 — Forma de armazenamento da senha
Dado que faço o cadastro informando uma senha válida
Quando a conta é criada
Então <a história não define como a senha deve ser armazenada (por exemplo, protegida por hash e nunca igual à senha digitada); o responsável precisa definir esse requisito para que o caso possa ser criado>

### PEND-02 — Perfil e situação da conta criada
Dado que faço o cadastro com todos os dados válidos
Quando a conta é criada
Então <a história não define o perfil da nova conta (cliente ou administrador) nem a situação inicial (ativa, sem tentativas de login com falha); o responsável precisa definir esses valores para que o caso possa ser criado>

### PEND-03 — Limite do e-mail entre 255 e 256 caracteres
Dado que não existe conta cadastrada com um e-mail de 255 ou de 256 caracteres
Quando faço o cadastro informando esse e-mail e os demais dados válidos
Então <o AC1 admite até 256 caracteres, mas também exige formato válido pela RFC, que limita o endereço a 254; o responsável precisa definir se 255 e 256 devem ser aceitos para que os casos possam ser criados>

## Defeitos encontrados

### DEF-01 — Cadastro bloqueado pela validação de país (sprint5-with-bugs)
- Execução: 2026-12-22, ambiente local, chromium — relatório `reports/2026-12-22_09-31-15/`.
- Comportamento: com todos os campos preenchidos e um país selecionado, o formulário exibe "Country is required." e não envia o cadastro. Também ocorre na with-bugs pública. Não consta no catálogo de bugs da aplicação (o #52 é só a troca dos rótulos de estado e país).
- Impacto: CT-01, CT-02 e CT-04 falham. CT-03 passa, mas pelo bloqueio do país, não pela regra do tamanho do e-mail.
- Risco conhecido: as verificações no banco do CT-01, CT-02 e da segunda etapa do CT-04 ainda não foram exercitadas por uma execução em que o cadastro seja enviado.

### DEF-02 — Coluna de e-mail menor que o limite do AC1 (sprint5-with-bugs)
- Constatado em 2026-12-22 na estrutura do banco `toolshop` (consulta só de leitura): `users.email` é `varchar(60)`, abaixo dos 256 caracteres do AC1.
- Impacto: mesmo sem o DEF-01, o CT-02 (e-mail de 254 caracteres) não teria o e-mail gravado por completo.
