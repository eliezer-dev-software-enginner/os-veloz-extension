// Inicio e fim do expediente sao escolhidos pelo usuario e ficam salvos.
const DEFAULTS = {
  inicio: '09:00',
  fim: '18:00',
  periodo: 'dia',
  intervalo: 500
};

const PERIODOS = {
  dia: { rotulo: 'dia inteiro', partes: ['manha', 'tarde'] },
  manha: { rotulo: 'manhã', partes: ['manha'] },
  tarde: { rotulo: 'tarde', partes: ['tarde'] }
};

// Horas extras comecam no fim da jornada e duram de 1 a 3 horas, em um periodo.
const HORAS_EXTRAS = [1, 2, 3];

function ehHorasExtras(projeto) {
  const nome = String(projeto?.nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  return /\bHORAS?[ -]EXTRAS?\b/.test(nome);
}

// O almoco e fixo: a manha termina as 12:00 e a tarde comeca as 13:00.
const ALMOCO = ['12:00', '13:00'];

function ehHorario(valor) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(valor || ''));
}

function emMinutos(horario) {
  return Number(horario.slice(0, 2)) * 60 + Number(horario.slice(3, 5));
}

function deMinutos(minutos) {
  const limitado = Math.min(minutos, 23 * 60 + 59);
  return `${String(Math.floor(limitado / 60)).padStart(2, '0')}:${String(limitado % 60).padStart(2, '0')}`;
}

// Inicio antes do almoco e fim depois dele; fora disso, valem os padroes.
// A chave antiga "jornada" ('8' ou '9') so define o fim quando nao ha um salvo.
function expediente(configuracao) {
  const inicio = ehHorario(configuracao.inicio) && configuracao.inicio < ALMOCO[0]
    ? configuracao.inicio : DEFAULTS.inicio;
  const fimAntigo = configuracao.jornada === '8' ? '17:00' : DEFAULTS.fim;
  const fim = ehHorario(configuracao.fim) && configuracao.fim > ALMOCO[1] ? configuracao.fim : fimAntigo;
  return { inicio, fim };
}

// Horas do fim do dia que ficam livres para uma OS separada, com outro projeto.
const HORAS_RESERVADAS = 2;

// Faixa reservada, ou null quando nao sobraria tarde antes dela.
function faixaReservada(configuracao) {
  const { fim } = expediente(configuracao);
  const comeco = deMinutos(emMinutos(fim) - HORAS_RESERVADAS * 60);
  return comeco > ALMOCO[1] ? [comeco, fim] : null;
}

function horariosDaJornada(configuracao) {
  const { inicio, fim } = expediente(configuracao);
  const extras = Number(configuracao.horasExtras);
  if (HORAS_EXTRAS.includes(extras)) {
    return { 1: [fim, deMinutos(emMinutos(fim) + extras * 60)] };
  }
  const reserva = configuracao.reservarFinal ? faixaReservada(configuracao) : null;
  const faixas = { manha: [inicio, ALMOCO[0]], tarde: [ALMOCO[1], reserva ? reserva[0] : fim] };
  const partes = (PERIODOS[configuracao.periodo] || PERIODOS.dia).partes;
  return Object.fromEntries(partes.map((parte, indice) => [indice + 1, faixas[parte]]));
}

// Divide cada faixa ao meio: a primeira metade vai na OS do projeto do turno e a
// segunda na OS do 2o projeto (cada OS tem um unico cliente).
function metadesDosHorarios(horarios) {
  const primeira = {};
  const segunda = {};
  for (const [numero, [comeco, termino]] of Object.entries(horarios)) {
    const meio = deMinutos(Math.floor((emMinutos(comeco) + emMinutos(termino)) / 2));
    primeira[numero] = [comeco, meio];
    segunda[numero] = [meio, termino];
  }
  return { primeira, segunda };
}

const PORTAL = 'https://portalconsultor.dgbtecnologia.com.br/';

