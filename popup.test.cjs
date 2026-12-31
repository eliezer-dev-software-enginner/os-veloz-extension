const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(`${__dirname}/popup.js`, 'utf8');
const wait = () => new Promise(resolve => setTimeout(resolve, 10));

function criarTela({total = 1, hostname = 'portalconsultor.dgbtecnologia.com.br', catalogo = null} = {}) {
  let clicksAdicionar = 0;
  // Com catalogo, simula os combos de cliente/projeto do portal; sem ele, abri-los e erro.
  let abertas = [];
  const cliente = {textContent: '', click() {
    if (!catalogo) throw Error('Nao selecionar cliente');
    abertas = Object.keys(catalogo).map(nome => ({textContent: nome, click() {
      abertas = [];
      if (cliente.textContent === nome) return;
      cliente.textContent = nome;
      // Como no portal: trocar o cliente recria um unico periodo vazio.
      periodos.splice(0, periodos.length, criarCard(1));
    }}));
  }};
  const clienteLabel = {textContent: 'Cliente *', parentElement: {querySelector: () => cliente}};
  // Seletor Data da OS: combo Radix com um select oculto que guarda o valor.
  const opcoesData = [
    {value: '2026-12-04', textContent: 'Hoje (04/12/2026)'},
    {value: '2026-12-03', textContent: 'Ontem (03/12/2026)'}
  ];
  const dataSelect = {value: '2026-12-04', options: opcoesData};
  const dataBotao = {textContent: 'Hoje (04/12/2026)', cliques: 0, click() {
    dataBotao.cliques++;
    abertas = opcoesData.map(opcao => ({textContent: opcao.textContent, click() {
      abertas = [];
      dataSelect.value = opcao.value;
      dataBotao.textContent = opcao.textContent;
    }}));
  }};
  const dataLabel = {textContent: 'Data da OS *', parentElement: {
    querySelector: seletor => seletor === 'select' ? dataSelect : dataBotao}};
  const observers = [];
  class Input {
    constructor() { this.tagName = 'INPUT'; this.events = []; this.saved = ''; }
    set value(value) { this.saved = value; }
    get value() { return this.saved; }
    dispatchEvent(event) { this.events.push(event.type); }
  }
  function criarCard(numero) {
    const inputs = [new Input(), new Input()];
    const projeto = {textContent: catalogo ? '' : 'Projeto livre', click() {
      if (!catalogo) throw Error('Nao selecionar projeto');
      abertas = (catalogo[cliente.textContent] || []).map(nome => ({textContent: nome, click() {
        abertas = [];
        projeto.textContent = nome;
        inputs.forEach(input => { input.value = ''; });
      }}));
    }};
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
  const envios = new Set();
  const document = {
    body: {},
    addEventListener(tipo, callback) {
      if (tipo === 'click') cliques.add(callback);
      if (tipo === 'submit') envios.add(callback);
    },
    removeEventListener(tipo, callback) {
      if (tipo === 'click') cliques.delete(callback);
      if (tipo === 'submit') envios.delete(callback);
    },
    dispatchEvent(evento) { if (evento.key === 'Escape') abertas = []; },
    querySelectorAll(selector) {
      if (selector === 'div') return periodos.map(p => p.badge);
      if (selector === 'button') return [salvar, adicionar];
      if (selector === 'label') {
        if (!catalogo) throw Error('Nao selecionar cliente');
        return [dataLabel, clienteLabel];
      }
      if (selector === '[role="option"]') return abertas;
      return [];
    }
  };
  const context = vm.createContext({document, window: {}, location: {hostname, pathname: '/work-orders'},
    HTMLInputElement: Input, HTMLTextAreaElement: Input,
    Event: class {constructor(type) {this.type = type;}},
    KeyboardEvent: class {constructor(type, init) {this.type = type; Object.assign(this, init);}},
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
    horariosDaJornada: context.horariosDaJornada,
    cliente,
    get abertas() { return abertas; },
    lerProjetos: context.lerProjetosDoPortal,
    contexto: context, periodos, observers,
    get clicksAdicionar() {return clicksAdicionar;},
    mutate() { observers.filter(o => o.active).forEach(o => o.callback()); },
    get ouvintesClique() { return cliques.size; },
    get ouvintesEnvio() { return envios.size; },
    dataSelect, dataBotao,
    escolherData(valor) {
      const opcao = opcoesData.find(item => item.value === valor);
      dataSelect.value = valor;
      dataBotao.textContent = opcao.textContent;
    },
    // Simula Salvar OS: o portal recebe o submit e depois volta a data para Hoje.
    salvar({resetar = true} = {}) {
      envios.forEach(callback => callback({type: 'submit'}));
      if (resetar) {
        retorno.escolherData('2026-12-04');
        periodos.splice(0, periodos.length, criarCard(1));
      }
      retorno.mutate();
    },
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
  assert.deepEqual(tela.periodos.map(p => p.inputs.map(i => i.value)), [['09:00','12:00'],['13:00','18:00']]);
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
  assert.deepEqual(tela.periodos.map(p => p.inputs.map(i => i.value)), [['09:00','12:00'],['13:00','17:00']]);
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
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['09:00','12:00']);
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
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['09:00','12:00']);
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
  assert.deepEqual(json(horariosDaJornada({jornada:'9', periodo:'dia'})), {1:['09:00','12:00'], 2:['13:00','18:00']});
  assert.deepEqual(json(horariosDaJornada({jornada:'8', periodo:'manha'})), {1:['09:00','12:00']});
  assert.deepEqual(json(horariosDaJornada({jornada:'8', periodo:'tarde'})), {1:['13:00','17:00']});
  assert.deepEqual(json(horariosDaJornada({jornada:'9'})), {1:['09:00','12:00'], 2:['13:00','18:00']});
});

