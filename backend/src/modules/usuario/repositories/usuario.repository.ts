import { Injectable, Inject } from '@nestjs/common';
import { Knex } from 'knex';
import { BaseRepository } from '../../../core/base/base.repository';
import { DATABASE_CONNECTION } from '../../../core/database/database.provider';
import { Usuario } from '../domain/models/usuario.model';
import {
    UsuarioCriadoDto,
    UsuarioRecuperarDto,
    UsuarioResumoDto,
    UsuarioInternoListarDto,
    UsuarioAlteradoDto,
    UsuarioInternoAlterarDto,
    UsuarioValidarLoginDto,
    UsuarioSenhaInternoAlterarDto,
    UsuarioExcluirDto,
    UsuarioCorInternoAlterarDto,
    UsuarioCorAlteradaDto,
} from '@project20/shared';
import { TipoUsuarioEnum, UsuarioAtivoListadoDto, UsuarioExistenciaVerificarDto, UsuarioNomeListadoDto, UsuarioNomeListarDto, UsuarioTipoListadoDto } from '@project20/shared';
import { UsuarioRestaurarDto, UsuarioRestauradoDto } from '@project20/shared';

@Injectable()
export class UsuarioRepository extends BaseRepository<Usuario> {
    constructor(
        @Inject(DATABASE_CONNECTION)
        conexaoBancoDados: Knex,
    ) {
        super(conexaoBancoDados, 'usuario');
    }

    /** Verifica se login já existe entre registros ativos. */
    async validarLogin(dto: UsuarioValidarLoginDto): Promise<boolean> {
        const resultado = await this.executarConsulta<{ existe: boolean }>(
            `
                SELECT
                    EXISTS (
                        SELECT
                            1
                        FROM
                            usuario
                        WHERE
                            usuario.login = :login
                            AND usuario.is_deleted = false
                    ) AS existe
            `,
            { login: dto.login },
        );
        return resultado[0].existe;
    }

    /**
   * Recupera um usuário por id ou login (inclui senha encriptada).
   * Retorna null se não encontrado ou deletado.
   */
    async recuperar(dto: UsuarioRecuperarDto): Promise<Usuario | null> {
        const condicoes: string[] = ['usuario.is_deleted = false'];
        const parametros: Record<string, unknown> = {};

        if (dto.id !== undefined) {
            condicoes.push('usuario.id = :id');
            parametros.id = dto.id;
        }

        if (dto.login !== undefined) {
            condicoes.push('usuario.login = :login');
            parametros.login = dto.login;
        }

        const resultado = await this.executarConsulta<Usuario>(
            `
                SELECT
                    usuario.id,
                    usuario.login,
                    usuario.senha_encriptada AS "senhaEncriptada",
                    usuario.nome_completo AS "nomeCompleto",
                    usuario.cargo_titulo AS "cargoTitulo",
                    usuario.horas_diarias_necessarias AS "horasDiariasNecessarias",
                    tipo_usuario.codigo AS tipo,
                    usuario.ativo,
                    usuario.cor_avatar AS "corAvatar",
                    usuario.created_date AS "createdDate",
                    usuario.updated_date AS "updatedDate",
                    usuario.is_deleted AS "isDeleted",
                    usuario.deleted_date AS "deletedDate"
                FROM
                    usuario
                    INNER JOIN tipo_usuario ON tipo_usuario.id = usuario.tipo_usuario_id
                    AND tipo_usuario.is_deleted = false
                WHERE
                    ${condicoes.join(' AND ')}
                LIMIT
                    1
            `,
            parametros,
        );

        return resultado[0] ?? null;
    }

