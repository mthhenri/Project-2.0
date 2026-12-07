import { Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { CheckinSituacaoConsultadaDto } from '@project20/shared';
import { ExecucaoAtivaService } from '../../../../core/services/execucao-ativa.service';
import { IaDisponibilidadeService } from '../../../../core/services/ia-disponibilidade.service';
import { CheckinPage } from '../../pages/checkin/checkin.page';
import { CheckinService } from '../../services/checkin.service';
import { deveMostrarJanelinha, esperaAteOCheckin, situacaoDivergeDaExecucao } from '../../utils/checkin.util';

/**
 * Rede de segurança, só com execução em andamento: o horário do check-in chega pelo `setTimeout` agendado em `proximoCheckinData` e a situação
 * muda por eventos (abrir, voltar para a aba, iniciar ou encerrar a execução). Esta conferência cobre o que acontece fora desta janela (P-079).
 */
const INTERVALO_DE_SEGURANCA_MS = 300_000;
/** O maior atraso que um `setTimeout` aceita; horários mais distantes são alcançados pela conferência periódica. */
const MAIOR_ESPERA_MS = 2_000_000_000;

/**
 * A janelinha do check-in dentro do Project (task 161), para o navegador e o Project Desktop: quando o backend diz que o horário chegou,
 * mostra a tela do check-in num diálogo central com o fundo escurecido, por cima de qualquer rota do layout. Não tem fechar: some
 * quando a descrição é registrada ou os check-ins são suspensos ("Estou em reunião"). Com a IA fora do ar ela não trava a tela.
 */
@Component({
    selector: 'app-checkin-janelinha',
    standalone: true,
    imports: [CheckinPage],
    templateUrl: './checkin-janelinha.component.html',
    styleUrl: './checkin-janelinha.component.scss',
})
export class CheckinJanelinhaComponent implements OnInit {
    private readonly checkinService = inject(CheckinService);
    private readonly iaDisponibilidade = inject(IaDisponibilidadeService);
    private readonly execucaoAtiva = inject(ExecucaoAtivaService);
    private readonly destroyRef = inject(DestroyRef);

    /**
   * A situação que decide se o diálogo aparece. Fica separada da do `CheckinService` de propósito: com o diálogo aberto, a tela do check-in confere a
   * situação e mostra "registrado" por alguns segundos antes de avisar `encerrado`; o diálogo não pode sumir no meio disso.
   */
    private readonly situacao = signal<CheckinSituacaoConsultadaDto | null>(null);
    /** A situação que abriu o diálogo, entregue à tela do check-in para ela não consultar de novo (task 336). */
    readonly situacaoAtual = this.situacao.asReadonly();
    private temporizadorNoHorario: ReturnType<typeof setTimeout> | null = null;

    readonly visivel = computed(() => deveMostrarJanelinha(this.situacao(), this.iaDisponibilidade.estado()));

    constructor() {
        const intervalo = setInterval(() => {
            if (this.execucaoAtiva.ativa() !== null) this.conferir();
        }, INTERVALO_DE_SEGURANCA_MS);
        const aoVoltar = () => {
            // Sem execução ativa não há check-in a conferir; antes da primeira resposta "sem execução" ainda não é informação.
            if (document.visibilityState === 'visible' && (this.execucaoAtiva.ativa() !== null || !this.execucaoAtiva.jaCarregou())) this.conferir();
        };
        document.addEventListener('visibilitychange', aoVoltar);

        // Iniciar, encerrar ou trocar a execução (por qualquer tela ou pela IA) muda o check-in: confere, a menos que a situação já conhecida diga o mesmo.
        let execucaoAnterior: number | null | undefined;
        effect(() => {
            const execucaoAtual = this.execucaoAtiva.ativa()?.id ?? null;
            if (execucaoAnterior !== undefined && execucaoAnterior !== execucaoAtual) {
                untracked(() => {
                    if (situacaoDivergeDaExecucao(this.situacao(), execucaoAtual)) this.conferir();
                });
            }
            execucaoAnterior = execucaoAtual;
        });

        this.destroyRef.onDestroy(() => {
            clearInterval(intervalo);
            if (this.temporizadorNoHorario !== null) clearTimeout(this.temporizadorNoHorario);
            document.removeEventListener('visibilitychange', aoVoltar);
        });
    }

    ngOnInit(): void {
        this.iaDisponibilidade.carregar();
        this.conferir();
    }

    /**
   * O diálogo avisou que acabou (registrado, suspenso ou sem execução) e entregou a última situação que conferiu (task 336): ela já traz o próximo
   * horário, então basta agendá-lo, sem consultar de novo. Se a tela não tinha uma situação que encerre o disparo, confere como antes.
   */
    aoEncerrar(ultima: CheckinSituacaoConsultadaDto | null): void {
        if (ultima && !ultima.disparado) {
            this.situacao.set(ultima);
            this.checkinService.registrarSituacao(ultima);
            this.agendarNoHorario();
            return;
        }
        this.situacao.update((atual) => (atual ? { ...atual, disparado: false } : atual));
        this.conferir();
    }

    private conferir(): void {
    // Com o diálogo aberto, quem confere é a própria tela do check-in.
        if (this.visivel()) return;
        this.checkinService.consultarSituacao().subscribe({
            next: (resposta) => {
                this.situacao.set(resposta.dados ?? null);
                this.agendarNoHorario();
            },
            error: () => undefined,
        });
    }

    /** Confere de novo no instante sorteado, para a janelinha aparecer na hora e não só na próxima conferência periódica. */
    private agendarNoHorario(): void {
        if (this.temporizadorNoHorario !== null) clearTimeout(this.temporizadorNoHorario);
        this.temporizadorNoHorario = null;
        const espera = esperaAteOCheckin(this.situacao(), Date.now());
        if (espera === null) return;
        this.temporizadorNoHorario = setTimeout(() => this.conferir(), Math.min(espera + 500, MAIOR_ESPERA_MS));
    }
}
