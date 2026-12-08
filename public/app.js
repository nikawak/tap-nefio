const app = document.querySelector('#app');
const modal = document.querySelector('#modal');
const photoSelections = new Map();
const menuDrafts = new Map();
modal.addEventListener('click', (event) => {
  if (event.target === modal || event.target.closest('[data-action="close-dialog"]')) modal.close();
});
modal.addEventListener('close', () => {
  clearPhotoPreviews(modal);
  modal.querySelector('#passwordSettingsForm')?.reset();
});
const state = { data: null, user: null, days: 7, showAccount: false, mobileNav: false,
  details: null, loadError: '', statsFailed: false, passwordAvailable: false, feedbackQuery: { status: '', rating: '', sort: 'recent', page: 1 },
  bookingsQuery: { status: '', page: 1 }, bookingSummary: null, bookingsEnabled: false };
let activeLoad;
let documentsPanel;
let bookingSummaryLoading = false;
const page = JSON.parse(document.querySelector('#page-data').textContent);
const chineseGuestText = {
  'Получатель': '收款人',
  'Кому оставить чаевые?': '您想给谁小费？',
  'Другие способы': '其他支付方式',
  'Тест': '测试',
  'Тестовый режим оплаты': '支付测试模式',
  'Быстрый выбор суммы': '快速选择金额',
  'Сумма в BYN': '金额（BYN）',
  'От 1 до 300 BYN. Оплата откроется на странице bePaid.': '金额为 1 至 300 BYN。支付将在 bePaid 页面完成。',
  'К оплате': '前往支付',
  'Тестовый платёж подтверждён': '测试付款已确认',
  'Спасибо за чаевые': '感谢您的小费',
  'Оплата не завершена': '付款未完成',
  'Проверяем оплату': '正在确认付款',
  'Вернуться к способам оплаты': '返回支付方式',
  'Статус появится после подтверждения bePaid.': 'bePaid 确认后将显示付款状态。',
  'Обновить статус': '刷新状态',
  'Предпросмотр чаевых': '小费页面预览',
  'Оплата не открылась': '无法打开支付页面',
  'Открыть новую форму': '重新打开付款表单',
  'Оплата картой через bePaid': '通过 bePaid 使用银行卡支付',
  'Платёжная ссылка bePaid': 'bePaid 支付链接',
  'Бронирование': '预订',
  'Условия': '活动详情',
  'Оцените нас на картах': '在地图上评价我们',
  'Оцените нас': '请给我们评分',
  'Пожалуйста, поделитесь впечатлениями. Спасибо, что выбираете нас!': '欢迎分享您的体验，感谢您的光临！',
  'Время работы': '营业时间',
  'Сеть': '网络',
  'Пароль': '密码',
  'Скопировать пароль': '复制密码',
  'Откройте настройки Wi-Fi на телефоне и выберите гостевую сеть.': '请打开手机的 Wi-Fi 设置并选择访客网络。',
  'Забронировать столик': '预订餐桌',
  'Адрес': '地址',
  'Позвонить': '致电',
  'Построить маршрут': '导航',
  'Официальный сайт': '官方网站',
  'Чаевые': '小费',
  'Оставить чаевые': '支付小费',
  'На страницу заведения': '返回商家主页',
  'Категории': '分类',
  'Открыть на': '在以下网站打开：',
  'Предпросмотр черновика': '草稿预览',
  'Пароль скопирован': '密码已复制',
  'Дата и время визита по Минску': '到店日期和时间（明斯克时间）',
  'Дата': '日期',
  'Время': '时间',
  'Количество гостей': '用餐人数',
  'Имя': '姓名',
  'Телефон': '电话号码',
  'Комментарий (по желанию)': '备注（选填）',
  'Предпросмотр формы': '表单预览',
  'Заведение получит ваши контакты для подтверждения.': '商家将通过您的联系方式确认预订。',
  'Отправить заявку': '提交预订',
  'Заявка отправлена. Дождитесь подтверждения заведения.': '预订请求已提交，请等待商家确认。',
  'Получать статус заявки в Telegram': '在 Telegram 查看预订状态',
  'Откройте бота и нажмите «Запустить».': '打开机器人并点击「启动」。',
  'Оценка от 1 до 5': '评分（1 到 5 分）',
  'Спасибо за оценку': '感谢您的评分',
  'Что вам не понравилось?': '您对哪些方面不满意？',
  'Расскажите, что можно улучшить': '请告诉我们可以改进的地方',
  'Имя (по желанию)': '姓名（选填）',
  'Место или филиал (по желанию)': '座位或分店（选填）',
  'Отзыв и указанные данные увидит администратор заведения.': '商家管理员可以看到您的反馈和所填信息。',
  'Отправить заведению': '发送给商家',
  'Отзыв отправлен заведению': '反馈已发送给商家',
  'Закрыть': '关闭',
  'Не удалось отправить. Проверьте данные и попробуйте ещё раз.': '提交失败。请检查所填信息后重试。',
  'Меню': '菜单',
  'Услуги': '服务',
  'Меню пока пустое': '暂无菜单',
  'Список услуг пока пуст': '暂无服务',
  'ВКонтакте': 'VK',
  'Яндекс': 'Yandex',
};
const englishGuestText = {
  'Получатель': 'Recipient',
  'Кому оставить чаевые?': 'Who would you like to tip?',
  'Другие способы': 'Other payment methods',
  'Тест': 'Test',
  'Тестовый режим оплаты': 'Test payment mode',
  'Быстрый выбор суммы': 'Select an amount',
  'Сумма в BYN': 'Amount in BYN',
  'От 1 до 300 BYN. Оплата откроется на странице bePaid.': 'From 1 to 300 BYN. Payment opens on bePaid.',
  'К оплате': 'Continue to payment',
  'Тестовый платёж подтверждён': 'Test payment confirmed',
  'Спасибо за чаевые': 'Thanks for the tip',
  'Оплата не завершена': 'Payment not completed',
  'Проверяем оплату': 'Checking payment',
  'Вернуться к способам оплаты': 'Back to payment methods',
  'Статус появится после подтверждения bePaid.': 'Status will update once bePaid confirms payment.',
  'Обновить статус': 'Refresh status',
  'Предпросмотр чаевых': 'Tips preview',
  'Оплата не открылась': 'Could not open payment',
  'Открыть новую форму': 'Open a new payment form',
  'Оплата картой через bePaid': 'Pay by card with bePaid',
  'Платёжная ссылка bePaid': 'bePaid payment link',
  'Бронирование': 'Book now',
  'Условия': 'Offer details',
  'Оцените нас на картах': 'Rate us on Maps',
  'Оцените нас': 'Rate us',
  'Пожалуйста, поделитесь впечатлениями. Спасибо, что выбираете нас!': 'Tell us about your visit. Thanks for choosing us!',
  'Время работы': 'Opening hours',
  'Сеть': 'Network',
  'Пароль': 'Password',
  'Скопировать пароль': 'Copy password',
  'Откройте настройки Wi-Fi на телефоне и выберите гостевую сеть.': 'Open Wi-Fi settings on your phone and select the guest network.',
  'Забронировать столик': 'Book a table',
  'Адрес': 'Address',
  'Позвонить': 'Call',
  'Построить маршрут': 'Get directions',
  'Официальный сайт': 'Official website',
  'Чаевые': 'Tips',
  'Оставить чаевые': 'Leave a tip',
  'На страницу заведения': 'Back to the venue',
  'Категории': 'Categories',
  'Открыть на': 'Open at',
  'Предпросмотр черновика': 'Draft preview',
  'Пароль скопирован': 'Password copied',
  'Дата и время визита по Минску': 'Date and time in Minsk time',
  'Дата': 'Date',
  'Время': 'Time',
  'Количество гостей': 'Number of guests',
  'Имя': 'Name',
  'Телефон': 'Phone',
  'Комментарий (по желанию)': 'Comment (optional)',
  'Предпросмотр формы': 'Form preview',
  'Заведение получит ваши контакты для подтверждения.': 'The venue will use your contact details to confirm.',
  'Отправить заявку': 'Send request',
  'Заявка отправлена. Дождитесь подтверждения заведения.': 'Request sent. Please wait for the venue to confirm.',
  'Получать статус заявки в Telegram': 'Get booking updates on Telegram',
  'Откройте бота и нажмите «Запустить».': 'Open the bot and tap Start.',
  'Оценка от 1 до 5': 'Rating from 1 to 5',
  'Спасибо за оценку': 'Thanks for your rating',
  'Что вам не понравилось?': 'What could have been better?',
  'Расскажите, что можно улучшить': 'Tell us what we could improve',
  'Имя (по желанию)': 'Name (optional)',
  'Место или филиал (по желанию)': 'Table or branch (optional)',
  'Отзыв и указанные данные увидит администратор заведения.': 'The venue manager will see your feedback and the details you provide.',
  'Отправить заведению': 'Send to the venue',
  'Отзыв отправлен заведению': 'Feedback sent to the venue',
  'Закрыть': 'Close',
  'Не удалось отправить. Проверьте данные и попробуйте ещё раз.': 'Could not submit. Check your details and try again.',
  'Меню': 'Menu',
  'Услуги': 'Services',
  'Меню пока пустое': 'The menu is empty',
  'Список услуг пока пуст': 'No services listed yet',
  'ВКонтакте': 'VK',
  'Яндекс': 'Yandex',
};
const guestDictionary = page.language === 'zh' ? chineseGuestText : page.language === 'en' ? englishGuestText : {};
const guestText = (text) => Object.hasOwn(guestDictionary, text) ? guestDictionary[text] : text;
const svg = (name, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="/assets/icons.svg#${name}"/></svg>`;
const html = (value = '') => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const nf = new Intl.NumberFormat('ru-RU');
const money = (value, currency) => new Intl.NumberFormat(page.language === 'en' ? 'en-GB' : page.language === 'zh' ? 'zh-CN' : 'ru-RU', { style: 'currency', currency }).format(value / 100);
const dateLabel = (value, options) => new Intl.DateTimeFormat('ru-RU', { ...options, timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z')).replace('.', '');
const actionInfo = {
  menu: ['Открытия каталога', 'book'], maps: ['Переходы к отзывам', 'star'],
  instagram: ['Instagram', 'instagram'], telegram: ['Telegram', 'telegram'], vk: ['ВКонтакте', 'vk'],
};
const reviewLabels = { yandex: 'Яндекс', google: 'Google' };
const bookingStatuses = { pending: 'Новая', confirmed: 'Подтверждена', declined: 'Отклонена', cancelled: 'Отменена' };
const bookingActions = { pending: [['confirmed', 'Подтвердить'], ['declined', 'Отклонить']], confirmed: [['cancelled', 'Отменить бронь']] };
const guestBlockLabels = {
  offer: 'Подарок или акция',
  hours: 'Время работы', wifi: 'Гостевой Wi-Fi', booking: 'Забронировать столик', feedback: 'Оцените нас',
  address: 'Адрес', phone: 'Позвонить', directions: 'Построить маршрут',
  appointment: 'Бронирование', website: 'Официальный сайт', tips: 'Чаевые',
  telegram: 'Telegram', instagram: 'Instagram', vk: 'ВКонтакте',
};
const catalogLabels = {
  menu: { title: 'Меню', icon: 'utensils', template: 'menu-template.json', empty: 'Меню пока пустое',
    nameExample: 'Капучино', categoryExample: 'Кофе', draft: 'Черновик меню', save: 'Сохранить меню' },
  services: { title: 'Услуги', icon: 'services', template: 'service-template.json', empty: 'Список услуг пока пуст',
    nameExample: 'Стрижка и укладка', categoryExample: 'Уход за волосами', draft: 'Черновик услуг', save: 'Сохранить услуги' },
};
const catalogLabel = (site) => site?.catalog_label === 'services' ? catalogLabels.services : catalogLabels.menu;
const socialBlocks = ['telegram', 'instagram', 'vk'];
const guestFormat = (site, key) => site.guest_block_styles?.[key] ?? (key === 'menu' || key === 'tips' ? 'tile' : 'row');
const tipLinks = {
  alpha: '«нетмонет» · Альфа-Банк',
  moneyapp: 'MoneyApp · БСБ Банк',
  teacode: '«Чай-код» · Беларусбанк',
  'bepaid-link': 'Платёжная ссылка bePaid',
};
const tipLabels = { ...tipLinks, bepaid: 'Оплата картой через bePaid' };
const staffTipProviders = ['alpha', 'moneyapp', 'teacode'];
const staffTipPath = (slug, id) => '/' + slug + '/tips/staff/' + id;
const themes = {
  light: 'Светлая', dark: 'Тёмная', coffee: 'Кофе', slate: 'Сланец', garden: 'Базилик',
  indigo: 'Индиго', lavender: 'Лаванда', peach: 'Персик', sand: 'Песок', walnut: 'Орех',
  sage: 'Шалфей', mint: 'Мята', pine: 'Хвоя', ocean: 'Океан', sky: 'Небо', steel: 'Сталь',
  graphite: 'Графит', berry: 'Ягода', plum: 'Слива', rose: 'Пыльная роза', coral: 'Коралл',
  honey: 'Мёд', lemon: 'Лимон', clay: 'Терракота', copper: 'Медь',
};
const featuredThemes = ['light', 'dark', 'coffee', 'slate', 'garden'];
const nextDay = (value, offset) => new Date(Date.parse(value + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
const nfcUrl = (site) => location.origin + '/' + site.slug + '?nfc=' + encodeURIComponent(site.nfc_key);
const googleMessages = {
  unavailable: 'Вход через Google ожидает подключения.',
  expired: 'Срок запроса истёк. Начните вход через Google заново.',
  cancelled: 'Вход через Google отменён.',
  failed: 'Не удалось войти через Google. Попробуйте ещё раз.',
  email: 'Для входа через Google используйте Gmail или Google Workspace.',
  denied: 'Для этого адреса нет доступа. Попросите владельца добавить ваш email во вкладке «Доступ» нужного мини-сайта.',
};
const telegramMessages = {
  unavailable: 'Вход через Telegram ожидает подключения.',
  expired: 'Срок запроса истёк. Начните вход через Telegram заново.',
  cancelled: 'Вход через Telegram отменён.',
  failed: 'Не удалось войти через Telegram. Попробуйте ещё раз.',
  phone: 'Подтвердите передачу номера в окне входа Telegram.',
  country: 'В Telegram должен быть указан белорусский номер с кодом +375.',
  denied: 'Номер из Telegram не назначен. Попросите владельца добавить его во вкладке «Доступ».',
};
const logo = (href = '/admin') => `<a class="brand" href="${href}" aria-label="Nefio. Главная"><span class="brand-icon">${svg('nfc', 24)}</span><span>Nefio</span></a>`;

async function api(path, options = {}) {
  const multipart = options.body instanceof FormData;
  const result = await fetch(path, {
    method: options.method || 'GET', credentials: 'same-origin', signal: options.signal,
    headers: { ...(options.body && !multipart ? { 'Content-Type': 'application/json' } : {}),
      ...(options.version != null ? { 'If-Match': '"' + options.version + '"' } : {}),
      ...(state.demoRole ? { 'x-demo-role': state.demoRole } : {}) },
    body: multipart ? options.body : options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await result.json();
  if (!result.ok) throw Object.assign(new Error(data.error || 'Не удалось загрузить данные.'), { status: result.status });
  return data;
}

function route() {
  const [, , root, slug, tab] = location.pathname.split('/');
  const section = visibleNavigation().find(([name]) => name === root);
  if (root === 'documents' && section) return { name: root, title: section[1], ...(documentsPanel?.route(slug, tab) || { tab: 'overview' }) };
  if (root === 'sites' && slug) return { name: 'detail', title: state.details?.site?.name || 'Мини-сайт', slug,
    tab: !tab || tab === 'menu' || tab === 'services' ? 'catalog' : tab };
  if (section) {
    const params = new URLSearchParams(location.search);
    return { name: root, title: section[1], site: params.get('site') || '', record: params.get('id') || '' };
  }
  return { name: 'overview', title: 'Обзор' };
}

const navigation = [
  ['overview', 'Обзор', 'home', '/admin'],
  ['sites', 'Мини-сайты', 'globe', '/admin/sites'],
  ['bookings', 'Бронирование', 'calendar', '/admin/bookings'],
  ['feedback', 'Отзывы', 'star', '/admin/feedback'],
  ['tips', 'Чаевые', 'wallet', '/admin/tips'],
  ['analytics', 'Аналитика', 'bars', '/admin/analytics'],
  ['documents', 'Документы', 'services', '/admin/documents'],
];
const visibleNavigation = () => navigation.filter(([name]) => (name !== 'bookings' || state.bookingsEnabled) &&
  (name !== 'documents' || state.user?.role === 'owner'));
const isNotificationPage = (path) => path === '/admin/feedback' || (state.bookingsEnabled && path === '/admin/bookings');

const bookingCount = (pending) => pending > 99 ? '99+' : nf.format(pending);
const bookingCountLabel = (pending) => `Новые заявки на бронирование: ${nf.format(pending)}`;

async function refreshBookingSummary() {
  if (!state.bookingsEnabled || document.hidden || !state.user || bookingSummaryLoading) return;
  const { role, email } = state.user;
  bookingSummaryLoading = true;
  try {
    const summary = await api('/api/bookings/summary', { signal: AbortSignal.timeout(8000) });
    if (role !== state.user?.role || email !== state.user?.email) return;
    const previous = state.bookingSummary;
    state.bookingSummary = summary;
    for (const count of app.querySelectorAll('[data-booking-count]')) {
      count.textContent = bookingCount(summary.pending);
      count.hidden = !summary.pending;
    }
    const indicator = app.querySelector('[data-booking-indicator]');
    if (indicator) {
      indicator.hidden = !summary.pending;
      indicator.setAttribute('aria-label', bookingCountLabel(summary.pending));
    }
    if (previous && summary.latest && summary.latest > (previous.latest ?? '')) {
      toast('Поступила новая заявка на столик', 'calendar');
    }
  } catch {
    // A failed background check should not interrupt the panel.
  } finally { bookingSummaryLoading = false; }
}

function structure(current, content) {
  const user = state.user;
  const pending = state.bookingSummary?.pending ?? 0;
  const badge = `<span class="booking-count" data-booking-count ${pending ? '' : 'hidden'}>${bookingCount(pending)}</span>`;
  return `<div class="workspace">
    <aside id="panelNavigation" class="sidebar ${state.mobileNav ? 'opened' : ''}" aria-label="Навигация">
      <div class="sidebar-brand">${logo()}</div>
      <nav class="nav-group" aria-label="Разделы панели">
        ${visibleNavigation().map(([key, label, icon, href]) => {
          const active = current.name === key || (key === 'sites' && current.name === 'detail');
          return `<a class="nav-link ${active ? 'active' : ''}" href="${href}" data-nav ${active ? 'aria-current="page"' : ''}>${svg(icon)} <span>${label}</span>${key === 'bookings' ? badge : ''}</a>`;
        }).join('')}
      </nav>
      <div class="sidebar-bottom">
        <a class="nav-link" href="/about">${svg('globe')} <span>О проекте</span></a>
        ${user.demo ? '<p class="demo-note">Демо-режим</p>' : ''}
      </div>
    </aside>
    ${state.mobileNav ? '<button class="nav-backdrop" data-action="mobile-nav" aria-label="Закрыть навигацию"></button>' : ''}
    <div class="main-frame">
      <header class="topbar">
        <div class="crumbs"><button class="icon-button mobile-toggle" type="button" data-action="mobile-nav" aria-label="Навигация" aria-controls="panelNavigation" aria-expanded="${state.mobileNav}">${svg('menu')}</button>
          <span class="crumb-root">Рабочее пространство</span><span class="crumb-separator">/</span>
          ${current.name === 'detail' ? `<a data-nav href="/admin/sites">Мини-сайты</a><span class="crumb-separator">/</span>` : ''}
          <strong>${html(current.title)}</strong>
        </div>
        ${state.bookingsEnabled ? `<a class="booking-indicator" href="/admin/bookings" data-nav data-booking-indicator aria-label="${bookingCountLabel(pending)}" ${pending ? '' : 'hidden'}>${svg('calendar')}${badge}</a>` : ''}
        <div class="account-wrap">
          <button class="account" data-action="account" aria-label="Профиль: ${html(user.name)}" aria-expanded="${state.showAccount}"><span class="avatar" aria-hidden="true">${html(user.name.slice(0, 1).toUpperCase())}</span>
            <span class="account-name"><strong>${html(user.name)}</strong><small>${user.role === 'owner' ? 'Владелец' : 'Администратор'}</small></span>${svg('chevron', 15)}
          </button>
          ${state.showAccount ? `<div class="account-menu">
            <p>${html(user.email)}</p>
            ${user.demo ? `<button data-action="switch-role">${svg('users', 18)} ${user.role === 'owner' ? 'Войти как администратор' : 'Войти как владелец'}</button>` :
              `${state.passwordAvailable && user.role === 'owner'
                ? `<button type="button" data-action="owner-password">${svg('settings', 18)} Логин и пароль</button>` : ''}
              <button type="button" data-action="signout">${svg('logout', 18)} Выйти</button>`}</div>` : ''}
        </div>
      </header>
      <main class="main-content">${content}</main>
    </div>
  </div>`;
}

function periodControl() {
  return `<label class="select-ui period-select">${svg('calendar', 18)}<select id="period" aria-label="Период">${[7, 14, 30].map((days) =>
    `<option value="${days}" ${state.days === days ? 'selected' : ''}>Последние ${days} дней</option>`).join('')}</select>${svg('chevron', 15)}</label>`;
}

function button(label, icon, action, style = 'primary') {
  return `<button class="button ${style}" type="button" data-action="${action}">${icon ? svg(icon, 18) : ''}${label}</button>`;
}

const linkButton = (label, icon, href, attrs = '') => `<a class="button secondary" href="${html(href)}" ${attrs}>${svg(icon, 17)}${label}</a>`;
const createButton = () => state.user.role === 'owner' ? button('Создать мини-сайт', 'plus', 'new-site') : '';

function nfcIntroduction() {
  return `<section class="nfc-intro">
    <span class="nfc-mark">${svg('nfc', 24)}</span>
    <div><h2>Страницы заведений с NFC</h2><p>Гости открывают меню, отзывы и соцсети, поднося телефон к метке</p></div>
  </section>`;
}

function change(current, previous) {
  if (!previous) return current ? '<span class="metric-new">Новые данные</span>' : '<span class="metric-new">Нет изменений</span>';
  const percent = Math.round((current - previous) / previous * 1000) / 10;
  const label = (percent > 0 ? '+' : '') + nf.format(percent) + '%';
  return `<span class="metric-change ${percent < 0 ? 'down' : ''}">${label}</span><span>к прошлому периоду</span>`;
}

function metrics(data) {
  const { current, comparison } = data;
  return `<section class="metrics" aria-label="Ключевые показатели">
  ${[
    ['Всего посещений', current.nfc + current.direct, comparison.nfc + comparison.direct],
    ['Переходы с NFC', current.nfc, comparison.nfc, true],
    ['Открытия каталога', current.menu, comparison.menu],
    ['Переходы к отзывам', current.maps, comparison.maps],
  ].map(([label, value, prev, highlighted]) =>
    `<article class="panel metric${highlighted ? ' metric-nfc' : ''}"><div class="metric-head">${label}</div>
      <strong class="metric-number">${nf.format(value)}</strong><div class="metric-foot">${change(value, prev)}</div></article>`).join('')}
  </section>`;
}

function pointPath(points) {
  return points.map(([x, y], index) => {
    if (!index) return 'M ' + x + ' ' + y;
    const [px, py] = points[index - 1];
    const middle = (px + x) / 2;
    return `C ${middle} ${py}, ${middle} ${y}, ${x} ${y}`;
  }).join(' ');
}

function chart(data) {
  const width = 640;
  const height = 192;
  const ticks = [4, 3, 2, 1, 0];
  const maximum = Math.max(10, ...data.series.flatMap(({ nfc, direct }) => [nfc, direct]));
  const raw = maximum / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((value) => value * magnitude >= raw) * magnitude;
  const limit = step * 4;
  const fraction = (index) => index / Math.max(1, data.series.length - 1);
  const y = (value) => height - height * value / limit;
  const points = (key) => data.series.map((item, index) => [width * fraction(index), y(item[key])]);
  const nfc = pointPath(points('nfc'));
  const direct = pointPath(points('direct'));
  const dateTicks = data.series.length <= 7 ? data.series.map((_, index) => index) :
    Array.from({ length: 7 }, (_, index) => Math.round(index * (data.series.length - 1) / 6));
  return `<article class="panel chart-panel"><div class="chart-heading">
    <h2>Посещения по дням</h2>
    <div class="legend" aria-label="Источники"><span><i></i>С NFC</span><span><i></i>Другие</span></div>
    </div>
    <div class="chart-canvas">
      <div class="y-labels" aria-hidden="true">${ticks.map((tick) => `<span>${nf.format(step * tick)}</span>`).join('')}</div>
      <div class="chart-plot"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="График NFC и других посещений по дням">
        ${ticks.map((tick) => `<line class="chart-gridline" x1="0" y1="${y(step * tick)}" x2="${width}" y2="${y(step * tick)}" vector-effect="non-scaling-stroke"/>`).join('')}
        <path class="chart-area" d="${nfc} L ${width} ${height} L 0 ${height} Z"/>
        <path class="chart-series chart-direct" d="${direct}" vector-effect="non-scaling-stroke"/>
        <path class="chart-series chart-nfc" d="${nfc}" vector-effect="non-scaling-stroke"/>
        ${data.series.map((point, index) => {
          const label = `${dateLabel(point.day, { day: 'numeric', month: 'long' })}: NFC — ${nf.format(point.nfc)}, другие — ${nf.format(point.direct)}`;
          const hitWidth = width / Math.max(1, data.series.length - 1);
          const x = width * fraction(index);
          const start = Math.max(0, x - hitWidth / 2);
          const end = Math.min(width, x + hitWidth / 2);
          return `<rect class="chart-hit" x="${start}" y="0" width="${end - start}" height="${height}" aria-label="${html(label)}"><title>${html(label)}</title></rect>`;
        }).join('')}
      </svg><div class="x-labels">${dateTicks.map((index, position) =>
        `<span style="--day:${fraction(index) * 100}%" class="${position === Math.floor(dateTicks.length / 2) ? 'major-date' : ''}">${html(dateLabel(data.series[index].day, { day: 'numeric', month: 'short' }))}</span>`).join('')}</div></div>
    </div>
    </article>`;
}

function actions(data, full = false) {
  const relevant = full ? Object.entries(actionInfo) : Object.entries(actionInfo).filter(([key]) => key === 'menu' || key === 'maps' || data.current[key] > 0).slice(0, 4);
  const maximum = Math.max(1, ...relevant.map(([key]) => data.current[key]));
  return `<article class="panel actions-panel"><h2>Действия гостей</h2><div class="action-stats">
    ${relevant.map(([key, [label, icon]]) => `<div class="action-stat">${svg(icon)}
    <div class="action-stat-body"><div><span>${label}</span><strong>${nf.format(data.current[key])}</strong></div>
    <div class="progress"><i style="width:${data.current[key] / maximum * 100}%"></i></div></div></div>`).join('')}
  </div></article>`;
}

function tipsAnalytics({ counts, paid }) {
  const countFor = (method, source) => counts.find((row) => row.method === method && row.source === source)?.count || 0;
  return `<section class="site-section"><div class="section-heading"><h2>Оплаты и переходы</h2></div>
    <div class="tip-metrics"><article class="panel metric"><div class="metric-head">Подтверждённые оплаты</div>
    <strong class="metric-number">${nf.format(paid.count)}</strong></article>
    <article class="panel metric"><div class="metric-head">Сумма подтверждённых чаевых</div>
    <strong class="metric-number">${money(paid.amount, 'BYN')}</strong></article></div>
    <div class="panel table-wrap"><table><thead><tr><th>Способ</th><th class="numeric">С NFC</th><th class="numeric">Другие переходы</th></tr></thead>
    <tbody>${Object.entries(tipLabels).map(([method, label]) => `<tr><td>${html(label)}</td><td class="numeric">${nf.format(countFor(method, 'nfc'))}</td><td class="numeric">${nf.format(countFor(method, 'direct'))}</td></tr>`).join('')}</tbody></table></div>
  </section>`;
}

function siteIcon(site, large = false) {
  const logoPhoto = site.logo_photo_url || site.logo_url;
  if (logoPhoto) return `<img class="site-icon" src="${html(logoPhoto)}" alt="">`;
  const initial = site.name?.match(/[\p{L}\p{N}]/u)?.[0]?.toLocaleUpperCase('ru');
  return `<span class="site-icon site-monogram${large ? ' large' : ''}" aria-hidden="true">${initial ? html(initial) : svg('globe')}</span>`;
}

function statusBadge(status) {
  return `<span class="status ${status}"><i></i>${status === 'live' ? 'Опубликован' : 'Черновик'}</span>`;
}

function siteCards(sites) {
  return sites.length ? `<div class="site-grid">${sites.map((site) => `<a class="panel site-card" href="/admin/sites/${site.slug}" data-nav>
    <span class="site-card-main">${siteIcon(site)}<span class="site-card-name"><strong>${html(site.name)}</strong><small>${html(site.type)}</small></span></span>
    ${statusBadge(site.status)}
    <span class="site-card-bottom">/${site.slug}</span>
  </a>`).join('')}</div>` : `<div class="panel empty"><h3>Пока нет мини-сайтов</h3><p>${state.user.role === 'owner' ? 'Создайте первую страницу для заведения.' : 'Владелец может назначить вам доступ к странице.'}</p>${createButton()}</div>`;
}

function overviewContent(data) {
  return `<div class="page-heading"><div><h1>Обзор</h1><p>Статистика и управление вашими мини-сайтами.</p></div>
    <div class="heading-actions">${periodControl()}${createButton()}</div></div>
    ${nfcIntroduction()}${metrics(data)}
    <div class="chart-layout">${chart(data)}${actions(data)}</div>
    <section class="site-section"><div class="section-heading"><div><h2>Мини-сайты</h2><p>Страницы ваших заведений</p></div>
      <a class="text-link" data-nav href="/admin/sites">Все сайты</a></div>
      ${siteCards(data.sites.slice(0, 3))}
    </section>`;
}

function analyticsContent(data) {
  return `<div class="page-heading"><div><h1>Аналитика</h1><p>Посещения и действия гостей за выбранный период.</p></div><div class="heading-actions">
  ${siteFilterControl(data.sites)}
  ${periodControl()}</div></div>${metrics(data)}<div class="chart-layout">${chart(data)}${actions(data, true)}</div>
  <section class="site-section"><div class="section-heading"><div><h2>По мини-сайтам</h2><p>Посещения и переходы с меток</p></div></div>
  ${data.sites.length ? `<div class="panel table-wrap"><table><thead><tr><th>Мини-сайт</th><th>Статус</th><th class="numeric">Все посещения</th><th class="numeric">С NFC</th></tr></thead><tbody>
  ${data.sites.map((site) => `<tr><td><a class="table-site" data-nav href="/admin/sites/${site.slug}">${siteIcon(site)}<strong>${html(site.name)}</strong></a></td>
  <td>${statusBadge(site.status)}</td><td class="numeric">${nf.format(site.visits)}</td><td class="numeric">${nf.format(site.nfc)}</td></tr>`).join('')}
  </tbody></table></div>` : siteCards([])}</section>`;
}

function siteOptions(sites) {
  const selected = route().site;
  return `<option value="">Все мини-сайты</option>${sites.map(({ slug, name }) =>
    `<option value="${html(slug)}" ${slug === selected ? 'selected' : ''}>${html(name)}</option>`).join('')}`;
}

function siteFilterControl(sites) {
  return `<label class="select-ui">${svg('globe', 18)}<select id="siteFilter" aria-label="Мини-сайт">${siteOptions(sites)}</select>${svg('chevron', 15)}</label>`;
}

function tipsContent({ sites, tips, settings }) {
  return `<div class="page-heading"><div><h1>Чаевые</h1><p>Переходы по платёжным ссылкам и оплаты, подтверждённые bePaid.</p></div>
    <div class="heading-actions">${siteFilterControl(sites)}${periodControl()}</div></div>
    ${settings ? tipStaffPanel(settings.staff) + tipsForm(settings, route().site) : state.user.role === 'owner' && sites.length
      ? '<p class="muted tips-settings-hint">Выберите заведение, чтобы настроить чаевые.</p>' : ''}
    ${tipsAnalytics(tips)}`;
}

function sitesContent(data) {
  const description = state.user.role === 'owner'
    ? 'Управляйте страницами, NFC-ссылками, меню и услугами заведений.'
    : 'Редактируйте назначенные вам мини-сайты. Новые страницы создаёт владелец платформы.';
  return `<div class="page-heading"><div><h1>Мини-сайты</h1><p>${description}</p></div><div class="heading-actions">${createButton()}</div></div>
  ${data.sites.length ? `<div class="site-toolbar"><label class="search-input">${svg('search', 18)}<input id="siteSearch" type="search" placeholder="Поиск по названию или адресу" autocomplete="off" aria-label="Поиск мини-сайтов"></label><span>${nf.format(data.sites.length)} в списке</span></div>` : ''}
  <div id="searchResults">${siteCards(data.sites)}</div>`;
}

const customThemeLabel = 'Своя тема';
const themeColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value ?? '') ? value : fallback;
const themeBackground = (site) => themeColor(site.theme_background, '#f7ede2');
const themeButton = (site) => themeColor(site.theme_button, '#794826');

function themeInk(color) {
  const values = color.slice(1).match(/.{2}/g).map((hex) => {
    const channel = parseInt(hex, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

function customThemeStyle(site) {
  const background = themeBackground(site);
  const button = themeButton(site);
  return `--custom-background:${background};--custom-button:${button};--custom-ink:${themeInk(background)};--custom-button-ink:${themeInk(button)}`;
}

function applyLandingTheme(site) {
  document.body.classList.add('landing-body', 'landing-' + site.theme);
  if (site.theme === 'custom') {
    for (const prop of customThemeStyle(site).split(';')) {
      const [name, value] = prop.split(':');
      document.body.style.setProperty(name, value);
    }
  }
}

function themeSwatch(key, palette = {}) {
  const style = key === 'custom' ? ` style="${customThemeStyle(palette)}"` : '';
  return `<span class="theme-sample landing-body landing-${key}"${style} aria-hidden="true">
    <span class="theme-sample-hero"></span><span class="theme-sample-button"></span>
  </span><span class="theme-title">${key === 'custom' ? customThemeLabel : themes[key]}</span>`;
}

function themeChoices(selected, palette) {
  const keys = selected === 'custom' || featuredThemes.includes(selected) ? featuredThemes : [...featuredThemes.slice(0, -1), selected];
  return [...keys, 'custom'].map((key) => `<label class="theme-choice">
    <input type="radio" class="sr-only" name="theme" value="${key}" ${selected === key ? 'checked' : ''}>
    <span class="theme-tile">${themeSwatch(key, palette)}</span>
  </label>`).join('');
}

function themePicker(site) {
  const selected = site.theme === 'custom' || Object.hasOwn(themes, site.theme) ? site.theme : 'coffee';
  return `<fieldset class="theme-picker"><legend>Цветовая тема</legend>
    <div class="theme-grid" data-theme-choices>${themeChoices(selected, site)}</div>
    <button class="button secondary theme-more" type="button" data-action="theme-catalogue" aria-haspopup="dialog">Показать ещё</button>
    <fieldset class="custom-theme-editor" data-custom-theme ${selected === 'custom' ? '' : 'hidden disabled'}>
      <legend>Цвета своей темы</legend>
      <div class="form-grid">
        <label>Цвет фона<input type="color" name="theme_background" value="${themeBackground(site)}"></label>
        <label>Цвет кнопок<input type="color" name="theme_button" value="${themeButton(site)}"></label>
      </div>
      <div class="landing-body landing-custom theme-preview custom-theme-preview" data-custom-preview style="${customThemeStyle(site)}">
        <div class="public-hero"><div class="public-hero-inner"><h3>${html(site.name || 'Ваше заведение')}</h3></div></div>
        <div class="theme-preview-actions"><span class="public-button main-action">Пример кнопки</span></div>
      </div>
    </fieldset>
  </fieldset>`;
}

function pickerColors(picker) {
  return Object.fromEntries([...picker.querySelectorAll('input[type="color"]')].map((input) => [input.name, input.value]));
}

function updateCustomTheme(picker) {
  const editor = picker.querySelector('[data-custom-theme]');
  editor.hidden = editor.disabled = !picker.querySelector('input[value="custom"]').checked;
  const style = customThemeStyle(pickerColors(picker));
  editor.querySelector('[data-custom-preview]').style.cssText = style;
  picker.querySelector('.theme-sample.landing-custom').style.cssText = style;
}

function openThemeCatalogue(opener) {
  const picker = opener.closest('.theme-picker');
  const selected = picker.querySelector('input[name="theme"]:checked')?.value ?? 'coffee';
  const form = picker.closest('form');
  const venue = form.elements.name?.value.trim() || state.details?.site.name || 'Ваше заведение';
  const type = form.elements.type?.value.trim() || state.details?.site.type || '';
  const dialog = document.createElement('dialog');
  dialog.className = 'theme-catalogue';
  dialog.setAttribute('aria-labelledby', 'themeCatalogueTitle');
  let preview;

  function render() {
    dialog.innerHTML = `<div class="modal-view">
      <div class="modal-header"><h2 id="themeCatalogueTitle">${preview ? 'Предпросмотр · ' + themes[preview] : 'Все темы'}</h2>
        <button type="button" class="icon-button" data-theme-close aria-label="Закрыть">${svg('close')}</button></div>
      ${preview ? `<div class="theme-preview landing-body landing-${preview}">
        <div class="public-hero"><div class="public-hero-inner">
          <span class="site-icon">${svg('globe')}</span><div class="public-identity">${type ? `<p class="public-type">${html(type)}</p>` : ''}
          <h3>${html(venue)}</h3></div>
        </div></div>
        <div class="theme-preview-actions" aria-hidden="true"><span class="public-button main-action">${catalogLabel(state.details?.site).title}</span>
          <span class="public-button">Оценить заведение</span></div>
      </div>
      <div class="theme-preview-footer">
        <button type="button" class="button secondary" data-theme-back>Назад</button>
        <button type="button" class="button primary" data-theme-apply>Применить</button>
      </div>` : `<div class="theme-grid">${Object.keys(themes).map((key) => `<button
        type="button" class="theme-tile${key === selected ? ' is-current' : ''}" data-theme-preview="${key}"${key === selected ? ' aria-current="true"' : ''}>${themeSwatch(key)}</button>`).join('')}</div>`}
    </div>`;
  }

  dialog.addEventListener('click', (event) => {
    event.stopPropagation();
    const choice = event.target.closest('[data-theme-preview]');
    if (choice) {
      preview = choice.dataset.themePreview;
      render();
      dialog.querySelector('[data-theme-back]').focus();
    } else if (event.target.closest('[data-theme-back]')) {
      const previous = preview;
      preview = null;
      render();
      dialog.querySelector('[data-theme-preview="' + previous + '"]').focus();
    } else if (event.target.closest('[data-theme-apply]')) {
      picker.querySelector('[data-theme-choices]').innerHTML = themeChoices(preview, pickerColors(picker));
      updateCustomTheme(picker);
      dialog.close();
    } else if (event.target.closest('[data-theme-close]') || event.target === dialog) {
      dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    opener.focus();
  }, { once: true });
  document.body.append(dialog);
  render();
  dialog.showModal();
}

const siteLinks = {
  website_url: ['Официальный сайт', 'https://example.com'],
  vk_url: ['ВКонтакте', 'vk.com/…'],
  telegram_url: ['Telegram', 't.me/…'],
  instagram_url: ['Instagram', 'instagram.com/…'],
};

function siteOption(name, label, enabled, fields) {
  return `<div class="site-link-option" data-site-option>
    <label class="check-label"><input type="checkbox" name="${name}" data-site-toggle ${enabled ? 'checked' : ''}>${label}</label>
    <div class="site-option-fields" data-site-fields ${enabled ? '' : 'hidden'}>${fields}</div>
  </div>`;
}

function siteLinkOption(site, key, label, placeholder) {
  const enabled = key === 'website_url' ? !!site.show_website :
    !!site[key] && !site.hidden_links?.includes(key);
  return siteOption('enable_' + key, label, enabled, `<label>
      <span class="sr-only">Ссылка · ${label}</span>
      <input name="${key}" ${key === 'website_url' ? 'type="url"' : 'inputmode="url"'}
        maxlength="2048" placeholder="${placeholder}" value="${html(site[key])}" data-site-required ${enabled ? 'required' : 'disabled'}>
    </label>`);
}

function updateSiteOptionFields(toggle) {
  const wrap = toggle.closest('[data-site-option]').querySelector('[data-site-fields]');
  wrap.hidden = !toggle.checked;
  for (const input of wrap.querySelectorAll('input, textarea')) {
    input.disabled = !toggle.checked;
    input.required = toggle.checked && input.hasAttribute('data-site-required');
  }
}

function siteForm(site = {}) {
  const isNew = !site.slug;
  const value = (key, fallback = '') => html(site[key] ?? fallback);
  const hoursEnabled = !!(site.show_hours ?? site.opening_hours);
  const wifiEnabled = !!(site.show_wifi ?? (site.wifi_name || site.wifi_password));
  return `<form id="siteForm" class="form-stack site-editor">
  <fieldset class="form-stack site-contact-fields"><legend>О заведении</legend><div class="form-grid">
  <label>Название<input name="name" maxlength="80" required placeholder="Moka Coffee" value="${value('name')}"></label>
  <label>Тип заведения<input name="type" maxlength="50" required placeholder="Кофейня" value="${value('type')}"></label>
  </div>
  ${isNew ? '<label>Адрес страницы<div class="input-prefix"><span>/</span><input name="slug" maxlength="48" pattern="[a-z0-9]+(-[a-z0-9]+)*" required placeholder="moka-coffee" autocomplete="off"></div><small>Латинские буквы, цифры и дефисы. Адрес закрепляется за страницей.</small></label>' : ''}
  <label>Описание<textarea name="description" rows="3" maxlength="260" placeholder="Коротко о заведении">${value('description')}</textarea></label>
  <div class="form-grid"><label>Валюта<select name="currency">${['BYN', 'RUB', 'KZT', 'USD', 'EUR'].map((key) => `<option ${site.currency === key ? 'selected' : ''}>${key}</option>`).join('')}</select></label>
  <label>Статус<select name="status"><option value="draft">Черновик</option><option value="live" ${site.status === 'live' ? 'selected' : ''}>Опубликован</option></select></label></div>
  </fieldset>
  <fieldset class="form-stack site-contact-fields"><legend>Оформление</legend>
  ${isNew ? '' : `<input type="hidden" name="previous_theme" value="${value('theme')}"><input type="hidden" name="previous_theme_version" value="${value('theme_version')}">`}
  ${themePicker(site)}
  <div class="site-photo-grid">
    ${photoEditor('logo_photo', 'Логотип', site.logo_photo_url, 'logo_url', site.logo_url)}
    ${photoEditor('cover_photo', 'Обложка', site.cover_photo_url, 'cover_url', site.cover_url)}
  </div>
  </fieldset>
  <fieldset class="form-stack site-contact-fields"><legend>Ссылки для гостей</legend>
    ${Object.entries(siteLinks).map(([key, [label, placeholder]]) => siteLinkOption(site, key, label, placeholder)).join('')}
  </fieldset>
  <fieldset class="form-stack site-contact-fields"><legend>Контакты и бронирование</legend>
    <div class="form-grid">
      <label>Адрес заведения<input name="contact_address" maxlength="240" autocomplete="off" value="${value('contact_address')}"></label>
      <label>Телефон для гостей<input name="contact_phone" type="tel" maxlength="32" autocomplete="off" placeholder="+375…" value="${value('contact_phone')}"></label>
      <label>Ссылка для маршрута<input name="directions_url" type="url" maxlength="2048" placeholder="https://…" value="${value('directions_url')}"></label>
      <label>Телефон или ссылка для бронирования<input name="appointment_url" maxlength="2048" placeholder="+375… или https://…" value="${html((site.appointment_url ?? '').replace(/^tel:/, ''))}"></label>
    </div>
    <p class="muted">Пустые поля скрыты на гостевой странице.</p>
  </fieldset>
  <fieldset class="form-stack site-contact-fields"><legend>Для гостей</legend>
    ${siteOption('show_hours', 'Время работы', hoursEnabled, `<label>График работы
      <textarea name="opening_hours" maxlength="240" rows="3" placeholder="Пн–Пт 08:00–21:00" data-site-required ${hoursEnabled ? 'required' : 'disabled'}>${value('opening_hours')}</textarea>
    </label>`)}
    ${siteOption('show_wifi', 'Гостевой Wi-Fi', wifiEnabled, `<div class="form-grid">
      <label>Название сети<input name="wifi_name" maxlength="80" value="${value('wifi_name')}" ${wifiEnabled ? '' : 'disabled'}></label>
      <label>Гостевой пароль<input name="wifi_password" maxlength="128" autocomplete="off" value="${value('wifi_password')}" ${wifiEnabled ? '' : 'disabled'}></label>
    </div>`)}
  </fieldset>
  <p class="form-error" role="alert"></p><div class="form-footer">${isNew ? button('Отмена', '', 'close-dialog', 'secondary') : ''}
  <button class="button primary" type="submit">${isNew ? 'Создать сайт' : 'Сохранить изменения'}</button></div></form>`;
}

function offerSettings(site) {
  return `<section class="panel form-panel"><h2 class="offer-settings-title">${svg('gift', 20)}Подарок или акция</h2>
    <form id="offerSettingsForm" class="form-stack" data-version="${site.guest_version}">
      <label class="check-label"><input type="checkbox" name="show_offer" ${site.show_offer ? 'checked' : ''}>Показывать на гостевой странице</label>
      <label>Название<input name="offer_title" maxlength="100" placeholder="Второй капучино в подарок до 12:00" value="${html(site.offer_title)}"></label>
      <label><span>Описание и условия <span class="muted">(необязательно)</span></span>
        <textarea name="offer_description" maxlength="1200" rows="4">${html(site.offer_description)}</textarea>
      </label>
      <p class="form-error" role="alert"></p>
      <div class="form-footer"><button type="submit" class="button primary">Сохранить</button></div>
    </form></section>`;
}

function guestLayoutForm(site) {
  const order = site.guest_order.filter((key) => state.bookingsEnabled || key !== 'booking');
  return `<section class="panel form-panel"><h2>Для гостей</h2>
    <form id="guestLayoutForm" class="form-stack" data-version="${site.guest_version}">
      <label>Как показывать соцсети
        <select name="guest_social_style">
          <option value="icons">Иконки</option>
          <option value="buttons" ${site.guest_social_style === 'buttons' ? 'selected' : ''}>Кнопки с названиями</option>
        </select>
      </label>
      <fieldset class="form-stack site-contact-fields"><legend>Порядок и формат элементов</legend>
        <p class="muted">Перетаскивайте элементы за ручки. Соседние блоки встанут рядом. Кнопки займут отдельные строки.</p>
        <ol class="guest-order">${order.map((key) => {
          const label = key === 'menu' ? catalogLabel(site).title : guestBlockLabels[key];
          return `<li data-guest-block="${key}">${sortHandle(label)}<span>${label}</span>${socialBlocks.includes(key) ? '' :
            `<select class="guest-format" data-guest-format="${key}" aria-label="Формат для «${label}»">
              <option value="row" ${guestFormat(site, key) === 'row' ? 'selected' : ''}>${key === 'hours' || key === 'address' ? 'Строка' : 'Кнопка'}</option>
              <option value="tile" ${guestFormat(site, key) === 'tile' ? 'selected' : ''}>Блок</option>
            </select>`}</li>`;
        }).join('')}</ol>
      </fieldset>
      <p class="form-error" role="alert"></p>
      <div class="form-footer"><button type="submit" class="button primary">Сохранить</button></div>
    </form></section>`;
}

function reviewSettings(site) {
  const enabled = !!site.show_reviews;
  return `<details class="panel form-panel feedback-settings"><summary>Настройки отзывов</summary>
    <form id="reviewSettingsForm" class="form-stack" data-version="${site.guest_version}">
      ${siteOption('show_reviews', 'Показывать кнопку «Оценить заведение»', enabled, `<div class="form-stack">
        <p class="muted">При оценке 1–3 гость может отправить приватный отзыв. Добавьте ссылки, чтобы гости также могли оставить отзыв на картах.</p>
        <div class="form-grid">${Object.entries(reviewLabels).map(([key, label]) => `<label>${label}
          <input name="${key}_review_url" type="url" maxlength="2048" placeholder="https://…" value="${html(site[key + '_review_url'])}" ${enabled ? '' : 'disabled'}>
        </label>`).join('')}</div>
      </div>`)}
      <p class="form-error" role="alert"></p>
      <div class="form-footer"><button type="submit" class="button primary">Сохранить</button></div>
    </form></details>`;
}

function bookingSettings(site, notifications) {
  return `<details class="panel form-panel feedback-settings"><summary>Настройки бронирования</summary>
    <form id="bookingSettingsForm" class="form-stack">
      <input type="hidden" name="previous_show_booking" value="${Number(!!site.show_booking)}">
      <label class="check-label"><input type="checkbox" name="show_booking" ${site.show_booking ? 'checked' : ''}>Принимать заявки на бронирование</label>
      <p class="muted">На опубликованной странице появится кнопка «Забронировать столик».</p>
      <p class="form-error" role="alert"></p>
      <div class="form-footer"><button type="submit" class="button primary">Сохранить</button></div>
    </form>
    ${notifications ? `<ul class="booking-channels">
      <li>Панель: новые заявки отмечаются счётчиком.</li>
      <li>Почта: ${notifications.emailReady ? 'письма отправляются назначенным администраторам.' : 'отправка ещё не настроена на сервере.'}</li>
      <li>Telegram: ${notifications.ready && notifications.staffConnected ? 'служебный чат подключён.' : 'служебные оповещения ещё не подключены.'}</li>
    </ul>` : ''}</details>`;
}

function telegramSettings(settings) {
  if (!settings) return `<details class="panel form-panel feedback-settings telegram-settings"><summary>Уведомления Telegram</summary>
    <p class="muted">Статус уведомлений временно недоступен.</p>${button('Обновить', '', 'telegram-refresh', 'secondary')}</details>`;
  const { ready, staffConnected, guestEnabled } = settings;
  return `<details class="panel form-panel feedback-settings telegram-settings"><summary>Уведомления Telegram</summary>
    ${ready ? '' : '<p class="muted">Бот Nefio ещё не подключён на сервере.</p>'}
    <div class="form-stack">
      <p>${staffConnected ? 'Служебный чат подключён.' : 'Служебный чат ещё не подключён.'} ${state.bookingsEnabled
        ? 'В этот чат приходят новые заявки на столик и уведомления об оценках 1–3 с приватным отзывом.'
        : 'В этот чат приходят уведомления, когда гость ставит 1–3 звезды и отправляет приватный отзыв.'}</p>
      <div class="heading-actions">
        ${ready ? button(staffConnected ? 'Сменить чат' : 'Подключить чат', 'telegram', 'telegram-connect', 'secondary') : ''}
        ${staffConnected ? button('Отключить чат', '', 'telegram-disconnect', 'secondary') : ''}
        ${ready ? button('Проверить статус', '', 'telegram-refresh', 'secondary') : ''}
      </div>
      <p data-telegram-connect hidden>Откройте ссылку с аккаунта сотрудника и нажмите «Запустить» в личном чате с ботом. Ссылка действует 15 минут.
        <a class="text-link" data-telegram-connect-link target="_blank" rel="noopener noreferrer">Открыть Telegram</a></p>
    </div>
    ${state.bookingsEnabled ? `<form id="telegramSettingsForm" class="form-stack">
      <label class="check-label"><input type="checkbox" name="guest_enabled" ${guestEnabled ? 'checked' : ''} ${ready || guestEnabled ? '' : 'disabled'}>Уведомлять гостей о статусе брони</label>
      <p class="muted">Гость сам подключает уведомления после отправки заявки.</p>
      <p class="form-error" role="alert"></p>
      ${ready || guestEnabled ? '<div class="form-footer"><button type="submit" class="button primary">Сохранить</button></div>' : ''}
    </form>` : ''}</details>`;
}

function sortHandle(name) {
  return `<button type="button" class="sort-handle" data-sort-handle title="Перетащить" aria-label="Изменить порядок: ${html(name)}" aria-keyshortcuts="ArrowUp ArrowDown">${svg('grip', 20)}</button>`;
}

function itemVisibility(item) {
  const label = item.available ? 'Скрыть' : 'Показать';
  return `<button class="button secondary" type="button" data-action="toggle-item-visibility" data-id="${html(item.id)}"
    aria-label="${item.available ? 'Скрыть от гостей' : 'Показать гостям'} ${html(item.name)}">${label}</button>
    <span class="muted">${item.available ? 'В меню' : 'Скрыта'}</span>`;
}

function itemsContent(site, items) {
  const catalog = catalogLabel(site);
  const buttonStatus = !site.show_menu ? 'скрыта с гостевой страницы' : site.menu_url && !site.catalog_extra_url ? 'открывает внешнюю ссылку' : 'показывается гостям';
  const draft = menuDrafts.get(site.slug);
  if (draft) items = draftMenuItems(items, draft);
  return `<section class="catalog-editor"><div class="panel catalog-editor-header"><div><h2>${catalog.title}</h2><p>Кнопка «${catalog.title}» ${buttonStatus}.</p>${items.length > 1 ? '<p>Перетаскивайте позиции за ручки, чтобы изменить порядок.</p>' : ''}
      ${items.length ? '<p>Правки и порядок позиций публикуются после сохранения.</p>' : ''}</div>
    <div class="heading-actions">${button('Настройки', 'settings', 'menu-link', 'secondary')}
    ${button('Импорт из файла', '', 'menu-import', 'secondary')}${button('Добавить позицию', 'plus', 'new-item')}</div></div>
    ${items.length ? `<div class="panel table-wrap"><table id="menuItemList"><thead><tr><th><span class="sr-only">Порядок</span></th><th>Название</th><th>Категория</th><th class="numeric">Цена</th><th><span class="sr-only">Действия</span></th></tr></thead>
      <tbody>${items.map((item) => `<tr data-menu-row="${html(item.id)}"><td class="item-order-cell">
      ${items.length > 1 ? sortHandle(item.name) : ''}</td>
      <td><div class="table-item">${item.photo_url ? `<img src="${html(item.photo_url)}" alt="" width="48" height="48" loading="lazy" decoding="async">` : ''}
      <div><strong>${html(item.name)}</strong>${item.description ? `<small class="table-note">${html(item.description)}</small>` : ''}
      ${item.draftConflict ? '<small class="table-note menu-edit-conflict">Позиция изменилась. Откройте правку.</small>' : ''}
      <div class="item-visibility">${itemVisibility(item)}</div></div></div></td>
      <td>${html(item.category)}</td><td class="numeric">${money(item.price, site.currency)}</td>
      <td><div class="row-actions"><button class="icon-button" data-action="edit-item" data-id="${html(item.id)}" aria-label="Редактировать ${html(item.name)}">${svg('pencil', 18)}</button>
      <button class="icon-button danger" data-action="delete-item" data-id="${html(item.id)}" aria-label="Удалить ${html(item.name)}">${svg('trash', 18)}</button></div></td></tr>`).join('')}</tbody></table></div>` :
      `<div class="panel empty"><h3>${catalog.empty}</h3><p>Добавьте позицию с названием и ценой.</p></div>`}
    ${menuDraftControls(draft, catalog)}</section>`;
}

function draftMenuItems(items, draft) {
  const display = new Map(items.map((item) => {
    const edit = draft.edits.get(item.id);
    return [item.id, edit ? { ...item, ...edit.fields, photo_url: edit.photoUrl || (edit.removePhoto ? null : item.photo_url),
      draftConflict: edit.version !== item.edit_version } : item];
  }));
  return [...new Set([...(draft.order ?? []), ...display.keys()])].map((id) => display.get(id)).filter(Boolean);
}

function menuDraftControls(draft, catalog) {
  const pending = draft?.edits.size || draft?.order || draft?.error;
  return `<div class="panel menu-draft-bar" ${pending ? '' : 'hidden'}>
    <div><p role="status">${draft?.saving ? 'Сохраняем позиции…' : pending ? catalog.draft : ''}</p>
      ${draft?.error ? `<p class="form-error" role="alert">${html(draft.error)}</p>` : ''}
      ${draft?.orderConflict ? '<p class="muted">Порядок изменился на сайте. Проверьте список и подтвердите свой порядок или перетащите позиции снова.</p>' : ''}</div>
    <div class="heading-actions">
      ${draft?.orderConflict ? '<button type="button" class="button secondary" data-action="accept-menu-draft-order">Оставить мой порядок</button>' : ''}
      <button type="button" class="button secondary" data-action="discard-menu-draft" ${draft?.saving ? 'disabled' : ''}>Отменить правки</button>
      <button type="button" class="button primary" data-action="publish-menu-draft" ${draft?.saving || draft?.orderConflict || !(draft?.edits.size || draft?.order) ? 'disabled' : ''}>${catalog.save}</button>
    </div></div>`;
}

function phoneField(number = '', autocomplete = '') {
  return `<label>Номер телефона<span class="phone-control"><span aria-hidden="true">+375</span>
    <input name="phone_digits" type="tel" inputmode="numeric" pattern="[0-9]{9}" maxlength="9" required
      ${autocomplete ? 'autocomplete="tel-national"' : ''} aria-label="Девять цифр номера после +375" value="${html(number.slice(4))}">
  </span></label>`;
}

function adminDialog(admin = {}) {
  const editing = !!admin.email;
  showModal(editing ? 'Данные администратора' : 'Добавить администратора',
    `<form id="adminForm" class="form-stack" data-email="${html(admin.email || '')}">
      <div class="form-grid">
        <label>Имя<input name="first_name" maxlength="80" required value="${html(admin.first_name || '')}"></label>
        <label>Фамилия<input name="last_name" maxlength="80" required value="${html(admin.last_name || '')}"></label>
      </div>
      <label>Электронная почта<input name="email" type="email" maxlength="254" required ${editing ? 'readonly' : ''}
        value="${html(admin.email || '')}"></label>
      ${phoneField(admin.phone || '')}
      <label>Ник в Telegram<input name="telegram_username" maxlength="33" placeholder="@username" value="${html(admin.telegram_username ? '@' + admin.telegram_username : '')}"></label>
      <p class="form-error" role="alert"></p>
      <button class="button primary" type="submit">${editing ? 'Сохранить' : 'Выдать доступ'}</button>
      ${editing && state.passwordAvailable ? '<button class="button secondary" type="button" data-action="admin-password">Настроить вход с паролем</button>' : ''}
    </form>`);
}

async function passwordSettingsDialog(path, email, ownAccount) {
  const { configured, login } = await api(path);
  showModal('Логин и пароль', `<form id="passwordSettingsForm" class="form-stack" method="post">
    <label>Почта для входа<input type="email" name="email" autocomplete="username" value="${html(email)}" readonly></label>
    <label>Логин (необязательно)<input name="login" type="text" maxlength="32" value="${html(login)}"
      pattern="[A-Za-z0-9][A-Za-z0-9._\\-]{2,31}" autocapitalize="none" spellcheck="false">
      <small>3–32 символа. Латинские буквы, цифры, точка, дефис и подчёркивание.</small></label>
    <label>${configured ? 'Новый пароль' : 'Пароль'}<input name="password" type="password" autocomplete="new-password"
      minlength="15" maxlength="256" required><small>От 15 до 128 символов.</small></label>
    ${ownAccount ? '' : '<small class="muted">Пароль действует во всех назначенных администратору мини-сайтах.</small>'}
    <p class="form-error" role="alert"></p>
    <button class="button primary" type="submit">Сохранить</button>
    ${configured ? '<button class="button secondary" type="button" data-remove-password>Отключить вход с паролем</button>' : ''}
  </form>`);
  const form = modal.querySelector('#passwordSettingsForm');
  form.elements.login.focus();
  async function save(method, body) {
    const error = form.querySelector('.form-error');
    const buttons = [...form.querySelectorAll('button')];
    error.textContent = '';
    buttons.forEach((button) => { button.disabled = true; });
    try {
      await api(path, { method, body });
      modal.close();
      if (ownAccount && state.user.provider === 'password') {
        location.replace('/admin');
        return;
      }
      toast(method === 'DELETE' ? 'Вход с паролем отключён' : 'Данные для входа сохранены');
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    save('PUT', { login: form.elements.login.value, password: form.elements.password.value });
  });
  form.querySelector('[data-remove-password]')?.addEventListener('click', () => save('DELETE'));
}

function accessContent(admins) {
  return `<div class="panel form-panel"><h2>Администраторы сайта</h2><p>Администратор может редактировать меню и видеть статистику этого мини-сайта.</p>
    ${admins.length ? `<ul class="access-list">${admins.map((admin) => {
      const { email, first_name, last_name, phone, telegram_username } = admin;
      const name = [first_name, last_name].filter(Boolean).join(' ');
      const details = [name && email, phone, telegram_username && '@' + telegram_username].filter(Boolean).join(' · ');
      return `<li><div class="admin-identity">${svg('users', 18)}<div><strong>${html(name || email)}</strong>${details ? `<small>${html(details)}</small>` : ''}</div></div>
        <div class="row-actions"><button class="icon-button" data-action="edit-admin" data-email="${html(email)}" aria-label="Изменить данные администратора">${svg('pencil', 18)}</button>
        <button class="icon-button danger" data-action="delete-admin" data-email="${html(email)}" aria-label="Отозвать доступ">${svg('trash', 18)}</button></div></li>`;
    }).join('')}</ul>` : '<p class="muted">Администраторы пока не назначены.</p>'}
    <button class="button primary" type="button" data-action="new-admin">Добавить администратора</button>
  </div>`;
}

function tipStaffPanel(staff = []) {
  return `<section id="personalTips" class="panel form-panel tips-settings"><h2>Личные чаевые</h2>
    <p>Гость выбирает сотрудника и переходит на его страницу для чаевых.</p>
    ${staff.length ? `<ul class="access-list">${staff.map(({ id, name, provider, enabled }) => `<li>
      <div class="admin-identity"><div><strong>${html(name)}</strong><small>${html(tipLinks[provider])}${enabled ? '' : ' · Скрыто'}</small></div></div>
      <div class="row-actions">
        <button type="button" class="icon-button" data-action="copy-tip-staff" data-id="${html(id)}" ${enabled ? '' : 'disabled'}
          aria-label="Скопировать ссылку для ${html(name)}" title="Скопировать ссылку">${svg('link', 18)}</button>
        <button type="button" class="icon-button" data-action="edit-tip-staff" data-id="${html(id)}"
          aria-label="Изменить данные сотрудника ${html(name)}" title="Изменить">${svg('pencil', 18)}</button>
        <button type="button" class="icon-button danger" data-action="delete-tip-staff" data-id="${html(id)}"
          aria-label="Удалить сотрудника ${html(name)}" title="Удалить">${svg('trash', 18)}</button>
      </div></li>`).join('')}</ul>` : ''}
    ${button('Добавить сотрудника', 'plus', 'new-tip-staff')}
  </section>`;
}

function tipStaffDialog(slug, person = {}) {
  showModal(person.id ? 'Изменить данные сотрудника' : 'Добавить сотрудника', `<form id="tipStaffForm" class="form-stack"
    data-slug="${html(slug)}" data-id="${html(person.id)}" data-version="${html(person.version)}">
    <label>Имя для гостей<input name="name" value="${html(person.name)}" required maxlength="90" placeholder="Например, Анна П."></label>
    <label>Сервис чаевых<select name="provider">${staffTipProviders.map((id) =>
      `<option value="${id}" ${person.provider === id ? 'selected' : ''}>${html(tipLinks[id])}</option>`).join('')}</select></label>
    <label>Личная платёжная ссылка<input name="url" type="url" value="${html(person.url)}" required maxlength="2048" placeholder="https://…">
    <small>Если у сотрудника есть QR-код, отсканируйте его и скопируйте адрес страницы.</small></label>
    <label class="check-label"><input name="enabled" type="checkbox" ${person.enabled !== 0 ? 'checked' : ''}>Показывать гостям</label>
    <p class="form-error" role="alert"></p><div class="form-footer">${button('Отмена', '', 'close-dialog', 'secondary')}
    <button class="button primary" type="submit">Сохранить</button></div></form>`);
}

function replaceTipStaff(slug, staff) {
  const current = route();
  const settings = state.data?.report?.settings;
  if (current.name !== 'tips' || current.site !== slug || !settings) return;
  settings.staff = staff;
  const panel = app.querySelector('#personalTips');
  if (panel) panel.outerHTML = tipStaffPanel(staff);
}

function tipsForm(settings, slug) {
  const checkout = settings.checkout;
  return `<section class="panel form-panel tips-settings"><h2>Другие способы приёма чаевых</h2><p>Здесь можно подключить чаевые команде или оплату через bePaid.</p>
  <form id="tipsForm" class="form-stack tip-settings" data-slug="${html(slug)}">
  ${Object.entries(tipLinks).map(([id, label]) => {
    const item = settings.links[id] || {};
    return `<details class="tip-option-settings" ${item.enabled ? 'open' : ''}><summary>${html(label)} ${item.enabled ? '<span class="status live">Включено</span>' : ''}</summary>
    <div class="form-stack"><label class="check-label"><input name="${id}-enabled" type="checkbox" ${item.enabled ? 'checked' : ''}>Показывать гостям</label>
    <label>Получатель<input name="${id}-recipient" maxlength="90" placeholder="Например, команда кофейни" value="${html(item.recipient)}"></label>
    <label>Платёжная ссылка<input name="${id}-url" type="url" maxlength="2048" placeholder="https://…" value="${html(item.url)}"></label></div></details>`;
  }).join('')}
  <details class="tip-option-settings" ${checkout.enabled ? 'open' : ''}><summary>${tipLabels.bepaid} ${checkout.enabled ? '<span class="status live">Включено</span>' : ''}</summary>
    <div class="form-stack"><p class="muted">Гость вводит сумму в BYN. Оплату принимает bePaid. Для подключения нужны данные магазина, которому разрешён приём чаевых.</p>
    ${checkout.ready ? '' : '<p class="form-error">Ожидается настройка шифрования на сервере.</p>'}
    <label class="check-label"><input name="checkout-enabled" type="checkbox" ${checkout.enabled ? 'checked' : ''} ${checkout.ready ? '' : 'disabled'}>Показывать гостям</label>
    <label class="check-label"><input name="checkout-test" type="checkbox" ${checkout.test ? 'checked' : ''}>Тестовые платежи</label>
    <label>Получатель<input name="checkout-recipient" maxlength="90" value="${html(checkout.recipient)}"></label>
    <div class="form-grid"><label>ID магазина<input name="checkout-shop" inputmode="numeric" maxlength="16" value="${html(checkout.shop_id)}"></label>
    <label>Секретный ключ<input name="checkout-secret" type="password" maxlength="200" autocomplete="new-password"
      placeholder="${checkout.saved_key ? 'Ключ сохранён' : ''}"></label></div>
    <label>Публичный RSA-ключ<textarea name="checkout-public-key" maxlength="4096" rows="4" spellcheck="false">${html(checkout.public_key)}</textarea></label>
    </div></details>
    <p class="form-error" role="alert"></p><div class="form-footer"><button class="button primary" type="submit">Сохранить способы</button></div>
  </form></section>`;
}

function reportUnavailable(showSites = false) {
  return `<section class="panel empty"><h2>Статистика временно недоступна</h2>
    ${button('Повторить', '', 'retry-load', 'secondary')}
    ${showSites ? '<a class="button primary" href="/admin/sites" data-nav>К мини-сайтам</a>' : ''}</section>`;
}

function inboxActions(label) {
  const { name, site, record } = route();
  const href = '/admin/' + name + (site ? '?' + new URLSearchParams({ site }) : '');
  return `<div class="heading-actions">${record ? linkButton(label, '', href, 'data-nav') : ''}
    ${button('Обновить', '', 'retry-load', 'secondary')}</div>`;
}

function feedbackContent(inbox, sites) {
  const { status, rating, sort } = state.feedbackQuery;
  const options = (values, selected) => values.map(([value, label]) =>
    `<option value="${value}" ${selected === value ? 'selected' : ''}>${label}</option>`).join('');
  const format = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Minsk' });
  return `<section class="feedback-inbox">
    <div class="page-heading"><div><h1>Отзывы</h1><p>${inbox.unread ? `Непрочитанных отзывов: ${nf.format(inbox.unread)}` : 'Приватные отзывы с оценками от 1 до 3.'}</p></div>
      ${inboxActions('Все отзывы')}</div>
    ${route().record ? '' : `<form id="feedbackFilters" class="panel feedback-filters form-stack">
      <label>Мини-сайт<select name="site">${siteOptions(sites)}</select></label>
      <label>Статус<select name="status">${options([['', 'Все'], ['unread', 'Непрочитанные'], ['read', 'Прочитанные']], status)}</select></label>
      <label>Оценка<select name="rating">${options([['', 'Любая'], ['1', '1 звезда'], ['2', '2 звезды'], ['3', '3 звезды']], rating)}</select></label>
      <label>Сортировка<select name="sort">${options([['recent', 'Сначала новые'], ['oldest', 'Сначала старые'], ['lowest', 'Сначала низкие оценки'], ['highest', 'Сначала высокие оценки']], sort)}</select></label>
      <button class="button secondary" type="submit">Применить</button>
    </form>`}
    ${inbox.reviews.length ? inbox.reviews.map((review) => `<article class="panel feedback-card">
      <header><strong class="feedback-score" aria-label="Оценка ${review.rating} из 5">${svg('star')}${review.rating} / 5</strong>
        ${review.read_at ? '' : '<span class="status">Новый</span>'}</header>
      <p class="feedback-comment">${html(review.comment)}</p>
      <div class="feedback-meta"><span>${html(review.guest_name || 'Анонимно')}</span><span>${html(format.format(new Date(review.created_at)))} · Минск</span>
        <span>${html(review.site_name)}${review.guest_place ? ' · ' + html(review.guest_place) : ''}</span><span>${review.source === 'nfc' ? 'Переход с NFC' : 'Открытие по ссылке'}</span></div>
      ${review.read_at ? '' : `<button class="button secondary" type="button" data-action="feedback-read" data-id="${html(review.id)}" data-slug="${html(review.site_slug)}">Отметить прочитанным</button>`}
    </article>`).join('') : '<div class="panel empty"><p>По этому фильтру отзывов пока нет.</p></div>'}
    ${inbox.page > 1 || inbox.hasMore ? `<div class="heading-actions feedback-pages">
      ${inbox.page > 1 ? button('Назад', '', 'feedback-previous', 'secondary') : ''}
      ${inbox.hasMore ? button('Дальше', '', 'feedback-next', 'secondary') : ''}
    </div>` : ''}
  </section>`;
}

function bookingsContent({ bookings, page, hasMore }, sites) {
  const status = state.bookingsQuery.status;
  const format = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Minsk' });
  return `<section class="bookings">
    <div class="page-heading"><div><h1>Бронирование</h1><p>Заявки на столики. Время визита указано по Минску.</p></div>
      ${inboxActions('Все заявки')}</div>
    ${route().record ? '' : `<form id="bookingsFilters" class="panel feedback-filters form-stack">
      <label>Мини-сайт<select name="site">${siteOptions(sites)}</select></label>
      <label>Статус<select name="status"><option value="">Все заявки</option>
        ${Object.entries(bookingStatuses).map(([key, label]) => `<option value="${key}" ${status === key ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      <button class="button secondary" type="submit">Показать</button>
    </form>`}
    ${bookings.length ? bookings.map((booking) => `<article class="panel booking-card">
      <header><strong>${html(dateLabel(booking.visit_date, { day: 'numeric', month: 'long', year: 'numeric' }))} · ${html(booking.visit_time)}</strong>
        <span>${bookingStatuses[booking.status]}</span></header>
      <p class="booking-venue">${html(booking.site_name)}</p>
      <p>${html(booking.guest_name)} · гостей ${nf.format(booking.party_size)}</p>
      <p><a href="tel:${html(booking.phone)}">${html(booking.phone)}</a></p>
      ${booking.comment ? `<p class="booking-comment">${html(booking.comment)}</p>` : ''}
      <small>Получена ${html(format.format(new Date(booking.created_at)))}</small>
      ${bookingActions[booking.status] ? `<div class="heading-actions">${bookingActions[booking.status].map(([next, label]) =>
        `<button class="button ${next === 'confirmed' ? 'primary' : 'secondary'}" type="button" data-action="booking-status"
          data-id="${html(booking.id)}" data-slug="${html(booking.site_slug)}" data-status="${next}">${label}</button>`).join('')}</div>` : ''}
    </article>`).join('') : '<div class="panel empty"><p>Заявок нет.</p></div>'}
    ${page > 1 || hasMore ? `<div class="heading-actions feedback-pages">
      ${page > 1 ? button('Назад', '', 'bookings-previous', 'secondary') : ''}
      ${hasMore ? button('Дальше', '', 'bookings-next', 'secondary') : ''}
    </div>` : ''}
  </section>`;
}

const languageFields = [
  ['name', 'Название', 100], ['type', 'Тип заведения', 100], ['description', 'Описание', 1200, true],
  ['opening_hours', 'Время работы', 500, true], ['contact_address', 'Адрес', 350],
  ['offer_title', 'Заголовок акции', 120], ['offer_description', 'Условия акции', 1500, true],
];
const languageInput = (label, original, value, limit, attrs, multiline, lang) => `<label>${label}
  ${original ? `<small>Оригинал: ${html(original)}</small>` : ''}
  ${multiline ? `<textarea lang="${lang}" rows="2" maxlength="${limit}" ${attrs}>${html(value)}</textarea>`
    : `<input lang="${lang}" maxlength="${limit}" ${attrs} value="${html(value)}">`}</label>`;
function languagesForm(site, languages, items) {
  const language = new URLSearchParams(location.search).get('language') === 'en' ? 'en' : 'zh';
  const lang = language === 'en' ? 'en' : 'zh-Hans';
  const { enabled, version, site: translated, categories, items: translatedItems } = language === 'en' ? languages.english : languages;
  const base = '/admin/sites/' + site.slug + '/languages';
  const own = (data, key) => Object.hasOwn(data, key) ? data[key] : undefined;
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.category)) groups.set(item.category, []);
    groups.get(item.category).push(item);
  }
  return `<section class="panel form-panel"><h2>Языки мини-сайта</h2>
    <p>Русский остаётся основным. Дополнительные языки включаются отдельно для этого мини-сайта.</p>
    <nav class="tabs" aria-label="Язык перевода">
      <a data-nav href="${base}" class="${language === 'zh' ? 'selected' : ''}">Китайский</a>
      <a data-nav href="${base}?language=en" class="${language === 'en' ? 'selected' : ''}">Английский</a>
    </nav>
    <form id="languagesForm" class="form-stack" data-version="${version}" data-language="${language}">
      ${languages.autoTranslateAvailable ? `<div class="form-stack">
        <p>Автоперевод отправит в Яндекс Переводчик тексты меню и категорий, описание страницы, часы работы и акции для пустых полей. Проверьте результат перед сохранением.</p>
        <div><button type="button" class="button secondary" data-action="fill-translations">Заполнить пустые поля переводом</button></div>
        <p role="status" data-translation-status></p>
      </div>` : '<p>Автоперевод пока не подключён. Можно заполнить переводы вручную.</p>'}
      <label class="check-row"><input type="checkbox" name="enabled" ${enabled ? 'checked' : ''}> ${language === 'en' ? 'Добавить английский' : 'Добавить упрощённый китайский'}</label>
      <p>Стандартные кнопки и формы уже переведены. Переводы текстов заведения можно проверить и поправить ниже. Пустое поле оставляет русский текст. Цены, фото и ссылки общие.</p>
      <div class="form-grid">${languageFields.map(([key, label, limit, multiline]) =>
        languageInput(label, site[key], translated[key], limit, `data-language-site="${key}"`, multiline, lang)).join('')}</div>
      ${groups.size ? `<h3>Перевод каталога</h3>${[...groups].map(([category, entries]) => `<details class="language-group">
        <summary>${html(category)} · ${entries.length}</summary><div class="form-stack">
        ${languageInput('Название раздела', category, own(categories, category), 160, `data-language-category="${html(category)}"`, false, lang)}
        ${entries.map((item) => {
          const translation = own(translatedItems, item.id) ?? {};
          const group = `data-language-item="${html(item.id)}"`;
          return `<div class="form-grid">
            ${languageInput('Название позиции', item.name, translation.name, 160, group + ' data-language-field="name"', false, lang)}
            ${languageInput('Описание позиции', item.description, translation.description, 1500, group + ' data-language-field="description"', true, lang)}
          </div>`;
        }).join('')}</div></details>`).join('')}` : ''}
      <p class="form-error" role="alert"></p><div class="form-footer"><button type="submit" class="button primary">Сохранить языки</button></div>
    </form></section>`;
}
function detailContent(current, bundle) {
  const { site, items, admins, notifications, languages } = bundle;
  const base = '/admin/sites/' + site.slug;
  const owner = state.user.role === 'owner';
  const catalog = catalogLabel(site);
  const tabs = [['catalog', catalog.title, catalog.icon, base + '/catalog'],
    ['guest', 'Для гостей', 'globe', base + '/guest'],
    ['languages', 'Языки', 'globe', base + '/languages'],
    ...(owner ? [['settings', 'Настройки', 'settings', base + '/settings'], ['access', 'Доступ', 'users', base + '/access']]
      : [['theme', 'Оформление', 'palette', base + '/theme']])];
  const active = tabs.some(([key]) => key === current.tab) ? current.tab : 'catalog';
  const previewPath = '/' + site.slug + '?preview=1';
  return `<div class="page-heading detail-title"><div class="detail-title-main">${siteIcon(site)}<div><h1>${html(site.name)}</h1><p>${html(site.type)} · /${site.slug}</p></div></div>
    <div class="heading-actions">${statusBadge(site.status)}${linkButton('Предпросмотр', 'external', previewPath, 'target="_blank" rel="noopener"')}</div></div>
    <div class="panel nfc-banner"><span class="nfc-mark">${svg('nfc', 24)}</span><div><strong>Ссылка для NFC-метки</strong><small>${html(nfcUrl(site))}</small>
    ${site.status === 'draft' ? `<small class="nfc-draft-hint">Гости смогут открыть ссылку после публикации. ${owner ? `<a href="${base}/settings" data-nav>Настройки публикации</a>` : ''}</small>` : ''}</div>
    ${button('Скопировать', 'copy', 'copy-nfc', 'secondary')}</div>
    <nav class="tabs" aria-label="Редактирование мини-сайта">${tabs.map(([key, label, icon, href]) => `<a data-nav href="${href}" class="${active === key ? 'selected' : ''}" ${active === key ? 'aria-current="page"' : ''}>${svg(icon, 18)}${label}</a>`).join('')}</nav>
    ${active === 'catalog' ? itemsContent(site, items) : ''}
    ${active === 'guest' ? `<div class="guest-settings">${offerSettings(site)}${state.bookingsEnabled ? bookingSettings(site, notifications) : ''}${reviewSettings(site)}${owner ? telegramSettings(notifications) : ''}${guestLayoutForm(site)}</div>` : ''}
    ${active === 'languages' ? languagesForm(site, languages, items) : ''}
    ${active === 'settings' ? `<section class="panel form-panel"><h2>Настройки страницы</h2>${siteForm(site)}</section>` : ''}
    ${active === 'theme' ? `<section class="panel form-panel"><h2>Оформление страницы</h2><form id="themeForm" class="form-stack">
      <input type="hidden" name="previous_theme" value="${html(site.theme)}"><input type="hidden" name="previous_theme_version" value="${html(site.theme_version)}">${themePicker(site)}
      <p class="form-error" role="alert"></p><div class="form-footer"><button type="submit" class="button primary">Сохранить тему</button></div>
    </form></section>` : ''}
    ${active === 'access' ? accessContent(admins) : ''}`;
}

