import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { TipoUsuarioEnum } from '@project20/shared';
import { comAdministradoresGravadosReservados, testarComBanco, obterConexaoBancoTeste } from '../../../testes/banco-teste';
import { criarRepositorio } from '../../../testes/criar-repositorio';
import {
    criarAdministrador, criarAtividade, criarAuxiliar, criarDemanda, criarDemandaUsuario, criarDesenvolvedor, criarExecucao, criarGestor, criarUsuario, excluirLinha,
} from '../../../testes/fabricas';
import { UsuarioRepository } from './usuario.repository';

const DADOS_INSERIR = {
    login: 'novo.usuario', senhaEncriptada: 'hash-bcrypt', nomeCompleto: 'Novo Usuário', cargoTitulo: 'Cargo',
    tipo: TipoUsuarioEnum.DESENVOLVEDOR, horasDiariasNecessarias: 8,
};

testarComBanco('validarLogin: o login conta só entre os não excluídos', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const usuario = await criarDesenvolvedor(conexao, { login: 'login.unico' });
    assert.equal(await repositorio.validarLogin({ login: 'login.unico' }), true);
    assert.equal(await repositorio.validarLogin({ login: 'outro.login' }), false);

    await repositorio.excluir({ id: usuario.id });
    assert.equal(await repositorio.validarLogin({ login: 'login.unico' }), false, 'login de excluído fica livre');
});

testarComBanco('o índice único de login barra o segundo usuário ativo, mas aceita login de excluído', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    await criarDesenvolvedor(conexao, { login: 'repetido' });
    await assert.rejects(() => conexao.transaction((transacao) => criarDesenvolvedor(transacao, { login: 'repetido' })), /uix_usuario_login_ativo|duplicate/i);

    const antigo = await criarDesenvolvedor(conexao, { login: 'reaproveitado' });
    await repositorio.excluir({ id: antigo.id });
    const novo = await criarDesenvolvedor(conexao, { login: 'reaproveitado' });
    assert.ok(novo.id > antigo.id);
});

testarComBanco('recuperar por id traz a senha encriptada e o código de tipo e o ativo; por login também', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const gestor = await criarGestor(conexao, { login: 'gestora.teste', senhaEncriptada: 'hash-da-gestora' });
    const porId = await repositorio.recuperar({ id: gestor.id });
    assert.equal(porId?.senhaEncriptada, 'hash-da-gestora');
    assert.equal(porId?.tipo, TipoUsuarioEnum.GESTOR);
    assert.equal(porId?.ativo, true);
    assert.equal((await repositorio.recuperar({ login: 'gestora.teste' }))?.id, gestor.id);
});

testarComBanco('o auxiliar é gravado e lido com o código AUXILIAR, e não entra na lista de quem tem permissão de gestor', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const auxiliar = await criarAuxiliar(conexao, { login: 'auxiliar.teste' });
    const gestor = await criarGestor(conexao, { login: 'gestor.da.lista' });
    assert.equal((await repositorio.recuperar({ id: auxiliar.id }))?.tipo, TipoUsuarioEnum.AUXILIAR);
    const idsComPermissaoDeGestor = await repositorio.listarIdsComPermissaoDeGestor();
    assert.ok(idsComPermissaoDeGestor.includes(gestor.id));
    assert.ok(!idsComPermissaoDeGestor.includes(auxiliar.id));
});

testarComBanco('recuperar não devolve usuário excluído, mas devolve o inativo', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const inativo = await criarDesenvolvedor(conexao, { ativo: false });
    const excluido = await criarDesenvolvedor(conexao);
    await repositorio.excluir({ id: excluido.id });

    assert.equal((await repositorio.recuperar({ id: inativo.id }))?.ativo, false);
    assert.equal(await repositorio.recuperar({ id: excluido.id }), null);
});

