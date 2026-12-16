---
name: playwright-api-exploration
description: Use para explorar um endpoint de API (requisição, resposta, status, autenticação) antes de escrever ou ajustar um step em `steps/api/*.ts`.
allowed-tools: Bash(curl:*)
---

# Exploração de API com curl

## Fluxo de exploração

1. Descubra o endpoint e o método (GET/POST/...) a partir da documentação da API ou do requisito
   do cenário.
2. Identifique como a API autentica (token fixo ou login por credenciais — Diretrizes §11) e explore com o modelo correspondente.
3. Faça a requisição com `curl`, incluindo headers relevantes (`-H "Authorization: Bearer
   <token>"`, `-H "Content-Type: application/json"`) e, se houver corpo, `-d '<json>'`.
4. Inspecione status (`curl -i` mostra os headers de resposta, incluindo o status) e corpo
   (formate com `| jq` se disponível, ou leia o JSON bruto).
5. Repita variando parâmetros/corpo até confirmar o comportamento esperado pelo cenário (sucesso,
   erro de validação, não autorizado, etc.).
6. Anote no `.env.example` qualquer nova variável de ambiente necessária (`<APP>_BASE_URL`, credenciais
   etc.) — nunca hardcode valores reais. A URL da API vem de `<APP>_BASE_URL` do ambiente em uso (Diretrizes §7).

## Comandos essenciais

- requisição simples: `curl -s <url>`
- com status e headers: `curl -si <url>`
- autenticado, token fixo: `curl -si -H "Authorization: Bearer $<APP>_AUTH_TOKEN" <url>`
- autenticado, login por credenciais: obtenha o token (`curl -s -X POST -H "Content-Type: application/json" -d '{"username":"…","password":"…"}' <url>/auth`) e envie-o como a API exige (por exemplo, `-H "Cookie: token=<token>"`)
- POST com corpo JSON: `curl -si -X POST -H "Content-Type: application/json" -d '{"campo":"valor"}' <url>`
- formatando JSON: `curl -s <url> | jq` (se `jq` não estiver disponível, leia o JSON bruto)

## Do curl para o step

O resultado da exploração alimenta o step em `steps/api/*.steps.ts`:

- status esperado → `expect(apiState.response!.status()).toBe(<status>)` (Diretrizes §5/§11);
- corpo esperado → `toEqual`/`toContain`/matchers assimétricos do `expect`, conforme Diretrizes §5;
- autenticação → conforme o modelo identificado (Diretrizes §11): reutilize o helper existente em `steps/api/support/` ou, se não houver para esse modelo, crie-o ali; não repita a lógica de autenticação inline em cada step;
- nova variável de ambiente obrigatória → `requireEnv('NOME')` importado de `config/ambiente.ts`, documentada em
  `.env.example`.

## Referência

Convenções completas da trilha de API: `docs/DIRETRIZES_AUTOMACAO_PLAYWRIGHT_BDD_CLAUDE.md` §11.
