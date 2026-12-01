import { MensagemDiretaResumoDto } from '../mensagem-direta/MensagemDiretaResumoDto';
import { GrupoLeituraResumoDto } from './GrupoLeituraResumoDto';

/** Uma página da conversa do grupo, da mais nova para a mais antiga. */
export interface GrupoMensagemListadasDto {
    grupoId: number;
    mensagens: MensagemDiretaResumoDto[];
    /** `null` quando não há página mais antiga. */
    proximoCursor: string | null;
    /**
     * Até onde cada membro atual leu (task 500), para o "Vista por" das mensagens; quem nunca leu não aparece. Vazio para quem lê o canal pela
     * supervisão.
     */
    leituras: GrupoLeituraResumoDto[];
}