function appointmentButton(url, label = '') {
  const byPhone = url.startsWith('tel:');
  return `<a class="public-button main-action" href="${html(url)}"${byPhone ? '' : ' target="_blank" rel="noopener noreferrer"'}><span>${svg(byPhone ? 'phone' : 'calendar')}${label ? html(label) : guestText('Бронирование')}</span>${byPhone ? '' : svg('external', 16)}</a>`;
}

function guestOffer(site) {
  if (!site.offer_title) return '';
  const conditions = site.offer_description ? `<span class="guest-offer-link">${guestText('Условия')}</span>` : '';
  const content = `<span class="guest-offer-label"><span class="guest-offer-mark">${svg('gift', 22)}</span><span class="guest-offer-copy"><strong>${html(site.offer_title)}</strong>${conditions}</span></span>`;
  return site.offer_description
    ? `<button class="public-button guest-offer" type="button" data-open-offer aria-haspopup="dialog">${content}</button>`
    : `<div class="public-button guest-offer">${content}</div>`;
}

function guestReview(reviewProviders) {
  const title = reviewProviders.length ? guestText('Оцените нас на картах') : guestText('Оцените нас');
  return `<button type="button" class="public-button guest-review" data-open-feedback aria-haspopup="dialog">
    <span class="guest-review-mark">${svg('star', 22)}</span>
    <span class="guest-review-copy"><strong>${title}</strong><span>${guestText('Пожалуйста, поделитесь впечатлениями. Спасибо, что выбираете нас!')}</span></span>
    <span class="guest-review-stars" aria-hidden="true">${svg('star', 15).repeat(5)}</span>
  </button>`;
}

