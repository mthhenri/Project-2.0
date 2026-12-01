# 500-chat-grupo-quem-visualizou.spec.md

> Task solta do chat entre colaboradores (grupos e canais). Reverte a decisão da spec 247 ("Lida" não se aplica ao grupo), por
> pedido do autor em 2026-12-01. Decisões do autor na mesma conversa: o dado vem como **campo** da listagem do grupo (não endpoint
> à parte); **qualquer membro** vê quem visualizou; a mensagem mostra "Vista por N de M" / "Vista por todos" com a lista de quem viu
> num painel; vale para **grupos livres e canais**.

## Objetivo

No grupo e no canal, os membros passam a saber quem já visualizou uma mensagem. O dado já é gravado (`grupo_leitura.lida_ate_data`,
o `created_date` da última mensagem que cada pessoa viu) e o evento `LEITURA` já é publicado a todos os membros; falta devolvê-lo
na listagem e mostrá-lo na conversa. Sem migration.

## Entregáveis

1. **Contrato (`shared`).**
   - `GrupoLeituraResumoDto` (`shared/src/dtos/grupo/`): `usuarioId: number` e `lidaAteData: Date` — até onde um membro leu.
   - `GrupoLeituraListarDto` (entrada do repository): `grupoId: number`.
   - `GrupoMensagemListadasDto` ganha `leituras: GrupoLeituraResumoDto[]`: o ponto de leitura de cada **membro atual** que já leu
     alguma coisa (quem nunca leu não aparece). Vem em toda página (a primeira e as de `cursor`).
2. **Regra pura (`shared/src/utils/grupo.ts`)**: `listarQuemVisualizouAMensagem` recebe a mensagem (`autorUsuarioId`,
   `createdDate`), os membros atuais (`usuarioId`, `entradaData`) e as leituras, e devolve `{ visualizaram: number[]; pendentes:
   number[] }` (ids, na ordem dos membros). Entram no total só os membros que já estavam no grupo quando a mensagem foi enviada
   (`entradaData <= createdDate`), **menos o autor**. Visualizou quem tem `lidaAteData >= createdDate`. Mensagem sem autor (sistema)
   devolve as duas listas vazias. Testes em `shared/src/utils/grupo.test.ts`.
3. **Repository**: `GrupoLeituraRepository.listarLeiturasDoGrupo(GrupoLeituraListarDto)` — as linhas vivas do grupo com
   `lida_ate_data` não nula (`usuarioId`, `lidaAteData`). Teste de integração no arquivo de teste do repository.
4. **Service**: `GrupoService.listarMensagens` junta `leituras`, filtradas pelos membros atuais do contexto. Quem lê o canal por
   supervisão (não é membro) recebe `leituras: []` (a leitura dele também não é registrada, linha 512). Teste unitário dos dois casos.
5. **Frontend — estado** (`mensagem-direta-grupo-estado.service.ts`): `GrupoAberto` ganha `leituras: LeituraNoGrupo[]` (`usuarioId` e `lidaAteData` como `Date`; por pessoa vale a mais nova, `mesclarLeiturasDoGrupo`), preenchido
   por `carregarGrupoAberto` e `carregarMais` (substituído pelo do servidor, nunca recuando). O evento `LEITURA` de uma conversa de
   grupo (`G<id>`) avança a leitura daquela pessoa no grupo aberto (`mensagem-direta-estado.service.ts`, `case 'LEITURA'`). O
   comentário que diz "não há Lida por pessoa no grupo" é corrigido.
6. **Frontend — conversa** (`mensagem-direta-grupo-conversa`):
   - no rodapé da **mensagem de pessoa mais nova** da conversa (situação `ENVIADA`; sistema e IA ficam de fora), o lugar do
     "· Enviada" passa a mostrar "· Vista por N de M" (ninguém ainda: "· Enviada"; todos: dois checks + "Vista por todos"), visível a
     qualquer membro, como botão que abre o painel;
   - no menu de ações de qualquer mensagem de pessoa, o item **"Visto por"** abre o mesmo painel para aquela mensagem;
   - o painel (popover) lista "Visualizaram" e "Ainda não visualizaram" com o nome de cada membro (nomes já disponíveis em
     `membros`); o autor não aparece;
   - quem lê o canal por supervisão não vê o indicador nem o item de menu.
   Teste de componente cobrindo indicador parcial, "Vista por todos", sem indicador para sistema e o painel.
7. **Documentação**: `docs/SCHEMA.md` (`grupo_leitura`: a leitura passa a ser mostrada aos membros) e as seções afetadas de
   `docs/context/`.

## Critérios de Aceite

- `npm run test --workspace=shared`, `npm run test --workspace=backend`, `npm run test --workspace=frontend` verdes; teste de
  integração do repository verde (`npm run test:integracao`, banco no ar) ou registrado como pendente se não houver banco.
- `npm run build --workspace=backend` e `--workspace=frontend` verdes; `npm run lint:tudo` com zero erros.
- Verificação ao vivo (skill `verify`) com um grupo de 3 pessoas: a mensagem nova mostra "Enviada"; quando um lê, "Vista por 1 de 2"
  sem recarregar (evento `LEITURA`); quando os dois leem, "Vista por todos"; o painel lista os nomes certos; o item "Visto por" funciona
  numa mensagem antiga. Análogo aprovado: o "Lida" da conversa um a um. Formatos de desktop do `CLAUDE.md`, temas claro e escuro.

## Fora de Escopo

- Migration, tabela ou coluna nova: o dado já existe em `grupo_leitura`.
- Horário em que cada pessoa leu (o ponto guardado é a data da mensagem, não o instante da leitura).
- Mudar a conversa um a um, a tela de supervisão ou a lista de conversas.
- Mostrar quem visualizou para quem saiu do grupo ou lê por supervisão.

## Dependências

`docs/specs/done/247-grupo-livre-frontend-e-desktop.spec.md` (a decisão revertida), `docs/specs/done/248-*` (canais),
`docs/SCHEMA.md` (`grupo_leitura`, `grupo_membro`).

## Riscos e Mitigação

- **Membro que entrou depois da mensagem** contaria como "não visualizou" para sempre: a regra o tira do total pela `entradaData`.
- **Canais com muitos membros**: o indicador é um número; a lista só aparece no painel, sob demanda.
