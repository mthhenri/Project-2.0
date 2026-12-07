/** Interno (repository): guarda a proposta de gravar e a demanda de destino no resumo. */
export interface GrupoResumoIaPropostaInternoMarcarDto {
    resumoId: number;
    propostaIaId: number;
    demandaId: number;
    /**
     * A proposta que o resumo guardava quando foi lido (`null` se nenhuma; P-108): a marcação só vale se ela ainda é a mesma. Dois pedidos juntos
     * leem a mesma; o segundo a marcar não troca nada e recebe `false`.
     */
    propostaIaIdAnterior: number | null;
}