    /** Lista usuários com filtros e paginação. */
    async listar(filtros: UsuarioInternoListarDto): Promise<{ itens: UsuarioResumoDto[]; total: number }> {
        const pagina = filtros.pagina ?? 1;
        const itensPorPagina = filtros.itensPorPagina ?? 20;

        const condicoes: string[] = ['usuario.is_deleted = false'];
        const parametros: Record<string, unknown> = {};

        if (filtros.tipo) {
            condicoes.push('tipo_usuario.codigo = :tipo');
            parametros.tipo = filtros.tipo;
        }

        if (filtros.ativo !== undefined) {
            condicoes.push('usuario.ativo = :ativo');
            parametros.ativo = filtros.ativo;
        }

        if (filtros.comAtividades) {
            condicoes.push(`
                EXISTS (
                    SELECT
                        1
                    FROM
                        atividade
                    WHERE
                        atividade.usuario_id = usuario.id
                        AND atividade.is_deleted = false
                )
            `);
        }

        if (filtros.busca !== undefined && filtros.busca.trim() !== '') {
            // Sem permissão de gestor o login não aparece, então a busca também não o usa (senão daria para descobri-lo por tentativa).
            condicoes.push(filtros.incluiLogin
                ? `
                    (
                        usuario.nome_completo ILIKE :busca
                        OR usuario.login ILIKE :busca
                    )
                `
                : 'usuario.nome_completo ILIKE :busca');
            parametros.busca = `%${filtros.busca.trim()}%`;
        }

        const clausulaWhere = condicoes.join(' AND ');
        const clausulasJoin = `
            INNER JOIN tipo_usuario ON tipo_usuario.id = usuario.tipo_usuario_id
            AND tipo_usuario.is_deleted = false
        `;

        const resultadoTotal = await this.executarConsulta<{ total: string }>(
            `
                SELECT
                    COUNT(*) AS total
                FROM
                    usuario ${clausulasJoin}
                WHERE
                    ${clausulaWhere}
            `,
            parametros,
        );

        const total = parseInt(resultadoTotal[0].total, 10);
        const clausulaPaginacao = filtros.allRows
            ? ''
            : `
                LIMIT
                    ${itensPorPagina}
                OFFSET
                    ${(pagina - 1) * itensPorPagina}
            `;

        const itens = await this.executarConsulta<UsuarioResumoDto>(
            `
                SELECT
                    usuario.id,
                    CASE
                        WHEN CAST(:incluiLogin AS boolean) THEN usuario.login
                    END AS login,
                    usuario.nome_completo AS "nomeCompleto",
                    usuario.cargo_titulo AS "cargoTitulo",
                    tipo_usuario.codigo AS tipo,
                    usuario.ativo,
                    usuario.cor_avatar AS "corAvatar",
                    (
                        EXISTS (
                            SELECT
                                1
                            FROM
                                anotacao
                            WHERE
                                anotacao.usuario_id = usuario.id
                                AND anotacao.is_deleted = false
                                AND regexp_replace(anotacao.texto, '[[:space:]]+', '', 'g') <> ''
                        )
                    ) AS "temAnotacoes"
                FROM
                    usuario ${clausulasJoin}
                WHERE
                    ${clausulaWhere}
                ORDER BY
                    usuario.nome_completo ASC ${clausulaPaginacao}
            `,
            { ...parametros, incluiLogin: filtros.incluiLogin },
        );

        return { itens, total };
    }

    /** Insere novo usuário. Recebe senha já encriptada. Nasce sempre ativo. */
    async inserir(dados: {
        login: string;
        senhaEncriptada: string;
        nomeCompleto: string;
        cargoTitulo: string;
        tipo: TipoUsuarioEnum;
        horasDiariasNecessarias: number;
    }): Promise<UsuarioCriadoDto> {
    // O usuário e as 5 seções do pad nascem juntos: ou os dois existem, ou nenhum.
        return this.conexaoBancoDados.transaction(async (transacao) => {
            const usuarioCriado = await this.inserirUsuario(dados, transacao);
            await this.executarComando(
                `
                    INSERT INTO
                        anotacao (
                            usuario_id,
                            tipo_anotacao_id,
                            texto,
                            created_date,
                            updated_date,
                            is_deleted
                        )
                    SELECT
                        :usuarioId,
                        tipo_anotacao.id,
                        '',
                        NOW(),
                        NOW(),
                        false
                    FROM
                        tipo_anotacao
                    WHERE
                        tipo_anotacao.is_deleted = false
                `,
                { usuarioId: usuarioCriado.id },
                transacao,
            );
            return usuarioCriado;
        });
    }

