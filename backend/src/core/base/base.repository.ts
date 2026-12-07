import { Inject } from '@nestjs/common';
import { Knex } from 'knex';
import { DATABASE_CONNECTION } from '../database/database.provider';

export abstract class BaseRepository<TEntidade> {
    constructor(
        @Inject(DATABASE_CONNECTION)
        protected readonly conexaoBancoDados: Knex,
        protected readonly nomeTabela: string,
    ) {}

    /**
   * Executa uma query SQL e retorna os resultados tipados.
   * Aceita uma transação Knex opcional para operações atômicas.
   */
    protected async executarConsulta<TResultado = TEntidade>(
        consultaSQL: string,
        parametros: Record<string, unknown> | unknown[] = {},
        transacao?: Knex.Transaction,
    ): Promise<TResultado[]> {
        const executor = transacao ?? this.conexaoBancoDados;
        const resultado = await executor.raw(consultaSQL, parametros as Knex.RawBinding[] | Knex.ValueDict);
        return resultado.rows as TResultado[];
    }

    /**
   * Executa um comando SQL sem retorno de dados (INSERT sem RETURNING, UPDATE, etc).
   * Aceita uma transação Knex opcional para operações atômicas.
   */
    protected async executarComando(
        consultaSQL: string,
        parametros: Record<string, unknown> | unknown[] = {},
        transacao?: Knex.Transaction,
    ): Promise<void> {
        const executor = transacao ?? this.conexaoBancoDados;
        await executor.raw(consultaSQL, parametros as Knex.RawBinding[] | Knex.ValueDict);
    }

    /**
   * Executa soft delete na tabela do repositório. Com `transacao`, roda dentro dela (opcional, como em `executarComando`).
   */
    protected async executarSoftDelete(identificador: number, transacao?: Knex.Transaction): Promise<void> {
        await this.executarComando(
            `
                UPDATE ${this.nomeTabela}
                SET
                    is_deleted = true,
                    deleted_date = NOW()
                WHERE
                    id = :identificador
                    AND is_deleted = false
            `,
            { identificador },
            transacao,
        );
    }

    /**
   * Retorna cláusula SQL de paginação.
   */
    protected construirPaginacao(pagina: number, itensPorPagina: number): string {
        const deslocamento = (pagina - 1) * itensPorPagina;
        return `LIMIT ${itensPorPagina} OFFSET ${deslocamento}`;
    }

    /**
   * Retorna cláusula SQL de ordenação.
   */
    protected construirOrdenacao(
        campo: string,
        direcao: 'ASC' | 'DESC' = 'ASC',
    ): string {
        return `ORDER BY ${campo} ${direcao}`;
    }
}
