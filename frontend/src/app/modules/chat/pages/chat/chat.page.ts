import { Component, DestroyRef, ElementRef, OnInit, TemplateRef, computed, effect, inject, signal, untracked, viewChild, viewChildren } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { TooltipModule } from 'primeng/tooltip';
import { AutorChatEnum, ChatEventoDto, ChatMensagemResumoDto, EstadoIaEnum, NivelIaEnum, PropostaIaResumoDto, StatusPropostaIaEnum, TipoPropostaIaEnum } from '@project20/shared';
import { IaDisponibilidadeService } from '../../../../core/services/ia-disponibilidade.service';
import { TopbarConteudoService } from '../../../../core/services/topbar-conteudo.service';
import { UsuarioSessaoService } from '../../../../core/services/usuario-sessao.service';
import { MarkdownVisualizadorComponent } from '../../../../shared/components/markdown-visualizador/markdown-visualizador.component';
import { MudancaDoPlano, PedidoDeAlteracaoDoTrecho, PlanoDocumentoComponent } from '../../components/plano-documento/plano-documento.component';
import { EnviarRespostaColaboradorComponent, RespostaDaIaParaEnviar } from '../../components/enviar-resposta-colaborador/enviar-resposta-colaborador.component';
import { PropostaCartaoComponent } from '../../components/proposta-cartao/proposta-cartao.component';
import { PropostaGrupoComponent } from '../../components/proposta-grupo/proposta-grupo.component';
import { DemandaLeituraComponent } from '../../components/demanda-leitura/demanda-leitura.component';
import { MinhasDemandasComponent } from '../../components/minhas-demandas/minhas-demandas.component';
import { MinhasDemandasEstadoService } from '../../services/minhas-demandas-estado.service';
import { SugestoesComponent } from '../../components/sugestoes/sugestoes.component';
import { LateralTrilhoComponent } from '../../components/lateral-trilho/lateral-trilho.component';
import { MensagemDoSeletor, SeletorComponent } from '../../components/seletor/seletor.component';
import { PadService } from '../../../usuario/services/pad.service';
import { ChatService, ErroDoChat } from '../../services/chat.service';
import { PlanoService } from '../../services/plano.service';
import { EditorMensagemComponent } from '../../../../shared/components/editor-mensagem/editor-mensagem.component';
import { COMECO_DO_AVISO_DE_LIMITE, dataDaConversa, LIMITE_MENSAGEM_CHAT, mensagemInicialDoLink, ROTULO_NIVEL, sugestoesAposProposta, sugestoesIniciais } from '../../utils/chat.util';
import { montarPedidoDeAlteracaoDoTrecho } from '../../utils/plano.util';
import { LARGURA_DO_DOCUMENTO, larguraDoDocumentoPeloPonteiro, limitarLarguraDoDocumento, ModoDoChatEnum } from '../../utils/plano.util';
import { LogoPiaComponent } from '../../../../shared/components/logo-pia/logo-pia.component';
import { AvatarDaPiaDirective } from '../../directives/avatar-da-pia.directive';
import { PiaSomService } from '../../services/pia-som.service';
import { CHAVE_DO_ANIVERSARIO, ehDiaDoAniversario, ehMensagemDoCanto, reservarVezDoDia } from '../../utils/detalhes-da-pia.util';
import { ambiente } from '../../../../../environments/environment';

/** Uma mensagem como a tela a mostra: as da conversa do dia mais as locais (otimistas), com os cartões de proposta ligados a ela. */
interface MensagemNaTela {
    id: string;
    /**
   * Identidade do item na lista: a resposta em andamento e a mensagem gravada que a substitui têm a **mesma** chave, então o `@for` mantém o
   * mesmo elemento (e os cartões de proposta já carregados) em vez de apagar a bolha e criar tudo de novo.
   */
    chave: string;
    autor: AutorChatEnum;
    texto: string;
    nivel: NivelIaEnum | null;
    /** O modelo que respondeu e o do item principal da cadeia do nível (spec 261); só vêm na mensagem gravada da IA, e quando diferem há fallback. */
    modelo?: string | null;
    modeloPlanejado?: string | null;
    propostaIds: number[];
    criadaEm: Date | null;
    /** Só na resposta em andamento: ainda chegando (sem rodapé, com o "consultando…"). */
    aoVivo?: boolean;
    /** Só na resposta em andamento: a ferramenta que a IA está usando agora. */
    ferramenta?: string | null;
    /** Só na conversa de um plano: o nome de quem escreveu, quando não foi a própria pessoa (ela vê a conversa dos outros também). */
    autorNome?: string;
}

/** A resposta que está chegando: cresce a cada `trecho` e vira uma mensagem da conversa no `fim`. */
interface RespostaAoVivo {
    /** A chave do item na lista; a mensagem gravada no `fim` a herda. */
    chave: string;
    texto: string;
    ferramenta: string | null;
    propostaIds: number[];
}

/** Distância do fim (px) até a qual a conversa continua acompanhando a resposta que chega. */
/** Tecla do campo tratada pela página: o editor não a vê. */
function consumir(evento: Event): void {
    evento.preventDefault();
    evento.stopPropagation();
}

const MARGEM_DO_FIM_PX = 80;
/** Quanto tempo (ms) depois de uma roda, toque, tecla ou clique na barra um evento de rolagem ainda conta como do usuário. */
const JANELA_DA_INTERACAO_MS = 400;

/**
 * Chat do dia com a IA (task 139). Mostra a conversa de hoje, envia mensagens (`Enter` envia, `Shift+Enter` quebra linha), mostra a
 * resposta chegando aos poucos e os cartões de proposta. Com a IA desligada a entrada fica desabilitada; **fora do ar** só avisa
 * (o estado só se recupera com uma chamada bem-sucedida, então bloquear a entrada travaria a recuperação). Análogo visual: a tela de
 * Configurações da IA (título e cartões com borda) e o Pad (leitura em Markdown).
 */