function guestActions({ site, tips, hasPersonalTips, reviewProviders = [], externalCatalogRedirect }, base, query) {
  const catalog = catalogLabel(site);
  const blocks = {
    offer: guestOffer(site),
    hours: site.show_hours !== 0 && site.opening_hours && `<dl class="guest-info"><dt>${svg('clock')} ${guestText('Время работы')}</dt><dd>${html(site.opening_hours)}</dd></dl>`,
    wifi: site.show_wifi !== 0 && (site.wifi_name || site.wifi_password) && `<details class="guest-wifi">
      <summary class="public-button"><span>${svg('nfc')}Wi-Fi</span>${svg('chevron')}</summary>
      <div class="guest-wifi-info"><dl class="guest-info">
        ${site.wifi_name ? `<div><dt>${guestText('Сеть')}</dt><dd>${html(site.wifi_name)}</dd></div>` : ''}
        ${site.wifi_password ? `<div><dt>${guestText('Пароль')}</dt><dd><code>${html(site.wifi_password)}</code></dd></div>` : ''}
      </dl>
      ${site.wifi_password ? `<button type="button" class="public-button" data-copy-wifi>${guestText('Скопировать пароль')}</button>` : ''}
      <p>${guestText('Откройте настройки Wi-Fi на телефоне и выберите гостевую сеть.')}</p></div></details>`,
    menu: site.show_menu && `<a class="public-button public-catalog-link main-action" href="${base}/catalog${query}" ${externalCatalogRedirect ? 'target="_top"' : ''}><span>${svg(catalog.icon)}${guestText(catalog.title)}</span>${svg('chevron')}</a>`,
    appointment: site.appointment_url && appointmentButton(site.appointment_url, site.appointment_label),
    booking: site.show_booking && `<button type="button" class="public-button" data-open-booking aria-haspopup="dialog"><span>${svg('calendar')}${guestText('Забронировать столик')}</span></button>`,
    address: site.contact_address && `<dl class="guest-info"><dt>${svg('map')} ${guestText('Адрес')}</dt><dd>${html(site.contact_address)}</dd></dl>`,
    phone: site.contact_phone && `<a class="public-button" href="tel:${html(site.contact_phone)}"><span>${svg('phone')}${guestText('Позвонить')}</span></a>`,
    directions: site.directions_url && `<a class="public-button" href="${html(site.directions_url)}" target="_blank" rel="noopener noreferrer"><span>${svg('map')}${guestText('Построить маршрут')}</span></a>`,
    feedback: site.reviews_url
      ? `<a class="public-button" href="${html(site.reviews_url)}" target="_blank" rel="noopener noreferrer"><span>${svg('star')}${guestText('Отзывы на картах')}</span>${svg('external', 16)}</a>`
      : site.show_reviews && guestReview(reviewProviders),
    website: site.show_website && site.website_url && `<a class="public-button" href="${html(site.website_url)}" target="_blank" rel="noopener noreferrer"><span>${svg('globe')}${guestText('Официальный сайт')}</span></a>`,
    tips: (hasPersonalTips || tips?.length) && `<a class="public-button" target="_top" href="${base}/tips${query}"><span>${svg('heart')}${guestFormat(site, 'tips') === 'tile' ? guestText('Чаевые') : guestText('Оставить чаевые')}</span></a>`,
  };
  for (const key of socialBlocks) {
    const [name, icon] = actionInfo[key];
    const customLabel = site[key + '_label'];
    const href = `${base}/go/${key}${query}`;
    blocks[key] = site[key + '_url'] && ((customLabel || site.guest_social_style === 'buttons')
      ? `<a class="public-button" href="${href}"><span>${svg(icon)}${customLabel ? html(customLabel) : guestText(name)}</span></a>`
      : `<a class="public-social" href="${href}" aria-label="${guestText(name)}" title="${guestText(name)}">${svg(icon, 24)}</a>`);
  }
  let actions = '';
  let tiles = '';
  const flushTiles = () => {
    if (tiles) actions += `<div class="guest-tiles">${tiles}</div>`;
    tiles = '';
  };
  for (const key of site.guest_order ?? Object.keys(blocks)) {
    if (!blocks[key]) continue;
    if (guestFormat(site, key) === 'tile' && !socialBlocks.includes(key)) tiles += blocks[key];
    else {
      flushTiles();
      actions += blocks[key];
    }
  }
  flushTiles();
  return actions ? `<div class="public-actions">${actions}</div>` : '';
}

