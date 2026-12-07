import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsuarioRepository } from '../repositories/usuario.repository';
import { Usuario } from '../domain/models/usuario.model';
import {
    UsuarioCriarDto,
    UsuarioCriadoDto,
    UsuarioListarDto,
    UsuarioResumoDto,
    UsuarioRecuperadoDto,
    UsuarioRecuperarDto,
    UsuarioInternoAlterarDto,
    UsuarioAlteradoDto,
    UsuarioExcluirDto,
    UsuarioSenhaAlterarDto,
    UsuarioSenhaAlteradaDto,
    UsuarioCorInternoAlterarDto,
    UsuarioCorAlteradaDto,
    ehCorAvatarValida,
    TipoUsuarioEnum,
    podeAtribuirMembroOuTag,
    podeSerMembroDeDemanda,
    temPermissaoDeAdministrador,
    temPermissaoDeGestor,
} from '@project20/shared';
import { StandardResponse, PaginatedResult } from '@project20/shared';
import { UsuarioRestaurarDto, UsuarioRestauradoDto } from '@project20/shared';
import { BusinessException } from '../../../core/exceptions/business.exception';
import { ResourceNotFoundException } from '../../../core/exceptions/resource-not-found.exception';
import { UnauthorizedAccessException } from '../../../core/exceptions/unauthorized-access.exception';
import { JwtPayload } from '../../autenticacao/domain/interfaces/jwt-payload.interface';

const MENSAGEM_SEM_ADMINISTRADOR_ATIVO = 'O sistema deve ter ao menos um administrador ativo';

@Injectable()
export class UsuarioService {
    constructor(private readonly usuarioRepositorio: UsuarioRepository) {}

    /** Cria novo usuário validando unicidade do login e encriptando a senha. */
    async criar(dto: UsuarioCriarDto, usuarioAtivo: JwtPayload): Promise<StandardResponse<UsuarioCriadoDto>> {
        if (dto.tipo === TipoUsuarioEnum.ADMINISTRADOR) {
            this.validarPermissaoDeAdministrador(usuarioAtivo);
        }

        const loginJaExiste = await this.usuarioRepositorio.validarLogin({ login: dto.login });

        if (loginJaExiste) {
            throw new BusinessException('Login já está em uso');
        }

        const senhaEncriptada = await bcrypt.hash(dto.senhaNaoEncriptada, 10);

        const usuarioCriado = await this.usuarioRepositorio.inserir({
            login:                   dto.login,
            senhaEncriptada,
            nomeCompleto:            dto.nomeCompleto,
            cargoTitulo:             dto.cargoTitulo,
            tipo:                    dto.tipo,
            horasDiariasNecessarias: dto.horasDiariasNecessarias,
        });

        return {
            sucesso:  true,
            dados:    usuarioCriado,
            mensagem: 'Usuário criado com sucesso',
        };
    }

    /**
   * Lista usuários com filtros opcionais e paginação. Alimenta os seletores de quem tem visibilidade total (auxiliar inclusive); o `login`
   * só vai para quem tem permissão de gestor (task 425), nos demais volta nulo e a busca não o usa.
   */
    async listar(filtros: UsuarioListarDto, usuarioAtivo: JwtPayload): Promise<StandardResponse<PaginatedResult<UsuarioResumoDto>>> {
        const { itens, total } = await this.usuarioRepositorio.listar({ ...filtros, incluiLogin: temPermissaoDeGestor(usuarioAtivo.tipo) });

        if (filtros.allRows) {
            return {
                sucesso:  true,
                dados: {
                    itens,
                    totalItens:     itens.length,
                    paginaAtual:    1,
                    itensPorPagina: itens.length,
                    totalPaginas:   1,
                },
                mensagem: 'Usuários listados com sucesso',
            };
        }

        const paginaAtual = filtros.pagina ?? 1;
        const itensPorPagina = filtros.itensPorPagina ?? 20;
        const totalPaginas = Math.ceil(total / itensPorPagina);

        return {
            sucesso:  true,
            dados: {
                itens,
                totalItens:    total,
                paginaAtual,
                itensPorPagina,
                totalPaginas,
            },
            mensagem: 'Usuários listados com sucesso',
        };
    }