@Component({
    selector: 'app-chat-page',
    standalone: true,
    imports: [LogoPiaComponent, AvatarDaPiaDirective, 
        DatePipe,
        ButtonModule,
        SkeletonModule,
        EditorMensagemComponent,
        TooltipModule,
        MarkdownVisualizadorComponent,
        PropostaCartaoComponent,
        PropostaGrupoComponent,
        SeletorComponent,
        SugestoesComponent,
        LateralTrilhoComponent,
        PlanoDocumentoComponent,
        MinhasDemandasComponent,
        DemandaLeituraComponent,
        EnviarRespostaColaboradorComponent,
        NgTemplateOutlet,
    ],
    templateUrl: './chat.page.html',
    styleUrl: './chat.page.scss',
    // A lista "Minhas demandas" vive com a página, fora do `@if` que monta e desmonta a lateral (task 451).
    providers: [MinhasDemandasEstadoService],
})
export class ChatPage implements OnInit {
    private readonly chatService = inject(ChatService);
    private readonly minhasDemandas = inject(MinhasDemandasEstadoService);
    private readonly messageService = inject(MessageService);
    private readonly iaDisponibilidade = inject(IaDisponibilidadeService);
    private readonly roteador = inject(Router);
    private readonly rotaAtiva = inject(ActivatedRoute);
    private readonly areaDeRolagem = viewChild<ElementRef<HTMLElement>>('rolagem');
    private readonly fluxo = viewChild<ElementRef<HTMLElement>>('fluxo');
    private readonly campoDeTexto = viewChild(EditorMensagemComponent);
    private readonly somDaPia = inject(PiaSomService);
    private readonly avataresDaPia = viewChildren(AvatarDaPiaDirective);
    private readonly seletor = viewChild(SeletorComponent);
    private readonly documento = viewChild(PlanoDocumentoComponent);
    private readonly demandaAberta = viewChild(DemandaLeituraComponent);
    private readonly areaDoChat = viewChild<ElementRef<HTMLElement>>('area');
    private readonly planoService = inject(PlanoService);
    private readonly pad = inject(PadService);
    private readonly topbarConteudo = inject(TopbarConteudoService);
    /** O seletor de conversas e planos mora na barra superior do app enquanto o chat está aberto (task 496). */
    private readonly modeloDoSeletor = viewChild.required<TemplateRef<unknown>>('seletorDaBarra');

    readonly Autor = AutorChatEnum;
    readonly Estado = EstadoIaEnum;
    readonly Modo = ModoDoChatEnum;
    readonly larguraDoDocumento = LARGURA_DO_DOCUMENTO;
    readonly rotuloNivel = ROTULO_NIVEL;

    /** Perguntas é o chat de hoje; Planejamento abre o documento do plano ao lado (task 233). */
    readonly modo = signal<ModoDoChatEnum>(ModoDoChatEnum.PERGUNTAS);
    readonly planoAbertoId = signal<number | null>(null);
    readonly planoAbertoTitulo = signal<string | null>(null);
    /** A demanda aberta ao lado da conversa em Perguntas (task 245); sem ela, a lateral é a lista "Minhas demandas". */
    readonly demandaAbertaId = signal<number | null>(null);
    /** A demanda só abre sozinha uma vez por visita ao chat: voltar à lista não a reabre. */
    private abriuDemandaEmExecucao = false;
    /** A demanda em que a pessoa está executando agora: ao abri-la, a lateral começa no Checklist. */
    readonly demandaEmExecucaoId = signal<number | null>(null);
    /** A demanda está aberta ao lado da conversa (só em Perguntas). */
    readonly demandaVisivel = computed(() => this.modo() === ModoDoChatEnum.PERGUNTAS && this.demandaAbertaId() !== null);
    /** A lateral é a lista de demandas (Perguntas, nenhuma demanda aberta). */
    readonly listaVisivel = computed(() => this.modo() === ModoDoChatEnum.PERGUNTAS && this.demandaAbertaId() === null);
    /** A tela está dividida com o divisor arrastável: o documento do plano ou a demanda aberta. */
    readonly dividida = computed(() => this.modo() === ModoDoChatEnum.PLANEJAMENTO || (this.demandaVisivel() && !this.lateralRecolhida()));
    /** A lateral de Perguntas (lista ou demanda aberta) recolhida num trilho; a escolha fica lembrada (task 496). */
    readonly lateralRecolhida = signal(this.lerLateralRecolhida());
    /** O trilho da lateral recolhida está à vista (o documento do plano não recolhe). */
    readonly trilhoVisivel = computed(() => this.modo() === ModoDoChatEnum.PERGUNTAS && this.lateralRecolhida());
    /** Quantas demandas a lista tem em aberto: o número do trilho. A lista vive com a página, então o valor segue com uma demanda aberta. */
    readonly quantidadeDeDemandas = computed(() => this.minhasDemandas.itens().length);
    /** Parte do espaço (%) que o documento ocupa; a pessoa a escolhe arrastando o divisor e o valor fica lembrado. */
    readonly larguraDocumento = signal(this.lerLarguraDoDocumento());
    readonly arrastandoDivisor = signal(false);
    readonly carregando = signal(true);
    readonly jaCarregou = signal(false);
    /** Trocando de conversa (outro dia ou volta para hoje): as mensagens antigas saem e entra o esqueleto até a nova chegar. */
    readonly trocandoConversa = signal(false);
    /** Lendo a conversa do plano aberto. */
    readonly carregandoPlano = signal(false);
    /** Criando um plano ou procurando o último para abrir: o efeito do plano aberto não mexe nele. */
    readonly abrindoPlano = signal(false);
    /** A conversa mostrada ainda não chegou: primeira carga, troca de dia, leitura do plano ou criação de plano. */
    readonly carregandoConversa = computed(() =>
        this.modo() === ModoDoChatEnum.PLANEJAMENTO ? this.carregandoPlano() || this.abrindoPlano() : !this.jaCarregou() || this.trocandoConversa(),
    );
    readonly erro = signal(false);
    readonly enviando = signal(false);
    readonly mensagens = signal<MensagemNaTela[]>([]);
    /** As mensagens da conversa do plano aberto (task 234): de todos que têm acesso a ele. */
    readonly mensagensDoPlano = signal<MensagemNaTela[]>([]);
    /** A conversa que a tela mostra: a do plano em Planejamento, a do dia em Perguntas. */
    readonly mensagensVisiveis = computed(() => (this.modo() === ModoDoChatEnum.PLANEJAMENTO ? this.mensagensDoPlano() : this.mensagens()));
    readonly aoVivo = signal<RespostaAoVivo | null>(null);
    /** O que a conversa mostra: as mensagens e, no fim, a resposta em andamento como mais um item (que vira a mensagem gravada sem sumir). */
    readonly itens = computed<MensagemNaTela[]>(() => {
        const resposta = this.aoVivo();
        if (!resposta) return this.mensagensVisiveis();
        const emAndamento: MensagemNaTela = {
            id: resposta.chave,
            chave: resposta.chave,
            autor: AutorChatEnum.IA,
            texto: resposta.texto,
            nivel: null,
            propostaIds: resposta.propostaIds,
            criadaEm: null,
            aoVivo: true,
            ferramenta: resposta.ferramenta,
        };
        return [...this.mensagensVisiveis(), emAndamento];
    });
    readonly conversaId = signal<string>('');
    /** A resposta da IA que a pessoa está enviando a um colaborador (task 329); o diálogo abre enquanto houver uma. */
    readonly respostaParaEnviar = signal<RespostaDaIaParaEnviar | null>(null);
    /** O dia de hoje no servidor (`yyyy-mm-dd`, do id da conversa de hoje); vazio até a primeira carga. */
    readonly hoje = signal('');
    /** O dia aberto no lugar de hoje (`yyyy-mm-dd`), só para leitura; `null` é a conversa de hoje. */
    readonly diaAberto = signal<string | null>(null);
    readonly somenteLeitura = computed(() => this.diaAberto() !== null);
    readonly diaExibido = computed(() => this.diaAberto() ?? this.hoje());
    readonly diaFormatado = computed(() => this.diaAberto()?.split('-').reverse().join('/') ?? '');
    /** O estado de fato da IA (o chat não segue o modo convencional: se a IA está no ar, dá para conversar). */
    readonly disponibilidade = this.iaDisponibilidade.estadoReal;
    /** Há texto abaixo da área visível (o usuário subiu para ler): mostra "ir para o fim". */
    readonly longeDoFim = signal(false);

