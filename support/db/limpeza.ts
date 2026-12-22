import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

/** Registro criado por um cenário: tabela e id (chave primária `id`). */
export type RegistroDeMassa = { tabela: string; id: number };

export type ResultadoDaLimpeza = {
  apagadas: RegistroDeMassa[];
  jaRemovidas: RegistroDeMassa[];
  falhas: (RegistroDeMassa & { erro: string })[];
};

type Dependente = { tabela: string; coluna: string };

/** FKs da base: para cada tabela principal, as tabelas e colunas que apontam para ela. */
async function dependentesPorTabela(pool: Pool, base: string): Promise<Map<string, Dependente[]>> {
  const [linhas] = await pool.query<RowDataPacket[]>(
    `SELECT table_name AS tabela, column_name AS coluna, referenced_table_name AS principal
       FROM information_schema.key_column_usage
      WHERE table_schema = ? AND referenced_table_name IS NOT NULL`,
    [base],
  );
  const mapa = new Map<string, Dependente[]>();
  for (const { tabela, coluna, principal } of linhas) {
    mapa.set(principal, [...(mapa.get(principal) ?? []), { tabela, coluna }]);
  }
  return mapa;
}

/**
 * Apaga os registros do cenário, do último criado ao primeiro. Antes de cada um, apaga
 * os dependentes encontrados pela FK dele (recursivamente) — seguro porque o registro é
 * exclusivo do cenário. Só toca tabelas da lista permitida; o que estiver fora vira falha.
 * Nunca lança: cada erro é registrado e a limpeza segue (Diretrizes §6).
 */
export async function apagarComDependentes(
  pool: Pool,
  base: string,
  tabelasPermitidas: string[],
  registros: RegistroDeMassa[],
): Promise<ResultadoDaLimpeza> {
  const resultado: ResultadoDaLimpeza = { apagadas: [], jaRemovidas: [], falhas: [] };
  let dependentes: Map<string, Dependente[]>;
  try {
    dependentes = await dependentesPorTabela(pool, base);
  } catch (erro) {
    resultado.falhas.push(...registros.map((r) => ({ ...r, erro: mensagem(erro) })));
    return resultado;
  }
  const visitados = new Set<string>();

  async function apagar(registro: RegistroDeMassa): Promise<void> {
    const chave = `${registro.tabela}:${registro.id}`;
    if (visitados.has(chave)) return;
    visitados.add(chave);
    if (!tabelasPermitidas.includes(registro.tabela)) {
      resultado.falhas.push({ ...registro, erro: 'tabela fora da lista com escrita da política' });
      return;
    }
    try {
      for (const { tabela, coluna } of dependentes.get(registro.tabela) ?? []) {
        const [filhos] = await pool.query<RowDataPacket[]>('SELECT id FROM ?? WHERE ?? = ?', [tabela, coluna, registro.id]);
        for (const { id } of filhos) await apagar({ tabela, id });
      }
      const [r] = await pool.query<ResultSetHeader>('DELETE FROM ?? WHERE id = ?', [registro.tabela, registro.id]);
      (r.affectedRows > 0 ? resultado.apagadas : resultado.jaRemovidas).push(registro);
    } catch (erro) {
      resultado.falhas.push({ ...registro, erro: mensagem(erro) });
    }
  }

  for (const registro of [...registros].reverse()) await apagar(registro);
  return resultado;
}

function mensagem(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro);
}
