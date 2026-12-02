const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(`${__dirname}/popup.js`, 'utf8');
const wait = () => new Promise(resolve => setTimeout(resolve, 10));

function criarTela({total = 1, hostname = 'portalconsultor.dgbtecnologia.com.br'} = {}) {
  let clicksAdicionar = 0;
  const observers = [];
  class Input {
    constructor() { this.tagName = 'INPUT'; this.events = []; this.saved = ''; }
    set value(value) { this.saved = value; }
    get value() { return this.saved; }
    dispatchEvent(event) { this.events.push(event.type); }
  }
  function criarCard(numero) {
    const inputs = [new Input(), new Input()];
    const projeto = {textContent: 'Projeto livre', click() { throw Error('Nao selecionar projeto'); }};
    const label = {textContent: 'Projeto *', parentElement: {querySelector: () => projeto}};
    const lixeira = {querySelector: selector => selector === 'svg[class*="trash"]' ? {} : null};
    lixeira.closest = () => lixeira;
    const card = {querySelectorAll: selector => selector === 'label' ? [label] : inputs,
      contains: elemento => elemento === lixeira};
    const badge = {className: 'rounded-full', textContent: String(numero), closest: () => card};
    return {inputs, projeto, badge, lixeira};
  }
  const periodos = Array.from({length: total}, (_, i) => criarCard(i + 1));
  const adicionar = {textContent: 'Adicionar Período', click() { clicksAdicionar++; periodos.push(criarCard(2)); }};
  const salvar = {textContent: 'Salvar OS', click() { throw Error('NAO SALVAR OS'); }};
  const cliques = new Set();
  const document = {
    body: {},
    addEventListener(tipo, callback) { if (tipo === 'click') cliques.add(callback); },
    removeEventListener(tipo, callback) { if (tipo === 'click') cliques.delete(callback); },
    querySelectorAll(selector) {
      if (selector === 'div') return periodos.map(p => p.badge);
      if (selector === 'button') return [salvar, adicionar];
      if (selector === 'label') throw Error('Nao selecionar cliente');
      return [];
    }
  };
  const context = vm.createContext({document, window: {}, location: {hostname, pathname: '/work-orders'},
    HTMLInputElement: Input, HTMLTextAreaElement: Input,
    Event: class {constructor(type) {this.type = type;}},
    MutationObserver: class {
      constructor(callback) { this.callback = callback; this.active = true; observers.push(this); }
      observe() {} disconnect() { this.active = false; }
    },
    setTimeout(callback) { return setTimeout(callback, 0); }, clearTimeout
  });
  vm.runInContext(source, context);
  const retorno = {executar: context.preencherOrdemServico,
    // Mesmo formato que o popup injeta na pagina.
    preencher: configuracao => context.preencherOrdemServico(
      {...configuracao, horarios: context.horariosDaJornada(configuracao)}),
    horariosDaJornada: context.horariosDaJornada, periodos, observers,
    get clicksAdicionar() {return clicksAdicionar;},
    mutate() { observers.filter(o => o.active).forEach(o => o.callback()); },
    get ouvintesClique() { return cliques.size; },
    // Simula o portal: o clique na lixeira remove o card e renumera os restantes.
    remover(indice) {
      const removido = tela.periodos[indice];
      cliques.forEach(callback => callback({target: removido.lixeira}));
      tela.periodos.splice(indice, 1);
      tela.periodos.forEach((p, i) => { p.badge.textContent = String(i + 1); });
      tela.mutate();
    }
  };
  const tela = retorno;
  return retorno;
}

test('cria dois periodos sem selecionar cliente/projeto nem salvar OS', async () => {
  const tela = criarTela();
  assert.equal((await tela.executar({jornada:'9'})).ok, true);
  assert.equal(tela.periodos.length, 2);
  assert.deepEqual(tela.periodos.map(p => p.inputs.map(i => i.value)), [['08:00','12:00'],['13:00','18:00']]);
  await tela.executar({jornada:'8'});
  assert.equal(tela.clicksAdicionar, 1);
  assert.equal(tela.periodos[1].inputs[1].value, '17:00');
  assert.equal(tela.observers.filter(o => o.active).length, 1);
});

test('reaplica horarios apos troca de projeto e reset tardio em cada periodo', async () => {
  const tela = criarTela({total:2});
  await tela.executar({jornada:'8'});
  for (const p of tela.periodos) {
    p.projeto.textContent = 'Outro projeto';
    p.inputs.forEach(i => {i.value = '';});
    tela.mutate(); await wait();
  }
  assert.deepEqual(tela.periodos.map(p => p.inputs.map(i => i.value)), [['08:00','12:00'],['13:00','17:00']]);
  tela.periodos[1].inputs.forEach(i => {i.value = '';});
  tela.mutate(); await wait();
  assert.equal(tela.periodos[1].inputs[0].value,'13:00');
});

test('preserva horarios manuais preenchidos em mutacoes sem troca de projeto', async () => {
  const tela = criarTela({total:3});
  tela.periodos[2].inputs[0].value = '19:00';
  await tela.executar({jornada:'9'});
  tela.periodos[0].inputs[0].value = '09:00';
  tela.mutate(); await wait();
  assert.equal(tela.periodos[0].inputs[0].value, '09:00');
  assert.equal(tela.periodos[2].inputs[0].value, '19:00');
});