test('inicio e fim parametrizados definem manha, tarde e horas extras', () => {
  const {horariosDaJornada} = criarTela();
  const json = valor => JSON.parse(JSON.stringify(valor));
  assert.deepEqual(json(horariosDaJornada({inicio:'08:30', fim:'17:45', periodo:'dia'})),
    {1:['08:30','12:00'], 2:['13:00','17:45']});
  assert.deepEqual(json(horariosDaJornada({inicio:'07:00', periodo:'manha'})), {1:['07:00','12:00']});
  assert.deepEqual(json(horariosDaJornada({fim:'17:30', periodo:'tarde', horasExtras: 2})), {1:['17:30','19:30']});
  assert.deepEqual(json(horariosDaJornada({fim:'22:30', horasExtras: 3})), {1:['22:30','23:59']}, 'nao passa da meia-noite');
  // O fim salvo vale mais que a jornada antiga; valores invalidos voltam ao padrao.
  assert.deepEqual(json(horariosDaJornada({jornada:'8', fim:'18:00', periodo:'tarde'})), {1:['13:00','18:00']});
  assert.deepEqual(json(horariosDaJornada({inicio:'12:30', fim:'12:00', periodo:'dia'})),
    {1:['09:00','12:00'], 2:['13:00','18:00']});
});

test('horas extras comecam no fim da jornada e duram de 1 a 3 horas', () => {
  const {horariosDaJornada, contexto} = criarTela();
  const json = valor => JSON.parse(JSON.stringify(valor));
  assert.deepEqual(json(horariosDaJornada({jornada:'8', periodo:'dia', horasExtras: 1})), {1:['17:00','18:00']});
  assert.deepEqual(json(horariosDaJornada({jornada:'8', periodo:'manha', horasExtras: 3})), {1:['17:00','20:00']});
  assert.deepEqual(json(horariosDaJornada({jornada:'9', periodo:'tarde', horasExtras: 2})), {1:['18:00','20:00']});
  assert.deepEqual(json(horariosDaJornada({jornada:'8', periodo:'manha', horasExtras: 4})), {1:['09:00','12:00']},
    'fora de 1 a 3 vale o turno');
  for (const nome of ['HORAS EXTRAS', 'Horas extras', 'Hora extra', 'Hora-extra']) {
    assert.equal(contexto.ehHorasExtras({nome}), true, nome);
  }
  for (const nome of ['DEMANDAS INTERNAS', 'HORAS EXTRASORDINARIAS', '']) {
    assert.equal(contexto.ehHorasExtras({nome}), false, nome);
  }
});

test('preenche um periodo de horas extras com o projeto escolhido', async () => {
  const tela = criarTela({catalogo: CATALOGO});
  const horarios = tela.horariosDaJornada({jornada:'8', periodo:'dia', horasExtras: 1});
  const resultado = await tela.contexto.preencherOrdemServico({jornada:'8', periodo:'dia', intervalo: 50, horarios,
    selecao: {cliente: 'DGB INTERNO', projeto: 'HORAS EXTRAS'}});
  assert.equal(resultado.ok, true, resultado.mensagem);
  assert.match(resultado.mensagem, /Período 1 preenchido \(17:00–18:00\)/);
  assert.equal(tela.periodos.length, 1);
  assert.equal(tela.periodos[0].projeto.textContent, 'HORAS EXTRAS');
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['17:00','18:00']);
});