testarComBanco('listar: só não excluídos, ordenados por nome, com filtros de tipo, ativo e busca; sem senha no resultado', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const marca = 'zzlistagem';
    await criarDesenvolvedor(conexao, { login: `${marca}.b`, nomeCompleto: `${marca} Beto` });
    await criarGestor(conexao, { login: `${marca}.a`, nomeCompleto: `${marca} Ana` });
    await criarDesenvolvedor(conexao, { login: `${marca}.c`, nomeCompleto: `${marca} Caio`, ativo: false });
    const excluido = await criarDesenvolvedor(conexao, { login: `${marca}.d`, nomeCompleto: `${marca} Duda` });
    await repositorio.excluir({ id: excluido.id });

    const todos = await repositorio.listar({ incluiLogin: true, busca: marca, allRows: true });
    assert.deepEqual(todos.itens.map((item) => item.nomeCompleto), [`${marca} Ana`, `${marca} Beto`, `${marca} Caio`]);
    assert.equal(todos.total, 3);
    assert.equal(JSON.stringify(todos.itens).toLowerCase().includes('senha'), false);

    const soDesenvolvedores = await repositorio.listar({ incluiLogin: true, busca: marca, tipo: TipoUsuarioEnum.DESENVOLVEDOR, allRows: true });
    assert.deepEqual(soDesenvolvedores.itens.map((item) => item.login), [`${marca}.b`, `${marca}.c`]);

    const soAtivos = await repositorio.listar({ incluiLogin: true, busca: marca, ativo: true, allRows: true });
    assert.equal(soAtivos.total, 2);

    const porLogin = await repositorio.listar({ incluiLogin: true, busca: `${marca}.a`, allRows: true });
    assert.deepEqual(porLogin.itens.map((item) => item.login), [`${marca}.a`]);
});

testarComBanco('listar pagina com LIMIT/OFFSET e o total é o de toda a busca', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const marca = 'zzpagina';
    for (const letra of ['a', 'b', 'c']) await criarDesenvolvedor(conexao, { login: `${marca}.${letra}`, nomeCompleto: `${marca} ${letra}` });
    const segunda = await repositorio.listar({ incluiLogin: true, busca: marca, pagina: 2, itensPorPagina: 2 });
    assert.equal(segunda.total, 3);
    assert.deepEqual(segunda.itens.map((item) => item.login), [`${marca}.c`]);
});

testarComBanco('listar marca temAnotacoes só quando alguma seção do pad tem texto', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const marca = 'zzpad';
    const comPad = await criarDesenvolvedor(conexao, { login: `${marca}.com`, nomeCompleto: `${marca} Com` });
    await criarDesenvolvedor(conexao, { login: `${marca}.sem`, nomeCompleto: `${marca} Sem` });
    await conexao.raw(
        `
            INSERT INTO
                anotacao (
                    usuario_id,
                    tipo_anotacao_id,
                    texto,
                    created_date,
                    updated_date,
                    is_deleted
                )
            SELECT
                :usuarioId,
                tipo_anotacao.id,
                'lembrar de algo',
                NOW(),
                NOW(),
                false
            FROM
                tipo_anotacao
            WHERE
                tipo_anotacao.is_deleted = false
            LIMIT
                1
        `, { usuarioId: comPad.id });

    const itens = (await repositorio.listar({ incluiLogin: true, busca: marca, allRows: true })).itens;
    assert.deepEqual(itens.map((item) => [item.login, item.temAnotacoes]), [[`${marca}.com`, true], [`${marca}.sem`, false]]);
});

testarComBanco('inserir cria o usuário ativo e as 5 seções do pad na mesma transação', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const criado = await repositorio.inserir(DADOS_INSERIR);
    assert.equal(criado.ativo, true);
    assert.equal(criado.tipo, TipoUsuarioEnum.DESENVOLVEDOR);

    const { rows: pad } = await conexao.raw(
        `
            SELECT
                count(*)::int AS total
            FROM
                anotacao
            WHERE
                anotacao.usuario_id = :id
                AND anotacao.is_deleted = false
        `, { id: criado.id });
    const { rows: tipos } = await conexao.raw(`
        SELECT
            count(*)::int AS total
        FROM
            tipo_anotacao
        WHERE
            tipo_anotacao.is_deleted = false
    `);
    assert.equal(pad[0].total, tipos[0].total);
    assert.equal(pad[0].total, 5);
});

