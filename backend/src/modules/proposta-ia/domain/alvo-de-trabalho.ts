import { TipoPropostaIaEnum } from '@project20/shared';

/**
 * Os tipos de proposta cujo alvo é demanda, atividade ou execução (task 395): o que gestor, administrador e auxiliar já veem por tipo (`temVisibilidadeTotal`).
 * Só nesses o atalho da visão total mostra a proposta do `@PIA` à outra pessoa da conversa. Nos demais (o projeto que ainda não existe, os check-ins, o pad,
 * a justificativa de ponto, o trecho de plano) o alvo é pessoal ou tem regra própria, e vale só o `podeVer` do executor (sem ele, não vê).
 * Lista positiva: um tipo novo fica de fora até alguém decidir que o alvo dele é de trabalho.
 */
const TIPOS_COM_ALVO_DE_TRABALHO: ReadonlySet<TipoPropostaIaEnum> = new Set([
    TipoPropostaIaEnum.INICIAR_EXECUCAO,
    TipoPropostaIaEnum.PAUSAR_EXECUCAO,
    TipoPropostaIaEnum.REGISTRAR_EXECUCAO,
    TipoPropostaIaEnum.CORRIGIR_EXECUCAO,
    TipoPropostaIaEnum.DESCREVER_EXECUCAO,
    TipoPropostaIaEnum.CRIAR_ATIVIDADE,
    TipoPropostaIaEnum.ALTERAR_ATIVIDADE,
    TipoPropostaIaEnum.ATRIBUIR_TAG,
    TipoPropostaIaEnum.MOVER_ATIVIDADE,
    TipoPropostaIaEnum.EXCLUIR_ATIVIDADE,
    TipoPropostaIaEnum.CRIAR_DEMANDA,
    TipoPropostaIaEnum.ALTERAR_DEMANDA,
    TipoPropostaIaEnum.DESCREVER_DEMANDA,
    TipoPropostaIaEnum.ATRIBUIR_MEMBRO,
    TipoPropostaIaEnum.CONECTAR_DEMANDA,
    TipoPropostaIaEnum.DESCONECTAR_DEMANDA,
    TipoPropostaIaEnum.CONCLUIR_DEMANDA,
]);

export function propostaTemAlvoDeTrabalho(tipo: TipoPropostaIaEnum): boolean {
    return TIPOS_COM_ALVO_DE_TRABALHO.has(tipo);
}
