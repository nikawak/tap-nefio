import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { calculateOrder, pricing } from '../public/order-pricing.js';
import { readAssets } from '../scripts/assets.mjs';
import { createApp } from '../src/worker.js';

test('card totals match the advertised quantities', () => {
  const cases = [
    [1, 30], [2, 56], [4, 112], [5, 125], [6, 144], [9, 201],
    [10, 220], [11, 238], [19, 382], [20, 400],
  ];
  for (const [quantity, cards] of cases) {
    const order = calculateOrder(quantity);
    assert.deepEqual(order, { cards, design: 0, site: 0, total: cards }, `${quantity} cards`);
  }
  for (const invalid of [0, -1, 1.5, '2', 21, 50, 500, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.equal(calculateOrder(invalid), null);
  }
});

test('design and site are fixed one-time fees for any quantity', () => {
  const cases = [[1, 90], [2, 116], [3, 144], [4, 172], [5, 185], [20, 460]];
  for (const [quantity, total] of cases) {
    const order = calculateOrder(quantity, { customDesign: true, includeSite: true });
    assert.equal(order.design, 25);
    assert.equal(order.site, 35);
    assert.equal(order.total, total);
  }
  assert.equal(calculateOrder(1, { includeSite: true }).total, 65);
});

test('each additional card increases the order total for every design and site option', () => {
  for (const customDesign of [false, true]) {
    for (const includeSite of [false, true]) {
      const options = { customDesign, includeSite };
      let previous = 0;
      for (let quantity = 1; quantity <= 20; quantity += 1) {
        const { total } = calculateOrder(quantity, options);
        assert.ok(total > previous, `${quantity} cards with ${JSON.stringify(options)}`);
        previous = total;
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
  assert.match(html, /<input[^>]+id="quantity"[^>]+max="20"/);
  assert.match(html, /<input[^>]+name="includeSite"[^>]+checked/);
  assert.match(html, /id="telegram-bulk"[^>]+href="https:\/\/t\.me\/nikawak"/);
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
  tierTable.rows = pricing.cardTotals.map(() => new Field());
  runInNewContext(readAssets()['calculator.js'].text.replace(/^import[^\n]+/, ''), {
    calculateOrder, pricing, URL, document: { getElementById: get, querySelector: get }, window: new EventTarget(),
  });

  const total = () => get('order-total').value.replace(/\s/g, ' ');
  assert.equal(total(), '65 BYN');
  assert.match(get('starter-package-price').textContent, /65\sBYN/);
  assert.match(get('branded-package-price').textContent, /185\sBYN/);
  assert.match(tierTable.innerHTML, /<th scope="row">20<\/th><td>400\sBYN<\/td><td>435\sBYN<\/td>/);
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
  assert.equal(tierTable.rows[3].attributes.get('aria-current'), 'true');
  range.value = '5';
  form.input(range);
  assert.equal(total(), '185 BYN');
  assert.equal(quantity.valueAsNumber, 5);
  assert.match(get('custom-price').textContent, /25\sBYN/);
  assert.equal(tierTable.rows[3].attributes.has('aria-current'), false);
  assert.equal(tierTable.rows[4].attributes.get('aria-current'), 'true');

  includeSite.checked = false;
  form.input();
  assert.equal(total(), '150 BYN');
  quantity.value = '150';
  form.input();
  assert.equal(Number(range.max), 20);
  assert.equal(get('quantity-maximum').textContent, '20');
  assert.equal(total(), '—');
  assert.equal(orderLink.hidden, true);
  assert.equal(orderLink.href, undefined);
  const bulk = new URL(get('telegram-bulk').href);
  assert.equal(bulk.pathname, '/nikawak');
  assert.match(bulk.searchParams.get('text'), /более 20 NFC-карт/);
  range.value = '20';
  form.input(range);
  assert.equal(total(), '425 BYN');
  assert.equal(orderLink.hidden, false);
  quantity.value = '';
  form.input();
  assert.equal(get('quantity-error').hidden, false);
  assert.equal(Number(range.value), 20);
  assert.equal(total(), '—');
});
