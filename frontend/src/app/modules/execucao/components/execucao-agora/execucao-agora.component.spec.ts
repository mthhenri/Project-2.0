import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ExecucaoItemDto, TipoUsuarioEnum } from '@project20/shared';
import { montarComponente } from '../../../../../testes/montar-componente';
import { ExecucaoEncerrarDialogComponent } from '../../../../shared/components/execucao-encerrar-dialog/execucao-encerrar-dialog.component';
import { ExecucaoAgoraComponent } from './execucao-agora.component';

// O cronômetro usa setInterval, que deixaria a zona instável: só os intervalos são falsos (e voltam ao real ao fim de cada teste).
beforeEach(() => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] }));
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

function criarAtiva(id: number, sobrescritas: Partial<ExecucaoItemDto> = {}): ExecucaoItemDto {
    return {
        id, atividadeId: 20 + id, nomeAtividade: `Atividade ${id}`, demandaId: 10, nomeDemanda: 'Demanda dez',
        projetoId: 5, nomeProjeto: 'Portal', descricao: `Descrição ${id}`, inicioData: new Date(Date.now() - 600_000), fimData: null,
        duracaoMinutos: null, usuarioId: 1, nomeUsuario: 'Maria Souza', corAvatar: null, ...sobrescritas,
    };
}

async function montar(entradas: { ativas: ExecucaoItemDto[]; podeIniciar?: boolean; tiposDosDonos?: ReadonlyMap<number, TipoUsuarioEnum>; mostrarUsuario?: boolean }) {
    TestBed.resetTestingModule();
    return montarComponente(ExecucaoAgoraComponent, { usuario: TipoUsuarioEnum.DESENVOLVEDOR, entradas });
}

describe('ExecucaoAgoraComponent', () => {
    it('sem execução mostra o estado vazio e o botão só quando pode iniciar', async () => {
        const semBotao = await montar({ ativas: [] });
        expect(semBotao.elemento.textContent).toContain('Nenhuma execução em andamento.');
        expect(semBotao.elemento.textContent).not.toContain('Iniciar atividade');

        const comBotao = await montar({ ativas: [], podeIniciar: true });
        const iniciar = vi.fn();
        comBotao.componente.iniciar.subscribe(iniciar);
        Array.from(comBotao.elemento.querySelectorAll('button')).find((botao) => botao.textContent?.includes('Iniciar atividade'))!.click();
        expect(iniciar).toHaveBeenCalledTimes(1);
    });

    it('o cartão traz atividade, caminho, descrição, cronômetro e o botão de pausar', async () => {
        const montado = await montar({ ativas: [criarAtiva(1)] });
        const texto = montado.elemento.textContent ?? '';
        expect(texto).toContain('Atividade 1');
        expect(texto).toContain('Portal › Demanda dez');
        expect(texto).toContain('Descrição 1');
        expect(montado.elemento.querySelector('app-execucao-timer')).not.toBeNull();
        expect(montado.elemento.querySelector('button[aria-label="Pausar execução"]')).not.toBeNull();
    });

    it('o nome da atividade é só texto: não há botão que abra a atividade', async () => {
        const montado = await montar({ ativas: [criarAtiva(1)] });
        const nome = montado.elemento.querySelector('.execucao-agora__atividade')!;
        expect(nome.tagName).toBe('SPAN');
        expect(nome.textContent).toContain('Atividade 1');
    });

    it('pausar abre o diálogo "Encerrar execução" com a execução e a descrição atual', async () => {
        const montado = await montar({ ativas: [criarAtiva(1)] });
        const abrir = vi.spyOn(ExecucaoEncerrarDialogComponent.prototype, 'abrir').mockImplementation(() => {});

        (montado.elemento.querySelector('button[aria-label="Pausar execução"]') as HTMLButtonElement).click();

        expect(abrir).toHaveBeenCalledWith({ execucaoId: 1, atividadeId: 21, descricao: 'Descrição 1', descricaoOpcional: false });
    });

    it('a obrigatoriedade da descrição segue o dono da execução, não quem está logado (task 455)', async () => {
        const tiposDosDonos = new Map([[1, TipoUsuarioEnum.DESENVOLVEDOR], [2, TipoUsuarioEnum.GESTOR], [3, TipoUsuarioEnum.AUXILIAR]]);
        const montado = await montarComponente(ExecucaoAgoraComponent, {
            usuario: TipoUsuarioEnum.GESTOR,
            entradas: { ativas: [criarAtiva(1), criarAtiva(2, { usuarioId: 2 }), criarAtiva(3, { usuarioId: 3 })], mostrarUsuario: true, tiposDosDonos },
        });
        const abrir = vi.spyOn(ExecucaoEncerrarDialogComponent.prototype, 'abrir').mockImplementation(() => {});

        const botoes = montado.elemento.querySelectorAll<HTMLButtonElement>('button[aria-label="Pausar execução"]');
        botoes.forEach((botao) => botao.click());

        expect(abrir.mock.calls.map(([dados]) => [dados.execucaoId, dados.descricaoOpcional])).toEqual([[1, false], [2, true], [3, false]]);
    });

});
