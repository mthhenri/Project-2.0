import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { UsuarioService } from './usuario.service';
import { BusinessException } from '../../../core/exceptions/business.exception';
import { TipoUsuarioEnum } from '@project20/shared';
import { UnauthorizedAccessException } from '../../../core/exceptions/unauthorized-access.exception';
import { ResourceNotFoundException } from '../../../core/exceptions/resource-not-found.exception';

const ADMINISTRADOR_LOGADO = { sub: 1, tipo: TipoUsuarioEnum.ADMINISTRADOR } as never;
const GESTOR_LOGADO = { sub: 9, tipo: TipoUsuarioEnum.GESTOR } as never;

// restaurar(): regras do desfazer exclusão, sem banco — o repositório é um dublê que registra as chamadas.
function criarServico(repositorio: Record<string, unknown>): UsuarioService {
    const servico = Object.create(UsuarioService.prototype) as Record<string, unknown>;
    servico.usuarioRepositorio = repositorio;
    return servico as unknown as UsuarioService;
}

test('restaurar: usuário inexistente entre os excluídos lança ResourceNotFoundException', async () => {
    const servico = criarServico({ recuperarExcluido: async () => null });
    await assert.rejects(() => servico.restaurar({ id: 1 }, ADMINISTRADOR_LOGADO), ResourceNotFoundException);
});

test('restaurar: recusa quando o login foi reutilizado por um usuário ativo', async () => {
    let restaurou = false;
    const servico = criarServico({
        recuperarExcluido: async () => ({ id: 1, login: 'joao', nomeCompleto: 'João' }),
        validarLogin: async () => true,
        restaurar: async () => { restaurou = true; },
    });
    await assert.rejects(() => servico.restaurar({ id: 1 }, ADMINISTRADOR_LOGADO), BusinessException);
    assert.equal(restaurou, false);
});

// Permanência do último administrador ativo (substitui a guarda de gestor, P-002): rebaixar, inativar e
// excluir passam pela mesma guarda.
function criarRepositorioDeUsuarios(alvo: { id: number; tipo: TipoUsuarioEnum; ativo: boolean }, administradoresAtivos: number[], possuiExecucoes = false, vinculos = { comDemanda: false, execucaoAtiva: false }) {
    const chamadas: string[] = [];
    return {
        chamadas,
        recuperar: async () => alvo,
        recuperarExcluido: async () => alvo,
        validarLogin: async () => false,
        listarAdministradoresAtivos: async () => administradoresAtivos.map((id) => ({ id })),
        alterar: async () => { chamadas.push('alterar'); return {}; },
        // A guarda sob trava (task 429) vive no repository; o dublê recusa como ele, pela lista de administradores ativos.
        alterarPreservandoAdministradorAtivo: async (dto: { id: number }) => {
            if (administradoresAtivos.includes(dto.id) && administradoresAtivos.length === 1) return null;
            chamadas.push('alterar'); return {};
        },
        excluirPreservandoAdministradorAtivo: async (dto: { id: number }) => {
            if (administradoresAtivos.includes(dto.id) && administradoresAtivos.length === 1) return false;
            chamadas.push('excluir'); return true;
        },
        validarExecucoes: async () => possuiExecucoes,
        validarVinculoComDemanda: async () => vinculos.comDemanda,
        validarExecucaoAtiva: async () => vinculos.execucaoAtiva,
        excluir: async () => { chamadas.push('excluir'); },
        restaurar: async () => { chamadas.push('restaurar'); return {}; },
        alterarSenha: async () => { chamadas.push('alterarSenha'); },
        inserir: async () => { chamadas.push('inserir'); return {}; },
    };
}

const ADMINISTRADOR_ATIVO = { id: 2, tipo: TipoUsuarioEnum.ADMINISTRADOR, ativo: true };
const GESTOR_ATIVO = { id: 4, tipo: TipoUsuarioEnum.GESTOR, ativo: true };
const DESENVOLVEDOR_ATIVO = { id: 3, tipo: TipoUsuarioEnum.DESENVOLVEDOR, ativo: true };

test('alterar: inativar o único administrador ativo é recusado', async () => {
    const repositorio = criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [2]);
    const servico = criarServico(repositorio);
    await assert.rejects(
        () => servico.alterar({ id: 2, ativo: false }, ADMINISTRADOR_LOGADO),
        BusinessException,
    );
    assert.deepEqual(repositorio.chamadas, []);
});

