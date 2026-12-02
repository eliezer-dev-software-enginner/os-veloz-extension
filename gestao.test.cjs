const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(`${__dirname}/gestao.js`, 'utf8');
const wait = (ms = 80) => new Promise(resolve => setTimeout(resolve, ms));

function hojeLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function criarPortal({ ateHoje = false, pathname = '/search' } = {}) {
  class Input {
    constructor(rotulo, valor) {
      this.type = 'date';
      this.saved = valor;
      this.events = [];
      this.parentElement = { querySelector: () => ({ textContent: rotulo }) };
    }
    set value(valor) { this.saved = valor; }
    get value() { return this.saved; }
    dispatchEvent(evento) { this.events.push(evento.type); }
  }
  const tela = { inputs: [new Input('De', '2026-12-01'), new Input('Até', '2026-12-31')] };
  const observers = [];
  const cliques = [];
  const ouvintesStorage = [];
  const dados = { ateHoje };
  const limpar = { textContent: 'Limpar' };
  limpar.closest = () => limpar;
  const pesquisar = { textContent: 'Pesquisar', click() { throw Error('Nao pesquisar automaticamente'); } };
  pesquisar.closest = () => pesquisar;
  const context = vm.createContext({
    location: { pathname },
    HTMLInputElement: Input,
    Event: class { constructor(type) { this.type = type; } },
    setTimeout,
    MutationObserver: class { constructor(callback) { observers.push(callback); } observe() {} },
    document: {
      documentElement: {},
      addEventListener(tipo, callback) { if (tipo === 'click') cliques.push(callback); },
      querySelectorAll: seletor => seletor === 'input[type="date"]' ? tela.inputs : []
    },
    chrome: { storage: {
      local: { get: async padrao => ({ ...padrao, ...dados }) },
      onChanged: { addListener: callback => ouvintesStorage.push(callback) }
    } }
  });
  vm.runInContext(source, context);
  return Object.assign(tela, {
    ate: () => tela.inputs[1],
    mutate: () => observers.forEach(callback => callback()),
    clicar: alvo => cliques.forEach(callback => callback({ target: alvo })),
    limpar, pesquisar, Input,
    alternar(valor) {
      dados.ateHoje = valor;
      ouvintesStorage.forEach(callback => callback({ ateHoje: { newValue: valor } }, 'local'));
    }
  });
}

test('desligada por padrao: mantem o filtro do portal', async () => {
  const portal = criarPortal();
  await wait();
  portal.mutate();
  assert.equal(portal.ate().value, '2026-12-31');
  assert.deepEqual(portal.ate().events, []);
});

test('ligada: usa a data de hoje em Ate sem alterar De nem pesquisar', async () => {
  const portal = criarPortal({ ateHoje: true });
  await wait();
  assert.equal(portal.ate().value, hojeLocal());
  assert.deepEqual(portal.ate().events, ['input', 'change']);
  assert.equal(portal.inputs[0].value, '2026-12-01');
});

test('preserva data escolhida manualmente e reaplica depois de Limpar', async () => {
  const portal = criarPortal({ ateHoje: true });
  await wait();
  portal.ate().value = '2026-12-15';
  portal.mutate();
  assert.equal(portal.ate().value, '2026-12-15');
  portal.clicar(portal.pesquisar);
  await wait();
  assert.equal(portal.ate().value, '2026-12-15');
  portal.ate().value = '2026-12-31';
  portal.clicar(portal.limpar);
  await wait();
  assert.equal(portal.ate().value, hojeLocal());
});

test('aplica em um filtro recriado ao voltar para a pagina', async () => {
  const portal = criarPortal({ ateHoje: true });
  await wait();
  portal.inputs[1] = new portal.Input('Até', '2026-12-31');
  portal.mutate();
  assert.equal(portal.ate().value, hojeLocal());
});

test('ligar a opcao com a pagina aberta aplica na hora; desligar nao mexe', async () => {
  const portal = criarPortal();
  await wait();
  portal.alternar(true);
  assert.equal(portal.ate().value, hojeLocal());
  portal.alternar(false);
  portal.clicar(portal.limpar);
  portal.ate().value = '2026-12-31';
  await wait();
  assert.equal(portal.ate().value, '2026-12-31');
});

test('nao age fora da Gestao de OS', async () => {
  const portal = criarPortal({ ateHoje: true, pathname: '/work-orders' });
  await wait();
  portal.mutate();
  assert.equal(portal.ate().value, '2026-12-31');
});
