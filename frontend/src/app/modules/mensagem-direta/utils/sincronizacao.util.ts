import { SincronizacaoMotivoMensagemDiretaEnum } from '@project20/shared';

// Lógica pura do `SINCRONIZAR` do chat entre colaboradores (task 415): o que cada motivo relê e o eco da própria mudança, que a resposta HTTP já aplicou.

/** Quanto tempo o eco esperado da própria mudança vale; passado isso, um `SINCRONIZAR` igual é de outra pessoa e relê. */
export const VALIDADE_DO_ECO_MS = 10_000;

/** Um `SINCRONIZAR` que esta aba espera receber da própria mudança (fixar, renomear, adicionar, sair, criar). */
export interface EcoEsperado {
    motivo: SincronizacaoMotivoMensagemDiretaEnum;
    conversaId: string;
    validoAteMs: number;
}

/** O que o `SINCRONIZAR` manda reler. */
export interface Releitura {
    lista: boolean;
    conversaAberta: boolean;
    grupoAberto: boolean;
    fixadas: boolean;
}

/**
 * `TUDO` (queda do fio ou evento que não coube no barramento) relê a lista e a conversa ou o grupo aberto do evento (todos, com `conversaId` nulo),
 * trocando as mensagens pela página mais nova. `LISTA` e `GRUPO` só releem a lista: os dados do grupo (nome, cor, emoji, membros) vêm dela e a
 * mensagem do sistema chega por `MENSAGEM`. `FIXADAS` relê só as fixadas, e só se o grupo do evento está aberto. Nenhum motivo além de `TUDO` toca no
 * histórico carregado.
 */
export function decidirReleitura(
    evento: { conversaId: string | null; motivo: SincronizacaoMotivoMensagemDiretaEnum },
    abertas: { conversaAbertaId: string | null; grupoAbertoId: string | null },
): Releitura {
    const nenhuma: Releitura = { lista: false, conversaAberta: false, grupoAberto: false, fixadas: false };
    switch (evento.motivo) {
        case SincronizacaoMotivoMensagemDiretaEnum.TUDO:
            return {
                ...nenhuma,
                lista: true,
                conversaAberta: abertas.conversaAbertaId !== null && (evento.conversaId === null || evento.conversaId === abertas.conversaAbertaId),
                grupoAberto: abertas.grupoAbertoId !== null && (evento.conversaId === null || evento.conversaId === abertas.grupoAbertoId),
            };
        case SincronizacaoMotivoMensagemDiretaEnum.LISTA:
        case SincronizacaoMotivoMensagemDiretaEnum.GRUPO:
            return { ...nenhuma, lista: true };
        case SincronizacaoMotivoMensagemDiretaEnum.FIXADAS:
            return { ...nenhuma, fixadas: evento.conversaId !== null && evento.conversaId === abertas.grupoAbertoId };
    }
}

/** Passa a esperar o eco da própria mudança. */
export function esperarEco(ecos: readonly EcoEsperado[], motivo: SincronizacaoMotivoMensagemDiretaEnum, conversaId: string, agoraMs: number): EcoEsperado[] {
    return [...ecos.filter((eco) => eco.validoAteMs > agoraMs), { motivo, conversaId, validoAteMs: agoraMs + VALIDADE_DO_ECO_MS }];
}

/** A mudança não foi feita (recusa, falha ou nada mudou no servidor): o eco esperado sai, e um `SINCRONIZAR` igual volta a reler. */
export function desistirDoEco(ecos: readonly EcoEsperado[], motivo: SincronizacaoMotivoMensagemDiretaEnum, conversaId: string): EcoEsperado[] {
    const indice = ecos.findIndex((eco) => eco.motivo === motivo && eco.conversaId === conversaId);
    return indice < 0 ? [...ecos] : [...ecos.slice(0, indice), ...ecos.slice(indice + 1)];
}

/** O `SINCRONIZAR` chegou: se é o eco esperado (e ainda vale), é consumido e não relê nada. `TUDO` e o evento sem conversa nunca são eco. */
export function consumirEco(
    ecos: readonly EcoEsperado[],
    evento: { conversaId: string | null; motivo: SincronizacaoMotivoMensagemDiretaEnum },
    agoraMs: number,
): { ecos: EcoEsperado[]; eraEco: boolean } {
    const validos = ecos.filter((eco) => eco.validoAteMs > agoraMs);
    if (evento.motivo === SincronizacaoMotivoMensagemDiretaEnum.TUDO || evento.conversaId === null) return { ecos: validos, eraEco: false };
    const indice = validos.findIndex((eco) => eco.motivo === evento.motivo && eco.conversaId === evento.conversaId);
    if (indice < 0) return { ecos: validos, eraEco: false };
    return { ecos: [...validos.slice(0, indice), ...validos.slice(indice + 1)], eraEco: true };
}
