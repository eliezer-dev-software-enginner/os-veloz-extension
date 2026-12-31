const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(`${__dirname}/popup.js`, 'utf8');
const IDS = ['configuracao', 'inicio', 'fim', 'periodo', 'intervalo', 'salvar', 'preencher', 'status', 'resumo', 'projeto',
  'atualizarProjetos', 'infoProjetos', 'fixar', 'horasExtras', 'ateHoje', 'confirmarSalvar', 'grupoHorasExtras',
  'reservarFinal', 'grupoReserva', 'projetoReserva', 'preencherReserva',
  'dividirTurno', 'grupoDivisao', 'projetoDivisao', 'preencherDivisao'];

// chrome.storage.local compartilhado entre janelas, com onChanged como no navegador.
function criarArmazenamento(inicial = {}) {
  const dados = { ...inicial };
  const ouvintes = [];
  return {
    dados,
    local: {
      get: async padrao => ({ ...padrao, ...JSON.parse(JSON.stringify(dados)) }),
      set: async valores => {
        const mudancas = {};
        for (const [chave, valor] of Object.entries(valores)) {
          mudancas[chave] = { oldValue: dados[chave], newValue: valor };
          dados[chave] = valor;
        }
        ouvintes.forEach(callback => callback(mudancas, 'local'));
      }
    },
    onChanged: { addListener: callback => ouvintes.push(callback) }
  };
}

function elemento(extra = {}) {
  return { value: '', checked: false, disabled: false, hidden: false, textContent: '', className: '', children: [],
    listeners: {}, attrs: {},
    addEventListener(tipo, callback) { this.listeners[tipo] = callback; },
    setAttribute(chave, valor) { this.attrs[chave] = valor; },
    getAttribute(chave) { return this.attrs[chave] ?? null; },
    append(...filhos) { this.children.push(...filhos); },
    replaceChildren(...filhos) { this.children = filhos; },
    reportValidity: () => true, ...extra };
}

// Abre uma janela do popup (ou do painel fixo) e devolve seus campos e o que ela injetou.
async function abrirPopup(armazenamento, { painel = false } = {}) {
  const ids = Object.fromEntries(IDS.map(id => [id, elemento()]));
  ids.inicio.value = '09:00';
  ids.fim.value = '18:00';
  ids.periodo.value = 'dia';
  ids.horasExtras.value = '1';
  const injetados = [];
  const resposta = { ok: true, encontrouTela: true, mensagem: 'ok' };
  let pronto;
  const chrome = {
    storage: { local: armazenamento.local, onChanged: armazenamento.onChanged },
    tabs: { query: async () => [{ id: 1, url: 'https://portalconsultor.dgbtecnologia.com.br/work-orders' }] },
    scripting: { executeScript: async opcoes => {
      // A leitura automatica de projetos devolve a lista, como o portal.
      if (opcoes.func?.name === 'lerProjetosDoPortal') return [{ result: { ok: true, projetos: [] } }];
      injetados.push(opcoes.args?.[0]);
      return [{ result: resposta }];
    } }
  };
  vm.runInNewContext(source, {
    document: { getElementById: id => ids[id], createElement: tag => elemento({ tag }),
      addEventListener: (tipo, callback) => { pronto = callback; },
      body: { classList: { add() {} } }, documentElement: { scrollHeight: 600 } },
    chrome, console, setTimeout, Date, URLSearchParams, Event: class {},
    location: { search: painel ? '?modo=painel' : '' },
    window: { parent: { postMessage() {} }, close() {} },
    ResizeObserver: class { observe() {} }
  });
  await pronto();
  return {
    ids, injetados, resposta,
    async alterar(id, valor) {
      ids[id].value = valor;
      await ids[id].listeners.change?.();
    },
    async preencher() {
      await ids.configuracao.listeners.submit({ preventDefault() {} });
      return injetados.at(-1);
    }
  };
}

const pausa = () => new Promise(resolve => setTimeout(resolve, 0));

test('mudar inicio e fim salva na hora, sem precisar preencher', async () => {
  const armazenamento = criarArmazenamento({});
  const popup = await abrirPopup(armazenamento);
  assert.equal(popup.ids.inicio.value, '09:00', 'o expediente padrao comeca as 09:00');
  await popup.alterar('inicio', '08:30');
  await popup.alterar('fim', '17:30');
  assert.equal(armazenamento.dados.inicio, '08:30');
  assert.equal(armazenamento.dados.fim, '17:30');
  const reaberto = await abrirPopup(armazenamento);
  assert.equal(reaberto.ids.inicio.value, '08:30');
  assert.equal(reaberto.ids.fim.value, '17:30');
});