test('so a manha preenche um periodo sem adicionar o segundo', async () => {
  const tela = criarTela();
  const resultado = await tela.preencher({jornada:'9', periodo:'manha'});
  assert.equal(resultado.ok, true);
  assert.match(resultado.mensagem, /Período 1 preenchido \(09:00–12:00\)/);
  assert.equal(tela.clicksAdicionar, 0);
  assert.deepEqual(tela.periodos.map(p => p.inputs.map(i => i.value)), [['09:00','12:00']]);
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

const CATALOGO = {
  'DGB INTERNO': ['DEMANDAS INTERNAS', 'HORAS EXTRAS'],
  'HUGHES TELECOMUNICACOES DO BRASIL LTDA': ['FLU004 - IPASS', 'PORTAL FATURAMENTO -IPASS']
};

test('escolhe cliente e projeto antes de preencher so a manha', async () => {
  const tela = criarTela({catalogo: CATALOGO});
  const resultado = await tela.preencher({jornada:'9', periodo:'manha',
    selecao: {cliente: 'DGB INTERNO', projeto: 'HORAS EXTRAS'}});
  assert.equal(resultado.ok, true, resultado.mensagem);
  assert.match(resultado.mensagem, /DGB INTERNO \/ HORAS EXTRAS/);
  assert.equal(tela.cliente.textContent, 'DGB INTERNO');
  assert.equal(tela.periodos.length, 1);
  assert.equal(tela.periodos[0].projeto.textContent, 'HORAS EXTRAS');
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['09:00','12:00']);
});

test('troca de cliente na tarde recria o periodo e escolhe o novo projeto', async () => {
  const tela = criarTela({catalogo: CATALOGO});
  await tela.preencher({jornada:'9', periodo:'manha', selecao: {cliente: 'DGB INTERNO', projeto: 'DEMANDAS INTERNAS'}});
  const resultado = await tela.preencher({jornada:'8', periodo:'tarde',
    selecao: {cliente: 'HUGHES TELECOMUNICACOES DO BRASIL LTDA', projeto: 'PORTAL FATURAMENTO -IPASS'}});
  assert.equal(resultado.ok, true, resultado.mensagem);
  assert.equal(tela.periodos.length, 1);
  assert.equal(tela.periodos[0].projeto.textContent, 'PORTAL FATURAMENTO -IPASS');
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['13:00','17:00']);
});

test('dia inteiro usa o mesmo projeto nos dois periodos', async () => {
  const tela = criarTela({catalogo: CATALOGO});
  const resultado = await tela.preencher({jornada:'9', periodo:'dia',
    selecao: {cliente: 'HUGHES TELECOMUNICACOES DO BRASIL LTDA', projeto: 'FLU004 - IPASS'}});
  assert.equal(resultado.ok, true, resultado.mensagem);
  assert.deepEqual(tela.periodos.map(p => p.projeto.textContent), ['FLU004 - IPASS', 'FLU004 - IPASS']);
  assert.deepEqual(tela.periodos.map(p => p.inputs.map(i => i.value)), [['09:00','12:00'],['13:00','18:00']]);
});

test('projeto indisponivel para o cliente interrompe sem preencher e fecha a lista', async () => {
  const tela = criarTela({catalogo: CATALOGO});
  const resultado = await tela.preencher({jornada:'9', periodo:'manha', intervalo: 50,
    selecao: {cliente: 'DGB INTERNO', projeto: 'PROJETO REMOVIDO'}});
  assert.equal(resultado.ok, false);
  assert.match(resultado.mensagem, /não está disponível para DGB INTERNO/);
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['','']);
  assert.equal(tela.abertas.length, 0);
});

test('erro na escolha encerra o acompanhamento da execucao anterior', async () => {
  const tela = criarTela({catalogo: CATALOGO});
  await tela.preencher({jornada:'9', periodo:'dia', intervalo: 50,
    selecao: {cliente: 'HUGHES TELECOMUNICACOES DO BRASIL LTDA', projeto: 'FLU004 - IPASS'}});
  const resultado = await tela.preencher({jornada:'9', periodo:'manha', intervalo: 50,
    selecao: {cliente: 'DGB INTERNO', projeto: 'PROJETO REMOVIDO'}});
  assert.equal(resultado.ok, false);
  assert.equal(tela.observers.filter(o => o.active).length, 0);
  tela.mutate(); await wait();
  assert.equal(tela.periodos.length, 1);
  assert.deepEqual(tela.periodos[0].inputs.map(i => i.value), ['','']);
});