function publicCatalog(model, base, query) {
  const { site, items, catalogLinks = [] } = model;
  const catalog = catalogLabel(site);
  const groups = new Map();
  for (const item of items) {
    const key = item.category_key ?? item.category;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const categories = [...groups.values()].map((entries) => [entries[0].category, entries]);
  const heading = `<header class="public-menu-heading"><a class="public-back" href="${base + query}">${svg('chevron', 16)}${guestText('На страницу заведения')}</a>
    <div><h2>${guestText(catalog.title)}</h2></div>
  </header>`;
  const navigation = categories.length > 1 ? `<nav class="public-categories" aria-label="${guestText('Категории')}">${categories.map(([category], index) =>
    `<a href="#category-${index + 1}"><span>${html(category)}</span></a>`).join('')}</nav>` : '';
  return `<div class="public-menu-bar">${heading}${navigation}</div>
  ${site.appointment_url ? `<div class="public-appointment">${appointmentButton(site.appointment_url)}</div>` : ''}
  ${catalogLinks.length ? `<div class="public-actions public-catalog-links">${catalogLinks.map((link) =>
    `<a class="public-button" href="${html(link)}" target="_blank" rel="noopener noreferrer"><span>${svg('link')}${guestText('Открыть на')} ${html(new URL(link).hostname)}</span>${svg('external', 16)}</a>`).join('')}</div>` : ''}
  ${categories.length ? categories.map(([category, entries], index) => `<section class="public-category" id="category-${index + 1}">
    <h3>${html(category)}</h3><ul>${entries.map((item) => `<li><button class="public-item" type="button" data-menu-item="${html(item.id)}" aria-haspopup="dialog">
      ${site.catalog_label === 'services' && item.photo_url ? `<img class="public-item-thumb" src="${html(item.photo_url)}" alt="" width="64" height="64" loading="lazy" decoding="async">` : ''}
      <span class="public-item-copy"><strong>${html(item.name)}</strong>${item.description ? `<span class="public-item-summary">${html(item.description)}</span>` : ''}</span>
      <span class="public-item-price">${money(item.price, site.currency)}</span>
    </button></li>`).join('')}</ul>
  </section>`).join('') : catalogLinks.length ? '' : `<p class="public-catalog-empty">${guestText(catalog.empty)}</p>`}`;
}

function setupCatalogNavigation() {
  const menuBar = app.querySelector('.public-menu-bar');
  if (menuBar) {
    const updateScrollPadding = () => {
      document.documentElement.style.setProperty('--public-menu-bar-height', `${menuBar.getBoundingClientRect().height}px`);
    };
    updateScrollPadding();
    new ResizeObserver(updateScrollPadding).observe(menuBar);
  }
  const nav = app.querySelector('.public-categories');
  if (!nav) return;
  const links = [...nav.querySelectorAll('a')];
  const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
  let active;
  let frame;

  function update() {
    frame = undefined;
    // Allow one pixel for rounding when the browser scrolls to a category link.
    const threshold = (menuBar || nav).getBoundingClientRect().bottom + 17;
    let first = 0;
    let last = sections.length - 1;
    // Find the last heading that has passed the pinned category bar.
    while (first < last) {
      const middle = Math.ceil((first + last) / 2);
      if (sections[middle].getBoundingClientRect().top <= threshold) first = middle;
      else last = middle - 1;
    }
    // A short section may be visible but unable to reach the bar at the end of the page.
    const page = document.documentElement;
    if (window.scrollY + window.innerHeight >= page.scrollHeight - 2) {
      const target = links.findIndex((link) => link.hash === location.hash);
      if (target > first && sections[target].getBoundingClientRect().top < window.innerHeight) first = target;
      else if (window.scrollY > 0) first = sections.length - 1;
    }
    const link = links[first];
    if (link === active) return;
    active?.removeAttribute('aria-current');
    link.setAttribute('aria-current', 'location');
    active = link;

    const bar = nav.getBoundingClientRect();
    const tab = link.getBoundingClientRect();
    if (tab.left < bar.left || tab.right > bar.right) {
      nav.scrollBy({ left: (tab.left + tab.right - bar.left - bar.right) / 2 });
    }
  }

  function scheduleUpdate() {
    frame ??= requestAnimationFrame(update);
  }

  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  window.addEventListener('hashchange', scheduleUpdate);
  window.addEventListener('pageshow', scheduleUpdate);
  scheduleUpdate();
}

function languageSwitcher(model, path) {
  if (!model.guestLanguages?.length) return '';
  const params = new URLSearchParams(model.query);
  params.delete('lang');
  if (model.receipt?.cancelled) params.set('cancelled', '1');
  return `<nav class="guest-language" aria-label="${{ zh: '语言', en: 'Language' }[model.language] || 'Язык'}">
    ${model.guestLanguages.map((lang) => {
      const current = new URLSearchParams(params);
      if (lang !== 'ru') current.set('lang', lang);
      const href = html(path + (current.size ? '?' + current : ''));
      const label = { ru: 'Русский', zh: '简体中文', en: 'English' }[lang];
      const code = lang === 'zh' ? 'zh-Hans' : lang;
      return `<a lang="${code}" hreflang="${code}" href="${href}" ${model.language === lang ? 'aria-current="page"' : ''}>${label}</a>`;
    }).join('')}
  </nav>`;
}

function landing(model) {
  const site = model.site;
  const base = '/' + site.slug;
  const isCatalog = model.view === 'catalog';
  const cover = site.cover_photo_url || site.cover_url;
  const query = html(model.query);
  applyLandingTheme(site);
  app.innerHTML = `<main class="landing${isCatalog ? ' landing-menu' : ''}">
    ${model.draftPreview ? `<p class="public-draft-banner">${guestText('Предпросмотр черновика')}</p>` : ''}
    <section class="public-hero${cover ? ' with-cover' : ''}">${cover ? `<img class="public-cover" src="${html(cover)}" alt="" fetchpriority="high">` : ''}
      <div class="public-hero-inner">${siteIcon(site, !isCatalog)}<div class="public-identity"><p class="public-type">${html(site.type)}</p><h1>${html(site.name)}</h1>${!isCatalog && site.description ? `<p class="public-description">${html(site.description)}</p>` : ''}</div></div>
    </section>
    ${languageSwitcher(model, base + (isCatalog ? '/catalog' : ''))}
    <div class="public-content">
      ${isCatalog ? publicCatalog(model, base, query) : guestActions(model, base, query)}
    </div>
    <footer class="public-footer"><a href="/about">${svg('nfc', 18)}<span>Nefio</span></a></footer>
  </main>`;
  app.querySelector('[data-open-offer]')?.addEventListener('click', () => {
    showModal(site.offer_title, `<p class="guest-offer-description">${html(site.offer_description)}</p>`, 'guest-offer-dialog');
  });
  app.querySelector('[data-open-feedback]')?.addEventListener('click', () => feedbackDialog(model));
  app.querySelector('[data-open-booking]')?.addEventListener('click', () => bookingDialog(model));
  app.querySelector('[data-copy-wifi]')?.addEventListener('click', async () => {
    try { await copy(site.wifi_password); toast(guestText('Пароль скопирован')); }
    catch (error) { toast(({zh: '无法复制密码，请手动复制。', en: 'Could not copy the password. Copy it manually.'}[page.language] || error.message), 'close'); }
  });
  if (isCatalog) {
    setupCatalogNavigation();
    app.addEventListener('click', (event) => {
      const button = event.target.closest('[data-menu-item]');
      if (!button) return;
      const item = model.items.find((entry) => entry.id === button.dataset.menuItem);
      if (item) publicItemDialog(item, site.currency);
    });
  } else if (typeof IntersectionObserver !== 'undefined' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const renderedAt = performance.now();
    import('./page-motion.js').then(({ revealBlocks }) => {
      revealBlocks(app, '.public-content > .public-actions > *, .public-footer', {
        animateVisible: performance.now() - renderedAt < 150,
      });
    }).catch(() => { /* Guest actions are available immediately without scroll animations. */ });
  }
}

function bookingDialog({ site, query, bookingTelegramAvailable }) {
  const preview = new URLSearchParams(query).has('preview');
  const today = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Minsk',
  }).format(new Date());
  showModal(guestText('Забронировать столик'), `<form id="guestBookingForm" class="form-stack" method="post">
    <p>${guestText('Дата и время визита по Минску')}</p>
    <div class="form-grid">
      <label>${guestText('Дата')}<input name="visit_date" type="date" min="${today}" required></label>
      <label>${guestText('Время')}<input name="visit_time" type="time" required></label>
    </div>
    <label>${guestText('Количество гостей')}<input name="party_size" type="number" inputmode="numeric" min="1" max="99" value="2" required></label>
    <label>${guestText('Имя')}<input name="guest_name" maxlength="80" autocomplete="given-name" required></label>
    <label>${guestText('Телефон')}<input name="phone" type="tel" maxlength="32" autocomplete="tel" required></label>
    <label>${guestText('Комментарий (по желанию)')}<textarea name="comment" rows="2" maxlength="500"></textarea></label>
    <small>${preview ? guestText('Предпросмотр формы') : guestText('Заведение получит ваши контакты для подтверждения.')}</small>
    <p class="form-error" role="alert"></p>
    <button class="public-button main-action" type="submit" ${preview ? 'disabled' : ''}>${guestText('Отправить заявку')}</button>
  </form><p role="status" data-booking-result tabindex="-1" hidden>${guestText('Заявка отправлена. Дождитесь подтверждения заведения.')}</p>
  ${bookingTelegramAvailable ? `<div class="booking-telegram" data-booking-telegram hidden>
    <a class="public-button" target="_blank" rel="noopener noreferrer"><span>${svg('telegram')}${guestText('Получать статус заявки в Telegram')}</span></a>
    <p>${guestText('Откройте бота и нажмите «Запустить».')}</p>
  </div>` : ''}`, 'booking-dialog');
  const form = modal.querySelector('#guestBookingForm');
  const submit = form.querySelector('button[type="submit"]');
  const error = form.querySelector('.form-error');
  const result = modal.querySelector('[data-booking-result]');
  const telegram = modal.querySelector('[data-booking-telegram]');
  let id;
  let telegramCode;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (preview || submit.disabled) return;
    submit.disabled = true;
    error.textContent = '';
    try {
      id ??= crypto.randomUUID();
      if (telegram) telegramCode ??= crypto.randomUUID().replaceAll('-', '');
      const data = Object.fromEntries(new FormData(form));
      const saved = await api('/api/bookings/' + site.slug + (query ?? ''), { method: 'POST', body: {
        ...data, id, party_size: Number(data.party_size), telegram_code: telegramCode,
      } });
      form.reset();
      form.hidden = true;
      result.hidden = false;
      if (telegram && saved.telegram) {
        telegram.querySelector('a').href = saved.telegram;
        telegram.hidden = false;
      }
      result.focus();
    } catch (failure) {
      error.textContent = page.language && page.language !== 'ru' ? guestText('Не удалось отправить. Проверьте данные и попробуйте ещё раз.') : failure.message;
    } finally {
      submit.disabled = false;
    }
  });
}

