import { afterEach, describe, it, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { CheckinSituacaoConsultadaDto, TipoUsuarioEnum } from '@project20/shared';
import { montarComponente, ComponenteMontado } from '../../../../../testes/montar-componente';
import { esperarRequisicao, responderErro, responderSucesso } from '../../../../../testes/http-teste';
import { ExecucaoAtivaService } from '../../../../core/services/execucao-ativa.service';
import { CheckinService } from '../../services/checkin.service';
import { CheckinProximoComponent } from './checkin-proximo.component';

// Próximo check-in no menu do perfil (task 303): com o menu aberto (task 336) consulta a situação e a contagem anda com o relógio; lê a situação do CheckinService.

type Montado = ComponenteMontado<CheckinProximoComponent>;

const AGORA = new Date('2026-11-03T12:00:00.000Z');

function situacao(proximoCheckinData: Date | null): CheckinSituacaoConsultadaDto {
    return {
        haCheckin: true,
        execucao: { id: 9, atividade: 'Montar o formulário', demanda: 'Tela', projeto: 'Portal', descricao: 'x', inicio: AGORA, minutos: 10 },
        suspensao: { suspenso: false, desde: null, motivo: null },
        checkinMinimoMinutos: 30,
        checkinMaximoMinutos: 80,
        duracaoRecomendadaMinutos: 90,
        rigorProporcional: true,
        acimaDoRecomendado: false,
        proximoCheckinData,
        disparado: false,
    };
}

/** O menu do perfil começa fechado; `abrir` faz o que o popover faz ao aparecer. */
async function montar(): Promise<Montado> {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(AGORA);
    return montarComponente(CheckinProximoComponent, { usuario: TipoUsuarioEnum.DESENVOLVEDOR });
}

async function abrir(montado: Montado, aberto = true): Promise<void> {
    montado.fixture.componentRef.setInput('aberto', aberto);
    await montado.atualizar();
}

const texto = (montado: Montado) => montado.elemento.querySelector('[role="timer"]')?.textContent?.trim();
const URL_SITUACAO = (requisicao: { url: string }) => requisicao.url.endsWith('/checkin/situacao');

afterEach(() => vi.useRealTimers());

describe('CheckinProximoComponent', () => {
    it('com o menu fechado não consulta nada; ao abrir consulta e mostra "consultando" até a resposta (task 336)', async () => {
        const montado = await montar();
        montado.http.expectNone(URL_SITUACAO);
        await abrir(montado);
        expect(texto(montado)).toBe('Próximo check-in: consultando…');
        responderSucesso(esperarRequisicao(montado.http, 'GET', '/checkin/situacao'), situacao(new Date(AGORA.getTime() + 10 * 60_000)));
        await montado.atualizar();
        expect(texto(montado)).toBe('Próximo check-in em 10:00');
    });

    it('a contagem anda a cada segundo com o menu aberto e para com ele fechado', async () => {
        const montado = await montar();
        await abrir(montado);
        responderSucesso(esperarRequisicao(montado.http, 'GET', '/checkin/situacao'), situacao(new Date(AGORA.getTime() + 10 * 60_000)));
        await montado.atualizar();
        vi.advanceTimersByTime(65_000);
        await montado.atualizar();
        expect(texto(montado)).toBe('Próximo check-in em 08:55');

        await abrir(montado, false);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('cada abertura consulta de novo: a suspensão feita com o menu fechado aparece ao reabrir (task 336)', async () => {
        const montado = await montar();
        await abrir(montado);
        responderSucesso(esperarRequisicao(montado.http, 'GET', '/checkin/situacao'), situacao(new Date(AGORA.getTime() + 10 * 60_000)));
        await abrir(montado, false);

        // "Vou entrar numa reunião" pelo chat: a execução não muda, só a suspensão.
        await abrir(montado);
        responderSucesso(esperarRequisicao(montado.http, 'GET', '/checkin/situacao'), { ...situacao(null), suspensao: { suspenso: true, desde: AGORA, motivo: 'reunião' } });
        await montado.atualizar();
        expect(texto(montado)).toBe('Check-ins suspensos');
    });

    it('lê a situação que o CheckinService guarda: outra tela que consulta também atualiza o texto (task 336)', async () => {
        const montado = await montar();
        await abrir(montado);
        responderSucesso(esperarRequisicao(montado.http, 'GET', '/checkin/situacao'), situacao(new Date(AGORA.getTime() + 10 * 60_000)));
        await montado.atualizar();

        TestBed.inject(CheckinService).consultarSituacao().subscribe();
        responderSucesso(esperarRequisicao(montado.http, 'GET', '/checkin/situacao'), { ...situacao(null), suspensao: { suspenso: true, desde: AGORA, motivo: null } });
        await montado.atualizar();
        expect(texto(montado)).toBe('Check-ins suspensos');
    });

    it('falha na consulta mostra "indisponível"', async () => {
        const montado = await montar();
        await abrir(montado);
        responderErro(esperarRequisicao(montado.http, 'GET', '/checkin/situacao'), 500, 'Falha de teste');
        await montado.atualizar();
        expect(texto(montado)).toBe('Próximo check-in: indisponível');
    });

    it('refaz a consulta quando a execução ativa muda com o menu aberto, sem precisar recarregar a página', async () => {
        const montado = await montar();
        await abrir(montado);
        responderSucesso(esperarRequisicao(montado.http, 'GET', '/checkin/situacao'), { ...situacao(null), haCheckin: false, execucao: null });
        await montado.atualizar();
        expect(texto(montado)).toBe('Sem check-in: nenhuma execução em andamento');

        montado.fixture.debugElement.injector.get(ExecucaoAtivaService).definir({ id: 9, atividadeId: 1, descricao: 'x', inicioData: AGORA });
        await montado.atualizar();
        responderSucesso(esperarRequisicao(montado.http, 'GET', '/checkin/situacao'), situacao(new Date(AGORA.getTime() + 10 * 60_000)));
        await montado.atualizar();
        expect(texto(montado)).toBe('Próximo check-in em 10:00');
    });

    it('com o menu fechado, a troca de execução não consulta (a próxima abertura consulta)', async () => {
        const montado = await montar();
        montado.fixture.debugElement.injector.get(ExecucaoAtivaService).definir({ id: 9, atividadeId: 1, descricao: 'x', inicioData: AGORA });
        await montado.atualizar();
        montado.fixture.debugElement.injector.get(ExecucaoAtivaService).definir(null);
        await montado.atualizar();
        montado.http.expectNone(URL_SITUACAO);
    });

    it('não refaz a consulta quando a execução ativa que chegou já é a da situação conhecida (P-079)', async () => {
        const montado = await montar();
        await abrir(montado);
        responderSucesso(esperarRequisicao(montado.http, 'GET', '/checkin/situacao'), situacao(new Date(AGORA.getTime() + 10 * 60_000)));
        await montado.atualizar();

        // `/execucao/ativa` responde depois da situação: a execução 9 já é a da situação, nada a conferir.
        montado.fixture.debugElement.injector.get(ExecucaoAtivaService).definir({ id: 9, atividadeId: 1, descricao: 'x', inicioData: AGORA });
        await montado.atualizar();
        montado.http.expectNone(URL_SITUACAO);
        expect(texto(montado)).toBe('Próximo check-in em 10:00');
    });
});