testarComBanco('inserir é atômico: se a criação do pad falha, o usuário não fica gravado', async (conexao) => {
    // Repository que derruba o comando do pad (o INSERT em anotacao), que roda DEPOIS do INSERT do usuário na mesma transação.
    class RepositorioComPadQuebrado extends UsuarioRepository {
        protected override async executarComando(): Promise<void> {
            throw new Error('falha simulada no pad');
        }
    }
    const quebrado = new RepositorioComPadQuebrado(conexao as never);
    await assert.rejects(() => quebrado.inserir({ ...DADOS_INSERIR, login: 'atomico.falha' }), /falha simulada no pad/);
    assert.equal(await criarRepositorio(UsuarioRepository, conexao).validarLogin({ login: 'atomico.falha' }), false, 'o usuário foi desfeito junto');
});

testarComBanco('alterar muda só o que veio, inclusive tipo por código e ativo, e devolve o código do tipo', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const usuario = await criarDesenvolvedor(conexao, { nomeCompleto: 'Nome Antigo', cargoTitulo: 'Cargo Antigo' });
    const alterado = await repositorio.alterar({ id: usuario.id, nomeCompleto: 'Nome Novo', tipo: TipoUsuarioEnum.GESTOR, ativo: false });
    assert.equal(alterado.nomeCompleto, 'Nome Novo');
    assert.equal(alterado.cargoTitulo, 'Cargo Antigo');
    assert.equal(alterado.tipo, TipoUsuarioEnum.GESTOR);
    assert.equal(alterado.ativo, false);
});

testarComBanco('alterarSenha grava só a senha encriptada', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const usuario = await criarDesenvolvedor(conexao, { nomeCompleto: 'Mesma Pessoa' });
    await repositorio.alterarSenha({ id: usuario.id, senhaEncriptada: 'hash-novo' });
    const recuperado = await repositorio.recuperar({ id: usuario.id });
    assert.equal(recuperado?.senhaEncriptada, 'hash-novo');
    assert.equal(recuperado?.nomeCompleto, 'Mesma Pessoa');
});

testarComBanco('excluir faz soft delete e restaurar o desfaz; recuperarExcluido só enxerga o excluído', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const usuario = await criarGestor(conexao, { login: 'para.restaurar' });

    assert.equal(await repositorio.recuperarExcluido({ id: usuario.id }), null, 'ativo não conta como excluído');
    await repositorio.excluir({ id: usuario.id });
    const excluido = await repositorio.recuperarExcluido({ id: usuario.id });
    assert.equal(excluido?.login, 'para.restaurar');
    assert.equal(excluido?.tipo, TipoUsuarioEnum.GESTOR);
    const { rows } = await conexao.raw(`
        SELECT
            is_deleted,
            deleted_date
        FROM
            usuario
        WHERE
            usuario.id = :id
    `, { id: usuario.id });
    assert.equal(rows[0].is_deleted, true);
    assert.ok(rows[0].deleted_date instanceof Date);

    const restaurado = await repositorio.restaurar({ id: usuario.id });
    assert.equal(restaurado.login, 'para.restaurar');
    assert.equal((await repositorio.recuperar({ id: usuario.id }))?.id, usuario.id);
    const { rows: depois } = await conexao.raw(`
        SELECT
            deleted_date
        FROM
            usuario
        WHERE
            usuario.id = :id
    `, { id: usuario.id });
    assert.equal(depois[0].deleted_date, null);
});

testarComBanco('listarAdministradoresAtivos conta só administradores ativos e não excluídos', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const antes = (await repositorio.listarAdministradoresAtivos()).length;

    const ativo = await criarAdministrador(conexao);
    const inativo = await criarAdministrador(conexao, { ativo: false });
    const excluido = await criarAdministrador(conexao);
    await repositorio.excluir({ id: excluido.id });
    await criarGestor(conexao);
    await criarDesenvolvedor(conexao);

    const ids = (await repositorio.listarAdministradoresAtivos()).map((linha) => linha.id);
    assert.equal(ids.length, antes + 1);
    assert.ok(ids.includes(ativo.id));
    assert.ok(!ids.includes(inativo.id));
    assert.ok(!ids.includes(excluido.id));
});

