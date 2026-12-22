import { test as base } from 'playwright-bdd';
import type { TestInfo } from '@playwright/test';
import { createPool, type Pool, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import { limpezaDeMassaAtiva } from '../../config/ambiente';
import {
  bancoDe,
  descreverBanco,
  politicaDe,
  type AplicacaoComBanco,
  type ModoBanco,
  type PoliticaBanco,
} from '../../config/banco';
import { apagarComDependentes, type RegistroDeMassa } from './limpeza';

/**
 * Fixtures de banco de dados (ESTRATEGIA_TESTES_BANCO_DE_DADOS.md §3.2 e §6).
 * Não são automáticas: só o cenário cujos steps usam `db` ou `dbMassa` exige as
 * variáveis e a conexão; os demais nunca são afetados (Diretrizes §7 e §13).
 */
const APP: AplicacaoComBanco = 'produtos';
const LINHAS_NA_EVIDENCIA = 50;
const COLUNA_SENSIVEL = /password|payment_/i;
const PRIVILEGIO_PROIBIDO = /\b(ALL|CREATE|DROP|ALTER|INDEX|FILE|SUPER|REFERENCES|TRIGGER|EVENT|PROCESS|RELOAD|SHUTDOWN)\b/i;

type Problema = { tipo: 'configuracao' | 'impedimento'; mensagem: string };
/** Estado da conexão de um worker: o pool aberto e verificado, ou o problema encontrado (reaproveitado). */
type EstadoDaConexao = { pool?: Pool; problema?: Problema };

const impedimento = (mensagem: string): Problema => ({ tipo: 'impedimento', mensagem: `Impedimento de ambiente: ${mensagem}` });
const configuracao = (mensagem: string): Problema => ({ tipo: 'configuracao', mensagem });

/** Abre o pool do modo pedido e confere a identidade do banco antes de qualquer uso. */
async function abrirConexao(modo: ModoBanco): Promise<EstadoDaConexao> {
  const p = politicaDe(APP);
  let dados;
  try {
    dados = bancoDe(APP, modo);
  } catch (erro) {
    return { problema: configuracao((erro as Error).message) };
  }
  const banco = descreverBanco(dados);
  const pool = createPool({
    ...dados,
    connectionLimit: 3,
    connectTimeout: 5000,
    multipleStatements: false,
    dateStrings: true,
    decimalNumbers: true,
  });
  // Barreira do próprio servidor em toda conexão nova do pool (ESTRATEGIA §4.1 e §4.2).
  pool.pool.on('connection', (conexao) => {
    conexao.query(modo === 'leitura' ? 'SET SESSION TRANSACTION READ ONLY' : 'SET SESSION innodb_lock_wait_timeout = 5');
  });

  const problema = await verificarIdentidade(pool, p, modo, banco, dados.user);
  if (problema) {
    await pool.end().catch(() => undefined);
    return { problema };
  }
  return { pool };
}

async function verificarIdentidade(
  pool: Pool,
  p: PoliticaBanco,
  modo: ModoBanco,
  banco: string,
  usuario: string,
): Promise<Problema | undefined> {
  try {
    const [[identidade]] = await pool.query<RowDataPacket[]>('SELECT DATABASE() AS base, CURRENT_USER() AS usuario');
    if (identidade.base !== p.base) return impedimento(`base esperada ${p.base}, encontrada ${identidade.base} (${banco}).`);
    if (modo === 'leitura') return undefined;

    const nome = String(identidade.usuario).split('@')[0];
    if (nome !== p.usuarioEscrita) {
      return configuracao(`escrita recusada: usuário autenticado "${nome}", esperado "${p.usuarioEscrita}" (${banco}).`);
    }
    const [concessoes] = await pool.query<RowDataPacket[]>('SHOW GRANTS');
    for (const linha of concessoes) {
      const texto = String(Object.values(linha)[0]);
      const privilegios = texto.match(/^GRANT (.+?) ON /)?.[1] ?? '';
      if (PRIVILEGIO_PROIBIDO.test(privilegios) || /WITH GRANT OPTION/i.test(texto)) {
        return configuracao(`escrita recusada: "${nome}" tem privilégios além de DML (${privilegios}) em ${banco}.`);
      }
    }
    return undefined;
  } catch (erro) {
    const codigo = (erro as { code?: string }).code;
    if (codigo === 'ER_ACCESS_DENIED_ERROR' || codigo === 'ER_DBACCESS_DENIED_ERROR') {
      return configuracao(`credenciais recusadas pelo banco ${banco} para o usuário "${usuario}". Confira o .env do ambiente.`);
    }
    return impedimento(`banco ${banco} inacessível (${codigo ?? (erro as Error).message}).`);
  }
}

/** Falha o cenário que precisa do banco quando a conexão do worker tem problema. */
function exigirConexao(estado: EstadoDaConexao, testInfo: TestInfo): Pool {
  if (estado.pool) return estado.pool;
  const { tipo, mensagem } = estado.problema!;
  if (tipo === 'impedimento') testInfo.annotations.push({ type: 'impedimento-ambiente', description: mensagem });
  throw new Error(mensagem);
}

function mascarar(linhas: RowDataPacket[]): Record<string, unknown>[] {
  return linhas.slice(0, LINHAS_NA_EVIDENCIA).map((linha) =>
    Object.fromEntries(Object.entries(linha).map(([coluna, valor]) => [coluna, COLUNA_SENSIVEL.test(coluna) && valor !== null ? '***' : valor])),
  );
}

/** Leitura (usuário de leitura, sessão READ ONLY). Cada consulta vira evidência no relatório. */
export class Banco {
  constructor(
    private readonly pool: Pool,
    private readonly testInfo: TestInfo,
  ) {}

  async consulta<T extends RowDataPacket = RowDataPacket>(sql: string, parametros: unknown[] = []): Promise<T[]> {
    const [linhas] = await this.pool.query<T[]>(sql, parametros);
    await this.testInfo.attach('consulta-banco', {
      body: JSON.stringify({ sql, parametros, linhas: mascarar(linhas), total: linhas.length }, null, 2),
      contentType: 'application/json',
    });
    return linhas;
  }
}

/** Operações de uma transação (conexão fixa do pool de escrita). */
export type Transacao = {
  executar(sql: string, parametros?: unknown[]): Promise<unknown>;
  inserir(tabela: string, dados: Record<string, unknown>): Promise<number>;
};

/**
 * Escrita da massa do cenário (usuário de escrita, travas conferidas). Todo registro
 * criado é registrado; o teardown limpa ou mantém conforme `LIMPEZA_MASSA` (Diretrizes §6).
 */
export class MassaDeBanco {
  private readonly registros: RegistroDeMassa[] = [];

  constructor(
    private readonly pool: Pool,
    private readonly p: PoliticaBanco,
    private readonly testInfo: TestInfo,
  ) {}

  private exigirTabela(tabela: string): void {
    if (!this.p.tabelasComEscrita.includes(tabela)) {
      throw new Error(`Tabela "${tabela}" fora da lista com escrita da política (config/banco-politica.json).`);
    }
  }

  /** Insere com o id gerado pelo próprio banco (`insertId`) e o registra para a limpeza. */
  async inserir(tabela: string, dados: Record<string, unknown>): Promise<number> {
    this.exigirTabela(tabela);
    const [resultado] = await this.pool.query<ResultSetHeader>('INSERT INTO ?? SET ?', [tabela, dados]);
    this.registrar(tabela, resultado.insertId);
    return resultado.insertId;
  }

  /** Registra um registro criado pela aplicação durante o cenário (id da resposta ou do marcador único). */
  registrar(tabela: string, id: number): void {
    this.exigirTabela(tabela);
    if (!this.registros.some((r) => r.tabela === tabela && r.id === id)) this.registros.push({ tabela, id });
  }

  /**
   * Transação numa conexão fixa: tudo dentro dela usa `tx`. Ao final, com `LIMPEZA_MASSA=sim`
   * faz ROLLBACK; com `nao` faz COMMIT e registra o que `tx.inserir` criou (listado no relatório).
   */
  async emTransacao<T>(corpo: (tx: Transacao) => Promise<T>): Promise<T> {
    const conexao = await this.pool.getConnection();
    const criados: RegistroDeMassa[] = [];
    const tx: Transacao = {
      executar: async (sql, parametros = []) => (await conexao.query(sql, parametros))[0],
      inserir: async (tabela, dados) => {
        this.exigirTabela(tabela);
        const [resultado] = await conexao.query<ResultSetHeader>('INSERT INTO ?? SET ?', [tabela, dados]);
        criados.push({ tabela, id: resultado.insertId });
        return resultado.insertId;
      },
    };
    try {
      await conexao.beginTransaction();
      return await corpo(tx);
    } finally {
      try {
        if (limpezaDeMassaAtiva()) {
          await conexao.rollback();
        } else {
          await conexao.commit();
          criados.forEach(({ tabela, id }) => this.registrar(tabela, id));
        }
      } finally {
        conexao.release();
      }
    }
  }

  /** Teardown: limpa ou mantém a massa registrada. Falha na limpeza só é anexada. */
  async finalizar(): Promise<void> {
    if (this.registros.length === 0) return;
    if (!limpezaDeMassaAtiva()) {
      await this.testInfo.attach('massa-mantida', {
        body: JSON.stringify({ banco: this.registros }, null, 2),
        contentType: 'application/json',
      });
      return;
    }
    const resultado = await apagarComDependentes(this.pool, this.p.base, this.p.tabelasComEscrita, this.registros);
    await this.testInfo.attach('limpeza-de-massa', {
      body: JSON.stringify({ banco: resultado }, null, 2),
      contentType: 'application/json',
    });
  }
}

type FixturesDeTeste = { db: Banco; dbMassa: MassaDeBanco };
type FixturesDeWorker = { conexaoDeLeitura: EstadoDaConexao; conexaoDeEscrita: EstadoDaConexao };

/**
 * `test` com as fixtures de banco. A trilha `db` usa este `test` em `createBdd`; a trilha
 * de API o junta ao seu com `mergeTests`; um arquivo de steps Web que consulte o banco
 * usa `createBdd(testComBanco)`.
 */
export const testComBanco = base.extend<FixturesDeTeste, FixturesDeWorker>({
  conexaoDeLeitura: [
    async ({}, use) => {
      const estado = await abrirConexao('leitura');
      await use(estado);
      await estado.pool?.end();
    },
    { scope: 'worker' },
  ],
  conexaoDeEscrita: [
    async ({}, use) => {
      const estado = await abrirConexao('escrita');
      await use(estado);
      await estado.pool?.end();
    },
    { scope: 'worker' },
  ],
  db: async ({ conexaoDeLeitura }, use, testInfo) => {
    await use(new Banco(exigirConexao(conexaoDeLeitura, testInfo), testInfo));
  },
  dbMassa: async ({ conexaoDeEscrita }, use, testInfo) => {
    const massa = new MassaDeBanco(exigirConexao(conexaoDeEscrita, testInfo), politicaDe(APP), testInfo);
    await use(massa);
    await massa.finalizar();
  },
});