    /** Recupera usuário por ID. Desenvolvedor só pode ver o próprio perfil. */
    async recuperar(dto: UsuarioRecuperarDto, usuarioAtivo: JwtPayload): Promise<StandardResponse<UsuarioRecuperadoDto>> {
        if (!temPermissaoDeGestor(usuarioAtivo.tipo) && usuarioAtivo.sub !== dto.id) {
            throw new UnauthorizedAccessException('Desenvolvedor pode acessar apenas o próprio perfil');
        }

        const usuarioEncontrado = await this.usuarioRepositorio.recuperar({ id: dto.id });

        if (!usuarioEncontrado) {
            throw new ResourceNotFoundException('Usuário');
        }

        return {
            sucesso:  true,
            dados:    this.mapearParaRecuperado(usuarioEncontrado),
            mensagem: 'Usuário recuperado com sucesso',
        };
    }

    /**
   * Recupera o usuário que vai ser atribuído como membro de uma demanda (a ferramenta e o executor da IA): quem atribui qualquer pessoa
   * (`podeAtribuirMembroOuTag`) lê o alvo; o desenvolvedor só a si mesmo. Não abre o perfil de outro usuário na rota de perfil.
   */
    async recuperarParaAtribuicao(dto: UsuarioRecuperarDto, usuarioAtivo: JwtPayload): Promise<StandardResponse<UsuarioRecuperadoDto>> {
        if (!podeAtribuirMembroOuTag(usuarioAtivo.tipo) && usuarioAtivo.sub !== dto.id) {
            throw new UnauthorizedAccessException('Desenvolvedor pode atribuir apenas a si mesmo');
        }
        const usuarioEncontrado = await this.usuarioRepositorio.recuperar({ id: dto.id });
        if (!usuarioEncontrado) {
            throw new ResourceNotFoundException('Usuário');
        }
        return { sucesso: true, dados: this.mapearParaRecuperado(usuarioEncontrado), mensagem: 'Usuário recuperado com sucesso' };
    }

    /** Altera campos do usuário. Só gestor e administrador alteram usuários (o desenvolvedor nem o próprio perfil; o pad tem rota própria). */
    async alterar(dto: UsuarioInternoAlterarDto, usuarioAtivo: JwtPayload): Promise<StandardResponse<UsuarioAlteradoDto>> {
        if (!temPermissaoDeGestor(usuarioAtivo.tipo)) {
            throw new UnauthorizedAccessException('Apenas gestores podem alterar usuários');
        }

        const usuarioEncontrado = await this.usuarioRepositorio.recuperar({ id: dto.id });

        if (!usuarioEncontrado) {
            throw new ResourceNotFoundException('Usuário');
        }

        this.validarPermissaoSobreAdministrador(usuarioEncontrado, usuarioAtivo);
        // O login é único entre os usuários ativos; repetir o próprio login não é troca.
        if (dto.login !== undefined && dto.login !== usuarioEncontrado.login && (await this.usuarioRepositorio.validarLogin({ login: dto.login }))) {
            throw new BusinessException('Login já está em uso');
        }
        if (dto.tipo === TipoUsuarioEnum.ADMINISTRADOR) {
            this.validarPermissaoDeAdministrador(usuarioAtivo);
        }

        const eGestorSemSerAdministrador =
            temPermissaoDeGestor(usuarioEncontrado.tipo) && !temPermissaoDeAdministrador(usuarioEncontrado.tipo);
        const estaRebaixandoGestor =
            eGestorSemSerAdministrador &&
      dto.tipo !== undefined &&
      !temPermissaoDeGestor(dto.tipo);

        if (estaRebaixandoGestor && usuarioAtivo.sub === dto.id) {
            throw new BusinessException('Um gestor não pode rebaixar a si mesmo');
        }
        if (dto.ativo === false && usuarioAtivo.sub === dto.id) {
            throw new BusinessException('Você não pode inativar a própria conta');
        }
        await this.validarPromocaoSemVinculos(usuarioEncontrado, dto.tipo);

        const deixaDeSerAdministrador = dto.tipo !== undefined && !temPermissaoDeAdministrador(dto.tipo);
        const deixaDeSerAtivo = dto.ativo === false;
        if (deixaDeSerAdministrador || deixaDeSerAtivo) {
            await this.validarPermanenciaDeAdministradorAtivo(usuarioEncontrado);
        }

        // A conferência acima responde cedo; a gravação repete a guarda sob trava, para duas alterações simultâneas não tirarem
        // cada uma um administrador diferente (task 429).
        const usuarioAlterado = deixaDeSerAdministrador || deixaDeSerAtivo
            ? await this.usuarioRepositorio.alterarPreservandoAdministradorAtivo(dto)
            : await this.usuarioRepositorio.alterar(dto);
        if (usuarioAlterado === null) {
            throw new BusinessException(MENSAGEM_SEM_ADMINISTRADOR_ATIVO);
        }

        return {
            sucesso:  true,
            dados:    usuarioAlterado,
            mensagem: 'Usuário alterado com sucesso',
        };
    }