    private async inserirUsuario(
        dados: {
            login: string;
            senhaEncriptada: string;
            nomeCompleto: string;
            cargoTitulo: string;
            tipo: TipoUsuarioEnum;
            horasDiariasNecessarias: number;
        },
        transacao: Knex.Transaction,
    ): Promise<UsuarioCriadoDto> {
        const resultado = await this.executarConsulta<UsuarioCriadoDto>(
            `
                INSERT INTO
                    usuario (
                        login,
                        senha_encriptada,
                        nome_completo,
                        cargo_titulo,
                        tipo_usuario_id,
                        horas_diarias_necessarias,
                        ativo,
                        created_date,
                        updated_date,
                        is_deleted
                    )
                SELECT
                    :login,
                    :senhaEncriptada,
                    :nomeCompleto,
                    :cargoTitulo,
                    (
                        SELECT
                            tipo_usuario.id
                        FROM
                            tipo_usuario
                        WHERE
                            tipo_usuario.codigo = :tipo
                            AND tipo_usuario.is_deleted = false
                    ),
                    :horasDiariasNecessarias,
                    :ativo,
                    NOW(),
                    NOW(),
                    false
                RETURNING
                    id,
                    login,
                    nome_completo AS "nomeCompleto",
                    cargo_titulo AS "cargoTitulo",
                    (
                        SELECT
                            tipo_usuario.codigo
                        FROM
                            tipo_usuario
                        WHERE
                            tipo_usuario.id = usuario.tipo_usuario_id
                            AND tipo_usuario.is_deleted = false
                    ) AS tipo,
                    ativo,
                    horas_diarias_necessarias AS "horasDiariasNecessarias",
                    cor_avatar AS "corAvatar",
                    created_date AS "createdDate"
            `,
            {
                login:                   dados.login,
                senhaEncriptada:         dados.senhaEncriptada,
                nomeCompleto:            dados.nomeCompleto,
                cargoTitulo:             dados.cargoTitulo,
                tipo:                    dados.tipo,
                horasDiariasNecessarias: dados.horasDiariasNecessarias,
                ativo:                   true,
            },
            transacao,
        );
        return resultado[0];
    }

    /** Altera campos do usuário. */
    async alterar(dto: UsuarioInternoAlterarDto): Promise<UsuarioAlteradoDto> {
        return this.alterarUsuario(dto);
    }

    /**
     * Altera o usuário sem deixar o sistema sem administrador ativo (task 429): na mesma transação, trava os administradores ativos e
     * só grava se o alterado não for um deles ou se sobrar outro. Devolve `null`, sem gravar nada, quando a alteração tiraria o último.
     */
    async alterarPreservandoAdministradorAtivo(dto: UsuarioInternoAlterarDto): Promise<UsuarioAlteradoDto | null> {
        return this.conexaoBancoDados.transaction(async (transacao) => {
            if (!(await this.travarPermanenciaDeAdministradorAtivo({ id: dto.id }, transacao))) return null;
            return this.alterarUsuario(dto, transacao);
        });
    }

    /** Soft delete do usuário com a mesma trava de `alterarPreservandoAdministradorAtivo`. Devolve `false`, sem excluir, se tiraria o último. */
    async excluirPreservandoAdministradorAtivo(dto: UsuarioExcluirDto): Promise<boolean> {
        return this.conexaoBancoDados.transaction(async (transacao) => {
            if (!(await this.travarPermanenciaDeAdministradorAtivo({ id: dto.id }, transacao))) return false;
            await this.executarSoftDelete(dto.id, transacao);
            return true;
        });
    }

