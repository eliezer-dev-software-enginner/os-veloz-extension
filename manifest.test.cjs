const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const manifest = JSON.parse(readFileSync(`${__dirname}/manifest.json`, 'utf8'));

// Sem host_permissions, chrome.scripting.executeScript so funciona com activeTab,
// que nao vale no painel fixo: "Cannot access contents of the page".
test('declara acesso ao portal para injetar scripts fora do popup', () => {
  assert.ok(manifest.permissions.includes('scripting'));
  assert.deepEqual(manifest.host_permissions, ['https://portalconsultor.dgbtecnologia.com.br/*']);
});

test('content scripts e recursos do painel ficam dentro das paginas permitidas', () => {
  const permitidas = new Set(manifest.host_permissions);
  const usadas = [
    ...manifest.content_scripts.flatMap(item => item.matches),
    ...manifest.web_accessible_resources.flatMap(item => item.matches)
  ];
  assert.ok(usadas.length > 0);
  for (const padrao of usadas) assert.ok(permitidas.has(padrao), `${padrao} sem host_permissions`);
});
