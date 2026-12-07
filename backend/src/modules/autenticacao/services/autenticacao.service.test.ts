import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { TipoUsuarioEnum } from '@project20/shared';
import { BusinessException } from '../../../core/exceptions/business.exception';
import { TooManyRequestsException } from '../../../core/exceptions/too-many-requests.exception';
import { AutenticacaoService } from './autenticacao.service';
import { CorteSemanal } from '../../../config/corte-semanal';

const SEGREDO = 'segredo-de-teste';

async function criarServico(usuarios: Array<Record<string, unknown>>, corteSemanal?: CorteSemanal) {
    const todos: Array<Record<string, unknown>> = usuarios;
    const hash = await bcrypt.hash('SenhaCerta#1', 4);
    const repositorio = {
    // O repository real já filtra excluídos (`is_deleted = false`): o dublê só devolve o que ele devolveria.
        recuperar: async (dto: { login?: string }) =>
            todos.map((usuario): Record<string, unknown> => ({ senhaEncriptada: hash, ...usuario })).find((usuario) => usuario.login === dto.login) ?? null,
    };
    const jwt = new JwtService({ secret: SEGREDO, signOptions: { expiresIn: '8h' } });
    const configuracao = { obter: () => ({ jwt: { corteSemanal }, aplicacao: { fusoHorario: 'America/Sao_Paulo' } }) };
    return { servico: new AutenticacaoService(repositorio as never, jwt, configuracao as never), jwt };
}

const ATIVO = { id: 7, login: 'maria', nomeCompleto: 'Maria', tipo: TipoUsuarioEnum.GESTOR, ativo: true, corAvatar: '#1E3A8A' };

test('credencial válida gera token com o JwtPayload esperado (sub, login, tipo) e devolve o usuário sem dado sensível', async () => {
    const { servico, jwt } = await criarServico([ATIVO]);
    const resposta = await servico.login({ login: 'maria', senha: 'SenhaCerta#1', ip: '10.0.0.1' });

    assert.equal(resposta.sucesso, true);
    assert.equal(resposta.dados?.tipo, 'Bearer');
    assert.deepEqual(resposta.dados?.usuario, { id: 7, login: 'maria', nomeCompleto: 'Maria', tipo: TipoUsuarioEnum.GESTOR, corAvatar: '#1E3A8A' });

    const payload = await jwt.verifyAsync(resposta.dados!.accessToken);
    assert.equal(payload.sub, 7);
    assert.equal(payload.login, 'maria');
    assert.equal(payload.tipo, TipoUsuarioEnum.GESTOR);
    assert.ok(payload.exp > payload.iat, 'o token expira');
    assert.equal(JSON.stringify(resposta).includes('senha'), false);
});

test('sem corte semanal o token dura o tempo do módulo; com corte, vence na próxima segunda às 6h', async () => {
    const entrar = async (corteSemanal?: CorteSemanal) => {
        const { servico, jwt } = await criarServico([ATIVO], corteSemanal);
        const resposta = await servico.login({ login: 'maria', senha: 'SenhaCerta#1', ip: '10.0.0.1' });
        return jwt.verifyAsync(resposta.dados!.accessToken);
    };

    const comum = await entrar();
    assert.equal(comum.exp - comum.iat, 8 * 60 * 60);

    const cortado = await entrar({ diaDaSemana: 1, hora: 6, minuto: 0 });
    const vencimento = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(cortado.exp * 1000);
    assert.match(vencimento, /^segunda-feira.*06:00:00$/);
    assert.ok(cortado.exp - cortado.iat <= 7 * 24 * 60 * 60);
});

test('o token de administrador carrega o tipo ADMINISTRADOR', async () => {
    const { servico, jwt } = await criarServico([{ ...ATIVO, tipo: TipoUsuarioEnum.ADMINISTRADOR }]);
    const resposta = await servico.login({ login: 'maria', senha: 'SenhaCerta#1', ip: '10.0.0.1' });
    assert.equal((await jwt.verifyAsync(resposta.dados!.accessToken)).tipo, TipoUsuarioEnum.ADMINISTRADOR);
});

test('senha errada e login inexistente dão a MESMA mensagem de erro', async () => {
    const { servico } = await criarServico([ATIVO]);
    const senhaErrada = await servico.login({ login: 'maria', senha: 'errada', ip: '10.0.0.1' }).catch((erro) => erro);
    const loginInexistente = await servico.login({ login: 'fantasma', senha: 'SenhaCerta#1', ip: '10.0.0.1' }).catch((erro) => erro);

    assert.ok(senhaErrada instanceof BusinessException);
    assert.ok(loginInexistente instanceof BusinessException);
    assert.deepEqual(senhaErrada.getResponse(), loginInexistente.getResponse());
    assert.equal((senhaErrada.getResponse() as { mensagem: string }).mensagem, 'Usuário ou senha incorretos. Confira e tente de novo.');
});