    /**
   * Gestor e administrador nunca são membros de demanda nem têm execução (task 428): quem atua como desenvolvedor só vira um deles
   * depois de sair das demandas e encerrar a execução em andamento. Trocar entre desenvolvedor e auxiliar, ou entre gestor e
   * administrador, não passa por aqui.
   */
    private async validarPromocaoSemVinculos(usuario: Usuario, novoTipo: TipoUsuarioEnum | undefined): Promise<void> {
        if (novoTipo === undefined || !podeSerMembroDeDemanda(usuario.tipo) || podeSerMembroDeDemanda(novoTipo)) return;

        if (await this.usuarioRepositorio.validarVinculoComDemanda({ id: usuario.id })) {
            throw new BusinessException('O usuário é membro de demanda; retire-o das demandas antes de torná-lo gestor ou administrador');
        }
        if (await this.usuarioRepositorio.validarExecucaoAtiva({ id: usuario.id })) {
            throw new BusinessException('O usuário tem execução em andamento; encerre-a antes de torná-lo gestor ou administrador');
        }
    }

    /**
   * O sistema precisa de ao menos um administrador ativo: quem tira um administrador ativo de cena
   * (rebaixar, inativar ou excluir) só pode fazê-lo se existir outro. Usuário que não é administrador
   * ativo não muda esse número; gestor deixa de ser obrigatório, porque o administrador já é um gestor.
   */
    private async validarPermanenciaDeAdministradorAtivo(usuario: Usuario): Promise<void> {
        if (!temPermissaoDeAdministrador(usuario.tipo) || !usuario.ativo) return;

        const administradoresAtivos = await this.usuarioRepositorio.listarAdministradoresAtivos();
        const outrosAdministradoresAtivos = administradoresAtivos.filter((administrador) => administrador.id !== usuario.id);
        if (outrosAdministradoresAtivos.length === 0) {
            throw new BusinessException(MENSAGEM_SEM_ADMINISTRADOR_ATIVO);
        }
    }

    /** Criar ou promover administrador é exclusivo de administrador. */
    private validarPermissaoDeAdministrador(usuarioAtivo: JwtPayload): void {
        if (!temPermissaoDeAdministrador(usuarioAtivo.tipo)) {
            throw new UnauthorizedAccessException('Apenas administradores podem criar ou promover administradores');
        }
    }

    /** Gestor não altera, inativa, exclui, restaura nem troca a senha de um administrador. */
    private validarPermissaoSobreAdministrador(alvo: { tipo: TipoUsuarioEnum }, usuarioAtivo: JwtPayload): void {
        if (temPermissaoDeAdministrador(alvo.tipo) && !temPermissaoDeAdministrador(usuarioAtivo.tipo)) {
            throw new UnauthorizedAccessException('Apenas administradores podem gerenciar administradores');
        }
    }

