import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { TipoPropostaIaEnum } from '@project20/shared';
import { propostaTemAlvoDeTrabalho } from './alvo-de-trabalho';

// Task 395: o atalho da visão total na proposta do `@PIA` vale só para alvo de demanda, atividade ou execução.

test('os tipos de alvo pessoal ou com regra própria ficam fora do atalho da visão total', () => {
    const fora = [
        TipoPropostaIaEnum.CRIAR_PROJETO,
        TipoPropostaIaEnum.SUSPENDER_CHECKIN,
        TipoPropostaIaEnum.ANOTAR_PAD,
        TipoPropostaIaEnum.JUSTIFICAR_PONTO,
        TipoPropostaIaEnum.ALTERAR_TRECHO_PLANO,
    ];
    for (const tipo of fora) assert.equal(propostaTemAlvoDeTrabalho(tipo), false, tipo);
});

test('todo tipo de proposta está classificado: os que não são pessoais têm alvo de trabalho', () => {
    const pessoais = new Set<string>(['CRIAR_PROJETO', 'SUSPENDER_CHECKIN', 'ANOTAR_PAD', 'JUSTIFICAR_PONTO', 'ALTERAR_TRECHO_PLANO']);
    for (const tipo of Object.values(TipoPropostaIaEnum)) {
        assert.equal(propostaTemAlvoDeTrabalho(tipo), !pessoais.has(tipo), tipo);
    }
});