// Agrupa a lista salva por cliente, na ordem em que foi carregada.
function agruparProjetos(projetos) {
  const grupos = new Map();
  for (const projeto of projetos) {
    if (!grupos.has(projeto.cliente)) grupos.set(projeto.cliente, []);
    grupos.get(projeto.cliente).push(projeto);
  }
  return grupos;
}

document.addEventListener('DOMContentLoaded', async () => {
  const form = document.getElementById('configuracao');
  const inicio = document.getElementById('inicio');
  const fim = document.getElementById('fim');
  const periodo = document.getElementById('periodo');
  const intervalo = document.getElementById('intervalo');
  const salvar = document.getElementById('salvar');
  const preencher = document.getElementById('preencher');
  const status = document.getElementById('status');
  const resumo = document.getElementById('resumo');
  const ateHoje = document.getElementById('ateHoje');
  const confirmarSalvar = document.getElementById('confirmarSalvar');
  const grupoHorasExtras = document.getElementById('grupoHorasExtras');
  const horasExtras = document.getElementById('horasExtras');
  const projeto = document.getElementById('projeto');
  const atualizarProjetos = document.getElementById('atualizarProjetos');
  const infoProjetos = document.getElementById('infoProjetos');
  const reservarFinal = document.getElementById('reservarFinal');
  const grupoReserva = document.getElementById('grupoReserva');
  const projetoReserva = document.getElementById('projetoReserva');
  const preencherReserva = document.getElementById('preencherReserva');
  const dividirTurno = document.getElementById('dividirTurno');
  const grupoDivisao = document.getElementById('grupoDivisao');
  const projetoDivisao = document.getElementById('projetoDivisao');
  const preencherDivisao = document.getElementById('preencherDivisao');
  const fixar = document.getElementById('fixar');
  // Dentro do painel fixo, o popup roda em um iframe sobre o portal.
  const emPainel = new URLSearchParams(location.search).get('modo') === 'painel';
  let projetos = [];
  let projetoPorPeriodo = {};
  let idProjetoReserva = '';
  let idProjetoDivisao = '';

  function mensagem(texto, tipo = '') {
    status.textContent = texto;
    status.className = tipo;
  }

  function lerFormulario() {
    return {
      inicio: inicio.value,
      fim: fim.value,
      periodo: periodo.value,
      intervalo: Number(intervalo.value)
    };
  }

  // Com o projeto Horas extras, o turno nao se aplica: vale a quantidade de horas.
  function horasExtrasEscolhidas() {
    return ehHorasExtras(projetoEscolhido()) ? Number(horasExtras.value) : 0;
  }

  function atualizarHorasExtras() {
    const ativo = horasExtrasEscolhidas() > 0;
    grupoHorasExtras.hidden = !ativo;
    periodo.disabled = ativo;
    // Horas extras sao um periodo so, fora do expediente: nao ha o que dividir.
    dividirTurno.disabled = ativo;
    atualizarHorario();
  }

  function horariosEscolhidos() {
    return horariosDaJornada({ ...lerFormulario(), horasExtras: horasExtrasEscolhidas(),
      reservarFinal: reservarFinal.checked });
  }

  function divisaoAtiva() {
    return dividirTurno.checked && !horasExtrasEscolhidas();
  }

  // Com a divisao ligada, esta OS leva a primeira metade de cada turno.
  function horariosDoPreenchimento() {
    const horarios = horariosEscolhidos();
    return divisaoAtiva() ? metadesDosHorarios(horarios).primeira : horarios;
  }

  function atualizarDivisao() {
    grupoDivisao.hidden = !divisaoAtiva();
    const segunda = Object.values(metadesDosHorarios(horariosEscolhidos()).segunda).map(faixa => faixa.join('–'));
    preencherDivisao.textContent = `Preencher 2º projeto (${segunda.join(' · ')})`;
  }

  function atualizarReserva() {
    const ativa = reservarFinal.checked;
    grupoReserva.hidden = !ativa;
    // Com a reserva, a tarde precisa ter mais do que as horas reservadas.
    fim.min = deMinutos(emMinutos(ALMOCO[1]) + (ativa ? HORAS_RESERVADAS * 60 : 0) + 1);
    const faixa = faixaReservada(lerFormulario());
    preencherReserva.textContent = `Preencher reserva${faixa ? ` (${faixa.join('–')})` : ''}`;
  }

  function atualizarHorario() {
    atualizarReserva();
    atualizarDivisao();
    const horarios = horariosDoPreenchimento();
    resumo.replaceChildren(...Object.values(horarios).flatMap((faixa, indice) => {
      const texto = document.createElement('span');
      texto.textContent = faixa.join(' — ');
      if (!indice) return [texto];
      const separador = document.createElement('i');
      separador.setAttribute('aria-hidden', 'true');
      return [separador, texto];
    }));
  }

  function listarOpcoes(campo, lista) {
    const vazio = document.createElement('option');
    vazio.value = '';
    vazio.textContent = lista.length ? 'Nenhum (escolher no portal)' : 'Carregue os projetos do portal';
    const grupos = [...agruparProjetos(lista)].map(([cliente, itens]) => {
      const grupo = document.createElement('optgroup');
      grupo.label = cliente;
      grupo.append(...itens.map(item => {
        const opcao = document.createElement('option');
        opcao.value = String(item.id);
        opcao.textContent = item.nome;
        return opcao;
      }));
      return grupo;
    });
    campo.replaceChildren(vazio, ...grupos);
  }

  function mostrarProjetos(lista, atualizadoEm) {
    projetos = lista;
    listarOpcoes(projeto, lista);
    listarOpcoes(projetoReserva, lista);
    listarOpcoes(projetoDivisao, lista);
    infoProjetos.textContent = lista.length
      ? `${lista.length} projeto(s) carregado(s)${atualizadoEm ? ` em ${new Date(atualizadoEm).toLocaleString('pt-BR')}` : ''}.`
      : 'Abra o portal logado e clique em ↻ para carregar seus projetos.';
    selecionarProjetoDaReserva();
    selecionarProjetoDaDivisao();
    selecionarProjetoDoPeriodo();
  }

  function selecionarProjetoDaDivisao() {
    projetoDivisao.value = projetos.some(item => String(item.id) === idProjetoDivisao) ? idProjetoDivisao : '';
  }

  function selecionarProjetoDaReserva() {
    projetoReserva.value = projetos.some(item => String(item.id) === idProjetoReserva) ? idProjetoReserva : '';
  }

  function selecionarProjetoDoPeriodo() {
    const id = String(projetoPorPeriodo[periodo.value] || '');
    projeto.value = projetos.some(item => String(item.id) === id) ? id : '';
    atualizarHorasExtras();
  }

  function projetoEscolhido(campo = projeto) {
    return projetos.find(item => String(item.id) === campo.value) || null;
  }

  async function abaDoPortal() {
    const [aba] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!aba?.id) throw new Error('Aba ativa indisponível.');
    return aba;
  }

  async function carregarProjetos(silencioso = false) {
    atualizarProjetos.disabled = true;
    try {
      const aba = await abaDoPortal();
      if (!String(aba.url || '').startsWith(PORTAL)) {
        if (!silencioso) mensagem('Abra o Portal Consultor logado nesta aba para carregar os projetos.', 'error');
        return;
      }
      const [execucao] = await chrome.scripting.executeScript({
        target: { tabId: aba.id }, world: 'MAIN', func: lerProjetosDoPortal
      });
      const resultado = execucao?.result;
      if (!resultado?.ok) throw new Error(resultado?.mensagem || 'Não foi possível ler os projetos.');
      const atualizadoEm = Date.now();
      await chrome.storage.local.set({ projetos: resultado.projetos, projetosAtualizadosEm: atualizadoEm });
      mostrarProjetos(resultado.projetos, atualizadoEm);
      mensagem(`${resultado.projetos.length} projeto(s) carregado(s) do portal.`, 'success');
    } catch (erro) {
      if (!silencioso) mensagem(erro.message || 'Não foi possível carregar os projetos.', 'error');
    } finally {
      atualizarProjetos.disabled = false;
    }
  }

  try {
    const salvos = await chrome.storage.local.get({ projetos: [], projetosAtualizadosEm: 0, projetoPorPeriodo: {},
      reservarFinal: false, projetoReserva: '', dividirTurno: false, projetoDivisao: '' });
    reservarFinal.checked = salvos.reservarFinal === true;
    idProjetoReserva = String(salvos.projetoReserva || '');
    dividirTurno.checked = salvos.dividirTurno === true;
    idProjetoDivisao = String(salvos.projetoDivisao || '');
    projetoPorPeriodo = salvos.projetoPorPeriodo || {};
    mostrarProjetos(Array.isArray(salvos.projetos) ? salvos.projetos : [], salvos.projetosAtualizadosEm);
    const dados = await chrome.storage.local.get({ ...DEFAULTS, inicio: '', fim: '', jornada: '' });
    Object.assign(dados, expediente(dados));
    inicio.value = dados.inicio;
    fim.value = dados.fim;
    periodo.value = PERIODOS[dados.periodo] ? dados.periodo : DEFAULTS.periodo;
    const chaves = await chrome.storage.local.get({ ateHoje: false, confirmarSalvar: false });
    ateHoje.checked = chaves.ateHoje === true;
    confirmarSalvar.checked = chaves.confirmarSalvar === true;
    const salvas = Number((await chrome.storage.local.get({ horasExtras: 1 })).horasExtras);
    horasExtras.value = String(HORAS_EXTRAS.includes(salvas) ? salvas : 1);
    intervalo.value = dados.intervalo;
  } catch {
    mensagem('Não foi possível carregar os dados salvos.', 'error');
  }
  function mostrarFixado(fixado) {
    fixar.setAttribute('aria-pressed', String(fixado));
    fixar.textContent = fixado ? '📌 Desafixar' : '📌 Fixar na página';
  }

  if (emPainel) {
    document.body.classList.add('painel');
    // Informa a altura ao painel para que ele acompanhe o conteúdo sem rolagem.
    new ResizeObserver(() => window.parent.postMessage(
      { tipo: 'os-veloz-altura', altura: document.documentElement.scrollHeight }, PORTAL.slice(0, -1)
    )).observe(document.body);
  }
  try {
    mostrarFixado((await chrome.storage.local.get({ painelFixo: false })).painelFixo === true);
  } catch {
    mostrarFixado(false);
  }

  fixar.addEventListener('click', async () => {
    const fixado = fixar.getAttribute('aria-pressed') !== 'true';
    try {
      await chrome.storage.local.set({ painelFixo: fixado });
      mostrarFixado(fixado);
      if (!fixado) {
        mensagem('Painel desafixado.', 'success');
        return;
      }
      const aba = await abaDoPortal().catch(() => null);
      if (String(aba?.url || '').startsWith(PORTAL)) {
        window.close();
      } else {
        mensagem('Fixado: o painel aparece quando você abrir o Portal Consultor.', 'success');
      }
    } catch {
      mensagem('Não foi possível alterar o painel fixo.', 'error');
    }
  });

  selecionarProjetoDoPeriodo();
  atualizarHorario();
  if (!projetos.length) carregarProjetos(true);

  // Inicio, fim, turno e intervalo valem para todas as janelas: o popup e cada painel
  // fixo aberto. Salvar na hora evita que uma janela aberta antes preencha com a
  // escolha antiga e a grave de volta.
  async function salvarEscolhas() {
    if (!form.reportValidity()) return;
    try {
      await chrome.storage.local.set(lerFormulario());
    } catch {
      mensagem('Não foi possível salvar a configuração.', 'error');
    }
  }

  for (const campo of [inicio, fim]) {
    campo.addEventListener('change', () => {
      atualizarHorario();
      salvarEscolhas();
    });
  }
  periodo.addEventListener('change', () => {
    atualizarHorario();
    selecionarProjetoDoPeriodo();
    salvarEscolhas();
  });
  intervalo.addEventListener('change', salvarEscolhas);

  // Atualiza esta janela quando outra salvar uma escolha. Valores atribuidos por
  // codigo nao disparam 'change', entao nao ha eco entre as janelas.
  chrome.storage.onChanged.addListener((mudancas, area) => {
    if (area !== 'local') return;
    const novo = chave => mudancas[chave]?.newValue;
    if ('inicio' in mudancas && ehHorario(novo('inicio'))) inicio.value = novo('inicio');
    if ('fim' in mudancas && ehHorario(novo('fim'))) fim.value = novo('fim');
    if ('periodo' in mudancas && PERIODOS[novo('periodo')]) periodo.value = novo('periodo');
    if ('intervalo' in mudancas && novo('intervalo') != null) intervalo.value = novo('intervalo');
    if ('horasExtras' in mudancas && HORAS_EXTRAS.includes(Number(novo('horasExtras')))) {
      horasExtras.value = String(novo('horasExtras'));
    }
    if ('ateHoje' in mudancas) ateHoje.checked = novo('ateHoje') === true;
    if ('confirmarSalvar' in mudancas) confirmarSalvar.checked = novo('confirmarSalvar') === true;
    if ('reservarFinal' in mudancas) reservarFinal.checked = novo('reservarFinal') === true;
    if ('projetoReserva' in mudancas) {
      idProjetoReserva = String(novo('projetoReserva') || '');
      selecionarProjetoDaReserva();
    }
    if ('dividirTurno' in mudancas) dividirTurno.checked = novo('dividirTurno') === true;
    if ('projetoDivisao' in mudancas) {
      idProjetoDivisao = String(novo('projetoDivisao') || '');
      selecionarProjetoDaDivisao();
    }
    if ('painelFixo' in mudancas) mostrarFixado(novo('painelFixo') === true);
    if ('projetos' in mudancas && Array.isArray(novo('projetos'))) {
      mostrarProjetos(novo('projetos'), novo('projetosAtualizadosEm') ?? mudancas.projetosAtualizadosEm?.newValue);
    }
    if ('projetoPorPeriodo' in mudancas) projetoPorPeriodo = novo('projetoPorPeriodo') || {};
    if (['periodo', 'projetoPorPeriodo', 'projetos'].some(chave => chave in mudancas)) selecionarProjetoDoPeriodo();
    atualizarHorasExtras();
  });
  atualizarProjetos.addEventListener('click', () => carregarProjetos());
  // Cada turno lembra o ultimo projeto escolhido para ele.
  horasExtras.addEventListener('change', async () => {
    atualizarHorario();
    try {
      await chrome.storage.local.set({ horasExtras: Number(horasExtras.value) });
    } catch {
      mensagem('Não foi possível salvar as horas extras.', 'error');
    }
  });
  projeto.addEventListener('change', async () => {
    atualizarHorasExtras();
    projetoPorPeriodo = { ...projetoPorPeriodo, [periodo.value]: projeto.value };
    try {
      await chrome.storage.local.set({ projetoPorPeriodo });
    } catch {
      mensagem('Não foi possível salvar o projeto escolhido.', 'error');
    }
  });

  reservarFinal.addEventListener('change', async () => {
    atualizarHorario();
    try {
      await chrome.storage.local.set({ reservarFinal: reservarFinal.checked });
      form.reportValidity();
    } catch {
      reservarFinal.checked = !reservarFinal.checked;
      atualizarHorario();
      mensagem('Não foi possível salvar a opção.', 'error');
    }
  });
  projetoReserva.addEventListener('change', async () => {
    idProjetoReserva = projetoReserva.value;
    try {
      await chrome.storage.local.set({ projetoReserva: idProjetoReserva });
    } catch {
      mensagem('Não foi possível salvar o projeto da reserva.', 'error');
    }
  });

  dividirTurno.addEventListener('change', async () => {
    atualizarHorario();
    try {
      await chrome.storage.local.set({ dividirTurno: dividirTurno.checked });
    } catch {
      dividirTurno.checked = !dividirTurno.checked;
      atualizarHorario();
      mensagem('Não foi possível salvar a opção.', 'error');
    }
  });
  projetoDivisao.addEventListener('change', async () => {
    idProjetoDivisao = projetoDivisao.value;
    try {
      await chrome.storage.local.set({ projetoDivisao: idProjetoDivisao });
    } catch {
      mensagem('Não foi possível salvar o 2º projeto.', 'error');
    }
  });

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

  // Também é salva ao alternar; o content script do portal reage na hora.
  confirmarSalvar.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({ confirmarSalvar: confirmarSalvar.checked });
      mensagem(confirmarSalvar.checked
        ? 'O aviso “Salvar mesmo assim” será confirmado após o seu Salvar.'
        : 'O aviso “Salvar mesmo assim” voltará a esperar o seu clique.', 'success');
    } catch {
      confirmarSalvar.checked = !confirmarSalvar.checked;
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

  async function preencherNoPortal(horarios, escolhido, reservaPendente = false) {
    const configuracao = lerFormulario();
    preencher.disabled = true;
    preencherReserva.disabled = true;
    preencherDivisao.disabled = true;
    mensagem('Preenchendo os períodos…');
    try {
      await chrome.storage.local.set(configuracao);
      const aba = await abaDoPortal();
      const selecao = escolhido ? { cliente: escolhido.cliente, projeto: escolhido.nome } : null;

      const execucoes = await chrome.scripting.executeScript({
        // So o documento principal: o formulario nao usa iframes e o painel fixo e um.
        target: { tabId: aba.id },
        world: 'MAIN',
        func: preencherOrdemServico,
        args: [{ ...configuracao, horarios, selecao, reservaPendente }]
      });
      const execucao = execucoes.find(item => item.result?.ok) ||
        execucoes.find(item => item.result?.encontrouTela);
      const resultado = execucao?.result;
      if (!resultado) throw new Error('Tela de períodos não encontrada nesta página.');
      mensagem(resultado.mensagem, resultado.ok ? 'success' : 'error');
      return resultado.ok === true;
    } catch (erro) {
      mensagem(erro.message || 'Não foi possível executar nesta página.', 'error');
      return false;
    } finally {
      preencher.disabled = false;
      preencherReserva.disabled = false;
      preencherDivisao.disabled = false;
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    // Dividindo o turno, a reserva vem depois da OS do 2o projeto, e nao desta.
    await preencherNoPortal(horariosDoPreenchimento(), projetoEscolhido(), reservarFinal.checked && !divisaoAtiva());
  });

  // A segunda metade de cada turno vai em outra OS, com o 2o projeto.
  preencherDivisao.addEventListener('click', async () => {
    if (!form.reportValidity() || !divisaoAtiva()) return;
    const { segunda } = metadesDosHorarios(horariosEscolhidos());
    if (!await preencherNoPortal(segunda, projetoEscolhido(projetoDivisao), reservarFinal.checked)) return;
    // Como a reserva, a divisao vale uma vez.
    dividirTurno.checked = false;
    atualizarHorario();
    try {
      await chrome.storage.local.set({ dividirTurno: false });
      mensagem(`${status.textContent} A divisão do turno foi desligada.`, 'success');
    } catch {
      mensagem('2º projeto preenchido, mas não foi possível desligar a divisão. Desligue-a antes do próximo dia.', 'error');
    }
  });

  // As horas reservadas vao em outra OS, porque cada OS tem um unico cliente.
  preencherReserva.addEventListener('click', async () => {
    if (!form.reportValidity()) return;
    const faixa = faixaReservada(lerFormulario());
    if (!faixa) return;
    if (!await preencherNoPortal({ 1: faixa }, projetoEscolhido(projetoReserva))) return;
    // A reserva vale uma vez: o proximo dia volta a ir ate o fim do expediente.
    reservarFinal.checked = false;
    atualizarHorario();
    try {
      await chrome.storage.local.set({ reservarFinal: false });
      mensagem(`${status.textContent} A reserva foi desligada.`, 'success');
    } catch {
      mensagem('Reserva preenchida, mas não foi possível desligar a opção. Desligue-a antes do próximo dia.', 'error');
    }
  });
});

