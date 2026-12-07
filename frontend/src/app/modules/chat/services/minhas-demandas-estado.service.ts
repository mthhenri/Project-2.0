import { Injectable, inject, signal } from '@angular/core';
import { DemandaExecutadaResumoDto } from '@project20/shared';
import { DemandaService } from '../../demanda/services/demanda.service';

/** Quantas demandas a lateral pede à API. */
const QUANTIDADE_DE_DEMANDAS = 20;

/**
 * A lista "Minhas demandas" do chat (task 451), guardada fora do `@if` que monta e desmonta a lateral: abrir uma demanda ou ir a Planejamento destrói o
 * componente, e voltar não pede a lista de novo. Vive com a página do chat (é fornecido por ela): sair do chat e voltar lê de novo. A lista só se relê
 * quando algo muda (`carregar`): proposta confirmada, ajustada ou desfeita, ou o desfazer de "Sair da demanda".
 */
@Injectable()
export class MinhasDemandasEstadoService {
    private readonly demandaService = inject(DemandaService);

    readonly itens = signal<DemandaExecutadaResumoDto[]>([]);
    readonly carregando = signal(true);
    readonly erro = signal(false);
    /** A lista já foi pedida uma vez (com sucesso ou não). */
    private pedida = false;
    /** A demanda com execução rodando já foi avisada (só a primeira carga a abre por padrão). */
    private avisouExecucao = false;

    /** Na primeira vez que a lateral aparece; depois, quem relê é `carregar`. `aoAcharExecucao` recebe a demanda com execução rodando, uma vez por página. */
    carregarSeNecessario(aoAcharExecucao: (demandaId: number) => void): void {
        if (this.pedida) return;
        this.carregar(aoAcharExecucao);
    }

    carregar(aoAcharExecucao?: (demandaId: number) => void): void {
        this.pedida = true;
        this.carregando.set(true);
        this.erro.set(false);
        this.demandaService.listarExecutadas(QUANTIDADE_DE_DEMANDAS).subscribe({
            next: (resposta) => {
                this.itens.set(resposta.dados ?? []);
                this.carregando.set(false);
                const rodando = this.itens().find((item) => item.executando);
                if (rodando && aoAcharExecucao && !this.avisouExecucao) {
                    this.avisouExecucao = true;
                    aoAcharExecucao(rodando.demandaId);
                }
            },
            error: () => {
                this.erro.set(true);
                this.carregando.set(false);
            },
        });
    }
}