test('depois de salvar, seleciona de novo a data escolhida no envio', async () => {
  const tela = criarTela({catalogo: CATALOGO});
  tela.escolherData('2026-12-03');
  await tela.preencher({jornada:'9', periodo:'manha', intervalo: 50,
    selecao: {cliente: 'DGB INTERNO', projeto: 'HORAS EXTRAS'}});
  const cliquesAntes = tela.dataBotao.cliques;
  tela.salvar();
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(tela.dataSelect.value, '2026-12-03');
  assert.equal(tela.dataBotao.textContent, 'Ontem (03/12/2026)');
  assert.equal(tela.dataBotao.cliques, cliquesAntes + 1);
  assert.equal(tela.abertas.length, 0);
});

test('nao mexe na data sem envio, nem quando o envio nao reseta o formulario', async () => {
  const tela = criarTela({catalogo: CATALOGO});
  tela.escolherData('2026-12-03');
  await tela.preencher({jornada:'9', periodo:'manha', intervalo: 50,
    selecao: {cliente: 'DGB INTERNO', projeto: 'HORAS EXTRAS'}});
  tela.escolherData('2026-12-04');
  tela.mutate();
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(tela.dataSelect.value, '2026-12-04', 'troca manual sem envio e mantida');
  tela.salvar({resetar: false});
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(tela.dataSelect.value, '2026-12-04');
  assert.equal(tela.dataBotao.cliques, 0);
});

test('nova execucao troca o ouvinte de envio', async () => {
  const tela = criarTela({catalogo: CATALOGO});
  await tela.preencher({jornada:'9', periodo:'manha', intervalo: 50});
  await tela.preencher({jornada:'9', periodo:'tarde', intervalo: 50});
  assert.equal(tela.ouvintesEnvio, 1);
});

test('le projetos alocados ao analista com nomes de cliente, so por GET', async () => {
  const tela = criarTela();
  const chamadas = [];
  const respostas = {
    '/api/auth/user': {analyst: {id: 29}},
    '/api/analysts/29/projects': [{projectId: 46}, {projectId: 95}, {projectId: 36}, {projectId: 999}],
    '/api/projects': [
      {project: {id: 36, name: 'DEMANDAS INTERNAS', clientId: 8, isActive: true}},
      {project: {id: 46, name: 'HORAS EXTRAS', clientId: 8, isActive: true}},
      {project: {id: 95, name: 'PORTAL FATURAMENTO -IPASS', clientId: 1, isActive: true}},
      {project: {id: 70, name: 'OUTRO ANALISTA', clientId: 1, isActive: true}}
    ],
    '/api/clients': [{id: 8, name: 'DGB INTERNO'}, {id: 1, name: 'HUGHES TELECOMUNICACOES DO BRASIL LTDA'}]
  };
  tela.contexto.fetch = async (url, opcoes = {}) => {
    chamadas.push([url, opcoes.method || 'GET']);
    return {ok: true, status: 200, json: async () => respostas[url]};
  };
  const resultado = await tela.lerProjetos();
  assert.equal(resultado.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(resultado.projetos)), [
    {id: 36, nome: 'DEMANDAS INTERNAS', clienteId: 8, cliente: 'DGB INTERNO'},
    {id: 46, nome: 'HORAS EXTRAS', clienteId: 8, cliente: 'DGB INTERNO'},
    {id: 95, nome: 'PORTAL FATURAMENTO -IPASS', clienteId: 1, cliente: 'HUGHES TELECOMUNICACOES DO BRASIL LTDA'}
  ]);
  assert.ok(chamadas.every(([, metodo]) => metodo === 'GET'));
  tela.contexto.fetch = async () => ({ok: false, status: 401, json: async () => ({})});
  assert.match((await tela.lerProjetos()).mensagem, /Faça login/);
});

test('nao age fora do portal ou sem formulario de periodos', async () => {
  const fora = criarTela({hostname:'outro.example'});
  assert.equal((await fora.executar({})).encontrouTela, false);
  assert.equal(fora.clicksAdicionar, 0);
  const semTela = criarTela({total:0});
  assert.equal((await semTela.executar({})).encontrouTela, false);
  assert.equal(semTela.clicksAdicionar, 0);
});