    /** O Markdown que está no campo (o editor formatado avisa a cada mudança). */
    private readonly textoDigitado = signal('');
    /** Texto que veio pelo link (`?mensagem=`) e ainda espera o campo existir. */
    private readonly textoDoLinkPendente = signal<string | null>(null);
    readonly limiteDaMensagem = LIMITE_MENSAGEM_CHAT;
    readonly excedeuOLimite = computed(() => this.textoDigitado().length > LIMITE_MENSAGEM_CHAT);
    /** O contador só aparece perto do limite. */
    readonly mostrarContador = computed(() => this.textoDigitado().length >= COMECO_DO_AVISO_DE_LIMITE);
    readonly contador = computed(() => `${this.textoDigitado().length.toLocaleString('pt-BR')} / ${LIMITE_MENSAGEM_CHAT.toLocaleString('pt-BR')}`);

    readonly iaDesligada = computed(() => this.disponibilidade() === EstadoIaEnum.DESLIGADA);
    readonly iaForaDoAr = computed(() => this.disponibilidade() === EstadoIaEnum.FORA_DO_AR);
    /** Em Planejamento só se conversa com um plano aberto; em Perguntas, só na conversa de hoje. */
    readonly podeConversar = computed(() => (this.modo() === ModoDoChatEnum.PLANEJAMENTO ? this.planoAbertoId() !== null : !this.somenteLeitura()));
    /** O campo não aceita escrita: IA desligada, resposta a caminho ou nada aberto para conversar. */
    readonly campoBloqueado = computed(() => this.iaDesligada() || this.enviando() || !this.podeConversar());
    readonly podeEnviar = computed(() => !this.enviando() && this.podeConversar() && !this.iaDesligada() && this.textoDigitado().trim() !== '' && !this.excedeuOLimite());
    /** Atalhos acima do campo: só com o campo vazio e a IA livre para receber. */
    private readonly sessao = inject(UsuarioSessaoService);
    /** As sugestões de quando a conversa ainda não tem nenhuma da IA: o que mais se faz por aqui (o gestor também cria demandas e projetos). */
    readonly sugestoesIniciais = computed(() => sugestoesIniciais(this.sessao.eGestor()));
    /** As sugestões que a IA trouxe junto da última resposta; somem quando o usuário manda outra mensagem. */
    readonly sugestoesDaIa = signal<string[]>([]);
    readonly sugestoes = computed(() => (this.sugestoesDaIa().length > 0 ? this.sugestoesDaIa() : this.sugestoesIniciais()));
    readonly podeSugerir = computed(() => this.modo() === ModoDoChatEnum.PERGUNTAS && !this.enviando() && !this.iaDesligada() && !this.somenteLeitura() && !this.trocandoConversa() && this.textoDigitado().trim() === '');
    /** O usuário resolveu um cartão (confirmou, ajustou, recusou ou desfez): a IA não responde a esse clique, então os botões seguem o que acabou de acontecer. */
    aoResolverProposta(proposta: PropostaIaResumoDto): void {
        const proximos = sugestoesAposProposta(proposta.tipo, proposta.status, this.sessao.podeEditarDemanda());
        // Recusar, desfazer ou expirar não abrem um próximo passo: ficam os botões que já estavam.
        if (proximos.length > 0) this.sugestoesDaIa.set(proximos);
        // Aceitar ou desfazer uma alteração de trecho muda o documento: ele se relê.
        const mudouODocumento = proposta.status === StatusPropostaIaEnum.CONFIRMADA || proposta.status === StatusPropostaIaEnum.DESFEITA;
        if (proposta.tipo === TipoPropostaIaEnum.ALTERAR_TRECHO_PLANO && mudouODocumento) this.documento()?.recarregarDepoisDaIa();
        // Confirmar ou desfazer uma anotação mexe no pad no servidor: a aba Anotações se relê.
        if (proposta.tipo === TipoPropostaIaEnum.ANOTAR_PAD && mudouODocumento) this.pad.recarregarSecoesSemMudancaLocal();
        // Confirmar, ajustar ou desfazer pode iniciar ou pausar execução, criar atividade ou mexer na demanda: a lista e a demanda aberta se relêem (task 451).
        const mudouAlgo = mudouODocumento || proposta.status === StatusPropostaIaEnum.AJUSTADA;
        if (mudouAlgo) this.relerDemandasDepoisDaIa();
    }

    /** A lista "Minhas demandas" e a demanda aberta, se houver, se relêem depois de uma proposta concluída (task 451). */
    private relerDemandasDepoisDaIa(): void {
        this.minhasDemandas.carregar();
        this.demandaAberta()?.recarregarDepoisDaIa();
    }

