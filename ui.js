// ---------- всплывающие уведомления ----------
function toast(text) {
  document.querySelector('.toast')?.remove();
  const el = make('div', 'toast', text);
  document.body.append(el);
  setTimeout(() => el.remove(), 3000);
}
window.alert = toast;
// любая новая подсказка (…Note) на открытом экране показывается уведомлением
new MutationObserver((list) => {
  for (const { target } of list) {
    if (target.id?.endsWith('Note') && target.textContent && !target.closest('[hidden]')) toast(target.textContent);
  }
}).observe(document.body, { childList: true, subtree: true });

byId('writeShop').onclick = () => { byId('shopForm').hidden = !byId('shopForm').hidden; };

// ---------- заказы ----------
const STATUS = { new: ['Заказан', 1], work: ['В обработке', 2], done: ['Выдан', 4], cancel: ['Отменён', 1] };
let orderData = { admin: false, orders: [] };
let tab = 'all';

function orderCard(o) {
  const [label, step] = STATUS[o.status] || STATUS.new;
  const product = products.find((p) => p.id === o.product);
  const stamp = Number(o.id.split('_')[0]); // в номере заказа зашито время
  const el = make('div', `order ord ${o.status}`);
  const head = make('div', 'ord-head');
  const title = make('div');
  title.append(make('b', '', `Заказ #${o.id.split('_')[0].slice(-7, -3) || o.id.slice(0, 4)}`), make('small', '', stamp > 1e12 ? 'от ' + new Date(stamp).toLocaleDateString('ru-RU') : ''));
  head.append(title, make('span', '', label));
  const steps = make('div', 'steps');
  ['Заказан', 'В обработке', 'Выдан', 'Завершён'].forEach((name, i) => {
    const s = make('div', i < step ? 'on' : '', name);
    s.prepend(make('i'));
    steps.append(s);
  });
  const item = make('div', 'ord-item');
  if (product) item.append(Object.assign(new Image(), { src: product.image }));
  item.append(make('p', '', orderData.admin ? `${o.name}\n${o.info}` : o.info), make('b', '', product ? rub(product.price) : ''));
  el.append(head, steps, item);
  if (orderData.admin && ['new', 'work'].includes(o.status)) {
    for (const [action, text] of [['work', 'В обработку'], ['done', 'Выдан'], ['cancel', 'Отменить']]) {
      if (action === o.status) continue;
      el.append(Object.assign(make('button', 'primary-btn', text), { type: 'button', onclick: act(action, o.id, loadOrders) }));
    }
  }
  return el;
}

function drawOrders() {
  const list = orderData.orders.filter((o) => tab === 'all' || (tab === 'active' ? ['new', 'work'].includes(o.status) : o.status === tab))
    .sort((a, b) => b.id.localeCompare(a.id));
  byId('orderList').replaceChildren(...list.map(orderCard));
  if (!list.length) byId('orderList').textContent = 'Заказов пока нет';
}

async function loadOrders() {
  try {
    orderData = await api({ action: 'orders' });
    drawOrders();
  } catch (e) { byId('orderList').textContent = e.message; }
}

document.addEventListener('click', (e) => {
  const chosen = e.target.closest('[data-tab]');
  if (chosen) {
    tab = chosen.dataset.tab;
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b === chosen));
    drawOrders();
  }
  if (e.target.closest('[data-go="orders"]')) loadOrders();
});

// ---------- админ: отделы, счётчики, люди ----------
const day = (t) => new Date(t).toLocaleDateString('ru-RU');

async function loadCounts() {
  try {
    const c = await api({ action: 'counts' });
    for (const [id, n] of [['cOrders', c.orders], ['cChat', c.chat], ['cReviews', c.reviews], ['cQuestions', c.questions], ['cPeople', c.people]]) byId(id).textContent = n || '';
    byId('peopleTitle').textContent = `Зарегистрировано: ${c.people}`;
  } catch (e) { byId('adminNote').textContent = e.message; }
}

const moment = (t) => new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const active = (p) => p && p.until > Date.now();
const untilText = (p) => (p.until - Date.now() > 5e10 ? 'навсегда' : 'до ' + moment(p.until));
const punishText = (label, p) => `\n${label} с ${moment(p.at)}, ${untilText(p)}\nПричина: ${p.reason}`;

let viewerOwner = false;