test('reserva tira 2 horas do dia inteiro e da tarde, sem mudar manha nem horas extras', () => {
  const {horariosDaJornada, contexto} = criarTela();
  const json = valor => JSON.parse(JSON.stringify(valor));
  const calcular = extra => json(horariosDaJornada({inicio:'08:30', fim:'17:30', reservarFinal:true, ...extra}));
  assert.deepEqual(calcular({periodo:'dia'}), {1:['08:30','12:00'], 2:['13:00','15:30']});
  assert.deepEqual(calcular({periodo:'tarde'}), {1:['13:00','15:30']});
  assert.deepEqual(calcular({periodo:'manha'}), {1:['08:30','12:00']});
  assert.deepEqual(calcular({periodo:'dia', horasExtras:1}), {1:['17:30','18:30']});
  assert.deepEqual(json(contexto.faixaReservada({fim:'17:30'})), ['15:30','17:30']);
  assert.equal(contexto.faixaReservada({fim:'15:00'}), null);
});

test('salva o dia e preenche a reserva em um periodo na OS seguinte, com o mesmo cliente ou outro', async () => {
  for (const [cliente, projeto] of [['HUGHES', 'IPASS'], ['DGB', 'INTERNAS']]) {
    const tela = criarTela({catalogo: {HUGHES: ['FLU004', 'IPASS'], DGB: ['INTERNAS']}});
    await tela.preencher({periodo:'dia', reservarFinal:true, reservaPendente:true,
      selecao:{cliente:'HUGHES', projeto:'FLU004'}});
    assert.deepEqual(tela.periodos.map(p => p.inputs.map(i => i.value)), [['09:00','12:00'],['13:00','16:00']]);
    tela.salvar({resetar: false});
    tela.periodos.splice(1);
    tela.periodos[0].inputs.forEach(i => {i.value = '';});
    tela.mutate(); await wait();
    assert.equal(tela.periodos.length, 1, 'o segundo periodo nao volta depois do envio');
    const resultado = await tela.executar({horarios:{1:['16:00','18:00']}, selecao:{cliente, projeto}});
    assert.equal(resultado.ok, true);
    assert.equal(tela.cliente.textContent, cliente);
    assert.deepEqual(tela.periodos.map(p => [p.projeto.textContent, ...p.inputs.map(i => i.value)]),
      [[projeto, '16:00', '18:00']]);
  }
});

test('divide cada faixa ao meio, arredondando o meio para baixo', () => {
  const {contexto} = criarTela();
  const json = valor => JSON.parse(JSON.stringify(valor));
  assert.deepEqual(json(contexto.metadesDosHorarios({1:['09:00','12:00'], 2:['13:00','18:00']})),
    {primeira:{1:['09:00','10:30'], 2:['13:00','15:30']}, segunda:{1:['10:30','12:00'], 2:['15:30','18:00']}});
  assert.deepEqual(json(contexto.metadesDosHorarios({1:['13:00','17:59']})),
    {primeira:{1:['13:00','15:29']}, segunda:{1:['15:29','17:59']}});
});

test('salva a primeira metade e preenche a segunda na OS seguinte, com outro cliente', async () => {
  const tela = criarTela({catalogo: {HUGHES: ['IPASS'], DGB: ['INTERNAS']}});
  await tela.executar({horarios:{1:['09:00','10:30'], 2:['13:00','15:30']},
    selecao:{cliente:'HUGHES', projeto:'IPASS'}});
  assert.deepEqual(tela.periodos.map(p => p.inputs.map(i => i.value)), [['09:00','10:30'],['13:00','15:30']]);
  tela.salvar({resetar: false});
  tela.periodos.splice(1);
  tela.periodos[0].inputs.forEach(i => {i.value = '';});
  tela.mutate(); await wait();
  const resultado = await tela.executar({horarios:{1:['10:30','12:00'], 2:['15:30','18:00']},
    selecao:{cliente:'DGB', projeto:'INTERNAS'}});
  assert.equal(resultado.ok, true);
  assert.equal(tela.cliente.textContent, 'DGB');
  assert.deepEqual(tela.periodos.map(p => [p.projeto.textContent, ...p.inputs.map(i => i.value)]).sort(),
    [['INTERNAS', '10:30', '12:00'], ['INTERNAS', '15:30', '18:00']]);
});
