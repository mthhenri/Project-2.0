import { TipoGrupoEnum } from '../enums/tipo-grupo.enum';
import { TipoUsuarioEnum } from '../enums/tipo-usuario.enum';
import { temPermissaoDeGestor } from './permissao-usuario';

/** Quantas pessoas cabem num grupo livre (protege o aviso em tempo real, que leva a lista de quem recebe). */
export const LIMITE_MEMBROS_DO_GRUPO = 50;
export const LIMITE_NOME_DO_GRUPO = 60;
/** Um emoji pode ser uma sequência de vários pontos de código (família, bandeira, tom de pele). */
export const LIMITE_EMOJI_DO_GRUPO = 32;

/** Quantas mensagens um grupo ou canal pode manter fixadas (task 250). */
export const LIMITE_DE_FIXADAS_DO_GRUPO = 10;

/** O grupo é um canal de demanda ou de projeto (task 248): membros e nome vêm do alvo, não são editados no grupo e a supervisão o lê sempre. */
export function grupoEhCanal(tipo: TipoGrupoEnum): boolean {
    return tipo === TipoGrupoEnum.DEMANDA || tipo === TipoGrupoEnum.PROJETO;
}

/** O grupo é privado para a supervisão quando algum membro atual tem poder de gestor (gestor ou administrador). */
export function grupoEhPrivado(tiposDosMembros: TipoUsuarioEnum[], tipo: TipoGrupoEnum = TipoGrupoEnum.LIVRE): boolean {
    if (grupoEhCanal(tipo)) return false;
    return tiposDosMembros.some((tipoDoMembro) => temPermissaoDeGestor(tipoDoMembro));
}

/** O que a regra de "Vista por" precisa saber da mensagem, dos membros atuais e de até onde cada um leu (task 500). */
export interface VisualizacaoDaMensagemNoGrupo {
    mensagem: { autorUsuarioId: number | null; createdDate: Date };
    membros: ReadonlyArray<{ usuarioId: number; entradaData: Date }>;
    leituras: ReadonlyArray<{ usuarioId: number; lidaAteData: Date }>;
}

/** Quem dos membros visualizou a mensagem e quem ainda não, na ordem dos membros (ids). */
export interface QuemVisualizouAMensagem {
    visualizaram: number[];
    pendentes: number[];
}

/**
 * Quem visualizou uma mensagem do grupo (task 500). Contam só os membros atuais que já estavam no grupo quando ela foi enviada, menos o autor; visualizou
 * quem leu até ela ou depois (`lidaAteData` é a data da última mensagem que a pessoa viu). Mensagem sem autor (do sistema) não tem "Vista por".
 */
export function listarQuemVisualizouAMensagem(dados: VisualizacaoDaMensagemNoGrupo): QuemVisualizouAMensagem {
    const resultado: QuemVisualizouAMensagem = { visualizaram: [], pendentes: [] };
    const { mensagem } = dados;
    if (mensagem.autorUsuarioId === null) return resultado;
    const enviadaEm = mensagem.createdDate.getTime();
    const lidaAtePorUsuario = new Map(dados.leituras.map((leitura) => [leitura.usuarioId, leitura.lidaAteData.getTime()]));
    for (const membro of dados.membros) {
        if (membro.usuarioId === mensagem.autorUsuarioId || membro.entradaData.getTime() > enviadaEm) continue;
        const lidaAte = lidaAtePorUsuario.get(membro.usuarioId);
        if (lidaAte !== undefined && lidaAte >= enviadaEm) resultado.visualizaram.push(membro.usuarioId);
        else resultado.pendentes.push(membro.usuarioId);
    }
    return resultado;
}