test('alterar: inativar um administrador quando há outro administrador ativo é permitido', async () => {
    const repositorio = criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [1, 2]);
    const servico = criarServico(repositorio);
    await servico.alterar({ id: 2, ativo: false }, ADMINISTRADOR_LOGADO);
    assert.deepEqual(repositorio.chamadas, ['alterar']);
});

test('alterar: rebaixar o único administrador ativo é recusado', async () => {
    const repositorio = criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [2]);
    const servico = criarServico(repositorio);
    await assert.rejects(
        () => servico.alterar({ id: 2, tipo: TipoUsuarioEnum.GESTOR }, ADMINISTRADOR_LOGADO),
        BusinessException,
    );
});

test('alterar: administrador pode se rebaixar havendo outro administrador ativo', async () => {
    const repositorio = criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [1, 2]);
    const servico = criarServico({ ...repositorio });
    await servico.alterar({ id: 2, tipo: TipoUsuarioEnum.GESTOR }, { sub: 2, tipo: TipoUsuarioEnum.ADMINISTRADOR } as never);
    assert.deepEqual(repositorio.chamadas, ['alterar']);
});

test('alterar: administrador já inativo pode ser alterado mesmo sem outro administrador ativo', async () => {
    const repositorio = criarRepositorioDeUsuarios({ ...ADMINISTRADOR_ATIVO, ativo: false }, []);
    const servico = criarServico(repositorio);
    await servico.alterar({ id: 2, ativo: false }, ADMINISTRADOR_LOGADO);
    assert.deepEqual(repositorio.chamadas, ['alterar']);
});

test('alterar: editar o nome do único administrador não aciona a guarda', async () => {
    const repositorio = criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [2]);
    const servico = criarServico(repositorio);
    await servico.alterar({ id: 2, nomeCompleto: 'Novo Nome', ativo: true }, ADMINISTRADOR_LOGADO);
    assert.deepEqual(repositorio.chamadas, ['alterar']);
});

test('alterar: gestor deixa de ser obrigatório — inativar o único gestor ativo é permitido', async () => {
    const repositorio = criarRepositorioDeUsuarios(GESTOR_ATIVO, [1]);
    const servico = criarServico(repositorio);
    await servico.alterar({ id: 4, ativo: false }, GESTOR_LOGADO);
    assert.deepEqual(repositorio.chamadas, ['alterar']);
});

test('alterar: gestor não pode rebaixar a si mesmo', async () => {
    const repositorio = criarRepositorioDeUsuarios({ ...GESTOR_ATIVO, id: 9 }, [1]);
    const servico = criarServico(repositorio);
    await assert.rejects(
        () => servico.alterar({ id: 9, tipo: TipoUsuarioEnum.DESENVOLVEDOR }, GESTOR_LOGADO),
        BusinessException,
    );
});

test('alterar: gestor também não pode se tornar auxiliar (é rebaixar), mas pode tornar um desenvolvedor auxiliar', async () => {
    const proprio = criarServico(criarRepositorioDeUsuarios({ ...GESTOR_ATIVO, id: 9 }, [1]));
    await assert.rejects(() => proprio.alterar({ id: 9, tipo: TipoUsuarioEnum.AUXILIAR }, GESTOR_LOGADO), BusinessException);
    const repositorio = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, []);
    await criarServico(repositorio).alterar({ id: 3, tipo: TipoUsuarioEnum.AUXILIAR }, GESTOR_LOGADO);
    assert.deepEqual(repositorio.chamadas, ['alterar']);
});

test('alterar: inativar um desenvolvedor nunca depende de administradores', async () => {
    const repositorio = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, []);
    const servico = criarServico(repositorio);
    await servico.alterar({ id: 3, ativo: false }, GESTOR_LOGADO);
    assert.deepEqual(repositorio.chamadas, ['alterar']);
});

test('excluir: o único administrador ativo não pode ser excluído', async () => {
    const repositorio = criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [2]);
    const servico = criarServico(repositorio);
    await assert.rejects(() => servico.excluir({ id: 2 }, ADMINISTRADOR_LOGADO), BusinessException);
    assert.deepEqual(repositorio.chamadas, []);
});

