// Content script da confirmação automática: com "confirmarSalvar" ligado no popup,
// clica em "Salvar mesmo assim" quando esse aviso aparece logo depois de um clique
// do próprio usuário em Salvar. Avisos sem esse clique nunca são confirmados.
(() => {
  const TEXTO_CONFIRMAR = 'salvar mesmo assim';
  const PRAZO_MS = 10000;
  let ativo = false;
  let armadoAte = 0;

  const textoDe = elemento => (elemento?.textContent || '').trim().replace(/\s+/g, ' ').toLowerCase();

  function aoSalvar(evento) {
    // Só gestos reais do usuário: cliques de scripts não armam a confirmação.
    if (!ativo || !evento.isTrusted) return;
    const botao = evento.type === 'submit' ? null : evento.target?.closest?.('button');
    if (evento.type === 'click') {
      const texto = textoDe(botao);
      if (!texto.startsWith('salvar') || texto === TEXTO_CONFIRMAR) return;
    }
    armadoAte = Date.now() + PRAZO_MS;
  }

  function confirmar() {
    if (!ativo || !armadoAte) return;
    if (Date.now() > armadoAte) {
      armadoAte = 0;
      return;
    }
    const botao = [...document.querySelectorAll('button')]
      .find(item => textoDe(item) === TEXTO_CONFIRMAR && !item.disabled);
    if (!botao) return;
    // Um salvamento confirma no máximo um aviso.
    armadoAte = 0;
    botao.click();
  }

  chrome.storage.local.get({ confirmarSalvar: false }).then(dados => {
    ativo = dados.confirmarSalvar === true;
  });
  chrome.storage.onChanged.addListener((mudancas, area) => {
    if (area !== 'local' || !('confirmarSalvar' in mudancas)) return;
    ativo = mudancas.confirmarSalvar.newValue === true;
    if (!ativo) armadoAte = 0;
  });
  document.addEventListener('click', aoSalvar, true);
  document.addEventListener('submit', aoSalvar, true);
  new MutationObserver(confirmar).observe(document.documentElement, { childList: true, subtree: true });
})();
