import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { ExecucaoAtivaService } from '../../../../core/services/execucao-ativa.service';
import { CheckinService } from '../../services/checkin.service';
import { situacaoDivergeDaExecucao, textoDoProximoCheckin } from '../../utils/checkin.util';

/**
 * Quanto falta para o próximo check-in, no menu do perfil da barra superior (task 303). O conteúdo do popover é projetado, então este componente
 * nasce com a barra e vive a sessão inteira (task 336): por isso ele só trabalha com o menu **aberto** (`aberto`). Cada abertura consulta a situação
 * (suspender ou retomar os check-ins não muda a execução, e o menu precisa mostrar o que vale agora) e liga o relógio de 1 s; fechar o desliga.
 * A situação é a que o `CheckinService` guarda: a consulta da janelinha ou da tela do check-in também atualiza o texto.
 * Com o menu aberto, iniciar, pausar ou trocar a execução — por qualquer tela ou pela IA — refaz a consulta, pois o horário do check-in nasce com a execução.
 */
@Component({
    selector: 'app-checkin-proximo',
    standalone: true,
    templateUrl: './checkin-proximo.component.html',
    styleUrl: './checkin-proximo.component.scss',
})
export class CheckinProximoComponent {
    private readonly checkinService = inject(CheckinService);
    private readonly execucaoAtiva = inject(ExecucaoAtivaService);

    /** O menu do perfil está aberto. */
    readonly aberto = input(false);

    private readonly agora = signal<number>(Date.now());

    readonly texto = computed(() => textoDoProximoCheckin(this.checkinService.situacao(), this.agora()));

    constructor() {
        let relogio: ReturnType<typeof setInterval> | null = null;
        const desligarRelogio = () => {
            if (relogio !== null) clearInterval(relogio);
            relogio = null;
        };
        inject(DestroyRef).onDestroy(desligarRelogio);

        effect(() => {
            if (!this.aberto()) {
                desligarRelogio();
                return;
            }
            untracked(() => {
                this.agora.set(Date.now());
                if (relogio === null) relogio = setInterval(() => this.agora.set(Date.now()), 1000);
                this.consultar();
            });
        });

        let execucaoAnterior: number | null | undefined;
        effect(() => {
            const execucaoAtual = this.execucaoAtiva.ativa()?.id ?? null;
            if (execucaoAnterior !== undefined && execucaoAnterior !== execucaoAtual) {
                // A execução ativa costuma chegar logo depois da consulta: só refaz se a situação já conhecida não a reconhece.
                untracked(() => {
                    if (this.aberto() && situacaoDivergeDaExecucao(this.checkinService.situacao() ?? null, execucaoAtual)) this.consultar();
                });
            }
            execucaoAnterior = execucaoAtual;
        });
    }

    private consultar(): void {
        this.checkinService.consultarSituacao().subscribe({ error: () => undefined });
    }
}