    /** A última mensagem é a do sistema (falha): oferece "Tentar de novo". */
    readonly ultimaFoiFalha = computed(() => this.mensagensVisiveis().at(-1)?.autor === AutorChatEnum.SISTEMA && !this.enviando());
    /** Em que lista a resposta que está chegando vai parar: a do momento em que a mensagem saiu (trocar de modo no meio não a desvia). */
    private destinoDaResposta: 'DIA' | 'PLANO' = 'DIA';
    private contadorLocal = 0;
    /** Mensagem que veio pelo link: o campo recebe o foco assim que existir (a tela carrega antes de mostrá-lo). */
    private focoNoCampoPendente = false;
    /** O bom dia é tentado uma vez por abertura da tela (o servidor garante uma vez por dia). */
    private bomDiaTentado = false;
    /** O instante da última roda, toque, tecla ou clique na área de rolagem: é o que distingue "o usuário subiu" de "a conversa cresceu". */
    private ultimaInteracaoDoUsuario = 0;

    constructor() {
        effect(() => this.topbarConteudo.exibir(this.modeloDoSeletor()));
        inject(DestroyRef).onDestroy(() => this.topbarConteudo.retirar(this.modeloDoSeletor()));
        // Task 492: na primeira abertura do dia do aniversário, depois de a conversa estar na tela.
        effect(() => {
            if (this.jaCarregou()) untracked(() => setTimeout(() => this.cantarNoAniversario()));
        });
        effect(() => {
            // Acompanha a resposta que chega e as mensagens novas, a menos que o usuário tenha subido para ler.
            this.mensagens();
            this.mensagensDoPlano();
            this.aoVivo();
            untracked(() => {
                if (!this.longeDoFim()) this.rolarParaOFim();
            });
        });
        // Cartões e respostas crescem depois de renderizados: acompanha o tamanho do conteúdo, não só as mensagens.
        // Com a conversa de hoje carregada e a IA no ar, mas ainda sem resposta da IA, a IA dá o bom dia sozinha.
        effect(() => {
            const pronto = this.jaCarregou();
            const estado = this.disponibilidade();
            untracked(() => {
                if (pronto && estado === EstadoIaEnum.NO_AR) void this.darBomDia();
            });
        });
        // O usuário escolheu "Voltar para a IA": a IA lê o que mudou durante a queda e continua a conversa do dia.
        effect(() => {
            const pedida = this.iaDisponibilidade.retomadaPendente();
            const pronto = this.jaCarregou();
            const estado = this.disponibilidade();
            untracked(() => {
                if (pedida && pronto && estado === EstadoIaEnum.NO_AR && this.iaDisponibilidade.consumirRetomada()) void this.retomar();
            });
        });
        effect((aoLimpar) => {
            const alvo = this.fluxo()?.nativeElement;
            if (!alvo) return;
            const observador = new ResizeObserver(() => {
                if (!this.longeDoFim()) this.rolarParaOFim();
            });
            observador.observe(alvo);
            aoLimpar(() => observador.disconnect());
        });
        // O texto do link entra no campo (e o foco vai para ele) assim que o editor termina de carregar.
        effect(() => {
            const campo = this.campoDeTexto();
            const pendente = this.textoDoLinkPendente();
            if (!campo || pendente === null || !campo.editor()) return;
            untracked(() => {
                this.textoDoLinkPendente.set(null);
                campo.definirTexto(pendente);
                campo.focar();
            });
        });
        // Abriu um plano em Planejamento: lê a conversa dele (a de todos que têm acesso).
        effect(() => {
            const planoId = this.planoAbertoId();
            const emPlanejamento = this.modo() === ModoDoChatEnum.PLANEJAMENTO;
            untracked(() => {
                if (emPlanejamento && planoId !== null) this.carregarConversaDoPlano(planoId);
                else {
                    this.carregandoPlano.set(false);
                    this.mensagensDoPlano.set([]);
                }
            });
        });
    }

    private cantarNoAniversario(): void {
        const agora = new Date();
        if (!ehDiaDoAniversario(agora, ambiente.fusoHorario) || !reservarVezDoDia(CHAVE_DO_ANIVERSARIO, agora, ambiente.fusoHorario)) return;
        this.somDaPia.tocarQuandoPuder((duracaoMs) => this.balancarAvatarMaisRecente(duracaoMs));
    }

    private balancarAvatarMaisRecente(duracaoMs: number): void {
        if (duracaoMs > 0) this.avataresDaPia().at(-1)?.balancar(duracaoMs);
    }

    ngOnInit(): void {
    // Quem abre o chat à mão depois do "Agora não" está voltando para a IA.
        if (this.iaDisponibilidade.modoConvencional()) this.iaDisponibilidade.voltarParaAIa();
        // `/chat?plano=<id>` (o "nasceu do plano" da demanda) abre o plano direto em Planejamento.
        const planoDoLink = Number(this.rotaAtiva.snapshot.queryParamMap.get('plano'));
        if (Number.isInteger(planoDoLink) && planoDoLink > 0) this.abrirPlano(planoDoLink);
        // `/chat?mensagem=<texto>` (o "Iniciar atividade" da tela Execuções) deixa o texto digitado, sem enviar.
        const mensagemDoLink = mensagemInicialDoLink(this.rotaAtiva.snapshot.queryParamMap.get('mensagem'));
        if (mensagemDoLink) this.prepararMensagemDoLink(mensagemDoLink);
        this.carregar();
    }

    private prepararMensagemDoLink(texto: string): void {
        this.textoDoLinkPendente.set(texto);
        // O texto não volta ao recarregar a página.
        void this.roteador.navigate([], { queryParams: { mensagem: null }, queryParamsHandling: 'merge', replaceUrl: true });
    }

    carregar(mensagemId?: string): void {
        this.carregando.set(true);
        this.erro.set(false);
        this.iaDisponibilidade.carregar();
        this.chatService.recuperarHoje().subscribe({
            next: (hoje) => {
                if (!hoje.dados) {
                    this.erro.set(true);
                    this.carregando.set(false);
                    this.trocandoConversa.set(false);
                    return;
                }
                this.conversaId.set(hoje.dados.conversaId);
                this.hoje.set(dataDaConversa(hoje.dados.conversaId));
                this.mensagens.set(hoje.dados.mensagens.map((mensagem) => this.paraTela(mensagem)));
                this.carregando.set(false);
                this.trocandoConversa.set(false);
                this.jaCarregou.set(true);
                this.irParaMensagemOuFim(mensagemId);
            },
            error: () => {
                this.erro.set(true);
                this.carregando.set(false);
                this.trocandoConversa.set(false);
            },
        });
    }