function feedbackDialog({ site, query, reviewProviders }) {
  const preview = new URLSearchParams(query).has('preview');
  showModal(guestText('Оцените нас'), `<form id="guestFeedbackForm" class="form-stack" method="post">
    <fieldset class="feedback-stars"><legend class="sr-only">${guestText('Оценка от 1 до 5')}</legend>
      ${[1, 2, 3, 4, 5].map((rating) => `<label><input class="sr-only" name="rating" type="radio" value="${rating}" aria-label="${page.language === 'zh' ? rating + ' / 5 分' : page.language === 'en' ? rating + ' out of 5' : rating + ' из 5'}"><span>${svg('star', 26)}</span></label>`).join('')}
    </fieldset>
    <p class="feedback-thanks" hidden>${guestText('Спасибо за оценку')}</p>
    <div class="feedback-extra form-stack" hidden>
      <label>${guestText('Что вам не понравилось?')}<textarea name="comment" rows="5" maxlength="2000" placeholder="${guestText('Расскажите, что можно улучшить')}"></textarea></label>
      <div class="form-grid">
        <label>${guestText('Имя (по желанию)')}<input name="guest_name" maxlength="80" autocomplete="given-name"></label>
        <label>${guestText('Место или филиал (по желанию)')}<input name="guest_place" maxlength="100"></label>
      </div>
      <small>${preview ? guestText('Предпросмотр формы') : guestText('Отзыв и указанные данные увидит администратор заведения.')}</small>
      <button class="public-button main-action" type="submit" ${preview ? 'disabled' : ''}>${guestText('Отправить заведению')}</button>
    </div>
    <div class="public-actions feedback-links" hidden>
      ${reviewProviders.map((key) => `<a class="public-button" href="/${site.slug}/go/${key}${html(query)}" target="_blank" rel="noopener noreferrer"><span>${svg('map')}${guestText(reviewLabels[key])}</span></a>`).join('')}
    </div>
    <p class="form-error" role="alert"></p>
  </form>`, 'feedback-dialog');
  const form = modal.querySelector('#guestFeedbackForm');
  const extra = form.querySelector('.feedback-extra');
  const thanks = form.querySelector('.feedback-thanks');
  const links = form.querySelector('.feedback-links');
  const error = form.querySelector('.form-error');
  const submit = form.querySelector('button[type="submit"]');
  let id;
  form.addEventListener('change', (event) => {
    if (event.target.name !== 'rating') return;
    const rating = Number(event.target.value);
    const stars = form.querySelectorAll('.feedback-stars label');
    stars.forEach((star, index) => star.classList.toggle('is-filled', index < rating));
    extra.hidden = rating > 3;
    form.elements.comment.required = !extra.hidden;
    thanks.hidden = rating <= 3;
    links.hidden = reviewProviders.length === 0;
    error.textContent = '';
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (preview || extra.hidden || submit.disabled) return;
    submit.disabled = true;
    error.textContent = '';
    try {
      id ??= crypto.randomUUID();
      const data = Object.fromEntries(new FormData(form));
      await api('/api/feedback/' + site.slug + (query ?? ''), { method: 'POST', body: { ...data, id, rating: Number(data.rating) } });
      form.querySelector('.feedback-stars').hidden = true;
      extra.hidden = true;
      thanks.textContent = guestText('Отзыв отправлен заведению');
      thanks.hidden = false;
    } catch (failure) {
      error.textContent = page.language && page.language !== 'ru' ? guestText('Не удалось отправить. Проверьте данные и попробуйте ещё раз.') : failure.message;
    } finally {
      submit.disabled = false;
    }
  });
}

