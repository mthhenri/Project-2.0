import { Injectable } from '@nestjs/common';

/**
 * Um módulo que guarda o id de uma proposta para resolvê-la por uma rota sua (task 365: o resumo do chat em grupo, que confere quem é membro agora,
 * marca o resumo como gravado e avisa o chat). A rota geral de propostas pergunta a cada rota registrada antes de confirmar, ajustar ou desfazer;
 * assim o módulo de propostas não lê a tabela do outro módulo nem depende dele.
 */
export interface RotaPropriaPropostaIa {
    /** O texto da recusa na rota geral, dizendo onde a proposta se resolve. */
    readonly mensagem: string;
    /** Se a proposta é desta rota (o módulo guarda o id dela). */
    validarPropostaDaRota(dados: { id: number }): Promise<boolean>;
}

/** As rotas próprias registradas pelos módulos na subida (`onModuleInit`), no molde do `ExecutorPropostaIaRegistro`. */
@Injectable()
export class RotaPropriaPropostaIaRegistro {
    private readonly rotas: RotaPropriaPropostaIa[] = [];

    registrar(rota: RotaPropriaPropostaIa): void {
        this.rotas.push(rota);
    }

    /** A mensagem da rota que guarda a proposta, ou `null` quando nenhuma a guarda. */
    async recuperarMensagemDaRota(dados: { id: number }): Promise<string | null> {
        for (const rota of this.rotas) {
            if (await rota.validarPropostaDaRota(dados)) return rota.mensagem;
        }
        return null;
    }
}