test('recria segundo periodo se mudanca de cliente reinicializar os cards', async () => {
  const tela = criarTela();
  await tela.executar({jornada:'9'});
  tela.periodos.pop();
  tela.periodos[0].inputs.forEach(i => {i.value = '';});
  tela.mutate(); await wait();
  assert.equal(tela.periodos.length, 2);
  assert.equal(tela.periodos[1].inputs[1].value, '18:00');
});

test('nao recria periodo removido pela lixeira apos preencher', async () => {
  const tela = criarTela();
  await tela.executar({jornada:'9'});
  tela.remover(1); await wait();
  assert.equal(tela.periodos.length, 1);
  assert.equal(tela.clicksAdicionar, 1);
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['08:00','12:00']);
});

test('nao sobrescreve o periodo restante renumerado apos remover o primeiro', async () => {
  const tela = criarTela();
  await tela.executar({jornada:'8'});
  tela.remover(0); await wait();
  assert.equal(tela.periodos.length, 1);
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['13:00','17:00']);
  tela.periodos[0].projeto.textContent = 'Outro projeto';
  tela.periodos[0].inputs.forEach(i => {i.value = '';});
  tela.mutate(); await wait();
  assert.equal(tela.periodos.length, 1);
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['08:00','12:00']);
});

test('nova execucao volta a criar os dois periodos e troca o ouvinte de clique', async () => {
  const tela = criarTela();
  await tela.executar({jornada:'9'});
  tela.remover(1); await wait();
  await tela.executar({jornada:'9'});
  assert.equal(tela.periodos.length, 2);
  assert.equal(tela.ouvintesClique, 1);
});

test('calcula horarios do dia inteiro, da manha e da tarde', () => {
  const {horariosDaJornada} = criarTela();
  const json = valor => JSON.parse(JSON.stringify(valor));
  assert.deepEqual(json(horariosDaJornada({jornada:'9', periodo:'dia'})), {1:['08:00','12:00'], 2:['13:00','18:00']});
  assert.deepEqual(json(horariosDaJornada({jornada:'8', periodo:'manha'})), {1:['08:00','12:00']});
  assert.deepEqual(json(horariosDaJornada({jornada:'8', periodo:'tarde'})), {1:['13:00','17:00']});
  assert.deepEqual(json(horariosDaJornada({jornada:'9'})), {1:['08:00','12:00'], 2:['13:00','18:00']});
});

test('so a manha preenche um periodo sem adicionar o segundo', async () => {
  const tela = criarTela();
  const resultado = await tela.preencher({jornada:'9', periodo:'manha'});
  assert.equal(resultado.ok, true);
  assert.match(resultado.mensagem, /Período 1 preenchido \(08:00–12:00\)/);
  assert.equal(tela.clicksAdicionar, 0);
  assert.deepEqual(tela.periodos.map(p => p.inputs.map(i => i.value)), [['08:00','12:00']]);
  tela.mutate(); await wait();
  assert.equal(tela.periodos.length, 1);
});

test('so a tarde usa o periodo 1 e reaplica apos troca de cliente e projeto', async () => {
  const tela = criarTela();
  await tela.preencher({jornada:'8', periodo:'tarde'});
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['13:00','17:00']);
  tela.periodos[0].projeto.textContent = 'Projeto de outro cliente';
  tela.periodos[0].inputs.forEach(i => {i.value = '';});
  tela.mutate(); await wait();
  assert.equal(tela.clicksAdicionar, 0);
  assert.deepEqual(tela.periodos.map(p => p.inputs.map(i => i.value)), [['13:00','17:00']]);
});

test('meio periodo avisa sobre periodos extras e nao os altera', async () => {
  const tela = criarTela({total:2});
  tela.periodos[1].inputs[0].value = '14:00';
  const resultado = await tela.preencher({jornada:'9', periodo:'manha'});
  assert.match(resultado.mensagem, /1 período\(s\) a mais/);
  assert.equal(tela.periodos[1].inputs[0].value, '14:00');
  assert.equal(tela.periodos[1].inputs[1].value, '');
});

test('troca de dia inteiro para meio periodo nao recria o segundo periodo', async () => {
  const tela = criarTela();
  await tela.preencher({jornada:'9', periodo:'dia'});
  tela.periodos.pop();
  await tela.preencher({jornada:'9', periodo:'tarde'});
  tela.mutate(); await wait();
  assert.equal(tela.periodos.length, 1);
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['13:00','18:00']);
});

test('nao age fora do portal ou sem formulario de periodos', async () => {
  const fora = criarTela({hostname:'outro.example'});
  assert.equal((await fora.executar({})).encontrouTela, false);
  assert.equal(fora.clicksAdicionar, 0);
  const semTela = criarTela({total:0});
  assert.equal((await semTela.executar({})).encontrouTela, false);
  assert.equal(semTela.clicksAdicionar, 0);
});
