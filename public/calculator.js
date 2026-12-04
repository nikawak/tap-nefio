import { calculateOrder, pricing } from './order-pricing.js';

const get = (id) => document.getElementById(id);
const form = get('order-form');
const { quantity, design, includeSite } = form.elements;
const minimum = pricing.cardTiers[0].min;
const maximum = pricing.maxOnlineQuantity;
const telegram = 'https://t.me/nikawak';
const range = get('quantity-range');
const orderLink = get('telegram-order');
const bulkLink = get('telegram-bulk');
const error = get('quantity-error');
const total = get('order-total');
const cardsLabel = get('cards-label');
const designLabel = get('design-label');
const cardsPrice = get('cards-price');
const designPrice = get('design-price');
const sitePrice = get('site-price');
const tiers = get('card-tiers');
const amounts = new Intl.NumberFormat('ru-BY', {
  style: 'currency', currency: pricing.currency, currencyDisplay: 'code', maximumFractionDigits: 0, minimumFractionDigits: 0,
});
const counts = new Intl.NumberFormat('ru-BY');
const price = (amount) => amounts.format(amount);
const designOptionPrice = (amount) => amount === 0 ? 'Бесплатно' : price(amount);
let activePriceRow;

quantity.min = minimum;
quantity.max = maximum;
quantity.value = minimum;
range.min = minimum;
range.max = maximum;
get('quantity-minimum').textContent = counts.format(minimum);
get('quantity-maximum').textContent = counts.format(maximum);
error.textContent = `Введите целое число от ${minimum} до ${maximum}.`;
const bulkUrl = new URL(telegram);
bulkUrl.searchParams.set('text', `Здравствуйте! Хочу обсудить заказ более ${maximum} NFC-карт Nefio.`);
bulkLink.href = bulkUrl.href;
get('standard-price').textContent = designOptionPrice(pricing.standardDesign);
get('custom-price').textContent = designOptionPrice(pricing.customDesign);
get('connection-price').textContent = price(pricing.siteConnection);
tiers.innerHTML = Array.from({ length: maximum - minimum + 1 }, (_, index) => {
  const count = minimum + index;
  const order = calculateOrder(count, { includeSite: true });
  return `<tr><th scope="row">${counts.format(count)}</th><td>${price(order.cards)}</td><td>${price(order.total)}</td></tr>`;
}).join('');

function update() {
  const count = quantity.valueAsNumber;
  const customDesign = design.value === 'custom';
  const order = calculateOrder(count, { customDesign, includeSite: includeSite.checked });
  const designName = customDesign ? 'Индивидуальный дизайн' : 'Стандартный дизайн';

  if (order) range.value = count;
  quantity.setAttribute('aria-invalid', String(!order));
  error.hidden = !!order;
  cardsLabel.textContent = order ? `NFC-карты · ${counts.format(count)} шт.` : 'NFC-карты';
  designLabel.textContent = designName;
  cardsPrice.textContent = order ? price(order.cards) : '—';
  designPrice.textContent = order ? price(order.design) : '—';
  sitePrice.textContent = order ? price(order.site) : '—';
  total.value = order ? price(order.total) : '—';
  orderLink.hidden = !order;
  if (order) {
    const url = new URL(telegram);
    url.searchParams.set('text', [
      'Здравствуйте! Хочу заказать NFC-карты Nefio.',
      `NFC-карты, ${counts.format(count)} шт.: ${price(order.cards)}`,
      `${designName}: ${price(order.design)}`,
      includeSite.checked ? `Подключение сайта: ${price(order.site)}` : 'Подключение сайта: не требуется',
      `Итого по калькулятору: ${price(order.total)}`,
    ].join('\n'));
    orderLink.href = url.href;
  } else {
    orderLink.removeAttribute('href');
  }
  activePriceRow?.removeAttribute('aria-current');
  activePriceRow = order ? tiers.rows[count - minimum] : null;
  activePriceRow?.setAttribute('aria-current', 'true');
}

for (const [packageId, count, customDesign] of [['starter-package', 1, false], ['branded-package', 5, true]]) {
  get(`${packageId}-price`).textContent = price(calculateOrder(count, { customDesign, includeSite: true }).total);
  get(packageId).addEventListener('click', () => {
    quantity.value = count;
    design.value = customDesign ? 'custom' : 'standard';
    includeSite.checked = true;
    update();
  });
}

form.addEventListener('input', (event) => {
  if (event.target === range) quantity.value = range.value;
  update();
});
form.addEventListener('submit', (event) => event.preventDefault());
window.addEventListener('pageshow', update);
update();
document.querySelector('.calculator-packages').hidden = false;
document.querySelector('.calculator-grid').hidden = false;
get('card-prices').hidden = false;
