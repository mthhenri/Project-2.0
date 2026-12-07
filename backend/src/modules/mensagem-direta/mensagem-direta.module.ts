import { Module, OnModuleInit } from '@nestjs/common';
import { AtividadeModule } from '../atividade/atividade.module';
import { ChatModule } from '../chat/chat.module';
import { ConfiguracaoIaModule } from '../configuracao-ia/configuracao-ia.module';
import { DemandaModule } from '../demanda/demanda.module';
import { FerramentaIaModule } from '../ferramenta-ia/ferramenta-ia.module';
import { IaModule } from '../ia/ia.module';
import { IaCustoModule } from '../ia-custo/ia-custo.module';
import { PromptModule } from '../prompt/prompt.module';
import { ProjetoModule } from '../projeto/projeto.module';
import { RotaPropriaPropostaIaRegistro } from '../proposta-ia/domain/rota-propria-proposta-ia';
import { PropostaIaModule } from '../proposta-ia/proposta-ia.module';
import { UsuarioModule } from '../usuario/usuario.module';
import { MensagemDiretaController } from './controllers/mensagem-direta.controller';
import { MensagemDiretaGrupoController } from './controllers/mensagem-direta-grupo.controller';
import { ARMAZENAMENTO_DE_MENSAGEM_DIRETA, armazenamentoDeMensagemDiretaProvider } from './repositories/armazenamento-de-mensagem-direta';
import { GrupoLeituraRepository } from './repositories/grupo-leitura.repository';
import { GrupoRepository } from './repositories/grupo.repository';
import { GrupoFixadaRepository } from './repositories/grupo-fixada.repository';
import { GrupoResumoRepository } from './repositories/grupo-resumo.repository';
import { MensagemDiretaLeituraRepository } from './repositories/mensagem-direta-leitura.repository';
import { MensagemDiretaPreferenciaRepository } from './repositories/mensagem-direta-preferencia.repository';
import { MensagemDiretaReacaoRepository } from './repositories/mensagem-direta-reacao.repository';
import { MensagemDiretaSupervisaoRepository } from './repositories/mensagem-direta-supervisao.repository';
import { publicadorDeEventosDiretosProvider } from './publicadores/publicador-de-eventos-diretos';
import { CanalAcessoService } from './services/canal-acesso.service';
import { CanalMembrosObservadorService } from './services/canal-membros-observador.service';
import { GrupoFixadaService } from './services/grupo-fixada.service';
import { GrupoResumoIaService } from './services/grupo-resumo-ia.service';
import { GrupoSupervisaoService } from './services/grupo-supervisao.service';
import { GrupoService } from './services/grupo.service';
import { MensagemDiretaEventosService } from './services/mensagem-direta-eventos.service';
import { MensagemDiretaIaService } from './services/mensagem-direta-ia.service';
import { MensagemDiretaSupervisaoService } from './services/mensagem-direta-supervisao.service';
import { MensagemDiretaService } from './services/mensagem-direta.service';

/**
 * Chat entre colaboradores (conversa um a um e grupos). Armazenamento das mensagens (tasks 206 e 207), a service e as rotas (task 208) e o tempo real
 * (task 209: stream, barramento entre instâncias e presença), a supervisão pelo gestor (task 214), o `@IA` (task 315) e o grupo livre (task 246).
 */
@Module({
    imports:     [ChatModule, UsuarioModule, DemandaModule, ProjetoModule, ConfiguracaoIaModule, AtividadeModule, IaModule, FerramentaIaModule, PromptModule, PropostaIaModule, IaCustoModule],
    controllers: [MensagemDiretaController, MensagemDiretaGrupoController],
    providers:   [
        armazenamentoDeMensagemDiretaProvider,
        publicadorDeEventosDiretosProvider,
        GrupoRepository,
        GrupoResumoRepository,
        GrupoFixadaRepository,
        GrupoLeituraRepository,
        MensagemDiretaLeituraRepository,
        MensagemDiretaPreferenciaRepository,
        MensagemDiretaReacaoRepository,
        MensagemDiretaSupervisaoRepository,
        MensagemDiretaEventosService,
        MensagemDiretaIaService,
        CanalAcessoService,
        CanalMembrosObservadorService,
        GrupoService,
        GrupoSupervisaoService,
        GrupoResumoIaService,
        GrupoFixadaService,
        MensagemDiretaService,
        MensagemDiretaSupervisaoService,
    ],
    exports:     [ARMAZENAMENTO_DE_MENSAGEM_DIRETA, MensagemDiretaService],
})
export class MensagemDiretaModule implements OnModuleInit {
    constructor(
        private readonly rotasProprias: RotaPropriaPropostaIaRegistro,
        private readonly grupoResumoIaService: GrupoResumoIaService,
    ) {}

    /** A proposta de gravar um resumo do grupo só se resolve pela rota do resumo (task 365). */
    onModuleInit(): void {
        this.rotasProprias.registrar(this.grupoResumoIaService);
    }
}