testarComBanco('listarAtivosComMeta devolve só ativos não excluídos, ordenados por nome', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const marca = 'zzmeta';
    const usuarioFabricadoAtual = await criarUsuario(conexao, { login: `${marca}.b`, nomeCompleto: `${marca} B`, horasDiariasNecessarias: 6 });
    const usuarioFabricado = await criarUsuario(conexao, { login: `${marca}.a`, nomeCompleto: `${marca} A`, horasDiariasNecessarias: 8 });
    await criarUsuario(conexao, { login: `${marca}.i`, nomeCompleto: `${marca} I`, ativo: false });

    const meus = (await repositorio.listarAtivosComMeta()).filter((linha) => linha.nomeCompleto.startsWith(marca));
    assert.deepEqual(meus.map((linha) => [linha.id, linha.horasDiariasNecessarias]), [[usuarioFabricado.id, 8], [usuarioFabricadoAtual.id, 6]]);
    // A data do cadastro vai junto: o ponto não cobra meta dos dias anteriores a ela.
    assert.ok(meus.every((linha) => linha.createdDate instanceof Date && !Number.isNaN(linha.createdDate.getTime())));
});

testarComBanco('listarNomesPorIds: o nome de cada um numa consulta; excluído, inexistente e lista vazia não voltam', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const ana = await criarDesenvolvedor(conexao, { nomeCompleto: 'Ana Nomes' });
    const bruno = await criarGestor(conexao, { nomeCompleto: 'Bruno Nomes' });
    const removido = await criarDesenvolvedor(conexao, { nomeCompleto: 'Removido Nomes' });
    await repositorio.excluir({ id: removido.id });

    const nomes = await repositorio.listarNomesPorIds({ usuarioIds: [ana.id, bruno.id, removido.id, 987654321] });
    assert.deepEqual(nomes.map((n) => n.nomeCompleto).sort(), ['Ana Nomes', 'Bruno Nomes']);
    assert.deepEqual(await repositorio.listarNomesPorIds({ usuarioIds: [] }), []);
});

testarComBanco('listarTiposPorIds: nome e tipo de hoje, inclusive do excluído; inexistente e lista vazia não voltam', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const ana = await criarDesenvolvedor(conexao, { nomeCompleto: 'Ana Tipos' });
    const bruno = await criarGestor(conexao, { nomeCompleto: 'Bruno Tipos' });
    const removido = await criarAdministrador(conexao, { nomeCompleto: 'Removido Tipos' });
    await repositorio.excluir({ id: removido.id });

    const tipos = await repositorio.listarTiposPorIds({ usuarioIds: [ana.id, bruno.id, removido.id, 987654321] });
    const porNome = Object.fromEntries(tipos.map((usuario) => [usuario.nomeCompleto, usuario.tipo]));
    assert.deepEqual(porNome, { 'Ana Tipos': TipoUsuarioEnum.DESENVOLVEDOR, 'Bruno Tipos': TipoUsuarioEnum.GESTOR, 'Removido Tipos': TipoUsuarioEnum.ADMINISTRADOR });
    assert.deepEqual(await repositorio.listarTiposPorIds({ usuarioIds: [] }), []);
});

testarComBanco('listarIdsComPermissaoDeGestor: gestores e administradores, inclusive excluídos; desenvolvedor não entra', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const desenvolvedor = await criarDesenvolvedor(conexao);
    const gestor = await criarGestor(conexao);
    const administrador = await criarAdministrador(conexao);
    const removido = await criarGestor(conexao);
    await repositorio.excluir({ id: removido.id });

    const ids = await repositorio.listarIdsComPermissaoDeGestor();
    assert.ok([gestor.id, administrador.id, removido.id].every((id) => ids.includes(id)));
    assert.ok(!ids.includes(desenvolvedor.id));
});

