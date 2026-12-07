import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, finalize, shareReplay, tap } from 'rxjs';
import { CheckinSituacaoConsultadaDto, StandardResponse } from '@project20/shared';
import { ambiente } from '../../../../environments/environment';
import { comLeituraDeFundo } from '../../../core/interceptors/loading.interceptor';

/**
 * Situação do check-in do próprio usuário (a conversa em si usa o `ChatService`, na rota `/checkin/mensagem`). A última situação consultada fica em
 * `situacao` (task 336): a janelinha, a tela do check-in e o "Próximo check-in" do menu do perfil leem a mesma, e qualquer consulta a atualiza para todos.
 */
@Injectable({ providedIn: 'root' })
export class CheckinService {
    private readonly httpClient = inject(HttpClient);
    private consultaEmCurso$: Observable<StandardResponse<CheckinSituacaoConsultadaDto>> | null = null;
    /** `undefined` até a primeira consulta responder; `null` se ela falhou sem nenhuma situação conhecida antes (uma falha depois não apaga a última). */
    private readonly ultimaSituacao = signal<CheckinSituacaoConsultadaDto | null | undefined>(undefined);
    readonly situacao = this.ultimaSituacao.asReadonly();

    /** Quem pede enquanto outra consulta está a caminho recebe a mesma resposta, sem outra requisição (P-081). Resposta já concluída nunca é reaproveitada. */
    consultarSituacao(): Observable<StandardResponse<CheckinSituacaoConsultadaDto>> {
        if (!this.consultaEmCurso$) {
            this.consultaEmCurso$ = this.httpClient
                .get<StandardResponse<CheckinSituacaoConsultadaDto>>(`${ambiente.apiUrl}/checkin/situacao`, comLeituraDeFundo())
                .pipe(
                    tap({
                        next: (resposta) => {
                            if (resposta.sucesso && resposta.dados) this.ultimaSituacao.set(resposta.dados);
                            else this.marcarFalha();
                        },
                        error: () => this.marcarFalha(),
                    }),
                    finalize(() => (this.consultaEmCurso$ = null)),
                    shareReplay({ bufferSize: 1, refCount: false }),
                );
        }
        return this.consultaEmCurso$;
    }

    /** Uma situação que a tela já tem (a da tela do check-in ao se encerrar) vira a última conhecida, sem outra consulta. */
    registrarSituacao(situacao: CheckinSituacaoConsultadaDto): void {
        this.ultimaSituacao.set(situacao);
    }

    private marcarFalha(): void {
        if (this.ultimaSituacao() === undefined) this.ultimaSituacao.set(null);
    }
}
