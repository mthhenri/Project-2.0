import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AutorMensagemDiretaEnum, TipoGrupoEnum, TipoUsuarioEnum } from '@project20/shared';
import { montarComponente, ComponenteMontado } from '../../../../../testes/montar-componente';
import { MensagemDiretaEstadoService } from '../../services/mensagem-direta-estado.service';
import { MensagemDiretaEventosService } from '../../services/mensagem-direta-eventos.service';
import { GrupoNaLista, LeituraNoGrupo } from '../../utils/grupo.util';
import { MensagemNaConversa } from '../../utils/mensagem-direta.util';
import { MensagemDiretaGrupoConversaComponent } from './mensagem-direta-grupo-conversa.component';

// O "Vista por" do grupo (task 500): o rodapé da mensagem mais nova mostra quantos membros a visualizaram, o evento LEITURA o atualiza sem reler, e o painel
// (pelo rodapé ou pelo menu "Visto por") lista quem viu e quem ainda não. O usuário de teste tem id 1; Camila é a 9 e Davi, o 12.

class EventosFalso {
    readonly conectado = signal(true);
    iniciar(): void {}
    parar(): void {}
}

const ENTRADA = new Date('2026-10-01T09:00:00');
const ENVIADA_EM = new Date('2026-10-26T14:00:00');
const MINHA_ID = '11111111-2222-4333-8444-555555555555';
const DA_CAMILA_ID = '99999999-2222-4333-8444-555555555555';
const DO_SISTEMA_ID = 'bbbbbbbb-2222-4333-8444-555555555555';

const membro = (usuarioId: number, usuarioNome: string) => ({ usuarioId, usuarioNome, tipo: TipoUsuarioEnum.DESENVOLVEDOR, corAvatar: null, entradaData: ENTRADA, online: false });

function grupo(parcial: Partial<GrupoNaLista> = {}): GrupoNaLista {
    return {
        grupoId: 7, conversaId: 'G7', nome: 'Time do backend', tipo: TipoGrupoEnum.LIVRE, corAvatar: null, emojiAvatar: null, criadorUsuarioId: 1,
        membros: [membro(1, 'Eu'), membro(9, 'Camila Duarte'), membro(12, 'Davi Souza')], ultimaMensagem: null, naoLidas: 0, silenciada: false, privado: false,
        leituraPorSupervisao: false, ...parcial,
    };
}

function mensagem(mensagemId: string, autorUsuarioId: number | null, texto: string, parcial: Partial<MensagemNaConversa> = {}): MensagemNaConversa {
    return {
        mensagemId, conversaId: 'G7', autor: AutorMensagemDiretaEnum.USUARIO, autorUsuarioId, texto, contemCodigo: false, mencoes: [], referencias: [],
        respondeA: null, editadaDate: null, reacoes: [], chamadaPorUsuarioId: null, propostaIds: [], createdDate: ENVIADA_EM, situacao: 'ENVIADA', ...parcial,
    };
}

const DA_CAMILA = mensagem(DA_CAMILA_ID, 9, 'Mensagem da Camila', { createdDate: new Date(ENVIADA_EM.getTime() - 60_000) });
const MINHA = mensagem(MINHA_ID, 1, 'Minha mensagem');