function personCard(p) {
  const muted = active(p.mute);
  const banned = active(p.ban);
  const role = p.owner ? ' · 👑 Владелец' : p.admin ? ' · Админ' : '';
  const el = box(`${p.number}. ${p.name}${p.username ? ' @' + p.username : ''}${role}`, `Регистрация: ${moment(p.first)}\nБыл в приложении: ${moment(p.last)}`
    + (muted ? punishText('Мут', p.mute) : '') + (banned ? punishText('Бан', p.ban) : ''));
  const button = (label, body) => Object.assign(make('button', 'primary-btn', label), { type: 'button',
    onclick: () => api(body()).then(loadPeople).catch((e) => alert(e.message)) });
  el.append(Object.assign(make('button', 'primary-btn', 'Написать'), { type: 'button', onclick: () => {
    show('chat');
    dialogId = 'c_' + p.id.slice(2);
    shown = '';
    byId('messages').replaceChildren();
    loadChat();
  } }));
  if (p.owner) return el;
  if (viewerOwner) el.append(button(p.admin ? 'Снять админа' : 'Сделать админом', () => ({ action: 'role', id: p.id, value: !p.admin })));
  if (p.admin && !viewerOwner) return el;
  const hours = make('select', 'review-field');
  for (const [label, value] of [['1 час', 1], ['1 день', 24], ['7 дней', 168], ['30 дней', 720], ['Навсегда', 876000]]) hours.add(new Option(label, value));
  const reason = Object.assign(make('input', 'review-field'), { placeholder: 'Причина' });
  const punish = (action) => () => ({ action, id: p.id, hours: hours.value, reason: reason.value });
  el.append(hours, reason,
    muted ? button('Снять мут', punish('unmute')) : button('Мут (поддержка)', punish('mute')),
    banned ? button('Разбанить', punish('unban')) : button('Бан (весь магазин)', punish('ban')));
  return el;
}

async function loadPeople() {
  try {
    const { people, owner } = await api({ action: 'people' });
    viewerOwner = owner;
    // владельцы закреплены сверху, дальше по порядку входа
    people.sort((a, b) => b.owner - a.owner || a.number - b.number);
    byId('peopleList').replaceChildren(...people.map(personCard));
    const punished = people.filter((p) => active(p.ban) || active(p.mute));
    byId('punishedList').replaceChildren(...punished.map(personCard));
    if (!punished.length) byId('punishedList').textContent = 'Никто не наказан';
  } catch (e) { byId('adminNote').textContent = e.message; }
}

// дата регистрации и бан в профиле
async function loadMe() {
  try {
    const { first, ban, consent, subscribed } = await api({ action: 'me' });
    byId('subGate').hidden = subscribed !== false;
    if (consent === false) {
      agreed = false;
      if (!skipped) byId('welcome').hidden = false;
    } else if (consent) agreed = true;
    byId('userSince').textContent = first ? 'Регистрация: ' + moment(first) : '';
    byId('banScreen').hidden = !ban; // бан закрывает весь магазин
    if (ban) byId('banText').textContent = `Причина: ${ban.reason}\nЗабанен: ${moment(ban.at)}\nРазбан: ${ban.until - Date.now() > 5e10 ? 'никогда' : moment(ban.until)}`;
  } catch {}
}
setInterval(loadMe, 60000);
loadMe();
document.addEventListener('click', (e) => { if (e.target.closest('[data-go="profile"]')) loadMe(); });

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-go="admin"]')) loadCounts();
  const pane = e.target.closest('[data-pane]')?.dataset.pane;
  if (!pane) return;
  document.querySelectorAll('.pane').forEach((el) => { el.hidden = el.id !== pane; });
  if (pane === 'panePeople' || pane === 'paneBans') loadPeople();
});

// ---------- согласия ----------
let agreed = false;
try { agreed = localStorage.getItem('consent') === '1'; } catch {}
const plainApi = api;

function askConsent() {
  if (agreed) return Promise.resolve(true);
  return new Promise((done) => {
    const close = (result) => { byId('consent').hidden = true; done(result); };
    byId('agreeData').checked = false; // галочка не ставится заранее
    byId('agreeYes').disabled = true;
    byId('consent').hidden = false;
    byId('agreeData').onchange = () => { byId('agreeYes').disabled = !byId('agreeData').checked; };
    byId('agreeNo').onclick = () => close(false);
    byId('agreeYes').onclick = async () => {
      try {
        await plainApi({ action: 'consent' });
        agreed = true;
        try { localStorage.setItem('consent', '1'); } catch {}
        close(true);
      } catch (e) { toast(e.message); }
    };
  });
}

// все отправки проходят через одну проверку
api = async (body) => {
  if (['order', 'add', 'ask', 'send', 'rate'].includes(body.action)) {
    if (body.action === 'add' || body.action === 'ask') {
      const id = body.action === 'ask' ? 'pubAsk' : body.product ? 'pubProduct' : 'pubShop';
      if (!byId(id).checked) throw new Error('Отметьте согласие на публикацию');
      body.publish = true;
    }
    if (!(await askConsent())) throw new Error('Без согласия на обработку данных отправить нельзя');
  }
  return plainApi(body);
};

byId('revoke').onclick = async () => {
  try {
    await plainApi({ action: 'revoke' });
    agreed = false;
    try { localStorage.removeItem('consent'); } catch {}
    toast('Согласие отозвано. Чтобы удалить заказы и отзывы, напишите @Tstyle_manager');
  } catch (e) { toast(e.message); }
};