function tipsLanding(model) {
  const { site, view } = model;
  const home = '/' + site.slug + (model.query || '');
  const locationFor = (section) => '/' + site.slug + '/tips' + section + (model.query || '');
  const recipient = (method) => `<span class="tip-recipient">${guestText('Получатель')} · ${html(method.recipient)}</span>`;
  let title = guestText('Оставить чаевые');
  let content;
  if (view === 'tip-options') {
    const { methods, recipients = [] } = model;
    if (recipients.length) title = guestText('Кому оставить чаевые?');
    const people = recipients.length ? `<div class="tip-choices">${recipients.map(({ id, name }) =>
      `<a class="public-button tip-choice" href="${html(staffTipPath(site.slug, id) + (model.query || ''))}" target="_top">
      <span><strong>${html(name)}</strong></span>${svg('chevron', 16)}</a>`).join('')}</div>` : '';
    const other = methods.length ? `<div class="tip-choices">${recipients.length ? `<h2 class="tip-group-heading">${guestText('Другие способы')}</h2>` : ''}
      ${methods.map((method) => `<a class="public-button tip-choice" href="${html(locationFor('/' + method.id))}" target="_top">
      <span><strong>${html(guestText(method.label))}</strong>${recipient(method)}</span>${method.test ?  `<small>${guestText('Тест')}</small>` : ''}</a>`).join('')}</div>` : '';
    content = people + other;
  } else if (view === 'tip-amount') {
    content = `<p class="tip-provider">bePaid · ${recipient(model.chosen)}</p>
    ${model.chosen.test ? `<p class="tip-note">${guestText('Тестовый режим оплаты')}</p>` : ''}
    <form id="tipAmountForm" class="tip-amount-form" method="post" target="_top" action="${html(locationFor('/bepaid'))}">
      <input type="hidden" name="intent" value="${html(model.intent)}">
      <div class="tip-presets" aria-label="${guestText('Быстрый выбор суммы')}">${[2, 5, 10, 15].map((amount) => `<button type="button" data-amount="${amount}">${amount} BYN</button>`).join('')}</div>
      <label>${guestText('Сумма в BYN')}<input name="amount" inputmode="decimal" required maxlength="6" pattern="[0-9]{1,3}([.,][0-9]{1,2})?" placeholder="5,00"></label>
      <p class="tip-note">${guestText('От 1 до 300 BYN. Оплата откроется на странице bePaid.')}</p>
      <button class="public-button main-action" type="submit" ${model.intent ? '' : 'disabled'}>${guestText('К оплате')}</button>
      ${model.intent ? '' : `<p class="tip-note">${guestText('Предпросмотр формы')}</p>`}
    </form>`;
  } else if (view === 'tip-result') {
    const receipt = model.receipt;
    title = receipt.paid ? (receipt.test ? guestText('Тестовый платёж подтверждён') : guestText('Спасибо за чаевые')) :
      receipt.cancelled ? guestText('Оплата не завершена') : guestText('Проверяем оплату');
    content = `<p class="tip-receipt">${money(receipt.amount, 'BYN')} · ${html(receipt.recipient)}</p>
      ${receipt.paid ? '' : receipt.cancelled
        ? `<a class="public-button" href="${html(locationFor(''))}">${guestText('Вернуться к способам оплаты')}</a>`
        : `<p class="tip-note">${guestText('Статус появится после подтверждения bePaid.')}</p><a class="public-button" href="${html(location.pathname + (model.query || ''))}">${guestText('Обновить статус')}</a>`}`;
  } else if (view === 'tip-preview') {
    title = guestText('Предпросмотр чаевых');
    content = `<p class="tip-provider">${html(guestText(model.chosen.label))}</p><p>${recipient(model.chosen)}</p>`;
  } else {
    title = guestText('Оплата не открылась');
    content = `<p class="tip-note">${html(({zh: '请核对金额后重试。', en: 'Check the amount and try again.'}[page.language] || model.error))}</p><a class="public-button" href="${html(locationFor('/bepaid'))}">${guestText('Открыть новую форму')}</a>`;
  }
  applyLandingTheme(site);
  app.innerHTML = `<main class="tip-page"><section class="tip-page-card">${siteIcon(site)}
    <p class="tip-venue">${html(site.name)}</p><h1>${title}</h1>${content}
    ${model.guestLanguages?.length ? languageSwitcher(model, location.pathname) : ''}
    <a class="tip-home" href="${html(home)}">${guestText('На страницу заведения')}</a></section></main>`;
  const form = document.querySelector('#tipAmountForm');
  if (form) {
    form.addEventListener('click', (event) => {
      const choice = event.target.closest('[data-amount]');
      if (choice) form.elements.amount.value = choice.dataset.amount;
    });
  }
}

function publicItemDialog(item, currency) {
  showModal(item.name, `${item.photo_url ? `<img class="public-item-photo" src="${html(item.photo_url)}" alt="${html(item.name)}">` : ''}
    <div class="public-item-detail">
      <div class="public-item-meta"><span>${html(item.category)}</span><strong>${money(item.price, currency)}</strong></div>
      ${item.description ? `<p>${html(item.description)}</p>` : ''}
    </div>`, 'public-item-dialog');
}

function notice(title, description, action = '') {
  app.innerHTML = `<main class="notice"><div class="notice-box panel">${logo()}<h1>${html(title)}</h1><p>${html(description)}</p>${action}</div></main>`;
}

function loginOptions({ googleAvailable, telegramAvailable, smsAvailable, viberAvailable, passwordAvailable }, error) {
  const googleIcon = '<img src="https://developers.google.com/static/identity/images/g-logo.png" width="18" height="18" alt="">';
  return `<div class="login-options">
    ${error ? `<p class="login-status" role="alert">${html(error)}</p>` : ''}
    ${googleAvailable
      ? `<a class="button secondary google-button" href="/auth/google" target="_top">${googleIcon}Войти через Google</a>`
      : `<button class="button secondary google-button" type="button" disabled aria-describedby="googleSetup">${googleIcon}Войти через Google</button><small id="googleSetup">Ожидает подключения</small>`}
    ${telegramAvailable ? '<a class="button secondary" href="/auth/telegram" target="_top">Войти через Telegram</a>' : ''}
    ${passwordAvailable ? `<button class="button secondary" type="button" id="passwordLoginToggle" aria-expanded="false"
      aria-controls="passwordLoginForm">Войти с паролем</button>
    <form id="passwordLoginForm" class="form-stack" method="post" hidden>
      <label>Логин или почта<input name="identifier" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="254" required></label>
      <label>Пароль<input name="password" type="password" autocomplete="current-password" maxlength="256" required></label>
      <button class="button primary" type="submit">Войти</button>
      <p class="form-error" role="alert"></p>
    </form>` : ''}
    ${smsAvailable || viberAvailable ? `<form id="phoneStartForm" class="form-stack">
      ${phoneField('', true)}
      ${smsAvailable ? '<button class="button primary" name="channel" value="sms" type="submit">Получить SMS</button>' : ''}
      ${viberAvailable ? '<button class="button secondary" name="channel" value="viber" type="submit">Получить код в Viber</button>' : ''}
      <p class="form-error" role="alert"></p>
    </form><form id="phoneVerifyForm" class="form-stack" hidden>
      <p class="phone-status" role="status"></p>
      <label>Код из сообщения<input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
      <button class="button primary" type="submit">Войти</button>
      <button class="button secondary" type="button" data-phone-back>Назад</button>
      <p class="form-error" role="alert"></p>
    </form>` : ''}
  </div>`;
}

function bindPasswordLogin() {
  const form = document.querySelector('#passwordLoginForm');
  if (!form) return;
  const toggle = document.querySelector('#passwordLoginToggle');
  const submit = form.querySelector('button[type="submit"]');
  const error = form.querySelector('.form-error');
  toggle.addEventListener('click', () => {
    form.hidden = !form.hidden;
    toggle.setAttribute('aria-expanded', String(!form.hidden));
    if (form.hidden) {
      form.elements.password.value = '';
      error.textContent = '';
    } else form.elements.identifier.focus();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    submit.disabled = true;
    toggle.disabled = true;
    try {
      await api('/auth/password', { method: 'POST', body: {
        identifier: form.elements.identifier.value, password: form.elements.password.value,
      } });
      location.replace('/admin');
    } catch (failure) {
      error.textContent = failure.message;
      form.elements.password.select();
    } finally {
      submit.disabled = false;
      toggle.disabled = false;
    }
  });
}

function bindPhoneLogin(settings) {
  const start = document.querySelector('#phoneStartForm');
  if (!start) return;
  const verify = document.querySelector('#phoneVerifyForm');
  let challenge;
  async function submit(event, action) {
    event.preventDefault();
    const form = event.currentTarget;
    const error = form.querySelector('.form-error');
    const buttons = [...form.querySelectorAll('button')];
    error.textContent = '';
    buttons.forEach((button) => { button.disabled = true; });
    try { await action(); }
    catch (failure) { error.textContent = failure.message; }
    finally { buttons.forEach((button) => { button.disabled = false; }); }
  }
  start.addEventListener('submit', (event) => submit(event, async () => {
    const channel = event.submitter?.value || (settings.smsAvailable ? 'sms' : 'viber');
    const phone = '+375' + start.elements.phone_digits.value;
    ({ challenge } = await api('/auth/phone/start', { method: 'POST', body: { channel, phone } }));
    verify.querySelector('.phone-status').textContent = 'Если номер назначен, код придёт ' +
      (channel === 'sms' ? 'по SMS.' : 'в Viber.');
    verify.querySelector('.form-error').textContent = '';
    start.hidden = true;
    verify.hidden = false;
    verify.elements.code.focus();
  }));
  verify.addEventListener('submit', (event) => submit(event, async () => {
    await api('/auth/phone/verify', { method: 'POST', body: { challenge, code: verify.elements.code.value } });
    location.replace('/admin');
  }));
  verify.querySelector('[data-phone-back]').addEventListener('click', () => {
    verify.reset();
    verify.hidden = true;
    start.hidden = false;
    start.elements.phone_digits.focus();
  });
}
let toastTimer;
function toast(message, icon = 'check') {
  const element = document.querySelector('#toast');
  element.innerHTML = svg(icon, 18) + html(message);
  element.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('visible'), 3200);
}

function showModal(title, content, className = '') {
  clearPhotoPreviews(modal);
  modal.className = className;
  modal.innerHTML = `<div class="modal-view"><div class="modal-header"><h2 id="modalTitle">${html(title)}</h2>
    <button class="icon-button" data-action="close-dialog" aria-label="${guestText('Закрыть')}">${svg('close')}</button></div>${content}</div>`;
  modal.setAttribute('aria-labelledby', 'modalTitle');
  if (!modal.open) modal.showModal();
}

function photoEditor(name, label, uploaded, linkName, link = '') {
  const source = uploaded || link;
  return `<div class="photo-edit" data-photo-editor data-uploaded="${html(uploaded)}">
    <img class="photo-edit-preview" alt="" ${source ? `src="${html(source)}"` : 'hidden'}>
    <div class="photo-edit-input">
      <label>${html(label)}
        <input type="file" name="${name}" data-photo-file aria-describedby="${name}-hint"
          accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif">
        <small id="${name}-hint">Выберите или перетащите фото до 20 МБ.</small>
      </label>
      <small data-photo-message aria-live="polite"></small>
      <button type="button" class="text-link photo-clear" data-clear-photo hidden>Сбросить выбранный файл</button>
      ${uploaded ? `<label class="check-label"><input name="remove_${name}" type="checkbox" data-remove-photo>Убрать загруженное фото</label>` : ''}
      ${linkName ? `<label>Или ссылка на изображение<input name="${linkName}" data-photo-link inputmode="url" maxlength="2048" placeholder="https://…" value="${html(link)}"></label>` : ''}
    </div>
  </div>`;
}

function itemDialog(item = {}, catalog) {
  const current = item.draftConflict && state.details.items.find(({ id }) => id === item.id);
  showModal(item.id ? 'Редактировать позицию' : 'Добавить позицию', `<form id="itemForm" class="form-stack" data-id="${html(item.id)}" data-version="${html(item.edit_version)}">
  ${current ? `<p class="menu-edit-conflict">Сохранённая версия: ${html(current.name)} · ${html(current.category)} · ${money(current.price, state.details.site.currency)} · ${current.available ? 'видна гостям' : 'скрыта'}.${current.description ? ` ${html(current.description)}` : ''} Ниже открыта ваша правка.</p>` : ''}
  <label>Название<input name="name" required maxlength="100" value="${html(item.name)}" placeholder="${catalog.nameExample}"></label>
  <div class="form-grid"><label>Категория<input name="category" required maxlength="55" value="${html(item.category)}" placeholder="${catalog.categoryExample}"></label>
  <label>Цена, ${html(state.details.site.currency)}<input name="price" required inputmode="decimal" type="number" min="0" max="999999.99" step="0.01" value="${item.price == null ? '' : item.price / 100}" placeholder="0,00"></label></div>
  <label>Описание<textarea name="description" rows="3" maxlength="300">${html(item.description)}</textarea></label>
  ${photoEditor('photo', item.photo_url ? 'Заменить фото' : 'Фото позиции', item.photo_url)}
  <label class="check-label"><input name="available" type="checkbox" ${item.available !== 0 ? 'checked' : ''}>Показывать гостям</label>
  <p class="form-error" role="alert"></p><div class="form-footer">${button('Отмена', '', 'close-dialog', 'secondary')}<button class="button primary">${item.id ? 'Готово' : 'Сохранить'}</button></div></form>`);
}

function menuLinkDialog(site) {
  showModal('Настройки каталога', `<form id="menuLinkForm" class="form-stack">
    <input type="hidden" name="previous_url" value="${html(site.menu_url)}">
    <input type="hidden" name="previous_extra_url" value="${html(site.catalog_extra_url)}">
    <input type="hidden" name="previous_show_menu" value="${site.show_menu ? '1' : '0'}">
    <input type="hidden" name="previous_catalog_label" value="${site.catalog_label}">
    <label>Название и иконка
      <select name="catalog_label">${Object.entries(catalogLabels).map(([value, { title }]) =>
        `<option value="${value}" ${site.catalog_label === value ? 'selected' : ''}>${title}</option>`).join('')}</select>
    </label>
    <label class="check-label"><input name="show_menu" type="checkbox" ${site.show_menu ? 'checked' : ''}>Показывать на гостевой странице</label>
    <label>Внешняя HTTPS-ссылка
      <input name="menu_url" type="url" maxlength="2048" value="${html(site.menu_url)}" placeholder="https://example.com/catalog">
      <small>Оставьте поле пустым, чтобы открывать встроенный список.</small>
    </label>
    ${site.catalog_extra_url ? `<label>Ссылка внутри каталога
      <input name="catalog_extra_url" type="url" maxlength="2048" value="${html(site.catalog_extra_url)}">
      <small>Ссылка перенесена при объединении и отображается рядом со встроенными позициями.</small>
    </label>` : ''}
    <p class="form-error" role="alert"></p><div class="form-footer"><button class="button primary" type="submit">Сохранить</button></div>
  </form>`);
}

function menuImportDialog(site, catalog) {
  showModal('Импорт позиций', `<form id="menuImportForm" class="form-stack">
    <p>Список «${catalog.title}» пополнится позициями из файла. Указывайте цены в ${html(site.currency)}.</p>
    ${site.menu_url && !site.catalog_extra_url ? '<p>Чтобы гостевая кнопка открывала добавленные позиции, очистите внешнюю ссылку в настройках.</p>' : ''}
    <a class="text-link" href="/assets/${catalog.template}" download>Скачать шаблон JSON</a>
    <label>Файл JSON<input name="file" type="file" accept=".json,application/json" required><small>До 500 позиций и 512 КБ.</small></label>
    <p class="form-error" role="alert"></p><div class="form-footer"><button class="button primary" type="submit">Импортировать</button></div>
  </form>`);
}

function clearPhotoPreviews(container) {
  for (const [editor, selection] of photoSelections) {
    if (!container.contains(editor)) continue;
    URL.revokeObjectURL(selection.url);
    photoSelections.delete(editor);
  }
}

function photoError(file) {
  if (!file.size || file.size > 20 * 1024 * 1024) return 'Выберите фото размером до 20 МБ.';
  if (file.type && !/^image\/(jpeg|png|webp|avif|heic|heif)$/.test(file.type)) return 'Выберите файл JPEG, PNG, WebP, AVIF или HEIC.';
  return '';
}

function photoLinkPreview(value) {
  if (!value || value === '/assets/moka.jpg') return value;
  try {
    const url = new URL(value.includes('://') ? value : 'https://' + value);
    if (['https:', 'http:'].includes(url.protocol) && url.hostname.includes('.') && !url.username && !url.password) return url.href;
  } catch { /* Keep the preview empty for an invalid link. */ }
  return '';
}

function updatePhotoPreview(editor) {
  const selection = photoSelections.get(editor);
  const link = editor.querySelector('[data-photo-link]');
  const uploaded = editor.dataset.uploaded;
  const remove = editor.querySelector('[data-remove-photo]');
  const changedLink = link?.value.trim() && link.value.trim() !== link.defaultValue;
  const source = selection?.url || (uploaded && !remove?.checked && !changedLink ? uploaded : photoLinkPreview(link?.value.trim() || ''));
  const image = editor.querySelector('.photo-edit-preview');
  image.hidden = !source;
  if (!source) image.removeAttribute('src');
  else if (image.getAttribute('src') !== source) image.setAttribute('src', source);
  editor.querySelector('[data-clear-photo]').hidden = !selection;
}

function selectPhoto(editor, file) {
  clearPhotoPreviews(editor);
  const message = editor.querySelector('[data-photo-message]');
  const error = file && photoError(file);
  message.textContent = error || file?.name || '';
  message.classList.toggle('input-error', !!error);
  if (file && !error) {
    photoSelections.set(editor, { file, url: URL.createObjectURL(file) });
    const remove = editor.querySelector('[data-remove-photo]');
    if (remove) remove.checked = false;
  } else {
    editor.querySelector('[data-photo-file]').value = '';
  }
  updatePhotoPreview(editor);
}

function photoDrop(event) {
  const editor = event.target.closest('[data-photo-editor]');
  if (!editor || !Array.from(event.dataTransfer?.types ?? []).includes('Files')) return;
  if (event.type === 'dragover') {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    editor.classList.add('photo-drag-over');
  } else if (event.type === 'dragleave') {
    if (!editor.contains(event.relatedTarget)) editor.classList.remove('photo-drag-over');
  } else {
    event.preventDefault();
    editor.classList.remove('photo-drag-over');
    const files = event.dataTransfer.files;
    if (files.length === 1) {
      editor.querySelector('[data-photo-file]').value = '';
      selectPhoto(editor, files[0]);
    } else {
      const message = editor.querySelector('[data-photo-message]');
      message.textContent = 'Перетащите одно фото.';
      message.classList.add('input-error');
    }
  }
}