test('excluir: administrador com outro administrador ativo, gestor e desenvolvedor são excluídos normalmente', async () => {
    const comOutro = criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [1, 2]);
    await criarServico(comOutro).excluir({ id: 2 }, ADMINISTRADOR_LOGADO);
    assert.deepEqual(comOutro.chamadas, ['excluir']);

    const gestor = criarRepositorioDeUsuarios(GESTOR_ATIVO, [1]);
    await criarServico(gestor).excluir({ id: 4 }, GESTOR_LOGADO);
    assert.deepEqual(gestor.chamadas, ['excluir']);

    const desenvolvedor = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, []);
    await criarServico(desenvolvedor).excluir({ id: 3 }, GESTOR_LOGADO);
    assert.deepEqual(desenvolvedor.chamadas, ['excluir']);
});

test('excluir: usuário com execução registrada é recusado e nada é gravado; só inativar resolve', async () => {
    const desenvolvedor = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, [], true);
    await assert.rejects(() => criarServico(desenvolvedor).excluir({ id: 3 }, GESTOR_LOGADO), BusinessException);
    assert.deepEqual(desenvolvedor.chamadas, []);

    await criarServico(desenvolvedor).alterar({ id: 3, ativo: false }, GESTOR_LOGADO);
    assert.deepEqual(desenvolvedor.chamadas, ['alterar']);
});

test('excluir: a guarda do último administrador vem antes da checagem de execuções', async () => {
    let consultouExecucoes = false;
    const repositorio = {
        ...criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [2], true),
        validarExecucoes: async () => { consultouExecucoes = true; return true; },
    };
    await assert.rejects(() => criarServico(repositorio).excluir({ id: 2 }, ADMINISTRADOR_LOGADO), BusinessException);
    assert.equal(consultouExecucoes, false);
});

// Gestor não gerencia administrador (criar, promover, alterar, excluir, restaurar, trocar senha).
test('gestor não cria administrador, mas administrador cria', async () => {
    const dto = {
        login: 'novo.admin', senhaNaoEncriptada: 'Senha#12345', nomeCompleto: 'Novo Admin',
        cargoTitulo: 'Admin', tipo: TipoUsuarioEnum.ADMINISTRADOR, horasDiariasNecessarias: 8,
    };
    const negado = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, []);
    await assert.rejects(() => criarServico(negado).criar(dto, GESTOR_LOGADO), UnauthorizedAccessException);
    assert.deepEqual(negado.chamadas, []);

    const permitido = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, []);
    await criarServico(permitido).criar(dto, ADMINISTRADOR_LOGADO);
    assert.deepEqual(permitido.chamadas, ['inserir']);
});

test('gestor continua criando gestor e desenvolvedor', async () => {
    const repositorio = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, []);
    const base = { login: 'x.y', senhaNaoEncriptada: 'Senha#12345', nomeCompleto: 'X Y', cargoTitulo: 'Cargo', horasDiariasNecessarias: 8 };
    await criarServico(repositorio).criar({ ...base, tipo: TipoUsuarioEnum.GESTOR }, GESTOR_LOGADO);
    await criarServico(repositorio).criar({ ...base, tipo: TipoUsuarioEnum.DESENVOLVEDOR }, GESTOR_LOGADO);
    assert.deepEqual(repositorio.chamadas, ['inserir', 'inserir']);
});

// Só gestor e administrador alteram usuários; o desenvolvedor não altera ninguém, nem o próprio perfil (o pad tem rota própria).
test('desenvolvedor não altera usuário nenhum, nem o próprio perfil', async () => {
    const repositorio = criarRepositorioDeUsuarios({ ...DESENVOLVEDOR_ATIVO, id: 3 }, [1]);
    const servico = criarServico(repositorio);
    const desenvolvedorLogado = { sub: 3, tipo: TipoUsuarioEnum.DESENVOLVEDOR } as never;
    await assert.rejects(() => servico.alterar({ id: 3, nomeCompleto: 'Outro Nome' }, desenvolvedorLogado), UnauthorizedAccessException);
    await assert.rejects(() => servico.alterar({ id: 3, cargoTitulo: 'Outro Cargo' }, desenvolvedorLogado), UnauthorizedAccessException);
    await assert.rejects(() => servico.alterar({ id: 3, tipo: TipoUsuarioEnum.GESTOR }, desenvolvedorLogado), UnauthorizedAccessException);
    await assert.rejects(() => servico.alterar({ id: 4, cargoTitulo: 'X' }, desenvolvedorLogado), UnauthorizedAccessException);
    assert.deepEqual(repositorio.chamadas, []);
});