testarComBanco('validarExistenciaIncluindoExcluido: vale para ativo e excluído; só o id que nunca existiu retorna false', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const ativo = await criarDesenvolvedor(conexao);
    const removido = await criarDesenvolvedor(conexao);
    await repositorio.excluir({ id: removido.id });

    assert.equal(await repositorio.validarExistenciaIncluindoExcluido({ id: ativo.id }), true);
    assert.equal(await repositorio.validarExistenciaIncluindoExcluido({ id: removido.id }), true);
    assert.equal(await repositorio.validarExistenciaIncluindoExcluido({ id: 987654321 }), false);
});

testarComBanco('listarAtivos: só os ativos e não excluídos, com nome e tipo, em ordem alfabética', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const dev = await criarDesenvolvedor(conexao, { nomeCompleto: 'AAA Ativo Dev' });
    const gestor = await criarGestor(conexao, { nomeCompleto: 'AAB Ativo Gestor' });
    await criarUsuario(conexao, { nomeCompleto: 'AAC Inativo', ativo: false });
    const removido = await criarDesenvolvedor(conexao, { nomeCompleto: 'AAD Removido' });
    await repositorio.excluir({ id: removido.id });

    const ativos = await repositorio.listarAtivos();
    const nossos = ativos.filter((usuarioAtivoListadoDtoAtual) => usuarioAtivoListadoDtoAtual.nomeCompleto.startsWith('AA'));
    assert.deepEqual(nossos.map((usuarioAtivoListadoDto) => [usuarioAtivoListadoDto.id, usuarioAtivoListadoDto.nomeCompleto, usuarioAtivoListadoDto.tipo]), [
        [dev.id, 'AAA Ativo Dev', TipoUsuarioEnum.DESENVOLVEDOR],
        [gestor.id, 'AAB Ativo Gestor', TipoUsuarioEnum.GESTOR],
    ]);
});

testarComBanco('alterar troca o login e o devolve', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const usuario = await criarDesenvolvedor(conexao, { nomeCompleto: 'Quem Troca' });
    const alterado = await repositorio.alterar({ id: usuario.id, login: 'login.trocado' });
    assert.equal(alterado.login, 'login.trocado');
    assert.equal(await repositorio.validarLogin({ login: 'login.trocado' }), true);
});

testarComBanco('cor da bolinha: nasce sem cor, alterarCor grava e limpa só a do próprio usuário, e as leituras do chat a devolvem', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const dono = await criarDesenvolvedor(conexao, { nomeCompleto: 'Dono da Cor' });
    const outro = await criarDesenvolvedor(conexao, { nomeCompleto: 'Outro Sem Cor' });
    assert.equal((await repositorio.recuperar({ id: dono.id }))!.corAvatar, null, 'nasce sem cor');

    assert.deepEqual(await repositorio.alterarCor({ id: dono.id, corAvatar: '#1E3A8A' }), { corAvatar: '#1E3A8A' });
    assert.equal((await repositorio.recuperar({ id: dono.id }))!.corAvatar, '#1E3A8A');
    assert.equal((await repositorio.recuperar({ id: outro.id }))!.corAvatar, null, 'a do outro não muda');

    const nomes = await repositorio.listarNomesPorIds({ usuarioIds: [dono.id, outro.id] });
    assert.equal(nomes.find((usuario) => usuario.id === dono.id)!.corAvatar, '#1E3A8A');
    assert.equal(nomes.find((usuario) => usuario.id === outro.id)!.corAvatar, null);
    assert.equal((await repositorio.listarAtivos()).find((usuario) => usuario.id === dono.id)!.corAvatar, '#1E3A8A');
    assert.equal((await repositorio.listarAtivosComMeta()).find((usuario) => usuario.id === dono.id)!.corAvatar, '#1E3A8A');
    assert.equal((await repositorio.listar({ incluiLogin: true, itensPorPagina: 100 })).itens.find((usuario) => usuario.id === dono.id)!.corAvatar, '#1E3A8A', 'a listagem de usuários também');
    assert.equal((await repositorio.listarTiposPorIds({ usuarioIds: [dono.id] }))[0].corAvatar, '#1E3A8A');

    assert.deepEqual(await repositorio.alterarCor({ id: dono.id, corAvatar: null }), { corAvatar: null });
    assert.equal((await repositorio.recuperar({ id: dono.id }))!.corAvatar, null, 'null volta à cor padrão');
});

