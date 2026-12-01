import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { TipoGrupoEnum } from '../enums/tipo-grupo.enum';
import { TipoUsuarioEnum } from '../enums/tipo-usuario.enum';
import { LIMITE_MEMBROS_DO_GRUPO, LIMITE_NOME_DO_GRUPO, grupoEhCanal, grupoEhPrivado, listarQuemVisualizouAMensagem } from './grupo';

test('o grupo é privado para a supervisão quando algum membro é gestor ou administrador', () => {
    assert.equal(grupoEhPrivado([TipoUsuarioEnum.DESENVOLVEDOR, TipoUsuarioEnum.DESENVOLVEDOR]), false);
    assert.equal(grupoEhPrivado([TipoUsuarioEnum.DESENVOLVEDOR, TipoUsuarioEnum.GESTOR]), true);
    assert.equal(grupoEhPrivado([TipoUsuarioEnum.ADMINISTRADOR]), true);
    assert.equal(grupoEhPrivado([]), false);
});

test('os limites do grupo livre são os da decisão do autor', () => {
    assert.equal(LIMITE_MEMBROS_DO_GRUPO, 50);
    assert.equal(LIMITE_NOME_DO_GRUPO, 60);
});

test('só o canal de demanda e o de projeto são canais', () => {
    assert.equal(grupoEhCanal(TipoGrupoEnum.DEMANDA), true);
    assert.equal(grupoEhCanal(TipoGrupoEnum.PROJETO), true);
    assert.equal(grupoEhCanal(TipoGrupoEnum.LIVRE), false);
});

test('o canal nunca é privado para a supervisão, mesmo com gestor entre os membros', () => {
    assert.equal(grupoEhPrivado([TipoUsuarioEnum.DESENVOLVEDOR, TipoUsuarioEnum.GESTOR], TipoGrupoEnum.DEMANDA), false);
    assert.equal(grupoEhPrivado([TipoUsuarioEnum.ADMINISTRADOR], TipoGrupoEnum.PROJETO), false);
    assert.equal(grupoEhPrivado([TipoUsuarioEnum.GESTOR], TipoGrupoEnum.LIVRE), true, 'o grupo livre segue a regra de sempre');
});

test('quem visualizou: conta os membros que leram até a mensagem ou depois, sem o autor', () => {
    const enviada = new Date('2026-12-01T10:00:00.000Z');
    const entrada = new Date('2026-11-01T00:00:00.000Z');
    const quem = listarQuemVisualizouAMensagem({
        mensagem: { autorUsuarioId: 1, createdDate: enviada },
        membros: [1, 2, 3, 4].map((usuarioId) => ({ usuarioId, entradaData: entrada })),
        leituras: [
            { usuarioId: 1, lidaAteData: new Date('2026-11-30T00:00:00.000Z') },
            { usuarioId: 2, lidaAteData: enviada },
            { usuarioId: 3, lidaAteData: new Date('2026-12-01T09:59:59.999Z') },
        ],
    });
    assert.deepEqual(quem, { visualizaram: [2], pendentes: [3, 4] });
});

test('quem visualizou: quem entrou depois da mensagem fica de fora do total', () => {
    const enviada = new Date('2026-12-01T10:00:00.000Z');
    const quem = listarQuemVisualizouAMensagem({
        mensagem: { autorUsuarioId: 1, createdDate: enviada },
        membros: [
            { usuarioId: 1, entradaData: new Date('2026-11-01T00:00:00.000Z') },
            { usuarioId: 2, entradaData: enviada },
            { usuarioId: 3, entradaData: new Date('2026-12-01T10:00:00.001Z') },
        ],
        leituras: [{ usuarioId: 3, lidaAteData: new Date('2026-12-02T00:00:00.000Z') }],
    });
    assert.deepEqual(quem, { visualizaram: [], pendentes: [2] });
});

test('quem visualizou: a mensagem do sistema não tem "Vista por"', () => {
    const quem = listarQuemVisualizouAMensagem({
        mensagem: { autorUsuarioId: null, createdDate: new Date('2026-12-01T10:00:00.000Z') },
        membros: [{ usuarioId: 2, entradaData: new Date('2026-11-01T00:00:00.000Z') }],
        leituras: [{ usuarioId: 2, lidaAteData: new Date('2026-12-02T00:00:00.000Z') }],
    });
    assert.deepEqual(quem, { visualizaram: [], pendentes: [] });
});