// Executada na aba do portal: le, com a sessao do usuario, os projetos alocados
// ao analista logado. Usa apenas GET nas mesmas APIs que o cadastro consulta.
async function lerProjetosDoPortal() {
  async function obter(caminho) {
    const resposta = await fetch(caminho, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (resposta.status === 401 || resposta.status === 403) throw new Error('Faça login no portal e tente de novo.');
    if (!resposta.ok) throw new Error(`O portal respondeu ${resposta.status} em ${caminho}.`);
    return resposta.json();
  }
  try {
    const usuario = await obter('/api/auth/user');
    const analista = usuario?.analyst?.id;
    if (!analista) return { ok: false, mensagem: 'Analista logado não identificado no portal.' };
    const [alocacoes, todos, clientes] = await Promise.all([
      obter(`/api/analysts/${analista}/projects`), obter('/api/projects'), obter('/api/clients')
    ]);
    const projetosPorId = new Map(todos.map(item => [item.project?.id, item.project]));
    const clientesPorId = new Map(clientes.map(item => [item.id, item.name]));
    const projetos = alocacoes
      .map(alocacao => projetosPorId.get(alocacao.projectId))
      .filter(item => item && item.isActive !== false && clientesPorId.has(item.clientId))
      .map(item => ({ id: item.id, nome: item.name, clienteId: item.clientId, cliente: clientesPorId.get(item.clientId) }))
      .sort((a, b) => a.cliente.localeCompare(b.cliente, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR'));
    return { ok: true, projetos };
  } catch (erro) {
    return { ok: false, mensagem: erro.message || 'Não foi possível ler os projetos do portal.' };
  }
}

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

  // Encerra o acompanhamento de uma execucao anterior antes de mexer no formulario;
  // senao ele recriaria periodos durante a escolha de cliente ou apos um erro.
  const chave = '__osVelozPeriodos';
  window[chave]?.();

  // Abre um combo do portal e clica na opcao com o texto exato.
  async function escolher(botao, texto) {
    botao.click();
    const opcao = await aguardar(() => [...document.querySelectorAll('[role="option"]')]
      .find(item => item.textContent.trim() === texto) || null, Math.max(2000, intervalo * 4));
    if (!opcao) {
      (document.activeElement || document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return false;
    }
    opcao.click();
    await aguardar(() => botao.textContent.trim() === texto || null, 2000);
    return true;
  }

  const selecao = configuracao.selecao;
  if (selecao) {
    const cliente = getTriggerByLabel('Cliente');
    if (!cliente) return { ok: false, encontrouTela: true, mensagem: 'Campo Cliente não encontrado.' };
    if (cliente.textContent.trim() !== selecao.cliente) {
      if (!await escolher(cliente, selecao.cliente)) {
        return { ok: false, encontrouTela: true, mensagem: `Cliente "${selecao.cliente}" não está disponível neste cadastro.` };
      }
      // A troca de cliente recria os periodos; espera o portal terminar.
      await pausa(Math.min(intervalo, 500));
      await aguardar(() => getPeriodCards().length ? true : null);
    }
  }

  // Os horarios chegam calculados pelo popup; os padroes cobrem chamadas antigas.
  const horarios = configuracao.horarios ||
    { 1: [configuracao.inicio || '09:00', '12:00'],
      2: ['13:00', configuracao.fim || (configuracao.jornada === '8' ? '17:00' : '18:00')] };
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

  if (selecao) {
    for (const numero of Object.keys(horarios).map(Number)) {
      // Reconsulta o cartao: a escolha anterior pode ter renderizado a lista de novo.
      const botao = getTriggerByLabel('Projeto', getPeriodCards().find(item => item.numero === numero)?.card);
      if (!botao) return { ok: false, encontrouTela: true, mensagem: `Campo Projeto do período ${numero} não encontrado.` };
      if (botao.textContent.trim() !== selecao.projeto && !await escolher(botao, selecao.projeto)) {
        return { ok: false, encontrouTela: true,
          mensagem: `Projeto "${selecao.projeto}" não está disponível para ${selecao.cliente}. Atualize os projetos.` };
      }
    }
  }

  const projetos = new Map();
  let timer;
  // Depois que o usuario remove um periodo pela lixeira, a extensao deixa de
  // recria-lo e nao trata a renumeracao dos cards restantes como troca de projeto.
  let removeuPeriodo = false;
  let rebasear = false;
  // Com horas reservadas, a proxima OS tem um so periodo: depois do envio, o
  // segundo nao e recriado no formulario novo.
  let enviouAntesDaReserva = false;
  // Ao salvar, o portal pode voltar a Data da OS para o padrao. A data escolhida
  // no envio (por exemplo, Ontem) e selecionada de novo para a proxima OS.
  const ESPERA_RESTAURAR_DATA = 15000;
  let dataParaRestaurar = null;
  let restaurandoData = false;

  function campoData() {
    const label = [...document.querySelectorAll('label')]
      .find(item => item.textContent.trim().startsWith('Data da OS'));
    const area = label?.parentElement;
    return {
      botao: area?.querySelector('button[role="combobox"]') || null,
      select: area?.querySelector('select') || null
    };
  }

  function registrarEnvio() {
    if (configuracao.reservaPendente) enviouAntesDaReserva = true;
    const { botao, select } = campoData();
    if (!botao || !select?.value) return;
    dataParaRestaurar = { valor: select.value, ate: Date.now() + ESPERA_RESTAURAR_DATA };
  }

  async function restaurarData() {
    if (!dataParaRestaurar || restaurandoData) return;
    if (Date.now() > dataParaRestaurar.ate) {
      dataParaRestaurar = null;
      return;
    }
    const { botao, select } = campoData();
    // Enquanto a data nao muda, o envio pode ainda estar em andamento.
    if (!botao || !select || select.value === dataParaRestaurar.valor) return;
    const opcao = [...select.options].find(item => item.value === dataParaRestaurar.valor);
    dataParaRestaurar = null;
    if (!opcao) return;
    restaurandoData = true;
    try {
      await escolher(botao, opcao.textContent.trim());
    } finally {
      restaurandoData = false;
    }
  }

  function preencherHorarios(forcar = false) {
    if (rebasear) {
      rebasear = false;
      projetos.clear();
      for (const { numero, card } of getPeriodCards()) {
        projetos.set(numero, { card, projeto: getTriggerByLabel('Projeto', card)?.textContent || '' });
      }
    }
    if (quantidade > 1 && !removeuPeriodo && !enviouAntesDaReserva && getPeriodCards().length === 1) {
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
      restaurarData();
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
  document.addEventListener('submit', registrarEnvio, true);
  window[chave] = () => {
    observer.disconnect();
    clearTimeout(timer);
    document.removeEventListener('click', registrarRemocao, true);
    document.removeEventListener('submit', registrarEnvio, true);
  };
  preencherHorarios(true);
  await pausa(intervalo);
  const preenchidos = getPeriodCards().filter(item => horarios[item.numero]);
  const completos = preenchidos.length === quantidade &&
    preenchidos.every(({ numero, card }) =>
      card.querySelectorAll('input[type="time"]').length === 2 &&
      [...card.querySelectorAll('input[type="time"]')].every((input, indice) => input.value === horarios[numero][indice]));
  const escolha = selecao ? ` ${selecao.cliente} / ${selecao.projeto}.` : '';
  const descricao = quantidade === 1
    ? `Período 1 preenchido (${horarios[1].join('–')})`
    : 'Dois períodos preenchidos';
  const extras = getPeriodCards().length - quantidade;
  const aviso = extras > 0
    ? ` Há ${extras} período(s) a mais na tela; remova-os se não quiser salvá-los.`
    : '';
  return { ok: completos, encontrouTela: true, mensagem: completos
    ? `${descricao}.${escolha} Os horários serão reaplicados ao trocar o projeto.${aviso} Nenhuma OS foi salva.`
    : `Confira os horários do formulário.${aviso} Nenhuma OS foi salva.` };
}
