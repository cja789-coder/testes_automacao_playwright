# Consultas de exploração (somente leitura)

Substitua `toolshop` e `<tabela>` conforme o caso. Todas retornam pouco texto.

```sql
-- Tabelas e volume aproximado
SELECT table_name, table_rows FROM information_schema.tables WHERE table_schema='toolshop';

-- Colunas de uma tabela (tipo, nulidade, padrão, chave)
SELECT column_name, column_type, is_nullable, column_default, column_key
FROM information_schema.columns WHERE table_schema='toolshop' AND table_name='<tabela>' ORDER BY ordinal_position;

-- FKs que saem ou chegam numa tabela (define a ordem de limpeza)
SELECT k.table_name, k.column_name, k.referenced_table_name, r.delete_rule
FROM information_schema.key_column_usage k
JOIN information_schema.referential_constraints r USING (constraint_schema, constraint_name)
WHERE k.table_schema='toolshop' AND '<tabela>' IN (k.table_name, k.referenced_table_name);

-- Índices únicos
SELECT index_name, GROUP_CONCAT(column_name) FROM information_schema.statistics
WHERE table_schema='toolshop' AND table_name='<tabela>' AND non_unique=0 GROUP BY index_name;

-- Valores de um ENUM
SELECT column_type FROM information_schema.columns
WHERE table_schema='toolshop' AND table_name='<tabela>' AND column_name='<coluna>';

-- Massa candidata para um Dado (exemplo: produto sem estoque)
SELECT id, name, stock FROM products WHERE stock = 0 LIMIT 3;

-- Sobras de execuções anteriores (marcador de massa de teste)
SELECT 'users', COUNT(*) FROM users WHERE email LIKE 'qa.%@exemplo.test';

-- Snapshot do contrato do schema (categoria E): uma linha por coluna
SELECT table_name, column_name, column_type, is_nullable FROM information_schema.columns
WHERE table_schema='toolshop' ORDER BY table_name, ordinal_position;
```

Ordem de exclusão no `toolshop` (filhos → pais, todas as FKs são `RESTRICT`):
`invoice_items` → `invoices` → `favorites` → `contact_request_replies` → `contact_requests` → `users`; `products` → `product_images`, `brands`, `categories` (as subcategorias antes da categoria pai).
