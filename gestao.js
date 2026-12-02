// Content script da Gestão de OS (/search): com a opção "ateHoje" ativa no popup,
// o filtro "Até" passa a usar a data atual em vez do fim do mês. Ele só altera o
// campo quando o filtro aparece, depois de "Limpar" e ao ligar a opção; datas
// escolhidas manualmente depois disso são preservadas. Não clica em Pesquisar.
(() => {
  const PAGINA = '/search';
  let ativo = false;
  const tratados = new WeakSet();

  function hoje() {
    const data = new Date();
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
  }

  function campoAte() {
    if (location.pathname.replace(/\/$/, '') !== PAGINA) return null;
    return [...document.querySelectorAll('input[type="date"]')]
      .find(input => input.parentElement?.querySelector('label')?.textContent.trim() === 'Até') || null;
  }

  function definirValor(input, valor) {
    if (input.value === valor) return;
    // O setter nativo e os eventos atualizam o estado do campo controlado pelo React.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, valor);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function aplicar(forcar = false) {
    const input = campoAte();
    if (!ativo || !input || (!forcar && tratados.has(input))) return;
    tratados.add(input);
    definirValor(input, hoje());
  }

  function aoClicar(evento) {
    const botao = evento.target?.closest?.('button');
    if (botao?.textContent.trim() !== 'Limpar' || !campoAte()) return;
    // Espera o portal restaurar o filtro padrão antes de reaplicar a data.
    setTimeout(() => aplicar(true), 50);
  }

  chrome.storage.local.get({ ateHoje: false }).then(dados => {
    ativo = dados.ateHoje === true;
    aplicar();
  });
  chrome.storage.onChanged.addListener((mudancas, area) => {
    if (area !== 'local' || !('ateHoje' in mudancas)) return;
    ativo = mudancas.ateHoje.newValue === true;
    aplicar(true);
  });
  new MutationObserver(() => aplicar()).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', aoClicar, true);
})();