    /** Envia o texto do campo (ou o que for passado, no "Tentar de novo"). */
    async enviar(textoReenvio?: string): Promise<void> {
        const texto = (textoReenvio ?? this.textoDigitado()).trim();
        if (!texto || this.enviando() || this.iaDesligada()) return;
        // Task 492: este texto não vai à IA nem ao servidor.
        if (textoReenvio === undefined && ehMensagemDoCanto(texto)) {
            this.campoDeTexto()?.limpar();
            this.balancarAvatarMaisRecente(this.somDaPia.tocar());
            return;
        }
        // O Enter e o Ctrl+Enter também passam por aqui: o limite vale para o que foi digitado, não para o "Tentar de novo".
        if (textoReenvio === undefined && this.excedeuOLimite()) return;

        const planoId = this.modo() === ModoDoChatEnum.PLANEJAMENTO ? this.planoAbertoId() : null;
        if (this.modo() === ModoDoChatEnum.PLANEJAMENTO && planoId === null) return;
        this.destinoDaResposta = planoId === null ? 'DIA' : 'PLANO';
        this.enviando.set(true);
        this.longeDoFim.set(false);
        this.sugestoesDaIa.set([]);
        const idLocal = `local-${++this.contadorLocal}`;
        this.atualizarMensagensDoDestino((lista) => [
            ...lista,
            { id: idLocal, chave: idLocal, autor: AutorChatEnum.USUARIO, texto, nivel: null, propostaIds: [], criadaEm: new Date() },
        ]);
        if (textoReenvio === undefined) this.campoDeTexto()?.limpar();
        this.aoVivo.set(this.novaRespostaAoVivo());

        let terminou = false;
        try {
            await this.chatService.enviarMensagem(
                texto,
                (evento) => {
                    if (evento.tipo === 'fim' || evento.tipo === 'erro') terminou = true;
                    this.tratarEvento(evento);
                },
                undefined,
                planoId === null ? undefined : `/chat/plano/${planoId}/mensagem`,
            );
            if (!terminou) this.mostrarFalhaLocal('A conexão foi interrompida antes do fim da resposta.');
        } catch (erro) {
            const falha = erro as ErroDoChat;
            // Recusada antes de começar (IA desligada, mensagem em andamento): nada foi gravado, o texto volta ao campo.
            this.atualizarMensagensDoDestino((lista) => lista.filter((mensagem) => mensagem.id !== idLocal));
            if (textoReenvio === undefined) this.campoDeTexto()?.definirTexto(texto);
            if (falha.status === 409) this.atualizarDisponibilidade();
            this.messageService.add({ severity: falha.status === 409 ? 'info' : 'warn', summary: 'Chat', detail: falha.mensagem ?? 'Não foi possível enviar a mensagem' });
        } finally {
            this.aoVivo.set(null);
            this.enviando.set(false);
            // A conversa pode ter ganhado nome (dado pela IA ao fim da primeira resposta do dia) e ela entra na lista se era a primeira: só então a lista de conversas é relida. Em Planejamento
            // a mensagem não mexe nas conversas; a lista de planos só muda por ação da pessoa sobre o plano (task 444).
            if (this.destinoDaResposta !== 'PLANO') this.seletor()?.recarregarConversasSeMudou();
            // O campo volta a ser habilitado na próxima detecção de mudanças; só então recebe o foco.
            setTimeout(() => this.campoDeTexto()?.focar(), 50);
        }
    }

    tentarDeNovo(): void {
        const ultimaDoUsuario = [...this.mensagensVisiveis()].reverse().find((mensagem) => mensagem.autor === AutorChatEnum.USUARIO);
        if (ultimaDoUsuario) {
            void this.enviar(ultimaDoUsuario.texto);
            return;
        }
        // Sem mensagem do usuário, a falha foi a do bom dia: tira o aviso e tenta de novo.
        this.mensagens.update((lista) => lista.filter((mensagem) => mensagem.autor !== AutorChatEnum.SISTEMA));
        this.bomDiaTentado = false;
        void this.darBomDia();
    }

    /** Pede o bom dia: só em hoje, sem resposta da IA ainda e sem nada em andamento. O servidor decide se ainda vale (409 não é erro). */
    private async darBomDia(): Promise<void> {
        if (this.bomDiaTentado || this.enviando() || this.diaAberto() !== null) return;
        if (this.mensagens().some((mensagem) => mensagem.autor === AutorChatEnum.IA)) return;
        this.bomDiaTentado = true;
        await this.executarFluxoDoServidor((aoEvento) => this.chatService.iniciarBomDia(aoEvento));
    }

    /** Retoma a conversa de hoje depois de uma queda: só com conversa de hoje em andamento (sem resposta da IA ainda, o bom dia cobre). */
    private async retomar(): Promise<void> {
        if (this.enviando() || this.diaAberto() !== null) return;
        if (!this.mensagens().some((mensagem) => mensagem.autor === AutorChatEnum.IA)) return;
        await this.executarFluxoDoServidor((aoEvento) => this.chatService.iniciarRetomada(aoEvento));
    }

    /**
     * A resposta que o servidor começa sozinho (bom dia ou retomada), mostrada ao vivo como as demais. As duas são da conversa do dia: o destino
     * volta a ela mesmo que a última mensagem enviada tenha sido para um plano (task 453).
     */
    private async executarFluxoDoServidor(iniciar: (aoEvento: (evento: ChatEventoDto) => void) => Promise<void>): Promise<void> {
        this.destinoDaResposta = 'DIA';
        this.enviando.set(true);
        this.longeDoFim.set(false);
        this.aoVivo.set(this.novaRespostaAoVivo());
        let terminou = false;
        try {
            await iniciar((evento) => {
                if (evento.tipo === 'fim' || evento.tipo === 'erro') terminou = true;
                this.tratarEvento(evento);
            });
            if (!terminou) this.aoVivo.set(null);
        } catch (erro) {
            const falha = erro as ErroDoChat;
            // 409: alguém (outra aba) já deu o bom dia, ou a IA foi desligada. Só relê a conversa; os outros erros ficam no aviso do estado.
            if (falha.status === 409) {
                this.carregar();
                this.atualizarDisponibilidade();
            }
        } finally {
            this.aoVivo.set(null);
            this.enviando.set(false);
            this.seletor()?.recarregarConversasSeMudou();
        }
    }

