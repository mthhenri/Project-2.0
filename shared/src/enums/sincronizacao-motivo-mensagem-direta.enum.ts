/**
 * Por que o chat entre colaboradores pede ao cliente que releia (`SINCRONIZAR`, task 415): o cliente relê só o que o motivo mudou.
 * - `TUDO`: a API perdeu o fio ou o evento não coube no barramento; relê a lista e a conversa (ou o grupo) aberta, trocando as mensagens pela página mais nova.
 * - `LISTA`: as pessoas de uma demanda mudaram; os canais dela aparecem, somem ou mudam de membros na lista de conversas.
 * - `GRUPO`: nome, cor, emoji ou membros do grupo mudaram (ou alguém saiu); os dados do grupo vêm da lista de conversas, e as mensagens do sistema chegam por `MENSAGEM`.
 * - `FIXADAS`: uma mensagem do grupo foi fixada ou desafixada; só as fixadas do grupo aberto são relidas.
 */
export enum SincronizacaoMotivoMensagemDiretaEnum {
    TUDO    = 'TUDO',
    LISTA   = 'LISTA',
    GRUPO   = 'GRUPO',
    FIXADAS = 'FIXADAS',
}
