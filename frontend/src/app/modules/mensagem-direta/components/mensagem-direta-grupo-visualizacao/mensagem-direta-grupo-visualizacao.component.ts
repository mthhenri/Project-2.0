import { ChangeDetectionStrategy, Component, computed, input, signal, viewChild } from '@angular/core';
import { listarQuemVisualizouAMensagem } from '@project20/shared';
import { Popover, PopoverModule } from 'primeng/popover';
import { AvatarUsuarioComponent } from '../../../../shared/components/avatar-usuario/avatar-usuario.component';
import { LeituraNoGrupo, MembroNoGrupo } from '../../utils/grupo.util';
import { MensagemNaConversa } from '../../utils/mensagem-direta.util';

/** Um membro no painel, com o nome que o grupo mostra. */
interface PessoaNoPainel {
    usuarioId: number;
    nome: string;
    /** A cor da bolinha que a pessoa escolheu; `null` = cor padrão. */
    cor: string | null;
}

/**
 * O painel "Visto por" de uma mensagem do grupo (task 500): quem dos membros já visualizou e quem ainda não. A regra de quem entra na conta é a do `shared`
 * (`listarQuemVisualizouAMensagem`); o autor e quem entrou depois da mensagem não aparecem. Fica fora da conversa do grupo para ela não crescer mais.
 */
@Component({
    selector: 'app-mensagem-direta-grupo-visualizacao',
    standalone: true,
    imports: [PopoverModule, AvatarUsuarioComponent],
    templateUrl: './mensagem-direta-grupo-visualizacao.component.html',
    styleUrl: './mensagem-direta-grupo-visualizacao.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MensagemDiretaGrupoVisualizacaoComponent {
    readonly membros = input.required<MembroNoGrupo[]>();
    readonly leituras = input.required<LeituraNoGrupo[]>();

    private readonly popover = viewChild.required<Popover>('popover');
    private readonly mensagem = signal<MensagemNaConversa | null>(null);

    /** As duas listas da mensagem aberta, com os nomes; acompanham o evento `LEITURA` com o painel aberto. */
    protected readonly pessoas = computed(() => {
        const mensagem = this.mensagem();
        if (!mensagem) return { visualizaram: [] as PessoaNoPainel[], pendentes: [] as PessoaNoPainel[] };
        const porUsuario = new Map(this.membros().map((membro) => [membro.usuarioId, membro]));
        const quem = listarQuemVisualizouAMensagem({ mensagem, membros: this.membros(), leituras: this.leituras() });
        const comNome = (ids: number[]) => ids.map((usuarioId) => ({ usuarioId, nome: porUsuario.get(usuarioId)?.usuarioNome ?? '', cor: porUsuario.get(usuarioId)?.corAvatar ?? null }));
        return { visualizaram: comNome(quem.visualizaram), pendentes: comNome(quem.pendentes) };
    });

    /** Abre o painel da mensagem, ancorado em `alvo` (ou no elemento do evento). */
    abrir(evento: Event, mensagem: MensagemNaConversa, alvo?: HTMLElement): void {
        this.mensagem.set(mensagem);
        this.popover().show(evento, alvo);
    }
}