test('usuário inativo não entra, mesmo com a senha certa', async () => {
    const { servico } = await criarServico([{ ...ATIVO, ativo: false }]);
    await assert.rejects(() => servico.login({ login: 'maria', senha: 'SenhaCerta#1', ip: '10.0.0.1' }), (erro: BusinessException) => {
        assert.equal((erro.getResponse() as { mensagem: string }).mensagem, 'Usuário inativo');
        return true;
    });
});

test('usuário inativo com a senha errada recebe a mesma resposta de credencial errada: o login não se revela (task 422)', async () => {
    const { servico } = await criarServico([{ ...ATIVO, ativo: false }]);
    const inativoSenhaErrada = await servico.login({ login: 'maria', senha: 'errada', ip: '10.0.0.1' }).catch((erro) => erro);
    const loginInexistente = await servico.login({ login: 'fantasma', senha: 'errada', ip: '10.0.0.1' }).catch((erro) => erro);

    assert.ok(inativoSenhaErrada instanceof BusinessException);
    assert.deepEqual(inativoSenhaErrada.getResponse(), loginInexistente.getResponse());
    assert.equal((inativoSenhaErrada.getResponse() as { mensagem: string }).mensagem, 'Usuário ou senha incorretos. Confira e tente de novo.');
});

test('login inexistente também roda o bcrypt, contra um hash fixo (task 422)', async (contexto) => {
    const { servico } = await criarServico([ATIVO]);
    const comparar = contexto.mock.method(bcrypt, 'compare');
    assert.equal(await servico.validarCredenciais('fantasma', 'SenhaCerta#1'), null);
    assert.equal(comparar.mock.callCount(), 1);
    assert.match(String(comparar.mock.calls[0].arguments[1]), /^\$2[aby]\$10\$/);
});

test('usuário excluído não entra: o repository não o devolve e o login cai na mensagem de credencial incorreta', async () => {
    const { servico } = await criarServico([]);
    await assert.rejects(() => servico.login({ login: 'maria', senha: 'SenhaCerta#1', ip: '10.0.0.1' }), (erro: BusinessException) => {
        assert.equal((erro.getResponse() as { mensagem: string }).mensagem, 'Usuário ou senha incorretos. Confira e tente de novo.');
        return true;
    });
});

test('validarCredenciais devolve null para senha errada e o usuário para senha certa', async () => {
    const { servico } = await criarServico([ATIVO]);
    assert.equal(await servico.validarCredenciais('maria', 'errada'), null);
    assert.equal((await servico.validarCredenciais('maria', 'SenhaCerta#1'))?.id, 7);
});

test('login: depois de cinco senhas erradas o login fica bloqueado (429) até com a senha certa; login certo antes disso zera a contagem (task 421)', async () => {
    const { servico } = await criarServico([ATIVO]);
    const errar = () => servico.login({ login: 'maria', senha: 'errada', ip: '10.0.0.1' }).catch((erro: unknown) => erro);
    for (let tentativa = 0; tentativa < 4; tentativa++) assert.ok((await errar()) instanceof BusinessException);
    assert.equal((await servico.login({ login: 'maria', senha: 'SenhaCerta#1', ip: '10.0.0.1' })).sucesso, true, 'o login certo zera a contagem');

    for (let tentativa = 0; tentativa < 5; tentativa++) assert.ok((await errar()) instanceof BusinessException);
    const bloqueado = await servico.login({ login: 'maria', senha: 'SenhaCerta#1', ip: '10.0.0.1' }).catch((erro: unknown) => erro);
    assert.ok(bloqueado instanceof TooManyRequestsException, 'a senha certa também é recusada enquanto bloqueado');
    assert.equal((bloqueado as TooManyRequestsException).getStatus(), 429);
});

test('login: o login inexistente também conta, e a resposta é a mesma (não revela quem existe)', async () => {
    const { servico } = await criarServico([ATIVO]);
    for (let tentativa = 0; tentativa < 5; tentativa++) await servico.login({ login: 'fantasma', senha: 'x', ip: '10.0.0.2' }).catch(() => undefined);
    const bloqueado = await servico.login({ login: 'fantasma', senha: 'x', ip: '10.0.0.2' }).catch((erro: unknown) => erro);
    assert.ok(bloqueado instanceof TooManyRequestsException);
});