test('gestor não promove ninguém a administrador', async () => {
    const repositorio = criarRepositorioDeUsuarios(GESTOR_ATIVO, [1]);
    await assert.rejects(
        () => criarServico(repositorio).alterar({ id: 4, tipo: TipoUsuarioEnum.ADMINISTRADOR }, GESTOR_LOGADO),
        UnauthorizedAccessException,
    );
    assert.deepEqual(repositorio.chamadas, []);
});

test('gestor não altera, exclui, restaura nem troca a senha de um administrador', async () => {
    const repositorio = criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [1, 2]);
    const servico = criarServico(repositorio);
    await assert.rejects(() => servico.alterar({ id: 2, nomeCompleto: 'Outro Nome' }, GESTOR_LOGADO), UnauthorizedAccessException);
    await assert.rejects(() => servico.excluir({ id: 2 }, GESTOR_LOGADO), UnauthorizedAccessException);
    await assert.rejects(() => servico.restaurar({ id: 2 }, GESTOR_LOGADO), UnauthorizedAccessException);
    await assert.rejects(
        () => servico.alterarSenha({ id: 2, senhaNova: 'Senha#12345' } as never, GESTOR_LOGADO),
        UnauthorizedAccessException,
    );
    assert.deepEqual(repositorio.chamadas, []);
});

test('administrador altera a senha e restaura outro administrador', async () => {
    const repositorio = criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [1, 2]);
    const servico = criarServico(repositorio);
    await servico.alterarSenha({ id: 2, senhaNova: 'Senha#12345' } as never, ADMINISTRADOR_LOGADO);
    await servico.restaurar({ id: 2 }, ADMINISTRADOR_LOGADO);
    assert.deepEqual(repositorio.chamadas, ['alterarSenha', 'restaurar']);
});

test('alterar: trocar o login por um já em uso é recusado', async () => {
    const repositorio = { ...criarRepositorioDeUsuarios({ ...DESENVOLVEDOR_ATIVO, login: 'ana.souza' } as never, [1]), validarLogin: async () => true };
    const servico = criarServico(repositorio);
    await assert.rejects(() => servico.alterar({ id: 3, login: 'joao.silva' }, GESTOR_LOGADO), BusinessException);
    assert.deepEqual(repositorio.chamadas, []);
});

test('alterar: trocar o login por um livre é permitido', async () => {
    const repositorio = criarRepositorioDeUsuarios({ ...DESENVOLVEDOR_ATIVO, login: 'ana.souza' } as never, [1]);
    await criarServico(repositorio).alterar({ id: 3, login: 'ana.lima' }, GESTOR_LOGADO);
    assert.deepEqual(repositorio.chamadas, ['alterar']);
});

test('alterar: repetir o próprio login não consulta nem recusa', async () => {
    const repositorio = { ...criarRepositorioDeUsuarios({ ...DESENVOLVEDOR_ATIVO, login: 'ana.souza' } as never, [1]), validarLogin: async () => true };
    await criarServico(repositorio).alterar({ id: 3, login: 'ana.souza', nomeCompleto: 'Ana Souza' }, GESTOR_LOGADO);
    assert.deepEqual(repositorio.chamadas, ['alterar']);
});

test('recuperarParaAtribuicao: auxiliar e gestor leem qualquer alvo; o desenvolvedor só a si mesmo; o perfil de outro segue fechado ao auxiliar', async () => {
    const alvo = { id: 8, login: 'ana', nomeCompleto: 'Ana', cargoTitulo: 'Dev', tipo: TipoUsuarioEnum.DESENVOLVEDOR, ativo: true, horasDiariasNecessarias: 8 };
    const servico = criarServico({ recuperar: async () => alvo });
    const auxiliar = { sub: 5, tipo: TipoUsuarioEnum.AUXILIAR } as never;
    const desenvolvedor = { sub: 3, tipo: TipoUsuarioEnum.DESENVOLVEDOR } as never;
    assert.equal((await servico.recuperarParaAtribuicao({ id: 8 }, auxiliar)).dados?.id, 8);
    assert.equal((await servico.recuperarParaAtribuicao({ id: 8 }, GESTOR_LOGADO)).dados?.id, 8);
    await assert.rejects(() => servico.recuperarParaAtribuicao({ id: 8 }, desenvolvedor), UnauthorizedAccessException);
    await assert.rejects(() => servico.recuperar({ id: 8 }, auxiliar), UnauthorizedAccessException);
});

