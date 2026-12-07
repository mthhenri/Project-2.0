import { describe, expect, it } from 'vitest';
import { SincronizacaoMotivoMensagemDiretaEnum as Motivo } from '@project20/shared';
import { VALIDADE_DO_ECO_MS, consumirEco, decidirReleitura, desistirDoEco, esperarEco } from './sincronizacao.util';

const abertas = { conversaAbertaId: '2-5', grupoAbertoId: 'G7' };
const nada = { lista: false, conversaAberta: false, grupoAberto: false, fixadas: false };

describe('decidirReleitura (task 415)', () => {
    it('TUDO sem conversa relê a lista e o que estiver aberto', () => {
        expect(decidirReleitura({ conversaId: null, motivo: Motivo.TUDO }, abertas)).toEqual({ lista: true, conversaAberta: true, grupoAberto: true, fixadas: false });
        expect(decidirReleitura({ conversaId: null, motivo: Motivo.TUDO }, { conversaAbertaId: null, grupoAbertoId: null })).toEqual({ ...nada, lista: true });
    });

    it('TUDO de uma conversa relê a lista e só ela, se aberta', () => {
        expect(decidirReleitura({ conversaId: 'G7', motivo: Motivo.TUDO }, abertas)).toEqual({ ...nada, lista: true, grupoAberto: true });
        expect(decidirReleitura({ conversaId: '2-5', motivo: Motivo.TUDO }, abertas)).toEqual({ ...nada, lista: true, conversaAberta: true });
        expect(decidirReleitura({ conversaId: 'G8', motivo: Motivo.TUDO }, abertas)).toEqual({ ...nada, lista: true });
    });

    it('LISTA e GRUPO releem só a lista, mesmo com o grupo do evento aberto', () => {
        expect(decidirReleitura({ conversaId: null, motivo: Motivo.LISTA }, abertas)).toEqual({ ...nada, lista: true });
        expect(decidirReleitura({ conversaId: 'G7', motivo: Motivo.GRUPO }, abertas)).toEqual({ ...nada, lista: true });
    });

    it('FIXADAS relê só as fixadas, e só do grupo aberto', () => {
        expect(decidirReleitura({ conversaId: 'G7', motivo: Motivo.FIXADAS }, abertas)).toEqual({ ...nada, fixadas: true });
        expect(decidirReleitura({ conversaId: 'G8', motivo: Motivo.FIXADAS }, abertas)).toEqual(nada);
        expect(decidirReleitura({ conversaId: 'G7', motivo: Motivo.FIXADAS }, { conversaAbertaId: null, grupoAbertoId: null })).toEqual(nada);
    });
});

describe('eco da própria mudança (task 415)', () => {
    it('o eco esperado é consumido uma vez; o seguinte, igual, relê', () => {
        const ecos = esperarEco([], Motivo.FIXADAS, 'G7', 1_000);
        const primeiro = consumirEco(ecos, { conversaId: 'G7', motivo: Motivo.FIXADAS }, 2_000);
        expect(primeiro.eraEco).toBe(true);
        expect(consumirEco(primeiro.ecos, { conversaId: 'G7', motivo: Motivo.FIXADAS }, 2_000).eraEco).toBe(false);
    });

    it('outro motivo, outro grupo, TUDO ou evento sem conversa não são o eco', () => {
        const ecos = esperarEco([], Motivo.GRUPO, 'G7', 0);
        expect(consumirEco(ecos, { conversaId: 'G7', motivo: Motivo.FIXADAS }, 1).eraEco).toBe(false);
        expect(consumirEco(ecos, { conversaId: 'G8', motivo: Motivo.GRUPO }, 1).eraEco).toBe(false);
        expect(consumirEco(ecos, { conversaId: 'G7', motivo: Motivo.TUDO }, 1).eraEco).toBe(false);
        expect(consumirEco(ecos, { conversaId: null, motivo: Motivo.LISTA }, 1).eraEco).toBe(false);
    });

    it('o eco vencido não é mais esperado', () => {
        const ecos = esperarEco([], Motivo.GRUPO, 'G7', 0);
        expect(consumirEco(ecos, { conversaId: 'G7', motivo: Motivo.GRUPO }, VALIDADE_DO_ECO_MS).eraEco).toBe(false);
    });

    it('desistir tira um eco só', () => {
        const dois = esperarEco(esperarEco([], Motivo.GRUPO, 'G7', 0), Motivo.GRUPO, 'G7', 0);
        const um = desistirDoEco(dois, Motivo.GRUPO, 'G7');
        expect(um).toHaveLength(1);
        expect(desistirDoEco(um, Motivo.FIXADAS, 'G7')).toHaveLength(1);
    });
});
