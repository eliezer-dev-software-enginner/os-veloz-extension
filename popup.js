const DEFAULTS = {
  jornada: '9',
  periodo: 'dia',
  intervalo: 500
};

const PERIODOS = {
  dia: { rotulo: 'dia inteiro', partes: ['manha', 'tarde'] },
  manha: { rotulo: 'manhã', partes: ['manha'] },
  tarde: { rotulo: 'tarde', partes: ['tarde'] }
};

function horariosDaJornada(configuracao) {
  const fim = configuracao.jornada === '8' ? '17:00' : '18:00';
  const faixas = { manha: ['08:00', '12:00'], tarde: ['13:00', fim] };
  const partes = (PERIODOS[configuracao.periodo] || PERIODOS.dia).partes;
  return Object.fromEntries(partes.map((parte, indice) => [indice + 1, faixas[parte]]));
}

document.addEventListener('DOMContentLoaded', async () => {
  const form = document.getElementById('configuracao');
  const jornada = document.getElementById('jornada');
  const periodo = document.getElementById('periodo');
  const intervalo = document.getElementById('intervalo');
  const salvar = document.getElementById('salvar');
  const preencher = document.getElementById('preencher');
  const status = document.getElementById('status');
  const resumo = document.getElementById('resumo');
  const ateHoje = document.getElementById('ateHoje');

  function mensagem(texto, tipo = '') {
    status.textContent = texto;
    status.className = tipo;
  }

  function lerFormulario() {
    return {
      jornada: jornada.value,
      periodo: periodo.value,
      intervalo: Number(intervalo.value)
    };
  }

  function atualizarHorario() {
    resumo.replaceChildren(...Object.values(horariosDaJornada(lerFormulario())).flatMap((faixa, indice) => {
      const texto = document.createElement('span');
      texto.textContent = faixa.join(' — ');
      if (!indice) return [texto];
      const separador = document.createElement('i');
      separador.setAttribute('aria-hidden', 'true');
      return [separador, texto];
    }));
  }

  try {
    const dados = await chrome.storage.local.get(DEFAULTS);
    jornada.value = dados.jornada;
    periodo.value = PERIODOS[dados.periodo] ? dados.periodo : DEFAULTS.periodo;
    ateHoje.checked = (await chrome.storage.local.get({ ateHoje: false })).ateHoje === true;
    intervalo.value = dados.intervalo;
  } catch {
    mensagem('Não foi possível carregar os dados salvos.', 'error');
  }
  atualizarHorario();

  jornada.addEventListener('change', atualizarHorario);
  periodo.addEventListener('change', atualizarHorario);

  // A opção é salva ao alternar; o content script da Gestão de OS reage na hora.
  ateHoje.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({ ateHoje: ateHoje.checked });
      mensagem(ateHoje.checked
        ? 'Gestão de OS: o filtro “Até” usará a data de hoje.'
        : 'Gestão de OS: o filtro “Até” volta ao padrão do portal na próxima abertura.', 'success');
    } catch {
      ateHoje.checked = !ateHoje.checked;
      mensagem('Não foi possível salvar a opção.', 'error');
    }
  });

  salvar.addEventListener('click', async () => {
    if (!form.reportValidity()) return;
    try {
      await chrome.storage.local.set(lerFormulario());
      mensagem('Configuração salva neste navegador.', 'success');
    } catch {
      mensagem('Não foi possível salvar a configuração.', 'error');
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const configuracao = lerFormulario();
    if (!form.reportValidity()) return;

    preencher.disabled = true;
    mensagem('Preenchendo os períodos…');
    try {
      await chrome.storage.local.set(configuracao);
      const [aba] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!aba?.id) throw new Error('Aba ativa indisponível.');

      const execucoes = await chrome.scripting.executeScript({
        target: { tabId: aba.id, allFrames: true },
        world: 'MAIN',
        func: preencherOrdemServico,
        args: [{ ...configuracao, horarios: horariosDaJornada(configuracao) }]
      });
      const execucao = execucoes.find(item => item.result?.ok) ||
        execucoes.find(item => item.result?.encontrouTela);
      const resultado = execucao?.result;
      if (!resultado) throw new Error('Tela de períodos não encontrada nesta página.');
      mensagem(resultado.mensagem, resultado.ok ? 'success' : 'error');
    } catch (erro) {
      mensagem(erro.message || 'Não foi possível executar nesta página.', 'error');
    } finally {
      preencher.disabled = false;
    }
  });
});