testarComBanco('alterar (gestor) grava a cor de outro usuário e a devolve; sem o campo não mexe nela', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const usuario = await criarDesenvolvedor(conexao, { nomeCompleto: 'Pintado Pelo Gestor' });
    assert.equal((await repositorio.alterar({ id: usuario.id, corAvatar: '#FDE047' })).corAvatar, '#FDE047');
    assert.equal((await repositorio.alterar({ id: usuario.id, nomeCompleto: 'Nome Novo' })).corAvatar, '#FDE047');
    assert.equal((await repositorio.alterar({ id: usuario.id, corAvatar: null })).corAvatar, null);
});

testarComBanco('validarExecucoes: só execução não excluída, em atividade não excluída e do próprio usuário', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const semAtividade = await criarDesenvolvedor(conexao);
    assert.equal(await repositorio.validarExecucoes({ id: semAtividade.id }), false, 'sem atividade');

    const semExecucao = await criarDesenvolvedor(conexao);
    await criarAtividade(conexao, { usuarioId: semExecucao.id });
    assert.equal(await repositorio.validarExecucoes({ id: semExecucao.id }), false, 'atividade sem execução');

    const comExecucao = await criarDesenvolvedor(conexao);
    const atividade = await criarAtividade(conexao, { usuarioId: comExecucao.id });
    const execucao = await criarExecucao(conexao, { atividadeId: atividade.id, inicioData: '2026-01-05T09:00:00Z', fimData: '2026-01-05T10:00:00Z' });
    assert.equal(await repositorio.validarExecucoes({ id: comExecucao.id }), true, 'execução encerrada');
    assert.equal(await repositorio.validarExecucoes({ id: semExecucao.id }), false, 'execução de outro usuário não conta');

    await excluirLinha(conexao, 'execucao', execucao.id);
    assert.equal(await repositorio.validarExecucoes({ id: comExecucao.id }), false, 'execução excluída');

    const ativa = await criarDesenvolvedor(conexao);
    const atividadeAtiva = await criarAtividade(conexao, { usuarioId: ativa.id });
    await criarExecucao(conexao, { atividadeId: atividadeAtiva.id, inicioData: '2026-01-05T09:00:00Z', fimData: null });
    assert.equal(await repositorio.validarExecucoes({ id: ativa.id }), true, 'execução ativa, sem fim');

    await excluirLinha(conexao, 'atividade', atividadeAtiva.id);
    assert.equal(await repositorio.validarExecucoes({ id: ativa.id }), false, 'atividade excluída');
});

testarComBanco('validarVinculoComDemanda: só a linha de demanda_usuario não excluída, em demanda não excluída, do próprio usuário', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const livre = await criarDesenvolvedor(conexao);
    assert.equal(await repositorio.validarVinculoComDemanda({ id: livre.id }), false, 'sem vínculo');

    const membro = await criarDesenvolvedor(conexao);
    const demanda = await criarDemanda(conexao);
    const vinculo = await criarDemandaUsuario(conexao, { demandaId: demanda.id, usuarioId: membro.id });
    assert.equal(await repositorio.validarVinculoComDemanda({ id: membro.id }), true, 'membro');
    assert.equal(await repositorio.validarVinculoComDemanda({ id: livre.id }), false, 'vínculo de outro não conta');

    await excluirLinha(conexao, 'demanda_usuario', vinculo.id);
    assert.equal(await repositorio.validarVinculoComDemanda({ id: membro.id }), false, 'vínculo excluído');

    const emDemandaExcluida = await criarDesenvolvedor(conexao);
    const demandaExcluida = await criarDemanda(conexao);
    await criarDemandaUsuario(conexao, { demandaId: demandaExcluida.id, usuarioId: emDemandaExcluida.id });
    await excluirLinha(conexao, 'demanda', demandaExcluida.id);
    assert.equal(await repositorio.validarVinculoComDemanda({ id: emDemandaExcluida.id }), false, 'demanda excluída');
});