    /**
     * Trava (`FOR NO KEY UPDATE`) as linhas dos administradores ativos até o fim da transação e diz se o usuário pode sair de cena: ele não
     * é um deles, ou há outro. Uma segunda transação que tire outro administrador espera aqui e, ao seguir, já não conta o que a primeira
     * tirou. `NO KEY` não briga com a checagem de chave estrangeira de quem grava linhas que apontam para um administrador.
     */
    private async travarPermanenciaDeAdministradorAtivo(dto: UsuarioRecuperarDto, transacao: Knex.Transaction): Promise<boolean> {
        const administradoresAtivos = await this.executarConsulta<{ id: number }>(
            `
                SELECT
                    usuario.id
                FROM
                    usuario
                WHERE
                    usuario.tipo_usuario_id = (
                        SELECT
                            tipo_usuario.id
                        FROM
                            tipo_usuario
                        WHERE
                            tipo_usuario.codigo = :tipo
                            AND tipo_usuario.is_deleted = false
                    )
                    AND usuario.ativo = true
                    AND usuario.is_deleted = false
                ORDER BY
                    usuario.id
                FOR NO KEY UPDATE OF
                    usuario
            `,
            { tipo: TipoUsuarioEnum.ADMINISTRADOR },
            transacao,
        );
        const eAdministradorAtivo = administradoresAtivos.some((administrador) => administrador.id === dto.id);
        return !eAdministradorAtivo || administradoresAtivos.length > 1;
    }

    private async alterarUsuario(dto: UsuarioInternoAlterarDto, transacao?: Knex.Transaction): Promise<UsuarioAlteradoDto> {
        const setClauses: string[] = ['updated_date = NOW()'];
        const parametros: Record<string, unknown> = { id: dto.id };

        if (dto.login !== undefined) {
            setClauses.push('login = :login');
            parametros.login = dto.login;
        }
        if (dto.nomeCompleto !== undefined) {
            setClauses.push('nome_completo = :nomeCompleto');
            parametros.nomeCompleto = dto.nomeCompleto;
        }
        if (dto.cargoTitulo !== undefined) {
            setClauses.push('cargo_titulo = :cargoTitulo');
            parametros.cargoTitulo = dto.cargoTitulo;
        }
        if (dto.horasDiariasNecessarias !== undefined) {
            setClauses.push('horas_diarias_necessarias = :horasDiariasNecessarias');
            parametros.horasDiariasNecessarias = dto.horasDiariasNecessarias;
        }
        if (dto.ativo !== undefined) {
            setClauses.push('ativo = :ativo');
            parametros.ativo = dto.ativo;
        }
        if (dto.corAvatar !== undefined) {
            setClauses.push('cor_avatar = :corAvatar');
            parametros.corAvatar = dto.corAvatar;
        }
        if (dto.tipo !== undefined) {
            setClauses.push(
                `
                    tipo_usuario_id = (
                        SELECT
                            tipo_usuario.id
                        FROM
                            tipo_usuario
                        WHERE
                            tipo_usuario.codigo = :tipo
                            AND tipo_usuario.is_deleted = false
                    )
                `,
            );
            parametros.tipo = dto.tipo;
        }

        const resultado = await this.executarConsulta<UsuarioAlteradoDto>(
            `
                UPDATE usuario
                SET
                    ${setClauses.join(', ')}
                WHERE
                    usuario.id = :id
                    AND usuario.is_deleted = false
                RETURNING
                    id,
                    login,
                    nome_completo AS "nomeCompleto",
                    cargo_titulo AS "cargoTitulo",
                    (
                        SELECT
                            tipo_usuario.codigo
                        FROM
                            tipo_usuario
                        WHERE
                            tipo_usuario.id = usuario.tipo_usuario_id
                            AND tipo_usuario.is_deleted = false
                    ) AS tipo,
                    ativo,
                    horas_diarias_necessarias AS "horasDiariasNecessarias",
                    cor_avatar AS "corAvatar",
                    created_date AS "createdDate"
            `,
            parametros,
            transacao,
        );
        return resultado[0];
    }

