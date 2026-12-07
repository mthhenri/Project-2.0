import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { StatusPropostaIaEnum, TipoPropostaIaEnum, TipoUsuarioEnum } from '@project20/shared';
import { BusinessException } from '../../../core/exceptions/business.exception';
import { ResourceNotFoundException } from '../../../core/exceptions/resource-not-found.exception';
import { PropostaIaService } from '../../proposta-ia/services/proposta-ia.service';
import { ProjetoService } from '../../projeto/services/projeto.service';
import { DemandaService } from '../services/demanda.service';
import { ProporCriarDemandaFerramenta } from './propor-criar-demanda.ferramenta';

const GESTOR = { sub: 1, login: 'gestor', tipo: TipoUsuarioEnum.GESTOR } as never;
const DESENVOLVEDOR = { sub: 7, login: 'dev', tipo: TipoUsuarioEnum.DESENVOLVEDOR } as never;

function montar() {
    const propostas: { tipo: TipoPropostaIaEnum; dados: Record<string, unknown> }[] = [];
    const existentes: Record<number, { tipo: TipoPropostaIaEnum; status: StatusPropostaIaEnum; dados: Record<string, unknown> }> = {
        50: { tipo: TipoPropostaIaEnum.CRIAR_PROJETO, status: StatusPropostaIaEnum.PENDENTE, dados: { nome: 'Loja' } },
        51: { tipo: TipoPropostaIaEnum.CRIAR_DEMANDA, status: StatusPropostaIaEnum.PENDENTE, dados: { nome: 'Cadastro', estrutural: true } },
        52: { tipo: TipoPropostaIaEnum.CRIAR_DEMANDA, status: StatusPropostaIaEnum.PENDENTE, dados: { nome: 'Folha', estrutural: false } },
        53: { tipo: TipoPropostaIaEnum.CRIAR_DEMANDA, status: StatusPropostaIaEnum.EXPIRADA, dados: { nome: 'Recusada', estrutural: true } },
    };
    const propostaIaService = {
        criarComAutonomia: async (dto: { tipo: TipoPropostaIaEnum; dados: Record<string, unknown> }) => {
            propostas.push(dto);
            return { id: 60, status: 'PENDENTE' };
        },
        recuperarPorId: async (id: number) => ({ dados: { id, ...existentes[id] } }),
    };
    const projetoService = { recuperar: async ({ id }: { id: number }) => ({ dados: { id, nome: 'Gestão de Relacionamento' } }) };
    // Imita `DemandaService.recuperarDemandaPai`: a 8 é de um projeto em que o desenvolvedor não trabalha (só o gestor a enxerga).
    const demandas: Record<number, { id: number; nome: string; projetoId: number; estrutural: boolean }> = {
        3: { id: 3, nome: 'Estrutura', projetoId: 2, estrutural: true },
        4: { id: 4, nome: 'Trabalho', projetoId: 2, estrutural: false },
        8: { id: 8, nome: 'Segredo de outro projeto', projetoId: 5, estrutural: true },
    };
    const demandaService = {
        recuperarDemandaPai: async ({ id }: { id: number }, usuarioAtivo: { tipo: TipoUsuarioEnum }) => {
            const demanda = demandas[id];
            if (!demanda || (id === 8 && usuarioAtivo.tipo === TipoUsuarioEnum.DESENVOLVEDOR)) throw new ResourceNotFoundException('Demanda pai');
            return demanda;
        },
    };
    const ferramenta = new ProporCriarDemandaFerramenta(
        propostaIaService as unknown as PropostaIaService,
        projetoService as unknown as ProjetoService,
        demandaService as unknown as DemandaService,
    );
    return { ferramenta, propostas };
}

test('demanda de estrutura de topo num projeto existente leva o nome do projeto', async () => {
    const { ferramenta, propostas } = montar();
    const resultado = (await ferramenta.executar({ projetoId: 2, nome: 'Cadastro', estrutural: true }, GESTOR)) as { propostaId: number };
    assert.equal(resultado.propostaId, 60);
    assert.equal(propostas[0].tipo, TipoPropostaIaEnum.CRIAR_DEMANDA);
    assert.deepEqual(propostas[0].dados, { projetoId: 2, nome: 'Cadastro', estrutural: true, projetoNome: 'Gestão de Relacionamento' });
});