async function scaledPhoto(file) {
  const error = photoError(file);
  if (error) throw new Error(error);
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    const url = URL.createObjectURL(file);
    try {
      bitmap = new Image();
      bitmap.src = url;
      await bitmap.decode();
    } catch {
      throw new Error('Браузер не смог открыть фото. Выберите JPEG, PNG или WebP.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const width = bitmap.naturalWidth || bitmap.width;
  const height = bitmap.naturalHeight || bitmap.height;
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1600 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  try {
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close?.();
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', .84));
  if (!blob) throw new Error('Не удалось подготовить фотографию.');
  return blob;
}

async function formWithPhotos(form, data) {
  const payload = new FormData();
  for (const editor of form.querySelectorAll('[data-photo-editor]')) {
    const input = editor.querySelector('[data-photo-file]');
    const file = photoSelections.get(editor)?.file || input.files[0];
    const remove = 'remove_' + input.name;
    delete data[input.name];
    delete data[remove];
    if (form.elements[remove]?.checked) data[remove] = true;
    if (file) payload.set(input.name, await scaledPhoto(file), 'photo');
  }
  if (payload.keys().next().done) return data;
  payload.set('payload', JSON.stringify(data));
  return payload;
}

function confirmDialog(title, text, attribute, value, label, version) {
  showModal(title, `<form id="removeForm" class="form-stack" ${attribute}="${html(value)}" data-version="${html(version)}"><p>${html(text)}</p><p class="form-error" role="alert"></p>
  <div class="form-footer">${button('Отмена', '', 'close-dialog', 'secondary')}<button class="button danger-button" type="submit">${label}</button></div></form>`);
}

async function load() {
  activeLoad?.abort();
  activeLoad = new AbortController();
  const { signal } = activeLoad;
  let current = route();
  if (['access', 'settings'].includes(current.tab) && state.user.role !== 'owner') {
    history.replaceState({}, '', '/admin/sites/' + current.slug);
    current = route();
  }
  state.data = null;
  state.details = null;
  state.loadError = '';
  state.statsFailed = false;
  render();

  if (current.name === 'documents') {
    try {
      if (!documentsPanel) {
        const { createDocumentPanel, documentRoute } = await import('./documents.js');
        documentsPanel = { ...createDocumentPanel({ api, navigate, load, showModal, modal, toast, currentRoute: route }), route: documentRoute };
      }
      const data = await documentsPanel.load(route(), signal);
      if (signal.aborted) return;
      state.data = data;
    } catch (error) {
      if (signal.aborted) return;
      state.loadError = error.message;
    }
    render();
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    return;
  }

  if (['sites', 'detail', 'feedback', 'bookings', 'tips'].includes(current.name)) {
    const path = current.name === 'detail' ? '/api/sites/' + current.slug : '/api/sites';
    const reports = {
      feedback: state.feedbackQuery, bookings: state.bookingsQuery, tips: { days: state.days },
    };
    const report = Object.hasOwn(reports, current.name) ? reports[current.name] : null;
    try {
      const [result, extra, notifications] = await Promise.all([api(path, { signal }), report
        ? api('/api/' + current.name + '?' + new URLSearchParams({ ...report, site: current.site,
          ...(current.record && { id: current.record }) }), { signal }) : null,
        current.tab === 'guest' && (state.bookingsEnabled || state.user.role === 'owner')
          ? api(path + '/notifications', { signal }).catch(() => null) : null]);
      if (signal.aborted) return;
      state.user = result.user;
      if (current.name === 'detail') state.details = { ...result, notifications };
      else state.data = { ...result, report: extra };
    } catch (error) {
      if (signal.aborted) return;
      state.loadError = error.message;
    }
    render();
    return;
  }

  const params = new URLSearchParams({ days: state.days });
  if (current.name === 'analytics' && current.site) params.set('site', current.site);
  try {
    const data = await api('/api/overview?' + params, { signal });
    if (signal.aborted) return;
    state.data = data;
    state.user = data.user;
  } catch {
    if (signal.aborted) return;
    state.statsFailed = true;
  }
  render();
}

function render() {
  const current = route();
  const { data, details, loadError, statsFailed } = state;
  let content = '<div class="initial" role="status">Загрузка…</div>';
  if (loadError) {
    content = `<section class="panel empty"><h2>Не удалось открыть раздел</h2><p>${html(loadError)}</p>
      ${button('Повторить', '', 'retry-load', 'secondary')}
      <a class="button secondary" href="/admin" data-nav>К обзору</a></section>`;
  } else if (current.name === 'detail' && details?.site.slug === current.slug) {
    content = detailContent(current, details);
  } else if (statsFailed) {
    content = reportUnavailable(true);
  } else if (data) {
    content = {
      overview: () => overviewContent(data), analytics: () => analyticsContent(data), sites: () => sitesContent(data),
      feedback: () => feedbackContent(data.report, data.sites), bookings: () => bookingsContent(data.report, data.sites),
      tips: () => tipsContent({ sites: data.sites, ...data.report }),
      documents: () => documentsPanel.content(current, data),
    }[current.name]();
  }
  clearPhotoPreviews(app);
  cancelSortDrag();
  app.innerHTML = structure(current, content);
}

function navigate(href) {
  if (href !== location.pathname) {
    state.feedbackQuery.page = 1;
    state.bookingsQuery = { status: '', page: 1 };
  }
  history.pushState({}, '', href);
  state.mobileNav = false;
  state.showAccount = false;
  window.scrollTo(0, 0);
  load();
}

function setReportSite(site) {
  const params = new URLSearchParams(location.search);
  if (site) params.set('site', site);
  else params.delete('site');
  history.replaceState({}, '', location.pathname + (params.size ? '?' + params : ''));
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const input = document.createElement('textarea');
    input.value = text;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.append(input);
    input.select();
    const success = document.execCommand('copy');
    input.remove();
    if (!success) throw new Error('Не удалось скопировать ссылку.');
  }
}

const sortableRow = '[data-menu-row], [data-guest-block]';
let sortDrag;
const sortAnimations = new Map();

function startSortDrag(event) {
  const handle = event.target.closest('[data-sort-handle]');
  if (!handle || event.button !== 0 || !event.isPrimary || sortDrag || sortIsSaving()) return;
  event.preventDefault();
  handle.setPointerCapture(event.pointerId);
  sortDrag = { handle, row: handle.closest(sortableRow), pointerId: event.pointerId, startY: event.clientY };
}

function liftSortRow(drag) {
  const list = drag.row.parentElement;
  const visualTop = sortAnimations.has(drag.row) ? drag.row.getBoundingClientRect().top : null;
  for (const [row, animation] of sortAnimations) {
    if (row.parentElement !== list) continue;
    animation.cancel();
    sortAnimations.delete(row);
  }
  const rows = [...list.children];
  const bounds = rows.map((row) => row.getBoundingClientRect());
  const index = rows.indexOf(drag.row);
  Object.assign(drag, { list, rows, index, target: index, origin: bounds[index],
    centers: bounds.map(({ top, height }) => top + height / 2), offset: visualTop === null ? 0 : visualTop - bounds[index].top,
    scroll: window.scrollY, scrollCarry: 0, active: true });
  list.classList.add('is-sorting');
  drag.row.classList.add('is-moving');
}

function previewSort(drag, scroll) {
  const { offset, y, startY, index, origin, centers } = drag;
  const travel = offset + y - startY + scroll - drag.scroll;
  const probe = centers[index] + travel + Math.sign(travel) * Math.min(18, origin.height / 3);
  // Compare with the original row centers so animated neighbors never change the target.
  let low = 0;
  let high = centers.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (centers[middle] < probe) low = middle + 1;
    else high = middle;
  }
  const target = travel > 0 ? Math.max(index, low - 1) : Math.min(index, low);
  if (target !== drag.target) {
    for (let i = Math.min(target, drag.target); i <= Math.max(target, drag.target); i++) {
      if (i === index) continue;
      const shift = i < index && i >= target ? origin.height : i > index && i <= target ? -origin.height : 0;
      const previous = i < index && i >= drag.target ? origin.height : i > index && i <= drag.target ? -origin.height : 0;
      if (shift !== previous) drag.rows[i].style.transform = shift ? `translateY(${shift}px)` : '';
    }
    drag.target = target;
  }
  drag.row.style.transform = `translateY(${travel}px)`;
}

function trackSortDrag(now) {
  const drag = sortDrag;
  drag.frame = 0;
  const height = window.innerHeight;
  const zone = Math.min(96, height / 5);
  const pressure = drag.y < zone ? (drag.y - zone) / zone : Math.max(0, (drag.y - height + zone) / zone);
  const speed = Math.sign(pressure) * 1500 * Math.min(1, pressure ** 2);
  const elapsed = drag.lastFrame === undefined ? 16 : Math.min(32, now - drag.lastFrame);
  drag.lastFrame = now;
  drag.scrollCarry = speed ? drag.scrollCarry + speed * elapsed / 1000 : 0;
  const amount = Math.trunc(drag.scrollCarry);
  const previousScroll = window.scrollY;
  if (amount) {
    drag.scrollCarry -= amount;
    window.scrollBy({ top: amount, behavior: 'instant' });
  }
  const scroll = window.scrollY;
  previewSort(drag, scroll);
  if (speed && (!amount || scroll !== previousScroll)) queueSortFrame();
  else drag.lastFrame = undefined;
}

function queueSortFrame() {
  if (sortDrag?.active && !sortDrag.frame) sortDrag.frame = requestAnimationFrame(trackSortDrag);
}

function updateSortDrag(event) {
  const drag = sortDrag;
  if (event.pointerId !== drag?.pointerId || (!drag.active && Math.abs(event.clientY - drag.startY) < 3)) return;
  if (!drag.active) liftSortRow(drag);
  drag.y = event.clientY;
  queueSortFrame();
}

function cancelSortDrag() {
  if (!sortDrag) return;
  const { handle, row, list, rows, index, target, pointerId, frame } = sortDrag;
  sortDrag = undefined;
  if (frame) cancelAnimationFrame(frame);
  list?.classList.remove('is-sorting');
  row.classList.remove('is-moving');
  if (rows) {
    for (let i = Math.min(index, target); i <= Math.max(index, target); i++) rows[i].style.removeProperty('transform');
  }
  if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
}

function finishSortDrag(event) {
  const drag = sortDrag;
  if (event.pointerId !== drag?.pointerId) return;
  if (event.type !== 'pointerup' || !drag.active) return cancelSortDrag();
  drag.y = event.clientY;
  previewSort(drag, window.scrollY);
  const { row, rows, index, target } = drag;
  const affected = rows.slice(Math.min(index, target), Math.max(index, target) + 1);
  // Capture the visible positions once so quick releases continue from the current frame.
  const motion = [];
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const height = window.innerHeight;
    for (const item of affected) {
      const { top, bottom } = item.getBoundingClientRect();
      if (bottom > 0 && top < height) motion.push([item, top]);
    }
  }
  cancelSortDrag();
  if (target !== index) sortRows(row, rows[target]);
  const offsets = motion.map(([item, top]) => [item, top - item.getBoundingClientRect().top]);
  for (const [item, offset] of offsets) {
    if (Math.abs(offset) < 1) continue;
    const animation = item.animate([{ transform: `translateY(${offset}px)` }, { transform: 'translateY(0)' }],
      { duration: 130, easing: 'cubic-bezier(.18,.75,.25,1)' });
    sortAnimations.set(item, animation);
    const clear = () => { if (sortAnimations.get(item) === animation) sortAnimations.delete(item); };
    animation.finished.then(clear, clear);
  }
}

function sortWithKeyboard(event) {
  if (event.key === 'Escape' && sortDrag) cancelSortDrag();
  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
  const handle = event.target.closest('[data-sort-handle]');
  if (!handle || sortDrag || sortIsSaving()) return;
  event.preventDefault();
  const row = handle.closest(sortableRow);
  const target = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
  if (target) sortRows(row, target, handle);
}

function sortRows(row, target, focusedHandle) {
  const isItem = row.hasAttribute('data-menu-row');
  if (row.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_PRECEDING) target.before(row);
  else target.after(row);
  if (isItem) {
    const order = Array.from(row.parentElement.children, (item) => item.dataset.menuRow);
    const draft = ensureMenuDraft(state.details.site.slug);
    draft.order = order.every((id, index) => id === state.details.items[index]?.id) ? null : order;
    draft.orderVersion = state.details.menuOrderVersion;
    draft.orderConflict = false;
    draft.error = '';
    refreshMenuDraftBar();
  }
  focusedHandle?.focus();
}

function sortIsSaving() {
  const { slug, tab } = route();
  return tab === 'catalog' && menuDrafts.get(slug)?.saving;
}

function ensureMenuDraft(slug) {
  if (!menuDrafts.has(slug)) menuDrafts.set(slug, { edits: new Map(), order: null, error: '' });
  return menuDrafts.get(slug);
}

function releaseMenuPhoto(edit) {
  if (edit?.photoUrl) URL.revokeObjectURL(edit.photoUrl);
}

function clearMenuDraft(slug) {
  for (const edit of menuDrafts.get(slug)?.edits.values() ?? []) releaseMenuPhoto(edit);
  menuDrafts.delete(slug);
}

function editingMenu(slug) {
  return route().slug === slug && route().tab === 'catalog' && state.details?.site.slug === slug;
}