describe('MensagemDiretaGrupoConversaComponent — "Vista por" (task 500)', () => {
    let tela: ComponenteMontado<MensagemDiretaGrupoConversaComponent>;
    let estado: MensagemDiretaEstadoService;

    const redesenhar = async () => {
        await vi.advanceTimersByTimeAsync(0);
        await tela.atualizar();
    };
    const vista = () => tela.elemento.querySelector<HTMLButtonElement>('.conversa-direta__vista');
    const rodapeDe = (mensagemId: string) => tela.elemento.querySelector(`[data-mensagem-id="${mensagemId}"]`)?.closest('.conversa-direta__linha')?.querySelector('.conversa-direta__rodape');
    const painel = () => document.querySelector('.grupo-visualizacao');
    const abrir = async (mensagens: MensagemNaConversa[], leituras: LeituraNoGrupo[], dadosDoGrupo: Partial<GrupoNaLista> = {}) => {
        estado.grupoEstado.grupos.set([grupo(dadosDoGrupo)]);
        estado.grupoEstado.grupoAberto.set({ grupoId: 7, conversaId: 'G7', mensagens, proximoCursor: null, carregando: false, carregandoMais: false, erro: false, leituras });
        await redesenhar();
    };

    beforeEach(async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
        vi.setSystemTime(new Date(ENVIADA_EM.getTime() + 30 * 60_000));
        tela = await montarComponente(MensagemDiretaGrupoConversaComponent, {
            usuario: TipoUsuarioEnum.DESENVOLVEDOR,
            provedores: [{ provide: MensagemDiretaEventosService, useClass: EventosFalso }],
        });
        estado = TestBed.inject(MensagemDiretaEstadoService);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('ninguém viu: a minha mensagem mais nova fica "Enviada"', async () => {
        await abrir([DA_CAMILA, MINHA], [{ usuarioId: 9, lidaAteData: DA_CAMILA.createdDate }]);
        expect(vista()).toBeNull();
        expect(rodapeDe(MINHA_ID)?.textContent).toContain('Enviada');
    });

    it('um de dois viu: "Vista por 1 de 2"; o evento LEITURA do outro vira "Vista por todos" sem reler', async () => {
        await abrir([DA_CAMILA, MINHA], [{ usuarioId: 9, lidaAteData: ENVIADA_EM }]);
        expect(vista()?.getAttribute('aria-label')).toBe('Vista por 1 de 2');
        expect(vista()?.classList, 'nem todos viram: os dois checks ficam cinza').not.toContain('conversa-direta__lida');
        expect(vista()?.querySelectorAll('.pi-check').length).toBe(2);
        expect(vista()?.textContent?.trim(), 'sem texto no rodapé; o texto fica no tooltip').toBe('');
        expect(rodapeDe(MINHA_ID)?.textContent).not.toContain('Enviada');

        estado.grupoEstado.aplicarLeitura('G7', 12, new Date(ENVIADA_EM.getTime() + 1_000));
        await redesenhar();
        expect(vista()?.getAttribute('aria-label')).toBe('Vista por todos');
        expect(vista()?.classList).toContain('conversa-direta__lida');
    });

    it('a leitura atrasada não recua quem já visualizou', async () => {
        await abrir([DA_CAMILA, MINHA], [{ usuarioId: 9, lidaAteData: ENVIADA_EM }]);
        estado.grupoEstado.aplicarLeitura('G7', 9, DA_CAMILA.createdDate);
        await redesenhar();
        expect(vista()?.getAttribute('aria-label')).toBe('Vista por 1 de 2');
    });

    it('a mensagem mais nova de outra pessoa também mostra o "Vista por", para qualquer membro', async () => {
        const daCamilaDepois = mensagem(DA_CAMILA_ID, 9, 'Camila por último', { createdDate: new Date(ENVIADA_EM.getTime() + 60_000) });
        await abrir([MINHA, daCamilaDepois], [{ usuarioId: 12, lidaAteData: daCamilaDepois.createdDate }]);
        expect(rodapeDe(DA_CAMILA_ID)?.querySelector('.conversa-direta__vista')?.getAttribute('aria-label')).toBe('Vista por 1 de 2');
    });

    it('a mensagem do sistema não tem "Vista por": vale a mensagem de pessoa mais nova', async () => {
        const doSistema = mensagem(DO_SISTEMA_ID, null, 'Davi entrou no grupo', { autor: AutorMensagemDiretaEnum.SISTEMA, createdDate: new Date(ENVIADA_EM.getTime() + 60_000) });
        await abrir([MINHA, doSistema], [{ usuarioId: 9, lidaAteData: doSistema.createdDate }]);
        expect(rodapeDe(MINHA_ID)?.querySelector('.conversa-direta__vista')?.getAttribute('aria-label')).toBe('Vista por 1 de 2');
    });

    it('o rodapé abre o painel com quem visualizou e quem ainda não; o autor não aparece', async () => {
        await abrir([DA_CAMILA, MINHA], [{ usuarioId: 9, lidaAteData: ENVIADA_EM }]);
        vista()!.click();
        await redesenhar();
        expect(painel()?.textContent).toContain('Visualizaram (1)');
        expect(painel()?.textContent).toContain('Camila Duarte');
        expect(painel()?.textContent).toContain('Ainda não visualizaram (1)');
        expect(painel()?.textContent).toContain('Davi Souza');
        expect(painel()?.textContent).not.toContain('Eu');
        expect(painel()?.querySelectorAll('app-avatar-usuario').length, 'cada pessoa com o avatar').toBe(2);
    });

    it('o avatar do painel usa a cor que a pessoa escolheu', async () => {
        await abrir([DA_CAMILA, MINHA], [{ usuarioId: 9, lidaAteData: ENVIADA_EM }], {
            membros: [membro(1, 'Eu'), { ...membro(9, 'Camila Duarte'), corAvatar: '#16A34A' }, membro(12, 'Davi Souza')],
        });
        vista()!.click();
        await redesenhar();
        const avatares = Array.from(painel()!.querySelectorAll<HTMLElement>('app-avatar-usuario'));
        const daCamila = avatares.find((avatar) => avatar.closest('li')?.textContent?.includes('Camila'));
        expect(daCamila?.querySelector<HTMLElement>('.avatar-usuario')?.style.background.toLowerCase()).toMatch(/16a34a|rgb\(22, 163, 74\)/);
    });

    it('o menu "Visto por" abre o painel de uma mensagem antiga', async () => {
        await abrir([DA_CAMILA, MINHA], [{ usuarioId: 12, lidaAteData: ENVIADA_EM }]);
        tela.elemento.querySelector<HTMLElement>(`[data-mensagem-id="${DA_CAMILA_ID}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        await redesenhar();
        const item = Array.from(document.querySelectorAll<HTMLElement>('.p-contextmenu-item-link')).find((candidato) => candidato.textContent?.includes('Visto por'));
        expect(item).toBeDefined();
        item!.click();
        await redesenhar();
        expect(painel()?.textContent).toContain('Visualizaram (1)');
        expect(painel()?.textContent).toContain('Davi Souza');
        expect(painel()?.textContent).toContain('Ainda não visualizaram (1)');
        expect(painel()?.textContent).toContain('Eu');
    });

    it('quem lê o canal pela supervisão não vê o indicador nem o item do menu', async () => {
        await abrir([DA_CAMILA, MINHA], [{ usuarioId: 9, lidaAteData: ENVIADA_EM }], { tipo: TipoGrupoEnum.DEMANDA, leituraPorSupervisao: true });
        expect(vista()).toBeNull();
        tela.elemento.querySelector<HTMLElement>(`[data-mensagem-id="${DA_CAMILA_ID}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        await redesenhar();
        const itens = Array.from(document.querySelectorAll<HTMLElement>('.p-contextmenu-item-link')).map((item) => item.textContent?.trim());
        expect(itens).not.toContain('Visto por');
    });
});