    /** Realiza soft delete do usuário. Quem já tem execução registrada não é excluído, só inativado. */
    async excluir(dto: UsuarioExcluirDto, usuarioAtivo: JwtPayload): Promise<StandardResponse<void>> {
        const usuarioEncontrado = await this.usuarioRepositorio.recuperar({ id: dto.id });

        if (!usuarioEncontrado) {
            throw new ResourceNotFoundException('Usuário');
        }

        if (usuarioAtivo.sub === dto.id) {
            throw new BusinessException('Você não pode excluir a própria conta');
        }
        this.validarPermissaoSobreAdministrador(usuarioEncontrado, usuarioAtivo);
        await this.validarPermanenciaDeAdministradorAtivo(usuarioEncontrado);

        const possuiExecucoes = await this.usuarioRepositorio.validarExecucoes({ id: dto.id });
        if (possuiExecucoes) {
            throw new BusinessException('O usuário possui execuções registradas e não pode ser excluído; inative-o');
        }

        // Mesma guarda, agora sob trava, junto da exclusão (task 429).
        if (!(await this.usuarioRepositorio.excluirPreservandoAdministradorAtivo({ id: dto.id }))) {
            throw new BusinessException(MENSAGEM_SEM_ADMINISTRADOR_ATIVO);
        }

        return {
            sucesso:  true,
            dados:    null,
            mensagem: 'Usuário excluído com sucesso',
        };
    }

    /** Restaura o usuário excluído (soft delete revertido, sem cascata). Restrito a gestores. */
    async restaurar(dto: UsuarioRestaurarDto, usuarioAtivo: JwtPayload): Promise<StandardResponse<UsuarioRestauradoDto>> {
        const usuarioExcluido = await this.usuarioRepositorio.recuperarExcluido({ id: dto.id });
        if (!usuarioExcluido) {
            throw new ResourceNotFoundException('Usuário');
        }

        this.validarPermissaoSobreAdministrador(usuarioExcluido, usuarioAtivo);

        const loginJaExiste = await this.usuarioRepositorio.validarLogin({ login: usuarioExcluido.login });
        if (loginJaExiste) {
            throw new BusinessException(`Já existe um usuário ativo com o login "${usuarioExcluido.login}"`);
        }

        const usuarioRestaurado = await this.usuarioRepositorio.restaurar({ id: dto.id });

        return {
            sucesso:  true,
            dados:    usuarioRestaurado,
            mensagem: 'Usuário restaurado com sucesso',
        };
    }

    /** A própria pessoa escolhendo a cor da bolinha (`null` volta à cor padrão). Não passa por `alterar`, que é do gestor. */
    async alterarCor(dto: UsuarioCorInternoAlterarDto): Promise<StandardResponse<UsuarioCorAlteradaDto>> {
        if (dto.corAvatar !== null && !ehCorAvatarValida(dto.corAvatar)) {
            throw new BusinessException('A cor deve ser um hexadecimal #RRGGBB');
        }
        const usuarioAlterado = await this.usuarioRepositorio.alterarCor(dto);
        if (!usuarioAlterado) {
            throw new ResourceNotFoundException('Usuário');
        }
        return { sucesso: true, dados: { corAvatar: usuarioAlterado.corAvatar }, mensagem: 'Cor alterada com sucesso' };
    }

    async alterarSenha(dto: UsuarioSenhaAlterarDto & { id: number }, usuarioAtivo: JwtPayload): Promise<StandardResponse<UsuarioSenhaAlteradaDto>> {
        const usuarioEncontrado = await this.usuarioRepositorio.recuperar({ id: dto.id });

        if (!usuarioEncontrado) {
            throw new ResourceNotFoundException('Usuário');
        }

        this.validarPermissaoSobreAdministrador(usuarioEncontrado, usuarioAtivo);

        const novaSenhaEncriptada = await bcrypt.hash(dto.senhaNova, 10);
        await this.usuarioRepositorio.alterarSenha({ id: dto.id, senhaEncriptada: novaSenhaEncriptada });

        return {
            sucesso:  true,
            dados:    { mensagem: 'Senha alterada com sucesso' },
            mensagem: 'Senha alterada com sucesso',
        };
    }

    private mapearParaRecuperado(usuario: Usuario): UsuarioRecuperadoDto {
        return {
            id:                      usuario.id,
            login:                   usuario.login,
            nomeCompleto:            usuario.nomeCompleto,
            cargoTitulo:             usuario.cargoTitulo,
            tipo:                    usuario.tipo,
            ativo:                   usuario.ativo,
            horasDiariasNecessarias: usuario.horasDiariasNecessarias,
            corAvatar:               usuario.corAvatar,
            createdDate:             usuario.createdDate,
        };
    }
}