test('jornada antiga de 8 horas vira fim as 17:00 com inicio as 09:00', async () => {
  const popup = await abrirPopup(criarArmazenamento({ jornada: '8' }));
  assert.equal(popup.ids.inicio.value, '09:00');
  assert.equal(popup.ids.fim.value, '17:00');
});

test('painel aberto antes acompanha o expediente escolhido no popup', async () => {
  const armazenamento = criarArmazenamento({ inicio: '08:00', fim: '17:00' });
  const painel = await abrirPopup(armazenamento, { painel: true });
  const popup = await abrirPopup(armazenamento);
  await popup.alterar('inicio', '09:00');
  await popup.alterar('fim', '18:00');
  await pausa();
  assert.equal(painel.ids.inicio.value, '09:00');
  assert.equal(painel.ids.fim.value, '18:00');
  const enviado = await painel.preencher();
  assert.deepEqual(JSON.parse(JSON.stringify(enviado.horarios)), { 1: ['09:00', '12:00'], 2: ['13:00', '18:00'] });
  assert.equal(armazenamento.dados.inicio, '09:00', 'o painel nao grava o inicio antigo de volta');
});

test('turno, intervalo e horas extras tambem ficam iguais entre as janelas', async () => {
  const armazenamento = criarArmazenamento({ inicio: '09:00', fim: '18:00', periodo: 'dia', intervalo: 500, horasExtras: 1 });
  const painel = await abrirPopup(armazenamento, { painel: true });
  const popup = await abrirPopup(armazenamento);
  await popup.alterar('periodo', 'tarde');
  await popup.alterar('intervalo', '300');
  await popup.alterar('horasExtras', '2');
  await pausa();
  assert.equal(painel.ids.periodo.value, 'tarde');
  assert.equal(String(painel.ids.intervalo.value), '300');
  assert.equal(painel.ids.horasExtras.value, '2');
});

const PROJETOS = [
  { id: 1, nome: 'FLU004', clienteId: 1, cliente: 'HUGHES' },
  { id: 2, nome: 'DEMANDAS INTERNAS', clienteId: 2, cliente: 'DGB INTERNO' }
];
const json = valor => JSON.parse(JSON.stringify(valor));

test('reserva das ultimas 2 horas encurta o dia e preenche o fim com o projeto dela', async () => {
  const armazenamento = criarArmazenamento({ projetos: PROJETOS, projetoPorPeriodo: { dia: '1' } });
  const painel = await abrirPopup(armazenamento, { painel: true });
  const popup = await abrirPopup(armazenamento);
  assert.equal(popup.ids.grupoReserva.hidden, true, 'vem desligada');
  assert.equal(popup.ids.fim.min, '13:01');

  popup.ids.reservarFinal.checked = true;
  await popup.ids.reservarFinal.listeners.change();
  await popup.alterar('projetoReserva', '2');
  assert.equal(popup.ids.grupoReserva.hidden, false);
  assert.equal(popup.ids.fim.min, '15:01');
  assert.equal(popup.ids.preencherReserva.textContent, 'Preencher reserva (16:00–18:00)');
  assert.equal(painel.ids.reservarFinal.checked, true, 'o painel aberto acompanha');
  assert.equal(painel.ids.projetoReserva.value, '2');

  const dia = await popup.preencher();
  assert.deepEqual(json(dia.horarios), { 1: ['09:00', '12:00'], 2: ['13:00', '16:00'] });
  assert.deepEqual(json(dia.selecao), { cliente: 'HUGHES', projeto: 'FLU004' });
  assert.equal(dia.reservaPendente, true);

  popup.resposta.ok = false;
  await popup.ids.preencherReserva.listeners.click();
  assert.equal(popup.ids.reservarFinal.checked, true, 'uma falha mantem a reserva ligada');
  popup.resposta.ok = true;
  await popup.ids.preencherReserva.listeners.click();
  const reserva = popup.injetados.at(-1);
  assert.deepEqual(json(reserva.horarios), { 1: ['16:00', '18:00'] });
  assert.deepEqual(json(reserva.selecao), { cliente: 'DGB INTERNO', projeto: 'DEMANDAS INTERNAS' });
  assert.equal(reserva.reservaPendente, false);

  const reaberto = await abrirPopup(armazenamento);
  assert.equal(reaberto.ids.reservarFinal.checked, false, 'a reserva vale uma vez');
  assert.equal(painel.ids.reservarFinal.checked, false);
  assert.equal(reaberto.ids.projetoReserva.value, '2', 'o projeto continua salvo');
  const seguinte = await reaberto.preencher();
  assert.deepEqual(json(seguinte.horarios), { 1: ['09:00', '12:00'], 2: ['13:00', '18:00'] });
});

