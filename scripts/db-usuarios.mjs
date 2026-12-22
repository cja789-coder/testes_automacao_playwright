// Cria ou atualiza os usuários de teste do banco com privilégio mínimo (ESTRATEGIA §4.1):
//   <usuarioLeitura>: SELECT na base;  <usuarioEscrita>: SELECT, INSERT, UPDATE, DELETE na base
//   (sem DDL, FILE nem GRANT). Idempotente: pode rodar de novo após recriar o contêiner.
// Uso, só a pedido do usuário: node scripts/db-usuarios.mjs --env <ambiente> --app <aplicacao>
//
// Conecta como administrador (<PREFIXO>_DB_ADMIN_USER/_ADMIN_PASSWORD) e só roda em
// ambiente e host com escrita liberada na política: os usuários de teste nunca existem
// em produção. Nomes vêm da política; senhas, do .env (<PREFIXO>_DB_PASSWORD e _WRITE_PASSWORD).
import { carregarAmbiente, conectar, dadosDeConexao, encerrar, lerArgumentos, variavel } from './db-comum.mjs';

const { env, p } = lerArgumentos(process.argv.slice(2));
if (!p.ambientesComEscrita.includes(env)) {
  encerrar(`ambiente "${env}" sem escrita liberada na política (${p.ambientesComEscrita.join(', ')}).`);
}
carregarAmbiente(env);

const admin = dadosDeConexao(p, `${p.prefixo}_DB_ADMIN_USER`, `${p.prefixo}_DB_ADMIN_PASSWORD`);
if (!p.hostsPermitidos.includes(admin.host)) {
  encerrar(`host "${admin.host}" fora dos permitidos (${p.hostsPermitidos.join(', ')}).`);
}
for (const [varUsuario, esperado] of [
  [`${p.prefixo}_DB_USER`, p.usuarioLeitura],
  [`${p.prefixo}_DB_WRITE_USER`, p.usuarioEscrita],
]) {
  if (variavel(varUsuario) !== esperado) encerrar(`${varUsuario} deve ser "${esperado}" (política).`);
}

const usuarios = [
  { nome: p.usuarioLeitura, senha: variavel(`${p.prefixo}_DB_PASSWORD`), privilegios: 'SELECT' },
  { nome: p.usuarioEscrita, senha: variavel(`${p.prefixo}_DB_WRITE_PASSWORD`), privilegios: 'SELECT, INSERT, UPDATE, DELETE' },
];
for (const { nome } of usuarios) {
  if (!/^[a-z_][a-z0-9_]*$/.test(nome)) encerrar(`nome de usuário inválido na política: "${nome}".`);
}

const conexao = await conectar(admin);
try {
  for (const { nome, senha, privilegios } of usuarios) {
    const conta = `'${nome}'@'%'`; // nome validado acima; a senha vai como parâmetro
    await conexao.query(`CREATE USER IF NOT EXISTS ${conta} IDENTIFIED BY ?`, [senha]);
    await conexao.query(`ALTER USER ${conta} IDENTIFIED BY ?`, [senha]);
    await conexao.query(`REVOKE ALL PRIVILEGES, GRANT OPTION FROM ${conta}`);
    await conexao.query(`GRANT ${privilegios} ON \`${p.base}\`.* TO ${conta}`);
    const [concessoes] = await conexao.query(`SHOW GRANTS FOR ${conta}`);
    const texto = concessoes.map((linha) => Object.values(linha)[0].replace(/IDENTIFIED BY PASSWORD '[^']*'/, 'IDENTIFIED BY PASSWORD ***'));
    console.log(`${nome}:\n  ${texto.join('\n  ')}`);
  }
} catch (erro) {
  encerrar(erro.sqlMessage ?? erro.message);
} finally {
  await conexao.end();
}