test('sub-demanda de uma demanda existente de estrutura leva o nome da pai', async () => {
    const { ferramenta, propostas } = montar();
    await ferramenta.executar({ projetoId: 2, demandaPaiId: 3, nome: 'Novo cadastro' }, DESENVOLVEDOR);
    assert.equal(propostas[0].dados['demandaPaiNome'], 'Estrutura');
});

test('pai que não é de estrutura, de outro projeto ou inexistente é recusada', async () => {
    const { ferramenta, propostas } = montar();
    await assert.rejects(ferramenta.executar({ projetoId: 2, demandaPaiId: 4, nome: 'Filha' }, GESTOR), BusinessException);
    await assert.rejects(ferramenta.executar({ projetoId: 9, demandaPaiId: 3, nome: 'Filha' }, GESTOR), BusinessException);
    await assert.rejects(ferramenta.executar({ projetoId: 2, demandaPaiId: 99, nome: 'Filha' }, GESTOR));
    assert.equal(propostas.length, 0);
});

test('o desenvolvedor só propõe sub-demanda', async () => {
    const { ferramenta, propostas } = montar();
    await assert.rejects(ferramenta.executar({ projetoId: 2, nome: 'Topo' }, DESENVOLVEDOR), BusinessException);
    assert.equal(propostas.length, 0);
});

test('encadeia projeto e demanda pai que ainda são propostas', async () => {
    const { ferramenta, propostas } = montar();
    await ferramenta.executar({ projetoPropostaId: 50, demandaPaiPropostaId: 51, nome: 'Novo cadastro' }, GESTOR);
    assert.equal(propostas[0].dados['projetoNome'], 'Loja');
    assert.equal(propostas[0].dados['demandaPaiNome'], 'Cadastro');
});

test('proposta referenciada de outro tipo, recusada ou de pai que não é de estrutura é recusada', async () => {
    const { ferramenta } = montar();
    await assert.rejects(ferramenta.executar({ projetoPropostaId: 51, nome: 'Qualquer' }, GESTOR), BusinessException);
    await assert.rejects(ferramenta.executar({ projetoPropostaId: 50, demandaPaiPropostaId: 53, nome: 'Qualquer' }, GESTOR), BusinessException);
    await assert.rejects(ferramenta.executar({ projetoPropostaId: 50, demandaPaiPropostaId: 52, nome: 'Qualquer' }, GESTOR), BusinessException);
});

test('exige o projeto por exatamente um dos dois campos', async () => {
    const { ferramenta } = montar();
    await assert.rejects(ferramenta.executar({ nome: 'Sem projeto' }, GESTOR), BusinessException);
    await assert.rejects(ferramenta.executar({ projetoId: 2, projetoPropostaId: 50, nome: 'Com dois' }, GESTOR), BusinessException);
});

test('pai de projeto sem acesso responde como inexistente e não leva o nome ao cartão (task 383)', async () => {
    const { ferramenta, propostas } = montar();
    await assert.rejects(ferramenta.executar({ projetoId: 2, demandaPaiId: 8, nome: 'Filha' }, DESENVOLVEDOR), ResourceNotFoundException);
    await assert.rejects(ferramenta.executar({ projetoId: 2, demandaPaiId: 99, nome: 'Filha' }, DESENVOLVEDOR), ResourceNotFoundException);
    assert.equal(propostas.length, 0);
});

test('com o projeto ainda proposto, a pai existente é sempre de outro projeto e é recusada (task 383)', async () => {
    const { ferramenta, propostas } = montar();
    await assert.rejects(ferramenta.executar({ projetoPropostaId: 50, demandaPaiId: 3, nome: 'Filha' }, GESTOR), BusinessException);
    await assert.rejects(ferramenta.executar({ projetoPropostaId: 50, demandaPaiId: 8, nome: 'Filha' }, DESENVOLVEDOR), ResourceNotFoundException);
    assert.equal(propostas.length, 0);
});