    /** Altera apenas a cor da bolinha (a própria pessoa escolhendo). */
    async alterarCor(dto: UsuarioCorInternoAlterarDto): Promise<UsuarioCorAlteradaDto> {
        const resultado = await this.executarConsulta<UsuarioCorAlteradaDto>(
            `
                UPDATE usuario
                SET
                    cor_avatar = :corAvatar,
                    updated_date = NOW()
                WHERE
                    usuario.id = :id
                    AND usuario.is_deleted = false
                RETURNING
                    cor_avatar AS "corAvatar"
            `,
            { id: dto.id, corAvatar: dto.corAvatar },
        );
        return resultado[0];
    }

    /** Altera apenas a senha encriptada. */
    async alterarSenha(dto: UsuarioSenhaInternoAlterarDto): Promise<void> {
        await this.executarComando(
            `
                UPDATE usuario
                SET
                    senha_encriptada = :senhaEncriptada,
                    updated_date = NOW()
                WHERE
                    usuario.id = :id
                    AND usuario.is_deleted = false
            `,
            { id: dto.id, senhaEncriptada: dto.senhaEncriptada },
        );
    }

    /** Soft delete do usuário. */
    async excluir(dto: UsuarioExcluirDto): Promise<void> {
        await this.executarSoftDelete(dto.id);
    }

    /**
   * Confere se o usuário já tem execução registrada (inclui a ativa, sem `fim_data`): execução não excluída em atividade
   * não excluída cujo dono é ele. Quem tem não pode ser excluído, só inativado.
   */
    async validarExecucoes(dto: UsuarioExcluirDto): Promise<boolean> {
        const resultado = await this.executarConsulta<{ existe: boolean }>(
            `
                SELECT
                    EXISTS (
                        SELECT
                            1
                        FROM
                            atividade
                            INNER JOIN execucao ON execucao.atividade_id = atividade.id
                            AND execucao.is_deleted = false
                        WHERE
                            atividade.usuario_id = :id
                            AND atividade.is_deleted = false
                    ) AS existe
            `,
            { id: dto.id },
        );
        return resultado[0].existe;
    }

    /**
   * Confere se o usuário é membro de alguma demanda: linha de `demanda_usuario` não excluída em demanda não excluída.
   * Quem é não vira gestor nem administrador, que nunca são membros (task 428).
   */
    async validarVinculoComDemanda(dto: UsuarioRecuperarDto): Promise<boolean> {
        const resultado = await this.executarConsulta<{ existe: boolean }>(
            `
                SELECT
                    EXISTS (
                        SELECT
                            1
                        FROM
                            demanda_usuario
                            INNER JOIN demanda ON demanda.id = demanda_usuario.demanda_id
                            AND demanda.is_deleted = false
                        WHERE
                            demanda_usuario.usuario_id = :id
                            AND demanda_usuario.is_deleted = false
                    ) AS existe
            `,
            { id: dto.id },
        );
        return resultado[0].existe;
    }

    /** Confere se o usuário tem execução em andamento (sem `fim_data`) em atividade sua (a execução não tem coluna de usuário: vale o dono da atividade). */
    async validarExecucaoAtiva(dto: UsuarioRecuperarDto): Promise<boolean> {
        const resultado = await this.executarConsulta<{ existe: boolean }>(
            `
                SELECT
                    EXISTS (
                        SELECT
                            1
                        FROM
                            atividade
                            INNER JOIN execucao ON execucao.atividade_id = atividade.id
                            AND execucao.fim_data IS NULL
                            AND execucao.is_deleted = false
                        WHERE
                            atividade.usuario_id = :id
                            AND atividade.is_deleted = false
                    ) AS existe
            `,
            { id: dto.id },
        );
        return resultado[0].existe;
    }

