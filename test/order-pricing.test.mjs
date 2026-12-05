import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { calculateOrder, pricing } from '../public/order-pricing.js';
import { readAssets } from '../scripts/assets.mjs';
import { createApp } from '../src/worker.js';

test('the volume price applies to every card at each tier boundary', () => {
  const cases = [
    [1, 30], [2, 28], [4, 28], [5, 25], [9, 25],
    [10, 22], [19, 22], [20, 20], [21, 20], [150, 20],
  ];
  for (const [quantity, unitPrice] of cases) {
    const cards = quantity * unitPrice;
    const order = calculateOrder(quantity);
    assert.equal(order.tier.unitPrice, unitPrice, `${quantity} cards`);
    assert.equal(order.total, cards);
    assert.equal(order.cards, cards);
    assert.equal(order.design, 0);
    assert.equal(order.site, 0);
  }
  for (const invalid of [0, -1, 1.5, '2', NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.equal(calculateOrder(invalid), null);
  }
});

test('design and site are fixed one-time fees for any quantity', () => {
  for (const customDesign of [false, true]) {
    for (const includeSite of [false, true]) {
      for (const quantity of [1, 4, 5, 9, 10, 19, 20, 21, 150]) {
        const order = calculateOrder(quantity, { customDesign, includeSite });
        assert.equal(order.design, customDesign ? 25 : 0);
        assert.equal(order.site, includeSite ? 35 : 0);
        assert.equal(order.total, order.cards + order.design + order.site);
      }
    }
  }
});

test('the public calculator and its versioned assets work without a database or login', async () => {
  const app = createApp(readAssets());
  const request = (path, method = 'GET') => app.fetch(new Request('https://tap.example.test' + path, { method }), {});
  const response = await request('/calculator');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Калькулятор заказа NFC-карт — Nefio<\/title>/);
  assert.match(html, /<form[^>]+id="order-form"/);
  assert.match(html, /<input[^>]+id="quantity-range"[^>]+type="range"/);
  assert.doesNotMatch(html, /<input[^>]+id="quantity"[^>]+max=/);
  assert.match(html, /<input[^>]+name="includeSite"[^>]+checked/);
  assert.doesNotMatch(html, /id="quantity-(?:minus|plus)"/);
  const head = await request('/calculator/', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await request('/calculator', 'POST')).status, 405);

  const modulePath = html.match(/src="(\/assets\/calculator\.js\?v=[a-f0-9]+)"/)[1];
  const moduleResponse = await request(modulePath);
  assert.match(moduleResponse.headers.get('content-type'), /javascript/);
  const pricingPath = (await moduleResponse.text()).match(/from '\.\/(order-pricing\.js\?v=[a-f0-9]+)'/)[1];
  const pricingResponse = await request('/assets/' + pricingPath);
  assert.match(pricingResponse.headers.get('content-type'), /javascript/);
  assert.match(await pricingResponse.text(), /export function calculateOrder/);
  const about = await (await request('/about')).text();
  assert.match(about, /<title>Nefio — мини-сайты для заведений и NFC-метки<\/title>/);
  assert.match(about, /href="\/calculator"/);
  assert.match(about, /data-tap-play hidden>Показать анимацию/);
  assert.match(about, /href="\/coffe1\/catalog">Открыть демо-меню/);
  assert.match(about, /<h2 id="faq-title">Частые вопросы<\/h2>/);
  assert.doesNotMatch(about, /id="support-title"|Подключение и поддержка/);
});

