// Content script do painel fixo: com "painelFixo" ativo, mostra o próprio popup da
// extensão em um painel flutuante sobre as páginas do portal. Cliques na página não
// o fecham; ele continua após recarregar ou navegar até ser desafixado.
(() => {
  const ORIGEM_EXTENSAO = new URL(chrome.runtime.getURL('')).origin;
  const LARGURA = 360;
  const MARGEM = 12;
  let painel = null;

  function alturaMaxima() {
    return Math.max(200, window.innerHeight - 60);
  }

  function limitar(posicao) {
    const maxX = Math.max(0, window.innerWidth - LARGURA - MARGEM);
    const maxY = Math.max(0, window.innerHeight - 40);
    return {
      left: Math.min(Math.max(0, Number(posicao.left) || 0), maxX),
      top: Math.min(Math.max(0, Number(posicao.top) || 0), maxY)
    };
  }

  function criar(posicaoSalva) {
    if (painel) return;
    const host = document.createElement('div');
    host.id = 'os-veloz-painel';
    // Shadow DOM isola o painel dos estilos do portal.
    const raiz = host.attachShadow({ mode: 'open' });
    raiz.innerHTML = `
      <style>
        :host { all: initial; }
        .caixa { position: fixed; z-index: 2147483647; width: ${LARGURA}px; border-radius: 12px; overflow: hidden;
          background: #f4f7fb; box-shadow: 0 12px 32px #0f1f3a40, 0 0 0 1px #0f1f3a1f; font: 12px system-ui, sans-serif; }
        .barra { display: flex; align-items: center; gap: 6px; height: 32px; padding: 0 6px 0 10px; color: #fff;
          background: #1768d4; cursor: move; user-select: none; touch-action: none; }
        .barra strong { flex: 1; font-size: 12px; }
        button { height: 24px; border: 0; border-radius: 6px; padding: 0 8px; color: #fff; background: #ffffff26;
          font: 600 11px system-ui, sans-serif; cursor: pointer; }
        button:hover { background: #ffffff40; }
        iframe { display: block; width: ${LARGURA}px; height: 560px; border: 0; background: #f4f7fb; }
        .recolhido iframe { display: none; }
      </style>
      <div class="caixa" role="dialog" aria-label="OS Veloz fixada na página">
        <div class="barra" title="Arraste para mover">
          <strong>⚡ OS Veloz · fixada</strong>
          <button type="button" data-acao="recolher" title="Recolher ou expandir o painel">–</button>
          <button type="button" data-acao="desafixar" title="Fechar o painel e voltar ao popup normal">Desafixar</button>
        </div>
        <iframe src="${chrome.runtime.getURL('popup.html?modo=painel')}" title="OS Veloz"></iframe>
      </div>`;
    const caixa = raiz.querySelector('.caixa');
    const barra = raiz.querySelector('.barra');
    const quadro = raiz.querySelector('iframe');
    const recolher = raiz.querySelector('[data-acao="recolher"]');

    function posicionar(posicao) {
      const valida = limitar(posicao);
      caixa.style.left = `${valida.left}px`;
      caixa.style.top = `${valida.top}px`;
      return valida;
    }
    posicionar(posicaoSalva || { left: window.innerWidth - LARGURA - MARGEM, top: MARGEM });
    // Ate o popup informar sua altura, nao ultrapassa a janela.
    quadro.style.height = `${Math.min(560, alturaMaxima())}px`;

    recolher.addEventListener('click', () => {
      const recolhido = caixa.classList.toggle('recolhido');
      recolher.textContent = recolhido ? '+' : '–';
    });
    raiz.querySelector('[data-acao="desafixar"]').addEventListener('click', () => {
      chrome.storage.local.set({ painelFixo: false });
    });

    // Arrasto pela barra; a posição final fica salva para as próximas páginas.
    barra.addEventListener('pointerdown', evento => {
      if (evento.button !== 0 || evento.target.closest('button')) return;
      const inicio = { x: evento.clientX, y: evento.clientY, left: caixa.offsetLeft, top: caixa.offsetTop };
      barra.setPointerCapture(evento.pointerId);
      // O iframe engoliria os eventos de ponteiro durante o arrasto.
      quadro.style.pointerEvents = 'none';
      const mover = e => posicionar({ left: inicio.left + e.clientX - inicio.x, top: inicio.top + e.clientY - inicio.y });
      const soltar = e => {
        barra.removeEventListener('pointermove', mover);
        barra.removeEventListener('pointerup', soltar);
        quadro.style.pointerEvents = '';
        const final = mover(e);
        chrome.storage.local.set({ painelPosicao: final });
      };
      barra.addEventListener('pointermove', mover);
      barra.addEventListener('pointerup', soltar);
    });

    painel = { host, caixa, quadro, posicionar };
    document.documentElement.append(host);
  }

  function remover() {
    painel?.host.remove();
    painel = null;
  }

  async function sincronizar() {
    const { painelFixo, painelPosicao } = await chrome.storage.local.get({ painelFixo: false, painelPosicao: null });
    if (painelFixo === true) criar(painelPosicao);
    else remover();
  }

  // O popup em modo painel informa a altura do conteúdo para evitar rolagem.
  window.addEventListener('message', evento => {
    if (!painel || evento.origin !== ORIGEM_EXTENSAO || evento.source !== painel.quadro.contentWindow) return;
    if (evento.data?.tipo !== 'os-veloz-altura') return;
    const altura = Math.max(200, Math.min(Number(evento.data.altura) || 560, alturaMaxima()));
    painel.quadro.style.height = `${altura}px`;
  });
  window.addEventListener('resize', () => painel && painel.posicionar({ left: painel.caixa.offsetLeft, top: painel.caixa.offsetTop }));
  chrome.storage.onChanged.addListener((mudancas, area) => {
    if (area === 'local' && 'painelFixo' in mudancas) sincronizar();
  });
  sincronizar();
})();