testarComBanco('validarExecucaoAtiva: só a execução sem fim, não excluída, em atividade não excluída do próprio usuário', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const encerrada = await criarDesenvolvedor(conexao);
    const atividadeEncerrada = await criarAtividade(conexao, { usuarioId: encerrada.id });
    await criarExecucao(conexao, { atividadeId: atividadeEncerrada.id, inicioData: '2026-01-05T09:00:00Z', fimData: '2026-01-05T10:00:00Z' });
    assert.equal(await repositorio.validarExecucaoAtiva({ id: encerrada.id }), false, 'só execução encerrada');

    const ativa = await criarDesenvolvedor(conexao);
    const atividadeAtiva = await criarAtividade(conexao, { usuarioId: ativa.id });
    const execucao = await criarExecucao(conexao, { atividadeId: atividadeAtiva.id, inicioData: '2026-01-05T09:00:00Z', fimData: null });
    assert.equal(await repositorio.validarExecucaoAtiva({ id: ativa.id }), true, 'execução sem fim');
    assert.equal(await repositorio.validarExecucaoAtiva({ id: encerrada.id }), false, 'execução de outro não conta');

    await excluirLinha(conexao, 'execucao', execucao.id);
    assert.equal(await repositorio.validarExecucaoAtiva({ id: ativa.id }), false, 'execução excluída');
});

testarComBanco('listar sem incluiLogin: o login volta nulo e a busca não o procura (task 425)', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const marca = `semlogin${Date.now()}`;
    await criarDesenvolvedor(conexao, { login: `${marca}.a`, nomeCompleto: 'Pessoa Sem Marca' });
    const comLogin = await repositorio.listar({ incluiLogin: true, busca: marca, allRows: true });
    assert.deepEqual(comLogin.itens.map((usuario) => usuario.login), [`${marca}.a`]);

    const semLogin = await repositorio.listar({ incluiLogin: false, busca: marca, allRows: true });
    assert.equal(semLogin.total, 0, 'o login não é pesquisável');
    const porNome = await repositorio.listar({ incluiLogin: false, busca: 'Pessoa Sem Marca', allRows: true });
    assert.equal(porNome.itens.length >= 1, true);
    assert.equal(porNome.itens.every((usuario) => usuario.login === null), true, 'login nulo para quem não é gestor');
});

testarComBanco('listar com comAtividades: só quem é dono de atividade não excluída', async (conexao) => {
    const repositorio = criarRepositorio(UsuarioRepository, conexao);
    const marca = `comativ${Date.now()}`;
    const com = await criarDesenvolvedor(conexao, { login: `${marca}.a`, nomeCompleto: `${marca} Com` });
    const sem = await criarDesenvolvedor(conexao, { login: `${marca}.b`, nomeCompleto: `${marca} Sem` });
    const soExcluida = await criarDesenvolvedor(conexao, { login: `${marca}.c`, nomeCompleto: `${marca} Excluida` });
    await criarAtividade(conexao, { usuarioId: com.id });
    const atividadeExcluida = await criarAtividade(conexao, { usuarioId: soExcluida.id });
    await excluirLinha(conexao, 'atividade', atividadeExcluida.id);

    const todos = await repositorio.listar({ incluiLogin: true, busca: marca, allRows: true });
    assert.deepEqual(todos.itens.map((usuario) => usuario.id).sort(), [com.id, sem.id, soExcluida.id].sort());
    const comAtividades = await repositorio.listar({ incluiLogin: true, busca: marca, comAtividades: true, allRows: true });
    assert.deepEqual(comAtividades.itens.map((usuario) => usuario.id), [com.id]);
    assert.equal(comAtividades.total, 1);
});