test('dividir o turno preenche metade de cada turno em cada OS, uma vez so', async () => {
  const armazenamento = criarArmazenamento({ projetos: PROJETOS, projetoPorPeriodo: { dia: '1' } });
  const painel = await abrirPopup(armazenamento, { painel: true });
  const popup = await abrirPopup(armazenamento);
  assert.equal(popup.ids.grupoDivisao.hidden, true, 'vem desligada');

  popup.ids.dividirTurno.checked = true;
  await popup.ids.dividirTurno.listeners.change();
  await popup.alterar('projetoDivisao', '2');
  assert.equal(popup.ids.grupoDivisao.hidden, false);
  assert.equal(popup.ids.preencherDivisao.textContent, 'Preencher 2º projeto (10:30–12:00 · 15:30–18:00)');
  assert.equal(painel.ids.dividirTurno.checked, true, 'o painel aberto acompanha');
  assert.equal(painel.ids.projetoDivisao.value, '2');

  const primeira = await popup.preencher();
  assert.deepEqual(json(primeira.horarios), { 1: ['09:00', '10:30'], 2: ['13:00', '15:30'] });
  assert.deepEqual(json(primeira.selecao), { cliente: 'HUGHES', projeto: 'FLU004' });

  popup.resposta.ok = false;
  await popup.ids.preencherDivisao.listeners.click();
  assert.equal(popup.ids.dividirTurno.checked, true, 'uma falha mantem a divisao ligada');
  popup.resposta.ok = true;
  await popup.ids.preencherDivisao.listeners.click();
  const segunda = popup.injetados.at(-1);
  assert.deepEqual(json(segunda.horarios), { 1: ['10:30', '12:00'], 2: ['15:30', '18:00'] });
  assert.deepEqual(json(segunda.selecao), { cliente: 'DGB INTERNO', projeto: 'DEMANDAS INTERNAS' });

  const reaberto = await abrirPopup(armazenamento);
  assert.equal(reaberto.ids.dividirTurno.checked, false, 'a divisao vale uma vez');
  assert.equal(painel.ids.dividirTurno.checked, false);
  assert.equal(reaberto.ids.projetoDivisao.value, '2', 'o 2o projeto continua salvo');
  const seguinte = await reaberto.preencher();
  assert.deepEqual(json(seguinte.horarios), { 1: ['09:00', '12:00'], 2: ['13:00', '18:00'] });
});

test('divisao em meio periodo, com a reserva depois do 2o projeto e sem horas extras', async () => {
  const manha = await abrirPopup(criarArmazenamento({ projetos: PROJETOS, periodo: 'manha', dividirTurno: true }));
  assert.deepEqual(json((await manha.preencher()).horarios), { 1: ['09:00', '10:30'] });

  const tarde = await abrirPopup(criarArmazenamento({ projetos: PROJETOS, periodo: 'tarde', fim: '17:59',
    dividirTurno: true, reservarFinal: true, projetoReserva: '2' }));
  const primeira = await tarde.preencher();
  assert.deepEqual(json(primeira.horarios), { 1: ['13:00', '14:29'] }, 'a tarde termina na reserva');
  assert.equal(primeira.reservaPendente, false, 'a OS seguinte e a do 2o projeto');
  await tarde.ids.preencherDivisao.listeners.click();
  const segunda = tarde.injetados.at(-1);
  assert.deepEqual(json(segunda.horarios), { 1: ['14:29', '15:59'] });
  assert.equal(segunda.reservaPendente, true, 'depois dela vem a reserva, em um periodo');

  const extras = await abrirPopup(criarArmazenamento({ projetos: [...PROJETOS, { id: 3, nome: 'HORAS EXTRAS',
    clienteId: 2, cliente: 'DGB INTERNO' }], projetoPorPeriodo: { dia: '3' }, dividirTurno: true, horasExtras: 2 }));
  assert.equal(extras.ids.dividirTurno.disabled, true);
  assert.equal(extras.ids.grupoDivisao.hidden, true);
  assert.deepEqual(json((await extras.preencher()).horarios), { 1: ['18:00', '20:00'] });
  const antes = extras.injetados.length;
  await extras.ids.preencherDivisao.listeners.click();
  assert.equal(extras.injetados.length, antes, 'sem divisao, o 2o projeto nao e preenchido');
});