    aoMudarTexto(markdown: string): void {
        this.textoDigitado.set(markdown);
    }

    /**
   * `Enter` envia; `Shift+Enter` abre um novo parágrafo (ou item); `Ctrl+Enter` envia sempre. Dentro de lista e de bloco de código o `Enter`
   * não envia: continua o bloco, como no campo do chat entre colaboradores (o `Ctrl+Enter` e o botão enviam).
   */
    aoTeclarNoCampo(evento: KeyboardEvent): void {
        if (evento.key !== 'Enter' || evento.isComposing) return;
        const editor = this.campoDeTexto()?.editor();
        if (!editor) return;
        if (evento.ctrlKey || evento.metaKey) {
            consumir(evento);
            void this.enviar();
            return;
        }
        const contexto = editor.contextoDoCursor();
        if (evento.shiftKey) {
            // Em bloco de código a quebra de linha é a do próprio editor.
            if (!contexto.emCodigo) {
                consumir(evento);
                editor.dividirBloco();
            }
            return;
        }
        if (!contexto.emLista && !contexto.emCodigo) {
            consumir(evento);
            void this.enviar();
        }
    }

    /** O usuário mexeu na área de rolagem (roda, toque, tecla ou clique na barra): o próximo evento de rolagem é dele. */
    aoInteragirComARolagem(): void {
        this.ultimaInteracaoDoUsuario = Date.now();
    }

    /**
   * Decide se o usuário está lendo mais acima (aparece "Ir para o fim" e a conversa deixa de acompanhar). Só conta como "subiu" a rolagem
   * que veio de uma interação dele: um cartão que carrega e cresce a conversa também faz o fim ficar longe, e aí a conversa continua
   * acompanhando em vez de largar o usuário no meio do caminho.
   */
    aoRolar(): void {
        const area = this.areaDeRolagem()?.nativeElement;
        if (!area) return;
        const distanciaDoFim = area.scrollHeight - area.scrollTop - area.clientHeight;
        if (distanciaDoFim <= MARGEM_DO_FIM_PX) {
            this.longeDoFim.set(false);
            return;
        }
        if (Date.now() - this.ultimaInteracaoDoUsuario < JANELA_DA_INTERACAO_MS) this.longeDoFim.set(true);
        else if (!this.longeDoFim()) this.rolarParaOFim();
    }

    irParaOFim(): void {
        this.longeDoFim.set(false);
        this.rolarParaOFim();
    }

    /** Abre um dia da lista do histórico: hoje volta à conversa viva; os outros abrem só para leitura. */
    abrirDia(data: string, mensagemId?: string): void {
        this.modo.set(ModoDoChatEnum.PERGUNTAS);
        if (data === this.hoje()) {
            this.voltarParaHoje(mensagemId);
            return;
        }
        this.trocandoConversa.set(true);
        this.chatService.recuperarConversa(data).subscribe({
            next: (resposta) => {
                this.trocandoConversa.set(false);
                if (!resposta.dados) return;
                this.diaAberto.set(data);
                this.conversaId.set(resposta.dados.conversaId);
                this.mensagens.set(resposta.dados.mensagens.map((mensagem) => this.paraTela(mensagem)));
                this.irParaMensagemOuFim(mensagemId);
            },
            error: () => {
                this.trocandoConversa.set(false);
                this.messageService.add({ severity: 'warn', summary: 'Chat', detail: 'Não foi possível abrir essa conversa' });
            },
        });
    }

    /** Com a IA fora do ar ou desligada, a tela convencional de Atividades (o fallback). */
    irParaAtividades(): void {
        void this.roteador.navigateByUrl('/atividade');
    }

    voltarParaHoje(mensagemId?: string): void {
        this.diaAberto.set(null);
        this.trocandoConversa.set(true);
        this.carregar(mensagemId);
    }

    abrirMensagem(escolhida: MensagemDoSeletor): void {
        this.abrirDia(escolhida.data, escolhida.mensagemId);
    }

    /** Troca de modo no meio da conversa. Sem plano aberto, Planejamento abre o último em andamento ou, sem nenhum, a lista com "Novo plano". */
    trocarModo(modo: ModoDoChatEnum): void {
        if (this.modo() === modo) return;
        this.modo.set(modo);
        if (modo === ModoDoChatEnum.PLANEJAMENTO && this.planoAbertoId() === null) this.abrirUltimoPlano();
    }

    abrirDemanda(id: number): void {
        this.demandaAbertaId.set(id);
    }

    recolherLateral(): void {
        this.lateralRecolhida.set(true);
        this.guardarLateralRecolhida();
    }

    /** O trilho reabre o que estava na lateral: a lista ou a demanda aberta. */
    abrirLateral(): void {
        this.lateralRecolhida.set(false);
        this.guardarLateralRecolhida();
    }

    /** Volta para a lista "Minhas demandas" (a demanda aberta fecha). */
    voltarParaALista(): void {
        this.demandaAbertaId.set(null);
    }

    /** A lista achou uma execução rodando: a demanda dela abre por padrão, uma vez, se a pessoa ainda não abriu outra. */
    abrirDemandaEmExecucao(id: number): void {
        this.demandaEmExecucaoId.set(id);
        if (this.abriuDemandaEmExecucao) return;
        this.abriuDemandaEmExecucao = true;
        if (this.modo() === ModoDoChatEnum.PERGUNTAS && this.demandaAbertaId() === null) this.demandaAbertaId.set(id);
    }

    /** "Planejar com a IA", na demanda aberta: só leva ao modo planejamento. */
    planejarComAIa(): void {
        this.trocarModo(ModoDoChatEnum.PLANEJAMENTO);
    }

    abrirPlano(id: number): void {
        this.modo.set(ModoDoChatEnum.PLANEJAMENTO);
        // O efeito do plano aberto só roda quando o plano muda: sem isso, reabrir o mesmo plano deixaria o carregamento ligado.
        if (id !== this.planoAbertoId()) this.carregandoPlano.set(true);
        this.planoAbertoId.set(id);
    }

    /** O plano aberto foi lido ou renomeado: o botão do seletor mostra o título dele. */
    aoIdentificarPlano(plano: { id: number; titulo: string }): void {
        if (plano.id === this.planoAbertoId()) this.planoAbertoTitulo.set(plano.titulo);
    }