// Corrida real (task 429): com só dois administradores ativos, A e B, duas conexões do pool tiram cada uma um deles ao mesmo tempo. Sem a
// trava, as duas conferências veriam "há outro" e o sistema ficaria sem administrador ativo; com ela, a segunda espera e é recusada.
// Precisa de dados gravados de verdade (fora da transação descartada): os outros administradores ativos ficam inativos só durante o teste,
// com a trava de teste que faz quem compara a linha de um administrador esperar, e voltam exatamente como estavam (inclusive `updated_date`).
// Os logins são próprios, para não colidir com os das fábricas de outros arquivos que rodam em paralelo.
test('alterar/excluirPreservandoAdministradorAtivo: das duas saídas simultâneas dos dois últimos administradores, uma é recusada', async () => {
    const banco = obterConexaoBancoTeste();
    const repositorio = new UsuarioRepository(banco);
    const marca = `corrida.429.${process.pid}.${Date.now()}`;
    await comAdministradoresGravadosReservados(async () => {
        const outrosAdministradores = (await banco.raw(
            `
                SELECT
                    usuario.id,
                    usuario.updated_date AS "updatedDate"
                FROM
                    usuario
                    INNER JOIN tipo_usuario ON tipo_usuario.id = usuario.tipo_usuario_id
                    AND tipo_usuario.is_deleted = false
                WHERE
                    tipo_usuario.codigo = :tipo
                    AND usuario.ativo = true
                    AND usuario.is_deleted = false
            `,
            { tipo: TipoUsuarioEnum.ADMINISTRADOR },
        )).rows as { id: number; updatedDate: Date }[];
        const criados: number[] = [];
        const inativar = (ids: number[]) => banco.raw(
            `
                UPDATE usuario
                SET
                    ativo = false,
                    updated_date = NOW()
                WHERE
                    usuario.id = ANY (:ids)
                    AND usuario.is_deleted = false
            `,
            { ids },
        );
        try {
            if (outrosAdministradores.length > 0) await inativar(outrosAdministradores.map((administrador) => administrador.id));
            for (const operacao of ['alterar', 'excluir', 'misturada'] as const) {
                const primeiro = await criarAdministrador(banco as never, { login: `${marca}.${operacao}.a` });
                const segundo = await criarAdministrador(banco as never, { login: `${marca}.${operacao}.b` });
                criados.push(primeiro.id, segundo.id);

                const sairDeCena = (id: number, comoExcluir: boolean) => comoExcluir
                    ? repositorio.excluirPreservandoAdministradorAtivo({ id })
                    : repositorio.alterarPreservandoAdministradorAtivo({ id, ativo: false });
                const resultados = await Promise.all([
                    sairDeCena(primeiro.id, operacao === 'excluir'),
                    sairDeCena(segundo.id, operacao !== 'alterar'),
                ]);
                const recusadas = resultados.filter((resultado) => resultado === null || resultado === false);
                assert.equal(recusadas.length, 1, `${operacao}: exatamente uma das duas é recusada`);

                const restantes = (await repositorio.listarAdministradoresAtivos()).map((linha) => linha.id);
                assert.equal(restantes.filter((id) => id === primeiro.id || id === segundo.id).length, 1, `${operacao}: sobra um administrador ativo`);
                // Prepara a próxima rodada: o que sobrou desta sai de cena sem trava, só para limpar o terreno.
                await inativar([primeiro.id, segundo.id]);
            }
        } finally {
            if (criados.length > 0) {
                await banco.raw(
                    `
                        DELETE FROM usuario
                        WHERE
                            usuario.id = ANY (:ids)
                    `,
                    { ids: criados },
                );
            }
            for (const administrador of outrosAdministradores) {
                await banco.raw(
                    `
                        UPDATE usuario
                        SET
                            ativo = true,
                            updated_date = :updatedDate
                        WHERE
                            usuario.id = :id
                            AND usuario.is_deleted = false
                    `,
                    { id: administrador.id, updatedDate: administrador.updatedDate },
                );
            }
        }
    });
});
