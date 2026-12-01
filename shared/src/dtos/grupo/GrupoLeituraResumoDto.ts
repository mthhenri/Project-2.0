/** Até onde um membro leu o grupo: a data da última mensagem que ele viu (task 500). É daqui que sai o "Vista por" das mensagens. */
export interface GrupoLeituraResumoDto {
    usuarioId: number;
    lidaAteData: Date;
}