    /**
   * Recupera o usuário **excluído**. É a única leitura que filtra `is_deleted = true`: a restauração
   * precisa do registro apagado para validar unicidade e dependências antes de reativá-lo.
   */
    async recuperarExcluido(dto: UsuarioRestaurarDto): Promise<(UsuarioRestauradoDto & { tipo: TipoUsuarioEnum }) | null> {
        const resultado = await this.executarConsulta<UsuarioRestauradoDto & { tipo: TipoUsuarioEnum }>(
            `
                SELECT
                    usuario.id,
                    usuario.login,
                    usuario.nome_completo AS "nomeCompleto",
                    (
                        SELECT
                            tipo_usuario.codigo
                        FROM
                            tipo_usuario
                        WHERE
                            tipo_usuario.id = usuario.tipo_usuario_id
                            AND tipo_usuario.is_deleted = false
                    ) AS tipo
                FROM
                    usuario
                WHERE
                    usuario.id = :id
                    AND usuario.is_deleted = true
                LIMIT
                    1
            `,
            { id: dto.id },
        );
        return resultado[0] ?? null;
    }

    /** Restaura o usuário: desfaz o soft delete (sem DELETE físico e sem cascata). */
    async restaurar(dto: UsuarioRestaurarDto): Promise<UsuarioRestauradoDto> {
        const resultado = await this.executarConsulta<UsuarioRestauradoDto>(
            `
                UPDATE usuario
                SET
                    is_deleted = false,
                    deleted_date = NULL,
                    updated_date = NOW()
                WHERE
                    usuario.id = :id
                    AND usuario.is_deleted = true
                RETURNING
                    id,
                    login,
                    nome_completo AS "nomeCompleto"
            `,
            { id: dto.id },
        );
        return resultado[0];
    }

    /**
   * O nome de cada usuário (não excluído) da lista, numa consulta só — usado pela lista de conversas do chat entre colaboradores.
   * Id que não existe, ou foi excluído, simplesmente não volta.
   */
    async listarNomesPorIds(dto: UsuarioNomeListarDto): Promise<UsuarioNomeListadoDto[]> {
        if (dto.usuarioIds.length === 0) return [];
        return this.executarConsulta<UsuarioNomeListadoDto>(
            `
                SELECT
                    usuario.id,
                    usuario.nome_completo AS "nomeCompleto",
                    usuario.cor_avatar AS "corAvatar"
                FROM
                    usuario
                WHERE
                    usuario.id = ANY (CAST(:usuarioIds AS integer[]))
                    AND usuario.is_deleted = false
            `,
            { usuarioIds: dto.usuarioIds },
        );
    }

    /**
   * O usuário existe, mesmo excluído? Quem tem conversa com uma pessoa depois removida continua podendo ler, marcar como lida e silenciar
   * (a FK das tabelas do chat aceita a linha excluída). Só um id que nunca existiu retorna `false`.
   */
    async validarExistenciaIncluindoExcluido(dto: UsuarioExistenciaVerificarDto): Promise<boolean> {
        const resultado = await this.executarConsulta<{ existe: boolean }>(
            `
                SELECT
                    EXISTS (
                        SELECT
                            1
                        FROM
                            usuario
                        WHERE
                            usuario.id = :id
                    ) AS existe
            `,
            { id: dto.id },
        );
        return resultado[0].existe;
    }

    /** Os usuários ativos (nome e tipo), em ordem alfabética: a lista de pessoas do chat entre colaboradores, aberta a qualquer usuário. */
    async listarAtivos(): Promise<UsuarioAtivoListadoDto[]> {
        return this.executarConsulta<UsuarioAtivoListadoDto>(
            `
                SELECT
                    usuario.id,
                    usuario.nome_completo AS "nomeCompleto",
                    tipo_usuario.codigo AS tipo,
                    usuario.cor_avatar AS "corAvatar"
                FROM
                    usuario
                    INNER JOIN tipo_usuario ON tipo_usuario.id = usuario.tipo_usuario_id
                    AND tipo_usuario.is_deleted = false
                WHERE
                    usuario.ativo = true
                    AND usuario.is_deleted = false
                ORDER BY
                    usuario.nome_completo ASC,
                    usuario.id ASC
            `,
        );
    }