// --- cor da bolinha (task 316) ---------------------------------------------------------------------------------

test('alterarCor: grava a cor válida do próprio usuário e devolve a gravada', async () => {
    const chamadas: unknown[] = [];
    const servico = criarServico({ alterarCor: async (dto: unknown) => { chamadas.push(dto); return { corAvatar: '#1E3A8A' }; } });
    const resposta = await servico.alterarCor({ id: 7, corAvatar: '#1E3A8A' });
    assert.deepEqual(chamadas, [{ id: 7, corAvatar: '#1E3A8A' }]);
    assert.deepEqual(resposta.dados, { corAvatar: '#1E3A8A' });
});

test('alterarCor: null volta à cor padrão', async () => {
    const servico = criarServico({ alterarCor: async () => ({ corAvatar: null }) });
    assert.deepEqual((await servico.alterarCor({ id: 7, corAvatar: null })).dados, { corAvatar: null });
});

test('alterarCor: recusa cor fora de #RRGGBB maiúsculo sem tocar no banco', async () => {
    const chamadas: unknown[] = [];
    const servico = criarServico({ alterarCor: async (dto: unknown) => { chamadas.push(dto); return { corAvatar: null }; } });
    for (const invalida of ['azul', '#FFF', '#1a2b3c', '1E3A8A', '#12345G']) {
        await assert.rejects(() => servico.alterarCor({ id: 7, corAvatar: invalida }), BusinessException);
    }
    assert.deepEqual(chamadas, []);
});

test('alterarCor: usuário que não existe mais lança ResourceNotFoundException', async () => {
    const servico = criarServico({ alterarCor: async () => undefined });
    await assert.rejects(() => servico.alterarCor({ id: 7, corAvatar: '#1E3A8A' }), ResourceNotFoundException);
});

// Task 354: a conta própria não se inativa nem se exclui pela API (a tela já escondia os controles).
test('alterar: ninguém inativa a própria conta, nem o administrador havendo outro; reativar e editar a si mesmo seguem livres', async () => {
    const gestor = criarRepositorioDeUsuarios({ ...GESTOR_ATIVO, id: 9 }, [1]);
    await assert.rejects(() => criarServico(gestor).alterar({ id: 9, ativo: false }, GESTOR_LOGADO), BusinessException);
    const administrador = criarRepositorioDeUsuarios({ ...ADMINISTRADOR_ATIVO, id: 1 }, [1, 2]);
    await assert.rejects(() => criarServico(administrador).alterar({ id: 1, ativo: false }, ADMINISTRADOR_LOGADO), BusinessException);
    assert.deepEqual([...gestor.chamadas, ...administrador.chamadas], []);

    await criarServico(gestor).alterar({ id: 9, ativo: true, nomeCompleto: 'Novo Nome' }, GESTOR_LOGADO);
    assert.deepEqual(gestor.chamadas, ['alterar']);
});

test('excluir: ninguém exclui a própria conta, mesmo sem execução; excluir outro segue permitido', async () => {
    const gestor = criarRepositorioDeUsuarios({ ...GESTOR_ATIVO, id: 9 }, [1]);
    await assert.rejects(() => criarServico(gestor).excluir({ id: 9 }, GESTOR_LOGADO), BusinessException);
    const administrador = criarRepositorioDeUsuarios({ ...ADMINISTRADOR_ATIVO, id: 1 }, [1, 2]);
    await assert.rejects(() => criarServico(administrador).excluir({ id: 1 }, ADMINISTRADOR_LOGADO), BusinessException);
    assert.deepEqual([...gestor.chamadas, ...administrador.chamadas], []);

    const desenvolvedor = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, []);
    await criarServico(desenvolvedor).excluir({ id: 3 }, GESTOR_LOGADO);
    assert.deepEqual(desenvolvedor.chamadas, ['excluir']);
});

function mensagemContem(trecho: string) {
    return (erro: BusinessException) => String((erro.getResponse() as { mensagem: string }).mensagem).includes(trecho);
}

