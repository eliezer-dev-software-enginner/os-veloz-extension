const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(`${__dirname}/popup.js`, 'utf8');
const IDS = ['configuracao', 'jornada', 'periodo', 'intervalo', 'salvar', 'preencher', 'status', 'resumo', 'projeto',
  'atualizarProjetos', 'infoProjetos', 'fixar', 'horasExtras', 'ateHoje', 'confirmarSalvar', 'grupoHorasExtras'];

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
  ids.jornada.value = '9';
  ids.periodo.value = 'dia';
  ids.horasExtras.value = '1';
  const injetados = [];
  let pronto;
  const chrome = {
    storage: { local: armazenamento.local, onChanged: armazenamento.onChanged },
    tabs: { query: async () => [{ id: 1, url: 'https://portalconsultor.dgbtecnologia.com.br/work-orders' }] },
    scripting: { executeScript: async opcoes => {
      // A leitura automatica de projetos devolve a lista, como o portal.
      if (opcoes.func?.name === 'lerProjetosDoPortal') return [{ result: { ok: true, projetos: [] } }];
      injetados.push(opcoes.args?.[0]);
      return [{ result: { ok: true, encontrouTela: true, mensagem: 'ok' } }];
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
    ids, injetados,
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

test('mudar a jornada salva na hora, sem precisar preencher', async () => {
  const armazenamento = criarArmazenamento({ jornada: '8' });
  const popup = await abrirPopup(armazenamento);
  await popup.alterar('jornada', '9');
  assert.equal(armazenamento.dados.jornada, '9');
});

test('painel aberto antes acompanha a jornada escolhida no popup', async () => {
  const armazenamento = criarArmazenamento({ jornada: '8' });
  const painel = await abrirPopup(armazenamento, { painel: true });
  const popup = await abrirPopup(armazenamento);
  await popup.alterar('jornada', '9');
  await pausa();
  assert.equal(painel.ids.jornada.value, '9');
  const enviado = await painel.preencher();
  assert.equal(enviado.jornada, '9');
  assert.deepEqual(JSON.parse(JSON.stringify(enviado.horarios)), { 1: ['08:00', '12:00'], 2: ['13:00', '18:00'] });
  assert.equal(armazenamento.dados.jornada, '9', 'o painel nao grava a jornada antiga de volta');
});

test('turno, intervalo e horas extras tambem ficam iguais entre as janelas', async () => {
  const armazenamento = criarArmazenamento({ jornada: '9', periodo: 'dia', intervalo: 500, horasExtras: 1 });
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