    /**
   * Lista todos os usuários ativos com a meta diária — usado pelo módulo de ponto
   * para montar o resumo diário de cada usuário na visão "todos hoje".
   */
    async listarAtivosComMeta(): Promise<
        { id: number; nomeCompleto: string; corAvatar: string | null; horasDiariasNecessarias: number; createdDate: Date }[]
    > {
        return this.executarConsulta<{
            id: number;
            nomeCompleto: string;
            corAvatar: string | null;
            horasDiariasNecessarias: number;
            createdDate: Date;
        }>(
            `
                SELECT
                    usuario.id,
                    usuario.nome_completo AS "nomeCompleto",
                    usuario.cor_avatar AS "corAvatar",
                    usuario.horas_diarias_necessarias AS "horasDiariasNecessarias",
                    usuario.created_date AS "createdDate"
                FROM
                    usuario
                WHERE
                    usuario.ativo = true
                    AND usuario.is_deleted = false
                ORDER BY
                    usuario.nome_completo ASC
            `,
        );
    }

    /**
   * O nome e o tipo atual de cada usuário da lista, **inclusive os excluídos** (a conversa de quem saiu continua existindo). Id que nunca existiu
   * não volta. Usado pela supervisão do chat (task 214) para decidir, na hora da leitura, se a conversa é supervisionável.
   */
    async listarTiposPorIds(dto: UsuarioNomeListarDto): Promise<UsuarioTipoListadoDto[]> {
        if (dto.usuarioIds.length === 0) return [];
        return this.executarConsulta<UsuarioTipoListadoDto>(
            `
                SELECT
                    usuario.id,
                    usuario.nome_completo AS "nomeCompleto",
                    tipo_usuario.codigo AS tipo,
                    usuario.cor_avatar AS "corAvatar"
                FROM
                    usuario
                    INNER JOIN tipo_usuario ON tipo_usuario.id = usuario.tipo_usuario_id
                    AND tipo_usuario.is_deleted = false
                WHERE
                    usuario.id = ANY (CAST(:usuarioIds AS integer[]))
            `,
            { usuarioIds: dto.usuarioIds },
        );
    }

    /**
   * Os ids de todos os gestores e administradores, **ativos ou não, excluídos ou não**: a conversa de um deles é privada para sempre, e a supervisão
   * os exclui da lista (task 214). O tipo é o de hoje.
   */
    async listarIdsComPermissaoDeGestor(): Promise<number[]> {
        const encontrados = await this.executarConsulta<{ id: number }>(
            `
                SELECT
                    usuario.id
                FROM
                    usuario
                    INNER JOIN tipo_usuario ON tipo_usuario.id = usuario.tipo_usuario_id
                    AND tipo_usuario.is_deleted = false
                WHERE
                    tipo_usuario.codigo = ANY (CAST(:tipos AS text[]))
            `,
            { tipos: [TipoUsuarioEnum.GESTOR, TipoUsuarioEnum.ADMINISTRADOR] },
        );
        return encontrados.map((usuario) => usuario.id);
    }

    /** Lista os administradores ativos (a guarda de permanência exige ao menos um). */
    async listarAdministradoresAtivos(): Promise<{ id: number }[]> {
        return this.executarConsulta<{ id: number }>(
            `
                SELECT
                    usuario.id
                FROM
                    usuario
                WHERE
                    usuario.tipo_usuario_id = (
                        SELECT
                            tipo_usuario.id
                        FROM
                            tipo_usuario
                        WHERE
                            tipo_usuario.codigo = :tipo
                            AND tipo_usuario.is_deleted = false
                    )
                    AND usuario.ativo = true
                    AND usuario.is_deleted = false
            `,
            { tipo: TipoUsuarioEnum.ADMINISTRADOR },
        );
    }
}