    /** Lê a conversa do plano aberto (a de todos que têm acesso a ele). Erro: a lista fica vazia e a pessoa pode tentar trocar de plano. */
    private carregarConversaDoPlano(planoId: number): void {
        this.carregandoPlano.set(true);
        this.mensagensDoPlano.set([]);
        this.chatService.recuperarConversaDoPlano(planoId).subscribe({
            next: (resposta) => {
                if (planoId !== this.planoAbertoId()) return;
                this.carregandoPlano.set(false);
                if (!resposta.dados) return;
                const { mensagens, autores } = resposta.dados;
                this.mensagensDoPlano.set(mensagens.map((mensagem) => this.paraTela(mensagem, autores)));
                this.irParaMensagemOuFim();
            },
            error: () => {
                if (planoId !== this.planoAbertoId()) return;
                this.carregandoPlano.set(false);
                this.mensagensDoPlano.set([]);
            },
        });
    }

    /** O documento pediu para a IA alterar só o trecho selecionado: vira uma mensagem na conversa do plano. */
    pedirAlteracaoDoTrecho(pedido: PedidoDeAlteracaoDoTrecho): void {
        void this.enviar(montarPedidoDeAlteracaoDoTrecho(pedido));
    }

    private atualizarMensagensDoDestino(atualizar: (lista: MensagemNaTela[]) => MensagemNaTela[]): void {
        (this.destinoDaResposta === 'PLANO' ? this.mensagensDoPlano : this.mensagens).update(atualizar);
    }

    /**
     * Uma mudança no plano muda a linha dele na lista (task 445): título, solo e arquivo se corrigem em memória com o que o documento já tem; projeto e demanda trazem
     * nomes que só o servidor sabe, então relêem os planos; gravar o texto não muda a linha. Nenhuma delas toca nas conversas, que não dependem de plano.
     */
    aoMudarPlano(mudanca: MudancaDoPlano): void {
        const plano = this.documento()?.plano();
        if (mudanca === 'texto') return;
        if (mudanca === 'projeto' || mudanca === 'demanda' || !plano) {
            this.seletor()?.recarregarPlanos();
            return;
        }
        this.seletor()?.corrigirPlano(plano.id, { titulo: plano.titulo, solo: plano.solo, arquivado: plano.arquivado });
    }

    aoExcluirPlano(): void {
        this.planoAbertoId.set(null);
        this.planoAbertoTitulo.set(null);
        this.seletor()?.recarregarPlanos();
    }

    /** "Novo plano" cria um plano pessoal (sem projeto); o projeto e a demanda vêm depois, no cabeçalho do plano. */
    criarPlano(): void {
        const modoAnterior = this.modo();
        this.modo.set(ModoDoChatEnum.PLANEJAMENTO);
        this.abrindoPlano.set(true);
        this.planoService.criar({}).subscribe({
            next: (resposta) => {
                if (!resposta.dados) {
                    this.abrindoPlano.set(false);
                    return;
                }
                this.planoAbertoTitulo.set(resposta.dados.titulo);
                this.abrirPlano(resposta.dados.id);
                this.abrindoPlano.set(false);
                this.seletor()?.recarregarPlanos();
            },
            error: (falha) => {
                this.abrindoPlano.set(false);
                if (this.planoAbertoId() === null) this.modo.set(modoAnterior);
                this.messageService.add({ severity: 'warn', summary: 'Plano', detail: falha?.error?.mensagem ?? 'Não foi possível criar o plano' });
            },
        });
    }

    /** Começa a arrastar o divisor entre a conversa e o documento. */
    iniciarArrasto(evento: PointerEvent): void {
        evento.preventDefault();
        (evento.currentTarget as HTMLElement).setPointerCapture?.(evento.pointerId);
        this.arrastandoDivisor.set(true);
    }

    aoArrastar(evento: PointerEvent): void {
        if (!this.arrastandoDivisor()) return;
        const area = this.areaDoChat()?.nativeElement.getBoundingClientRect();
        if (!area) return;
        this.larguraDocumento.set(larguraDoDocumentoPeloPonteiro(evento.clientX, area.left, area.width));
    }

    finalizarArrasto(): void {
        if (!this.arrastandoDivisor()) return;
        this.arrastandoDivisor.set(false);
        this.guardarLarguraDoDocumento();
    }

    /** Setas ajustam o divisor pelo teclado: ← aumenta o documento, → diminui. */
    aoTeclarNoDivisor(evento: KeyboardEvent): void {
        const passo = evento.key === 'ArrowLeft' ? LARGURA_DO_DOCUMENTO.passoDoTeclado : evento.key === 'ArrowRight' ? -LARGURA_DO_DOCUMENTO.passoDoTeclado : 0;
        if (passo === 0) return;
        evento.preventDefault();
        this.larguraDocumento.update((atual) => limitarLarguraDoDocumento(atual + passo));
        this.guardarLarguraDoDocumento();
    }

    private abrirUltimoPlano(): void {
        this.abrindoPlano.set(true);
        this.planoService.listar().subscribe({
            next: (resposta) => {
                const ultimo = resposta.dados?.[0];
                this.abrindoPlano.set(false);
                if (ultimo) {
                    this.planoAbertoTitulo.set(ultimo.titulo);
                    this.abrirPlano(ultimo.id);
                } else {
                    setTimeout(() => this.seletor()?.abrir());
                }
            },
            error: () => {
                this.abrindoPlano.set(false);
                setTimeout(() => this.seletor()?.abrir());
            },
        });
    }

    private lerLarguraDoDocumento(): number {
        try {
            const guardada = localStorage.getItem('chat.documento.largura');
            return guardada === null ? LARGURA_DO_DOCUMENTO.padrao : limitarLarguraDoDocumento(Number(guardada));
        } catch {
            return LARGURA_DO_DOCUMENTO.padrao;
        }
    }

    private lerLateralRecolhida(): boolean {
        try {
            return localStorage.getItem('chat.lateral.recolhida') === 'true';
        } catch {
            return false;
        }
    }

    private guardarLateralRecolhida(): void {
        try {
            localStorage.setItem('chat.lateral.recolhida', String(this.lateralRecolhida()));
        } catch {
            // Sem armazenamento: o recolher funciona, só não lembra.
        }
    }

    private guardarLarguraDoDocumento(): void {
        try {
            localStorage.setItem('chat.documento.largura', String(this.larguraDocumento()));
        } catch {
            // Sem armazenamento (janela privada, dados bloqueados): o divisor funciona, só não lembra.
        }
    }

