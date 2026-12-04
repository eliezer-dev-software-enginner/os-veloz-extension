const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(`${__dirname}/confirmacao.js`, 'utf8');
const wait = () => new Promise(resolve => setTimeout(resolve, 20));

function criarPortal({ confirmarSalvar = false } = {}) {
  let agora = 1_000_000;
  const observers = [];
  const ouvintes = { click: [], submit: [] };
  const ouvintesStorage = [];
  const dados = { confirmarSalvar };
  const botoes = [];
  const criarBotao = texto => {
    const botao = { textContent: texto, disabled: false, cliques: 0, click() { botao.cliques++; } };
    botao.closest = () => botao;
    return botao;
  };
  const salvarOs = criarBotao('Salvar OS');
  const cancelar = criarBotao('Cancelar');
  botoes.push(salvarOs, cancelar);
  const context = vm.createContext({
    Date: { now: () => agora },
    MutationObserver: class { constructor(callback) { observers.push(callback); } observe() {} },
    document: {
      documentElement: {},
      addEventListener(tipo, callback) { ouvintes[tipo]?.push(callback); },
      querySelectorAll: seletor => seletor === 'button' ? botoes : []
    },
    chrome: { storage: {
      local: { get: async padrao => ({ ...padrao, ...dados }) },
      onChanged: { addListener: callback => ouvintesStorage.push(callback) }
    } }
  });
  vm.runInContext(source, context);
  return {
    salvarOs,
    // Clique do usuario (isTrusted) ou de script (isTrusted = false).
    clicar(botao, { real = true } = {}) {
      ouvintes.click.forEach(callback => callback({ type: 'click', isTrusted: real, target: botao }));
    },
    enviarComEnter() {
      ouvintes.submit.forEach(callback => callback({ type: 'submit', isTrusted: true, target: {} }));
    },
    // Mostra o aviso do portal; um aviso anterior ja foi fechado.
    mostrarAviso(texto = '  Salvar   mesmo assim ') {
      botoes.splice(2);
      const botao = criarBotao(texto);
      botoes.push(botao);
      observers.forEach(callback => callback());
      return botao;
    },
    avancar(ms) { agora += ms; },
    alternar(valor) {
      dados.confirmarSalvar = valor;
      ouvintesStorage.forEach(callback => callback({ confirmarSalvar: { newValue: valor } }, 'local'));
    }
  };
}

test('desligado por padrao: nao confirma o aviso', async () => {
  const portal = criarPortal();
  await wait();
  portal.clicar(portal.salvarOs);
  assert.equal(portal.mostrarAviso().cliques, 0);
});

test('ligado: confirma o aviso que aparece apos o clique do usuario em Salvar', async () => {
  const portal = criarPortal({ confirmarSalvar: true });
  await wait();
  portal.clicar(portal.salvarOs);
  portal.avancar(1500);
  const aviso = portal.mostrarAviso();
  assert.equal(aviso.cliques, 1);
  assert.equal(portal.salvarOs.cliques, 0, 'nao clica em Salvar OS');
});

test('confirma no maximo um aviso por clique em Salvar', async () => {
  const portal = criarPortal({ confirmarSalvar: true });
  await wait();
  portal.clicar(portal.salvarOs);
  const primeiro = portal.mostrarAviso();
  const segundo = portal.mostrarAviso();
  assert.equal(primeiro.cliques + segundo.cliques, 1);
});

test('nao confirma aviso sem clique do usuario, com clique de script ou fora do prazo', async () => {
  const portal = criarPortal({ confirmarSalvar: true });
  await wait();
  assert.equal(portal.mostrarAviso().cliques, 0, 'sem clique em Salvar');
  portal.clicar(portal.salvarOs, { real: false });
  assert.equal(portal.mostrarAviso().cliques, 0, 'clique sintetico');
  portal.clicar(portal.salvarOs);
  portal.avancar(10001);
  assert.equal(portal.mostrarAviso().cliques, 0, 'depois de 10 s');
});

test('outros botoes nao armam a confirmacao; Enter no formulario arma', async () => {
  const portal = criarPortal({ confirmarSalvar: true });
  await wait();
  portal.clicar({ textContent: 'Cancelar', closest() { return this; } });
  assert.equal(portal.mostrarAviso().cliques, 0);
  portal.enviarComEnter();
  assert.equal(portal.mostrarAviso().cliques, 1);
});

test('desligar a opcao desarma uma confirmacao pendente; ligar com a pagina aberta funciona', async () => {
  const portal = criarPortal({ confirmarSalvar: true });
  await wait();
  portal.clicar(portal.salvarOs);
  portal.alternar(false);
  assert.equal(portal.mostrarAviso().cliques, 0);
  portal.alternar(true);
  portal.clicar(portal.salvarOs);
  assert.equal(portal.mostrarAviso().cliques, 1);
});
