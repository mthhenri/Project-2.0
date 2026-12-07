import { Component, computed, input, output, viewChild } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { TooltipModule } from 'primeng/tooltip';
import { ExecucaoItemDto, TipoUsuarioEnum, horaNoFuso, temPermissaoDeGestor } from '@project20/shared';
import { ambiente } from '../../../../../environments/environment';
import { ExecucaoEncerrarDialogComponent } from '../../../../shared/components/execucao-encerrar-dialog/execucao-encerrar-dialog.component';
import { ExecucaoTimerComponent } from '../execucao-timer/execucao-timer.component';
import { AvatarUsuarioComponent } from '../../../../shared/components/avatar-usuario/avatar-usuario.component';

/**
 * Bloco "Em andamento agora" da tela Execuções (task 252): a execução ativa fica fora da tabela, que lista só o que já fechou.
 * Com mais de um usuário (gestor sem filtro) vira uma grade de cartões compactos; sem execução, mostra o estado vazio
 * (com "Iniciar atividade" só para o desenvolvedor). Pausar abre o mesmo diálogo "Encerrar execução" da tela de Atividades.
 */
@Component({
    selector: 'app-execucao-agora',
    standalone: true,
    imports: [AvatarUsuarioComponent, ButtonModule, TooltipModule, ExecucaoTimerComponent, ExecucaoEncerrarDialogComponent],
    templateUrl: './execucao-agora.component.html',
    styleUrl: './execucao-agora.component.scss',
})
export class ExecucaoAgoraComponent {
    readonly ativas = input.required<ExecucaoItemDto[]>();
    /** Gestor sem filtro de usuário: cada cartão mostra de quem é a execução. */
    readonly mostrarUsuario = input<boolean>(false);
    /** Só o desenvolvedor vê o atalho que leva ao chat (ou às Atividades). */
    readonly podeIniciar = input<boolean>(false);
    /**
     * Tipo de cada pessoa por id, para decidir pelo **dono** da execução se a descrição é obrigatória (task 455), como o backend: só é
     * opcional quando o dono é gestor. Dono fora do mapa (o desenvolvedor vendo a própria) é tratado como obrigatória.
     */
    readonly tiposDosDonos = input<ReadonlyMap<number, TipoUsuarioEnum>>(new Map());

    /** Uma execução foi pausada no diálogo: a tela recarrega a lista. */
    readonly encerrada = output<void>();
    readonly iniciar = output<void>();

    private readonly dialogoEncerrar = viewChild.required<ExecucaoEncerrarDialogComponent>('dialogoEncerrar');

    readonly titulo = computed(() =>
        this.mostrarUsuario() && this.ativas().length > 1 ? `Em andamento agora · ${this.ativas().length}` : 'Em andamento agora',
    );
    readonly textoVazio = computed(() =>
        this.mostrarUsuario() ? 'Ninguém está executando agora.' : 'Nenhuma execução em andamento.',
    );

    horaDeInicio(execucao: ExecucaoItemDto): string {
        return horaNoFuso(new Date(execucao.inicioData), ambiente.fusoHorario);
    }

    abrirPausa(execucao: ExecucaoItemDto): void {
        this.dialogoEncerrar().abrir({
            execucaoId: execucao.id,
            atividadeId: execucao.atividadeId,
            descricao: execucao.descricao,
            descricaoOpcional: this.descricaoOpcional(execucao),
        });
    }

    private descricaoOpcional(execucao: ExecucaoItemDto): boolean {
        const tipoDoDono = this.tiposDosDonos().get(execucao.usuarioId);
        return tipoDoDono !== undefined && temPermissaoDeGestor(tipoDoDono);
    }
}