// Task 428: gestor e administrador nunca são membros de demanda nem têm execução; a promoção espera os vínculos saírem.
test('alterar: promover a gestor ou administrador é recusado enquanto o usuário é membro de demanda ou tem execução ativa', async () => {
    for (const novoTipo of [TipoUsuarioEnum.GESTOR, TipoUsuarioEnum.ADMINISTRADOR]) {
        for (const vinculos of [{ comDemanda: true, execucaoAtiva: false }, { comDemanda: false, execucaoAtiva: true }]) {
            const repositorio = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, [1], false, vinculos);
            await assert.rejects(() => criarServico(repositorio).alterar({ id: 3, tipo: novoTipo }, ADMINISTRADOR_LOGADO), BusinessException);
            assert.deepEqual(repositorio.chamadas, []);
        }
    }
});

test('alterar: a mensagem da promoção recusada diz o que falta tirar', async () => {
    const comDemanda = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, [1], false, { comDemanda: true, execucaoAtiva: false });
    await assert.rejects(() => criarServico(comDemanda).alterar({ id: 3, tipo: TipoUsuarioEnum.GESTOR }, GESTOR_LOGADO), mensagemContem('membro de demanda'));
    const comExecucao = criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, [1], false, { comDemanda: false, execucaoAtiva: true });
    await assert.rejects(() => criarServico(comExecucao).alterar({ id: 3, tipo: TipoUsuarioEnum.GESTOR }, GESTOR_LOGADO), mensagemContem('execução em andamento'));
});

test('alterar: promover quem não tem vínculo passa; trocar entre desenvolvedor e auxiliar e editar dados não consultam os vínculos', async () => {
    const livre = criarRepositorioDeUsuarios({ ...DESENVOLVEDOR_ATIVO, tipo: TipoUsuarioEnum.AUXILIAR }, [1]);
    await criarServico(livre).alterar({ id: 3, tipo: TipoUsuarioEnum.GESTOR }, GESTOR_LOGADO);
    assert.deepEqual(livre.chamadas, ['alterar']);

    let consultou = false;
    const comVinculos = {
        ...criarRepositorioDeUsuarios(DESENVOLVEDOR_ATIVO, [1], false, { comDemanda: true, execucaoAtiva: true }),
        validarVinculoComDemanda: async () => { consultou = true; return true; },
    };
    await criarServico(comVinculos).alterar({ id: 3, tipo: TipoUsuarioEnum.AUXILIAR }, GESTOR_LOGADO);
    await criarServico(comVinculos).alterar({ id: 3, nomeCompleto: 'Outro Nome' }, GESTOR_LOGADO);
    assert.equal(consultou, false);
});

test('alterar: quem já é gestor trocando para administrador não passa pela trava dos vínculos', async () => {
    let consultou = false;
    const repositorio = {
        ...criarRepositorioDeUsuarios(GESTOR_ATIVO, [1]),
        validarVinculoComDemanda: async () => { consultou = true; return true; },
    };
    await criarServico(repositorio).alterar({ id: 4, tipo: TipoUsuarioEnum.ADMINISTRADOR }, ADMINISTRADOR_LOGADO);
    assert.equal(consultou, false);
});

// Corrida (task 429): a conferência em memória passou, mas outra requisição tirou o outro administrador antes da gravação. A gravação sob
// trava recusa e a service responde com a mesma mensagem.
test('alterar e excluir: a gravação sob trava recusa quando o outro administrador saiu no meio do caminho', async () => {
    const repositorio = {
        ...criarRepositorioDeUsuarios(ADMINISTRADOR_ATIVO, [1, 2]),
        alterarPreservandoAdministradorAtivo: async () => null,
        excluirPreservandoAdministradorAtivo: async () => false,
    };
    const mensagem = (erro: BusinessException) => (erro.getResponse() as { mensagem: string }).mensagem === 'O sistema deve ter ao menos um administrador ativo';
    await assert.rejects(() => criarServico(repositorio).alterar({ id: 2, ativo: false }, ADMINISTRADOR_LOGADO), mensagem);
    await assert.rejects(() => criarServico(repositorio).excluir({ id: 2 }, ADMINISTRADOR_LOGADO), mensagem);
    assert.deepEqual(repositorio.chamadas, []);
});