async function preencherOrdemServico(configuracao) {
  const pausa = ms => new Promise(resolve => setTimeout(resolve, ms));
  const intervalo = Math.max(50, Math.min(10000, Number(configuracao.intervalo) || 500));

  function setNativeValue(elemento, valor) {
    const proto = elemento.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (!setter) return false;
    setter.call(elemento, valor);
    elemento.dispatchEvent(new Event('input', { bubbles: true }));
    elemento.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function getTriggerByLabel(texto, raiz = document) {
    const label = [...raiz.querySelectorAll('label')]
      .find(item => item.textContent.trim().startsWith(texto));
    return label?.parentElement?.querySelector('button[role="combobox"]') || null;
  }

  function getPeriodCards() {
    return [...document.querySelectorAll('div')]
      .filter(div => String(div.className).includes('rounded-full') && /^\d+$/.test(div.textContent.trim()))
      .map(badge => ({ numero: Number(badge.textContent.trim()), card: badge.closest('.rounded-lg.border') }))
      .filter(periodo => periodo.card);
  }

  async function aguardar(procurar, limite = Math.max(3000, intervalo * 10)) {
    const inicio = Date.now();
    while (Date.now() - inicio < limite) {
      const resultado = procurar();
      if (resultado) return resultado;
      await pausa(Math.min(intervalo, 250));
    }
    return null;
  }

  if (location.hostname !== 'portalconsultor.dgbtecnologia.com.br' ||
      location.pathname.replace(/\/$/, '') !== '/work-orders') {
    return { ok: false, encontrouTela: false, mensagem: 'Abra o cadastro de OS no Portal Consultor.' };
  }
  if (!getPeriodCards().length) {
    return { ok: false, encontrouTela: false, mensagem: 'Tela de períodos não encontrada nesta página.' };
  }

  // Os horarios chegam calculados pelo popup; os padroes cobrem chamadas antigas.
  const horarios = configuracao.horarios ||
    { 1: ['08:00', '12:00'], 2: ['13:00', configuracao.jornada === '8' ? '17:00' : '18:00'] };
  const quantidade = Object.keys(horarios).length;

  let periodos = getPeriodCards();
  if (periodos.length < quantidade) {
    const adicionar = [...document.querySelectorAll('button')]
      .find(botao => botao.textContent.trim() === 'Adicionar Período');
    if (!adicionar) {
      return { ok: false, encontrouTela: true, mensagem: 'Botão Adicionar Período não encontrado.' };
    }
    adicionar.click();
    periodos = await aguardar(() => {
      const atuais = getPeriodCards();
      return atuais.length >= quantidade ? atuais : null;
    });
  }

  if (!periodos || periodos.length < quantidade) {
    return { ok: false, encontrouTela: true, mensagem: 'O segundo período não carregou a tempo.' };
  }

  const chave = '__osVelozPeriodos';
  window[chave]?.();
  const projetos = new Map();
  let timer;
  // Depois que o usuario remove um periodo pela lixeira, a extensao deixa de
  // recria-lo e nao trata a renumeracao dos cards restantes como troca de projeto.
  let removeuPeriodo = false;
  let rebasear = false;

  function preencherHorarios(forcar = false) {
    if (rebasear) {
      rebasear = false;
      projetos.clear();
      for (const { numero, card } of getPeriodCards()) {
        projetos.set(numero, { card, projeto: getTriggerByLabel('Projeto', card)?.textContent || '' });
      }
    }
    if (quantidade > 1 && !removeuPeriodo && getPeriodCards().length === 1) {
      [...document.querySelectorAll('button')]
        .find(botao => botao.textContent.trim() === 'Adicionar Período')?.click();
    }
    for (const { numero, card } of getPeriodCards().filter(item => horarios[item.numero])) {
      const projeto = getTriggerByLabel('Projeto', card)?.textContent || '';
      const anterior = projetos.get(numero);
      const alterouProjeto = !anterior || anterior.card !== card || anterior.projeto !== projeto;
      projetos.set(numero, { card, projeto });
      for (let indice = 0; indice < 2; indice++) {
        // Reconsulta os campos porque o React pode renderizar o periodo novamente.
        const input = card.querySelectorAll('input[type="time"]')[indice];
        if (input && (forcar || alterouProjeto || !input.value) && input.value !== horarios[numero][indice]) {
          setNativeValue(input, horarios[numero][indice]);
        }
      }
    }
  }

  function agendar() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      preencherHorarios();
    }, intervalo);
  }

  function registrarRemocao(evento) {
    const botao = evento.target?.closest?.('button');
    if (!botao?.querySelector?.('svg[class*="trash"]')) return;
    if (!getPeriodCards().some(({ card }) => card.contains?.(botao))) return;
    removeuPeriodo = true;
    rebasear = true;
  }

  const observer = new MutationObserver(agendar);
  observer.observe(document.body, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['value']
  });
  document.addEventListener('click', registrarRemocao, true);
  window[chave] = () => {
    observer.disconnect();
    clearTimeout(timer);
    document.removeEventListener('click', registrarRemocao, true);
  };
  preencherHorarios(true);
  await pausa(intervalo);
  const preenchidos = getPeriodCards().filter(item => horarios[item.numero]);
  const completos = preenchidos.length === quantidade &&
    preenchidos.every(({ numero, card }) =>
      card.querySelectorAll('input[type="time"]').length === 2 &&
      [...card.querySelectorAll('input[type="time"]')].every((input, indice) => input.value === horarios[numero][indice]));
  const descricao = quantidade === 1
    ? `Período 1 preenchido (${horarios[1].join('–')})`
    : 'Dois períodos preenchidos';
  const extras = getPeriodCards().length - quantidade;
  const aviso = extras > 0
    ? ` Há ${extras} período(s) a mais na tela; remova-os se não quiser salvá-los.`
    : '';
  return { ok: completos, encontrouTela: true, mensagem: completos
    ? `${descricao}. Os horários serão reaplicados ao trocar o projeto.${aviso} Nenhuma OS foi salva.`
    : `Confira os horários do formulário.${aviso} Nenhuma OS foi salva.` };
}