    /** O botão "Enviar para colaborador" só vale na resposta já gravada da IA, na conversa de perguntas (a do plano e a que chega ao vivo ficam de fora). */
    podeEnviarParaColaborador(mensagem: MensagemNaTela): boolean {
        return !mensagem.aoVivo && !mensagem.id.startsWith('local-') && this.modo() === ModoDoChatEnum.PERGUNTAS && this.conversaId() !== '';
    }

    enviarParaColaborador(mensagem: MensagemNaTela): void {
        this.respostaParaEnviar.set({ id: mensagem.id, conversaId: this.conversaId() });
    }

    async copiar(texto: string): Promise<void> {
        try {
            await navigator.clipboard.writeText(texto);
            this.messageService.add({ severity: 'success', summary: 'Copiado', detail: 'Resposta copiada', life: 2000 });
        } catch {
            this.messageService.add({ severity: 'warn', summary: 'Chat', detail: 'Não foi possível copiar' });
        }
    }

    /** Rola até a mensagem (centralizada) ou, sem ela, até o fim do dia aberto. */
    private irParaMensagemOuFim(mensagemId?: string): void {
        if (!mensagemId) {
            this.longeDoFim.set(false);
            this.rolarParaOFim();
            return;
        }
        this.longeDoFim.set(true);
        setTimeout(() => {
            const alvo = this.areaDeRolagem()?.nativeElement.querySelector<HTMLElement>(`[data-mensagem-id="${mensagemId}"]`);
            alvo?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }, 50);
    }

    private tratarEvento(evento: ChatEventoDto): void {
        switch (evento.tipo) {
            case 'trecho':
                this.aoVivo.update((atual) => atual && { ...atual, texto: atual.texto + evento.texto });
                break;
            case 'ferramenta':
                this.aoVivo.update((atual) => atual && { ...atual, ferramenta: evento.situacao === 'EXECUTANDO' ? evento.nome : null });
                // A IA escreveu no rascunho: o documento se relê (sem pisar no que a pessoa ainda não gravou).
                if (this.destinoDaResposta === 'PLANO' && evento.nome === 'escrever_no_plano' && evento.situacao === 'CONCLUIDA') this.documento()?.recarregarDepoisDaIa();
                // A IA anotou no pad (a proposta de anotar pode ter sido confirmada na hora): as anotações se relêem, sem pisar no que está sendo digitado.
                if (evento.nome === 'propor_anotar_pad' && evento.situacao === 'CONCLUIDA') this.pad.recarregarSecoesSemMudancaLocal();
                // A IA anotou ou fechou um ponto em aberto: o painel se relê.
                if (this.destinoDaResposta === 'PLANO' && (evento.nome === 'anotar_ponto_em_aberto' || evento.nome === 'resolver_ponto_do_plano') && evento.situacao === 'CONCLUIDA') this.documento()?.recarregarPontos();
                break;
            case 'proposta':
                this.aoVivo.update((atual) => atual && { ...atual, propostaIds: [...atual.propostaIds, evento.propostaId] });
                break;
            case 'fim': {
                const resposta = this.aoVivo();
                const mensagem = this.paraTela(evento.mensagem);
                mensagem.propostaIds = [...new Set([...(resposta?.propostaIds ?? []), ...mensagem.propostaIds])];
                // Uma resposta com proposta pode ter sido feita pela IA na hora ("Faz e avisa", task 228): o evento não diz qual, então a lista se relê (task 451).
                if (this.destinoDaResposta === 'DIA' && mensagem.propostaIds.length > 0) this.relerDemandasDepoisDaIa();
                // A mesma chave faz a lista trocar a resposta em andamento pela gravada sem recriar o elemento nem os cartões.
                if (resposta) mensagem.chave = resposta.chave;
                this.atualizarMensagensDoDestino((lista) => [...lista, mensagem]);
                this.aoVivo.set(null);
                this.atualizarDisponibilidade(false);
                break;
            }
            case 'sugestoes':
                this.sugestoesDaIa.set(evento.itens);
                break;
            case 'erro':
                this.aoVivo.set(null);
                this.mostrarFalhaLocal(evento.mensagem);
                this.atualizarDisponibilidade();
                break;
        }
    }

    private mostrarFalhaLocal(texto: string): void {
        const idLocal = `local-${++this.contadorLocal}`;
        this.atualizarMensagensDoDestino((lista) => [
            ...lista,
            { id: idLocal, chave: idLocal, autor: AutorChatEnum.SISTEMA, texto, nivel: null, propostaIds: [], criadaEm: new Date() },
        ]);
    }

    private novaRespostaAoVivo(): RespostaAoVivo {
        return { chave: `ao-vivo-${++this.contadorLocal}`, texto: '', ferramenta: null, propostaIds: [] };
    }

    /** `forcar` só quando algo deu errado (409, erro): ao fim normal de uma resposta a janela de frescor do serviço decide (task 444). */
    private atualizarDisponibilidade(forcar = true): void {
        this.iaDisponibilidade.carregar({ forcar });
    }

    /** Respondeu um modelo diferente do planejado (um item de contingência da cadeia): a mensagem antiga, sem o planejado, nunca acusa. */
    usouFallback(mensagem: MensagemNaTela): boolean {
        return !!mensagem.modelo && !!mensagem.modeloPlanejado && mensagem.modelo !== mensagem.modeloPlanejado;
    }

    private paraTela(mensagem: ChatMensagemResumoDto, autores?: Record<number, string>): MensagemNaTela {
        const deOutraPessoa = autores !== undefined && mensagem.autor === AutorChatEnum.USUARIO && mensagem.usuarioId !== this.sessao.id();
        return {
            ...(deOutraPessoa && autores[mensagem.usuarioId] ? { autorNome: autores[mensagem.usuarioId] } : {}),
            id: mensagem.id,
            chave: mensagem.id,
            autor: mensagem.autor,
            texto: mensagem.texto,
            nivel: mensagem.nivel,
            modelo: mensagem.modelo,
            modeloPlanejado: mensagem.modeloPlanejado,
            propostaIds: mensagem.propostaIds,
            criadaEm: new Date(mensagem.createdDate),
        };
    }

    private rolarParaOFim(): void {
        setTimeout(() => {
            const area = this.areaDeRolagem()?.nativeElement;
            if (area) area.scrollTop = area.scrollHeight;
        });
    }
}