test('calculator packages, quantity controls and Telegram use the same prices', () => {
  class Field extends EventTarget {
    attributes = new Map();
    setAttribute(name, value) { this.attributes.set(name, value); }
    removeAttribute(name) { this.attributes.delete(name); delete this[name]; }
    get valueAsNumber() { return this.value === '' ? NaN : Number(this.value); }
    input(target = this) {
      const event = new Event('input');
      Object.defineProperty(event, 'target', { value: target });
      this.dispatchEvent(event);
    }
  }
  const fields = new Map();
  const get = (id) => {
    if (!fields.has(id)) fields.set(id, new Field());
    return fields.get(id);
  };
  const form = get('order-form');
  const quantity = get('quantity');
  const range = get('quantity-range');
  range.max = '100';
  const design = { value: 'standard' };
  const includeSite = { checked: true };
  form.elements = { quantity, design, includeSite };
  const tierTable = get('card-tiers');
  tierTable.rows = pricing.cardTiers.map(() => new Field());
  runInNewContext(readAssets()['calculator.js'].text.replace(/^import[^\n]+/, ''), {
    calculateOrder, pricing, URL, document: { getElementById: get, querySelector: get }, window: new EventTarget(),
  });

  const total = () => get('order-total').value.replace(/\s/g, ' ');
  assert.equal(total(), '65 BYN');
  assert.match(get('starter-package-price').textContent, /65\sBYN/);
  assert.match(get('branded-package-price').textContent, /185\sBYN/);
  assert.match(tierTable.innerHTML, /<th scope="row">2–4<\/th><td>28\sBYN<\/td>/);
  assert.match(tierTable.innerHTML, /<th scope="row">5–9<\/th><td>25\sBYN<\/td>/);
  assert.match(tierTable.innerHTML, /<th scope="row">От 20<\/th><td>20\sBYN<\/td>/);
  assert.match(get('custom-price').textContent, /25\sBYN/);
  assert.equal(Number(range.value), 1);

  get('branded-package').dispatchEvent(new Event('click'));
  assert.equal(quantity.valueAsNumber, 5);
  assert.equal(design.value, 'custom');
  assert.equal(includeSite.checked, true);
  assert.equal(total(), '185 BYN');
  get('starter-package').dispatchEvent(new Event('click'));
  assert.equal(quantity.valueAsNumber, 1);
  assert.equal(design.value, 'standard');
  assert.equal(total(), '65 BYN');

  quantity.value = '4';
  design.value = 'custom';
  includeSite.checked = true;
  form.input();
  assert.equal(total(), '172 BYN');
  assert.equal(Number(range.value), 4);
  const orderLink = get('telegram-order');
  const recipient = new URL(orderLink.href);
  assert.equal(recipient.origin + recipient.pathname, 'https://t.me/nikawak');
  assert.match(recipient.searchParams.get('text'), /NFC-карты Nefio\./);
  const message = recipient.searchParams.get('text').replace(/\u00a0/g, ' ');
  assert.match(message, /NFC-карты, 4 шт\.: 112 BYN/);
  assert.match(message, /Индивидуальный дизайн: 25 BYN/);
  assert.match(message, /Подключение сайта: 35 BYN/);
  assert.match(message, /Итого по калькулятору: 172 BYN/);
  assert.equal(tierTable.rows[1].attributes.get('aria-current'), 'true');
  range.value = '5';
  form.input(range);
  assert.equal(total(), '185 BYN');
  assert.equal(quantity.valueAsNumber, 5);
  assert.match(get('custom-price').textContent, /25\sBYN/);
  assert.equal(tierTable.rows[1].attributes.has('aria-current'), false);
  assert.equal(tierTable.rows[2].attributes.get('aria-current'), 'true');

  includeSite.checked = false;
  form.input();
  assert.equal(total(), '150 BYN');
  quantity.value = '150';
  form.input();
  assert.equal(Number(range.max), 150);
  assert.equal(get('quantity-maximum').textContent, '150');
  assert.equal(total(), '3 025 BYN');
  assert.equal(orderLink.hidden, false);
  assert.match(new URL(orderLink.href).searchParams.get('text'), /NFC-карты, 150 шт\.: 3\s000\sBYN/);
  assert.equal(tierTable.rows[2].attributes.has('aria-current'), false);
  assert.equal(tierTable.rows[4].attributes.get('aria-current'), 'true');
  range.value = '20';
  form.input(range);
  assert.equal(total(), '425 BYN');
  assert.equal(orderLink.hidden, false);
  quantity.value = '';
  form.input();
  assert.equal(get('quantity-error').hidden, false);
  assert.equal(orderLink.hidden, true);
  assert.equal(orderLink.href, undefined);
  assert.equal(Number(range.value), 20);
  assert.equal(total(), '—');
});