function refreshMenuEditor(slug, action, id) {
  if (!editingMenu(slug)) return;
  const editor = app.querySelector('.catalog-editor');
  if (!editor) return;
  const scroll = editor.querySelector('.table-wrap')?.scrollLeft ?? 0;
  const top = window.scrollY;
  const { site, items } = state.details;
  editor.outerHTML = itemsContent(site, items);
  const table = app.querySelector('.catalog-editor .table-wrap');
  if (table) table.scrollLeft = scroll;
  if (window.scrollY !== top) window.scrollTo({ top, behavior: 'instant' });
  if (action) app.querySelector(`[data-action="${action}"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

function refreshMenuDraftBar() {
  const bar = app.querySelector('.menu-draft-bar');
  if (bar) bar.outerHTML = menuDraftControls(menuDrafts.get(route().slug), catalogLabel(state.details.site));
}

const menuItemFields = ({ name, category, description, price, available }) => ({ name, category, description, price, available });

function setMenuEdit(slug, item, edit) {
  const draft = ensureMenuDraft(slug);
  if (!edit.photo && !edit.removePhoto && Object.keys(edit.fields).every((key) => edit.fields[key] === item[key])) draft.edits.delete(item.id);
  else draft.edits.set(item.id, edit);
  draft.error = '';
}

function toggleMenuItemVisibility(trigger) {
  const { slug } = route();
  const { id } = trigger.dataset;
  const item = state.details.items.find((entry) => entry.id === id);
  if (!item) return;
  const edit = menuDrafts.get(slug)?.edits.get(id);
  const fields = edit?.fields ?? menuItemFields(item);
  setMenuEdit(slug, item, { version: item.edit_version, ...edit, fields: { ...fields, available: Number(!fields.available) } });
  refreshMenuEditor(slug, 'toggle-item-visibility', id);
}

async function stageMenuEdit(form, data, slug, price) {
  const item = state.details.items.find(({ id }) => id === form.dataset.id);
  if (!item) throw new Error('Позиция уже удалена.');
  const previous = menuDrafts.get(slug)?.edits.get(item.id);
  const input = form.elements.photo;
  const file = photoSelections.get(input.closest('[data-photo-editor]'))?.file || input.files[0];
  const remove = !!form.elements.remove_photo?.checked;
  const photo = file ? await scaledPhoto(file) : remove ? null : previous?.photo;
  const removePhoto = !photo && (remove || previous?.removePhoto) && !!item.photo_url;
  const photoUrl = file ? URL.createObjectURL(photo) : remove ? null : previous?.photoUrl;
  if (previous?.photoUrl !== photoUrl) releaseMenuPhoto(previous);
  const fields = menuItemFields({ name: data.name.trim(), category: data.category.trim(), description: data.description.trim(),
    price, available: Number(form.elements.available.checked) });
  setMenuEdit(slug, item, { version: Number(form.dataset.version), fields, photo, photoUrl, removePhoto });
  modal.close();
  refreshMenuEditor(slug, 'edit-item', item.id);
}

async function publishMenuDraft(slug) {
  const draft = menuDrafts.get(slug);
  if (!draft || draft.saving || draft.orderConflict || !(draft.edits.size || draft.order)) return;
  const form = new FormData();
  const edits = Array.from(draft.edits, ([id, { version, fields, photo, removePhoto }], index) => {
    if (photo) form.set('photo-' + index, photo, 'photo');
    return { id, version, ...fields, available: !!fields.available, ...(removePhoto && { remove_photo: true }) };
  });
  const data = { edits, ...(draft.order && { order: draftMenuItems(state.details.items, draft).map(({ id }) => id) }) };
  const hasPhotos = !form.keys().next().done;
  if (hasPhotos) form.set('payload', JSON.stringify(data));
  const path = '/api/sites/' + slug;
  draft.saving = true;
  draft.error = '';
  refreshMenuDraftBar();
  try {
    const snapshot = await api(path + '/items/draft', { method: 'PUT', version: draft.orderVersion ?? state.details.menuOrderVersion,
      body: hasPhotos ? form : data });
    clearMenuDraft(slug);
    if (editingMenu(slug)) Object.assign(state.details, snapshot);
    toast('Изменения сохранены');
  } catch (error) {
    draft.error = error.message;
    if (error.status === 412) {
      const snapshot = await api(path).catch(() => null);
      if (snapshot) {
        if (editingMenu(slug)) Object.assign(state.details, snapshot);
        const byId = new Map(snapshot.items.map((item) => [item.id, item]));
        const removed = [...draft.edits.entries()].filter(([id]) => !byId.has(id));
        for (const [id, edit] of removed) {
          releaseMenuPhoto(edit);
          draft.edits.delete(id);
        }
        if (draft.order && draft.orderVersion !== snapshot.menuOrderVersion) draft.orderConflict = true;
        if (removed.length) draft.error += ' Правки удалённых позиций сняты.';
      }
    }
  } finally {
    draft.saving = false;
    refreshMenuEditor(slug);
  }
}

function translationField(input) {
  const { languageSite, languageCategory, languageItem, languageField } = input.dataset;
  if (languageSite !== undefined) {
    return ['description', 'opening_hours', 'offer_title', 'offer_description'].includes(languageSite) ? ['site', languageSite] : null;
  }
  if (languageCategory !== undefined) return ['categories', languageCategory];
  return ['items', languageItem, languageField];
}

async function fillLanguageDraft(trigger) {
  const form = trigger.closest('#languagesForm');
  const status = form.querySelector('[data-translation-status]');
  const fields = new Map([...form.querySelectorAll('[data-language-site], [data-language-category], [data-language-item]')]
    .filter((input) => !input.value.trim() && translationField(input)).map((input) => [JSON.stringify(translationField(input)), input]));
  if (!fields.size) { status.textContent = 'Пустых полей нет.'; return; }
  const submit = form.querySelector('[type="submit"]');
  const keys = [...fields.keys()];
  const controller = new AbortController();
  trigger.disabled = true;
  submit.disabled = true;
  let filled = 0;
  try {
    for (let offset = 0; offset < keys.length && form.isConnected; offset += 20) {
      status.textContent = `Автоперевод: заполнено ${filled} полей…`;
      const requested = keys.slice(offset, offset + 20).filter((key) => !fields.get(key).value.trim()).map((key) => JSON.parse(key));
      if (!requested.length) continue;
      const { fields: translations } = await api('/api/sites/' + state.details.site.slug + '/languages/translate', {
        method: 'POST', signal: controller.signal, body: { language: form.dataset.language, fields: requested },
      });
      if (!form.isConnected) break;
      for (const { path, value } of translations) {
        const input = fields.get(JSON.stringify(path));
        if (input && !input.value.trim()) { input.value = value; filled++; }
      }
    }
    status.textContent = filled ? `Заполнено полей: ${filled}. Проверьте и сохраните перевод.` : 'Нет исходных текстов для автоперевода.';
  } catch (error) {
    status.textContent = filled ? `Заполнено полей: ${filled}. ${error.message}` : error.message;
  } finally {
    controller.abort();
    trigger.disabled = false;
    submit.disabled = false;
  }
}

async function onClick(event) {
  const documentAction = event.target.closest('[data-doc-action]');
  if (documentAction && route().name === 'documents') return documentsPanel?.onClick(documentAction, route(), state.data);
  const clearPhoto = event.target.closest('[data-clear-photo]');
  if (clearPhoto) {
    selectPhoto(clearPhoto.closest('[data-photo-editor]'), null);
    return;
  }
  const nav = event.target.closest('a[data-nav]');
  if (nav && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    navigate(nav.getAttribute('href'));
    return;
  }
  const trigger = event.target.closest('[data-action]');
  if (!trigger) {
    if (state.showAccount && !event.target.closest('.account-wrap')) {
      state.showAccount = false;
      render();
    }
    return;
  }
  const action = trigger.dataset.action;
  if (action === 'fill-translations') { await fillLanguageDraft(trigger); return; }
  if (action.endsWith('-tip-staff')) {
    const slug = route().site;
    const settings = state.data?.report?.settings;
    if (!slug || !settings) return;
    if (action === 'new-tip-staff') return tipStaffDialog(slug);
    const person = settings.staff?.find(({ id }) => id === trigger.dataset.id);
    if (!person) return;
    if (action === 'edit-tip-staff') return tipStaffDialog(slug, person);
    if (action === 'delete-tip-staff') {
      showModal('Удалить сотрудника?', `<form id="tipStaffRemoveForm" class="form-stack" data-slug="${html(slug)}"
        data-id="${html(person.id)}" data-version="${html(person.version)}">
        <p>${html(person.name)} исчезнет из списка, а ссылка на его чаевые в Nefio закроется.</p>
        <p class="form-error" role="alert"></p><div class="form-footer">${button('Отмена', '', 'close-dialog', 'secondary')}
        <button class="button danger-button" type="submit">Удалить</button></div></form>`);
    }
    if (action === 'copy-tip-staff' && person.enabled) {
      try { await copy(location.origin + staffTipPath(slug, person.id)); toast('Личная ссылка скопирована'); }
      catch (error) { toast(error.message, 'close'); }
    }
    return;
  }
  if (action === 'theme-catalogue') {
    openThemeCatalogue(trigger);
    return;
  }
  if (action === 'retry-load') {
    await load();
    return;
  }
  if (action === 'telegram-connect' || action === 'telegram-disconnect' || action === 'telegram-refresh') {
    const slug = state.details.site.slug;
    const path = '/api/sites/' + slug + '/notifications';
    trigger.disabled = true;
    try {
      if (action === 'telegram-connect') {
        const { telegram } = await api(path, { method: 'POST' });
        const message = trigger.closest('.telegram-settings').querySelector('[data-telegram-connect]');
        message.querySelector('a').href = telegram;
        message.hidden = false;
        message.querySelector('a').focus();
      } else {
        if (action === 'telegram-disconnect') {
          await api(path, { method: 'DELETE' });
          toast('Служебный чат отключён');
        }
        if (route().slug === slug && route().tab === 'guest') {
          await load();
          app.querySelector('.telegram-settings')?.setAttribute('open', '');
        }
      }
    } catch (error) {
      toast(error.message, 'close');
    } finally {
      trigger.disabled = false;
    }
    return;
  }
  if (action === 'feedback-next' || action === 'feedback-previous') {
    state.feedbackQuery.page = Math.max(1, state.feedbackQuery.page + (action === 'feedback-next' ? 1 : -1));
    await load();
    return;
  }
  if (action === 'bookings-next' || action === 'bookings-previous') {
    state.bookingsQuery.page = Math.max(1, state.bookingsQuery.page + (action === 'bookings-next' ? 1 : -1));
    await load();
    return;
  }
  if (action === 'booking-status') {
    const { slug, id, status } = trigger.dataset;
    const buttons = [...trigger.parentElement.querySelectorAll('button')];
    buttons.forEach((button) => { button.disabled = true; });
    try {
      await api('/api/sites/' + slug + '/bookings/' + id, { method: 'PUT', body: { status } });
      toast('Статус заявки обновлён');
      refreshBookingSummary();
    } catch (failure) {
      toast(failure.message, 'close');
      if (failure.status !== 409) return;
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
    if (route().name === 'bookings') await load();
    return;
  }
  if (action === 'feedback-read') {
    const { slug, id } = trigger.dataset;
    trigger.disabled = true;
    try {
      await api('/api/sites/' + encodeURIComponent(slug) + '/feedback/' + encodeURIComponent(id), { method: 'PUT' });
      if (route().name === 'feedback') await load();
    } catch (failure) {
      toast(failure.message, 'close');
    } finally {
      trigger.disabled = false;
    }
    return;
  }
  if (action === 'account') {
    state.showAccount = !state.showAccount;
    render();
  }
  if (action === 'owner-password' || action === 'admin-password') {
    const ownAccount = action === 'owner-password';
    const email = ownAccount ? state.user.email : trigger.form.dataset.email;
    const path = ownAccount ? '/api/password' : '/api/sites/' + state.details.site.slug + '/admins/' + encodeURIComponent(email) + '/password';
    trigger.disabled = true;
    try { await passwordSettingsDialog(path, email, ownAccount); }
    catch (failure) { toast(failure.message); }
    finally { trigger.disabled = false; }
    return;
  }
  if (action === 'signout') {
    trigger.disabled = true;
    try {
      await api('/auth/signout', { method: 'POST', body: {} });
      location.replace('/admin');
    } catch (error) {
      trigger.disabled = false;
      toast(error.message);
    }
  }
  if (action === 'mobile-nav') {
    state.mobileNav = !state.mobileNav;
    render();
  }
  if (action === 'switch-role') {
    const previousRole = state.demoRole;
    state.demoRole = state.user.role === 'owner' ? 'manager' : 'owner';
    try {
      const { user } = await api('/api/session');
      state.user = user;
    } catch (error) {
      state.demoRole = previousRole;
      toast(error.message);
      return;
    }
    try { sessionStorage.setItem('tap-demo-role', state.demoRole); } catch { /* storage disabled */ }
    state.bookingSummary = null;
    refreshBookingSummary();
    state.feedbackQuery = { status: '', rating: '', sort: 'recent', page: 1 };
    navigate('/admin');
  }
  const catalog = catalogLabel(state.details?.site);
  if (menuDrafts.get(route().slug)?.saving &&
    ['new-item', 'edit-item', 'delete-item', 'toggle-item-visibility', 'menu-link', 'menu-import'].includes(action)) return;
  if (action === 'publish-menu-draft') return publishMenuDraft(state.details.site.slug);
  if (action === 'discard-menu-draft') {
    const slug = state.details.site.slug;
    clearMenuDraft(slug);
    refreshMenuEditor(slug);
    return;
  }
  if (action === 'accept-menu-draft-order') {
    const draft = menuDrafts.get(state.details.site.slug);
    draft.orderVersion = state.details.menuOrderVersion;
    draft.orderConflict = false;
    draft.error = '';
    refreshMenuDraftBar();
    return;
  }
  if (action === 'new-site' && state.user.role === 'owner') showModal('Создать мини-сайт', siteForm());
  if (action === 'new-item') itemDialog(undefined, catalog);
  if (action === 'menu-link') menuLinkDialog(state.details.site);
  if (action === 'menu-import') menuImportDialog(state.details.site, catalog);
  if (action === 'toggle-item-visibility') return toggleMenuItemVisibility(trigger);
  if (action === 'edit-item') {
    const { items, site } = state.details;
    const draft = menuDrafts.get(site.slug);
    const item = (draft ? draftMenuItems(items, draft) : items).find((entry) => entry.id === trigger.dataset.id);
    if (item) itemDialog(item, catalog);
  }
  if (action === 'delete-item') {
    const item = state.details.items.find((entry) => entry.id === trigger.dataset.id);
    if (item) confirmDialog('Удалить позицию?', '«' + item.name + '» исчезнет из списка.', 'data-item', item.id, 'Удалить', item.edit_version);
  }
  if (action === 'new-admin') adminDialog();
  if (action === 'edit-admin') {
    const admin = state.details.admins.find(({ email }) => email === trigger.dataset.email);
    if (admin) adminDialog(admin);
  }
  if (action === 'delete-admin') confirmDialog('Отозвать доступ?', trigger.dataset.email + ' потеряет доступ к этому мини-сайту.', 'data-email', trigger.dataset.email, 'Отозвать');
  if (action === 'copy-nfc') {
    try { await copy(nfcUrl(state.details.site)); toast('NFC-ссылка скопирована'); }
    catch (error) { toast(error.message); }
  }
}

async function onSubmit(event) {
  const form = event.target;
  if (form.dataset.docForm && route().name === 'documents') return documentsPanel?.onSubmit(event, form, state.data);
  if (form.id === 'feedbackFilters') {
    event.preventDefault();
    const { site, ...filters } = Object.fromEntries(new FormData(form));
    setReportSite(site);
    state.feedbackQuery = { ...filters, page: 1 };
    await load();
    return;
  }
  if (form.id === 'bookingsFilters') {
    event.preventDefault();
    setReportSite(form.elements.site.value);
    state.bookingsQuery = { status: form.elements.status.value, page: 1 };
    await load();
    return;
  }
  const staffForm = ['tipStaffForm', 'tipStaffRemoveForm'].includes(form.id);
  if (!staffForm && !['siteForm', 'itemForm', 'adminForm', 'removeForm', 'tipsForm', 'menuLinkForm', 'menuImportForm', 'themeForm', 'guestLayoutForm', 'offerSettingsForm', 'reviewSettingsForm', 'bookingSettingsForm', 'telegramSettingsForm', 'languagesForm'].includes(form.id)) return;
  event.preventDefault();
  const submit = form.querySelector('button[type="submit"], button:not([type])');
  const error = form.querySelector('.form-error');
  const data = Object.fromEntries(new FormData(form));
  const slug = form.dataset.slug || state.details?.site.slug;
  const base = '/api/sites/' + slug;
  const catalogPath = base + '/items';
  submit.disabled = true;
  error.textContent = '';
  try {
    if (staffForm) {
      const { id, version } = form.dataset;
      const remove = form.id === 'tipStaffRemoveForm';
      const { staff } = await api(base + '/tip-staff' + (id ? '/' + id : ''), {
        method: remove ? 'DELETE' : id ? 'PUT' : 'POST', version: id ? version : undefined,
        body: remove ? undefined : { ...data, enabled: form.elements.enabled.checked },
      });
      if (modal.contains(form)) modal.close();
      replaceTipStaff(slug, staff);
      toast(remove ? 'Сотрудник удалён' : 'Личные чаевые сохранены');
      return;
    }
    if (form.id === 'languagesForm') {
      const pairs = (selector, key) => Object.fromEntries([...form.querySelectorAll(selector)]
        .filter((input) => input.value.trim()).map((input) => [input.dataset[key], input.value]));
      const items = Object.create(null);
      for (const input of form.querySelectorAll('[data-language-item]')) {
        if (input.value.trim()) (items[input.dataset.languageItem] ??= {})[input.dataset.languageField] = input.value;
      }
      await api(base + '/languages/' + form.dataset.language, { method: 'PUT', version: form.dataset.version, body: {
        enabled: form.elements.enabled.checked, site: pairs('[data-language-site]', 'languageSite'),
        categories: pairs('[data-language-category]', 'languageCategory'), items,
      } });
      toast('Языки мини-сайта сохранены');
    }
    if (form.id === 'guestLayoutForm') {
      data.guest_order = [...form.querySelectorAll('[data-guest-block]')].map((row) => row.dataset.guestBlock);
      data.guest_block_styles = Object.fromEntries([...form.querySelectorAll('[data-guest-format]')].map((select) => [select.dataset.guestFormat, select.value]));
      await api(base + '/guest', { method: 'PUT', version: form.dataset.version, body: data });
      toast('Гостевая страница обновлена');
    }
    if (form.id === 'offerSettingsForm') {
      data.show_offer = form.elements.show_offer.checked;
      await api(base + '/guest/offer', { method: 'PUT', version: form.dataset.version, body: data });
      toast('Подарок или акция сохранены');
    }
    if (form.id === 'reviewSettingsForm') {
      data.show_reviews = form.elements.show_reviews.checked;
      await api(base + '/guest', { method: 'PUT', version: form.dataset.version, body: data });
      toast('Настройки отзывов сохранены');
    }
    if (form.id === 'bookingSettingsForm') {
      await api(base + '/bookings', { method: 'PUT', body: {
        show_booking: form.elements.show_booking.checked, previous_show_booking: data.previous_show_booking === '1',
      } });
      toast('Настройки бронирования сохранены');
    }
    if (form.id === 'telegramSettingsForm') {
      await api(base + '/notifications', { method: 'PUT', body: { guest_enabled: form.elements.guest_enabled.checked } });
      toast('Настройки уведомлений сохранены');
      if (route().slug === slug && route().tab === 'guest') {
        await load();
        app.querySelector('.telegram-settings')?.setAttribute('open', '');
      }
      return;
    }
    if (form.id === 'themeForm') {
      await api(base + '/theme', { method: 'PUT', body: data });
      toast('Тема сохранена');
    }
    if (form.id === 'menuLinkForm') {
      await api(catalogPath + '/link', { method: 'PUT', body: { ...data,
        show_menu: form.elements.show_menu.checked, previous_show_menu: data.previous_show_menu === '1' } });
      modal.close();
      toast('Настройки сохранены');
    }
    if (form.id === 'menuImportForm') {
      if (!data.file?.size || data.file.size > 512 * 1024) throw new Error('Выберите непустой файл JSON до 512 КБ.');
      let menu;
      try { menu = JSON.parse(await data.file.text()); }
      catch { throw new Error('Файл не читается как JSON. Сверьтесь с шаблоном.'); }
      const { added, skipped } = await api(catalogPath + '/import', { method: 'POST', body: menu });
      modal.close();
      toast('Добавлено позиций: ' + added + (skipped ? '. Уже импортировано: ' + skipped : ''));
    }
    if (form.id === 'siteForm') {
      const isNew = modal.contains(form);
      data.link_visibility = Object.fromEntries(Object.keys(siteLinks).map((key) => [key, form.elements['enable_' + key].checked]));
      data.show_hours = form.elements.show_hours.checked;
      data.show_wifi = form.elements.show_wifi.checked;
      const result = await api(isNew ? '/api/sites' : base, { method: isNew ? 'POST' : 'PUT', body: await formWithPhotos(form, data) });
      if (isNew) {
        modal.close();
        toast('Мини-сайт создан');
        navigate('/admin/sites/' + result.site.slug);
        return;
      }
      toast('Настройки сохранены');
    }
    if (form.id === 'itemForm') {
      const id = form.dataset.id;
      const price = Math.round(Number(data.price) * 100);
      if (id) {
        await stageMenuEdit(form, data, slug, price);
        return;
      }
      const body = await formWithPhotos(form, { ...data, price, available: form.elements.available.checked });
      await api(catalogPath, { method: 'POST', body });
      modal.close();
      toast('Позиция сохранена');
    }
    if (form.id === 'adminForm') {
      const email = form.dataset.email;
      const { phone_digits, ...profile } = data;
      await api(base + '/admins' + (email ? '/' + encodeURIComponent(email) : ''),
        { method: email ? 'PUT' : 'POST', body: { ...profile, phone: '+375' + phone_digits } });
      modal.close();
      toast(email ? 'Данные сохранены' : 'Доступ выдан');
    }
    if (form.id === 'tipsForm') {
      const links = Object.fromEntries(Object.keys(tipLinks).map((id) => [id, {
        enabled: data[id + '-enabled'] === 'on', recipient: data[id + '-recipient'], url: data[id + '-url'],
      }]));
      const checkout = { enabled: data['checkout-enabled'] === 'on', test: data['checkout-test'] === 'on',
        recipient: data['checkout-recipient'], shop_id: data['checkout-shop'], secret: data['checkout-secret'], public_key: data['checkout-public-key'] };
      await api(base + '/tips', { method: 'PUT', body: { links, checkout } });
      toast('Настройки чаевых сохранены');
    }
    if (form.id === 'removeForm') {
      const id = form.dataset.item;
      const target = id ? catalogPath + '/' + id : base + '/admins/' + encodeURIComponent(form.dataset.email);
      await api(target, { method: 'DELETE', version: id ? form.dataset.version : undefined });
      if (id) {
        const draft = menuDrafts.get(slug);
        releaseMenuPhoto(draft?.edits.get(id));
        draft?.edits.delete(id);
      }
      modal.close();
      toast(id ? 'Позиция удалена' : 'Доступ отозван');
    }
    await load();
  } catch (failure) {
    error.textContent = failure.message;
    if (failure.status === 412) {
      if (staffForm) {
        try { replaceTipStaff(slug, (await api(base + '/tip-staff')).staff); }
        catch { /* The original form error remains visible. */ }
      } else if (route().slug === slug) await load();
    }
  } finally {
    submit.disabled = false;
  }
}

async function start() {
  if (page.view === 'missing') {
    notice('Страница недоступна', 'Проверьте адрес или уточните ссылку у заведения.');
    return;
  }
  if (page.view?.startsWith('tip-')) { tipsLanding(page); return; }
  if (page.site) { landing(page); return; }
  try { state.demoRole = sessionStorage.getItem('tap-demo-role'); } catch { /* storage disabled */ }
  try {
    const settings = await api('/api/session');
    const { user, ownerConfigured } = settings;
    state.bookingsEnabled = settings.bookingsEnabled === true;
    const query = new URLSearchParams(location.search);
    const googleCode = query.get('google');
    const telegramCode = query.get('telegram');
    const googleError = Object.hasOwn(googleMessages, googleCode) ? googleMessages[googleCode] : '';
    const telegramError = Object.hasOwn(telegramMessages, telegramCode) ? telegramMessages[telegramCode] : '';
    if (!user || googleError || telegramError) {
      if (isNotificationPage(location.pathname) && query.has('id')) {
        try { sessionStorage.setItem('tap-notification-return', location.pathname + location.search); } catch { /* storage disabled */ }
      }
      notice('Панель управления', 'Войдите с данными, указанными владельцем.',
        loginOptions(settings, googleError || telegramError) + '<a class="notice-about" href="/about">О проекте Nefio</a>');
      bindPasswordLogin();
      bindPhoneLogin(settings);
      return;
    }
    if (!ownerConfigured) {
      notice('Панель ожидает настройки', 'Для запуска рабочего пространства нужно указать email владельца.');
      return;
    }
    try {
      const destination = sessionStorage.getItem('tap-notification-return');
      sessionStorage.removeItem('tap-notification-return');
      if (location.pathname === '/admin' && destination?.includes('?') && isNotificationPage(destination.split('?')[0])) {
        history.replaceState({}, '', destination);
      }
    } catch { /* storage disabled */ }
    state.user = user;
    state.passwordAvailable = settings.passwordAvailable;
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    for (const type of ['dragover', 'dragleave', 'drop']) document.addEventListener(type, photoDrop);
    document.addEventListener('pointerdown', startSortDrag);
    document.addEventListener('pointermove', updateSortDrag);
    window.addEventListener('scroll', queueSortFrame, { passive: true });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) document.addEventListener(type, finishSortDrag);
    document.addEventListener('keydown', sortWithKeyboard);
    document.addEventListener('change', (event) => {
      const input = event.target;
      if (input.form?.dataset.docForm) return documentsPanel?.onChange(event);
      if (input.id === 'period') { state.days = Number(input.value); load(); }
      if (input.id === 'siteFilter') { setReportSite(input.value); load(); }
      if (input.name === 'theme' || input.matches('[data-custom-theme] input[type="color"]')) updateCustomTheme(input.closest('.theme-picker'));
      if (input.matches('[data-site-toggle]')) updateSiteOptionFields(input);
      const editor = input.closest('[data-photo-editor]');
      if (!editor) return;
      if (input.matches('[data-photo-file]')) selectPhoto(editor, input.files[0]);
      if (input.matches('[data-remove-photo]') && input.checked) selectPhoto(editor, null);
      if (input.matches('[data-remove-photo], [data-photo-link]')) updatePhotoPreview(editor);
    });
    document.addEventListener('input', (event) => {
      if (event.target.form?.dataset.docForm) return documentsPanel?.onInput(event);
      if (event.target.matches('[data-custom-theme] input[type="color"]')) updateCustomTheme(event.target.closest('.theme-picker'));
      if (event.target.id !== 'siteSearch') return;
      const value = event.target.value.trim().toLowerCase();
      const sites = state.data.sites.filter((site) => (site.name + ' ' + site.slug + ' ' + site.type).toLowerCase().includes(value));
      document.querySelector('#searchResults').innerHTML = sites.length ? siteCards(sites) : '<div class="panel empty"><h3>Ничего не найдено</h3><p>Попробуйте другой запрос.</p></div>';
    });
    window.addEventListener('popstate', () => {
      state.showAccount = false;
      state.mobileNav = false;
      state.feedbackQuery.page = 1;
      state.bookingsQuery.page = 1;
      if (modal.open) modal.close();
      load();
    });
    if (state.bookingsEnabled) {
      document.addEventListener('visibilitychange', refreshBookingSummary);
      setInterval(refreshBookingSummary, 20000);
      refreshBookingSummary();
    }
    await load();
  } catch (error) {
    notice('Не удалось открыть панель', error.message);
  }
}

start();