async function loadRatings() {
  try {
    const { ratings } = await api({ action: 'ratings' });
    if (ratings.length) byId('supportScore').textContent = `Оценки поддержки: ★ ${(ratings.reduce((s, r) => s + r.rating, 0) / ratings.length).toFixed(1)}`;
    byId('ratingList').replaceChildren(...ratings.sort((a, b) => b.time - a.time).map((r) =>
      box(`Вопрос №${r.num} · ${'★'.repeat(r.rating)} · ${r.name}`, `${moment(r.time)}\nРешение: ${r.solution}\nОтзыв: ${r.text || '—'}`)));
    if (!ratings.length) byId('ratingList').textContent = 'Оценок пока нет';
  } catch (e) { byId('adminNote').textContent = e.message; }
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-pane="paneSupport"]')) loadRatings(); });

// ---------- окно первого входа ----------
let skipped = false;
byId('welcomePolicy').innerHTML = document.querySelector('#policy .policy').innerHTML;
byId('okRules').onchange = byId('okData').onchange = () => {
  byId('welcomeYes').disabled = !(byId('okRules').checked && byId('okData').checked);
};
byId('welcomeNo').onclick = () => { skipped = true; byId('welcome').hidden = true; };
byId('welcomeYes').onclick = async () => {
  try {
    await plainApi({ action: 'consent' });
    agreed = true;
    try { localStorage.setItem('consent', '1'); } catch {}
    byId('welcome').hidden = true;
    loadMe();
  } catch (e) { toast(e.message); }
};

// ---------- приглашение ----------
let invite = '';
// библиотеку QR подгружаем только когда открыли профиль
const loadQr = () => window.QRCode ? Promise.resolve() : new Promise((ok, fail) => {
  document.head.append(Object.assign(document.createElement('script'), {
    src: 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js', onload: ok, onerror: fail }));
});

async function loadInvite() {
  if (invite) return;
  try {
    invite = (await api({ action: 'invite' })).link;
    byId('inviteLink').textContent = invite;
    byId('inviteShare').disabled = byId('inviteCopy').disabled = false;
  } catch (e) { byId('inviteLink').textContent = e.message; return; }
  try {
    await loadQr();
    byId('qr').replaceChildren();
    // уровень H: код читается, даже когда середина закрыта логотипом
    new QRCode(byId('qr'), { text: invite, width: 220, height: 220, correctLevel: QRCode.CorrectLevel.H });
    byId('qrLogo').src = document.querySelector('.hero-logo').src;
    byId('qrBox').hidden = false;
  } catch { toast('QR-код не загрузился, ссылка работает'); }
}

byId('inviteShare').onclick = () => {
  const url = 'https://t.me/share/url?url=' + encodeURIComponent(invite) + '&text=' + encodeURIComponent('Заходи в There’s style');
  if (window.Telegram?.WebApp?.openTelegramLink) window.Telegram.WebApp.openTelegramLink(url);
  else window.open(url);
};
byId('inviteCopy').onclick = () => navigator.clipboard.writeText(invite).then(() => toast('Ссылка скопирована'), () => toast('Не получилось скопировать'));
document.addEventListener('click', (e) => { if (e.target.closest('[data-go="profile"]')) loadInvite(); });

// ---------- значок на экране телефона ----------
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-install]')) return;
  const app = window.Telegram?.WebApp;
  if (app?.isVersionAtLeast?.('8.0') && ['ios', 'android'].includes(app.platform)) {
    app.addToHomeScreen(); // Telegram сам покажет подсказку для айфона или андроида
  } else {
    toast('Обновите Telegram и откройте магазин с телефона');
  }
});
window.Telegram?.WebApp?.onEvent?.('homeScreenAdded', () => toast('Значок добавлен'));

// ---------- обязательная подписка на канал ----------
byId('subOpen').onclick = () => {
  const url = 'https://t.me/Theres_style_shop';
  if (window.Telegram?.WebApp?.openTelegramLink) window.Telegram.WebApp.openTelegramLink(url);
  else window.open(url);
};
byId('subCheck').onclick = async () => {
  await loadMe();
  if (!byId('subGate').hidden) toast('Подписка пока не найдена');
};
// вернулись из канала: проверяем сразу
document.addEventListener('visibilitychange', () => { if (!document.hidden && !byId('subGate').hidden) loadMe(); });

// ---------- логи ----------
let logsStaff = false;
async function loadLogs() {
  const staff = logsStaff;
  byId('logList').textContent = 'Загружаем…';
  try {
    const { logs } = await api({ action: 'logs', staff });
    if (staff !== logsStaff) return;
    byId('logList').replaceChildren(...logs.map((l) => box(l.name, `${moment(l.time)} · ${l.text}`)));
    if (!logs.length) byId('logList').textContent = 'Записей пока нет';
  } catch (e) { byId('logList').textContent = e.message; }
}
document.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-logs]');
  if (chip) {
    logsStaff = chip.dataset.logs === 'staff';
    document.querySelectorAll('[data-logs]').forEach((b) => b.setAttribute('aria-pressed', b === chip));
  }
  if (chip || e.target.closest('[data-pane="paneLogs"]')) loadLogs();
});
