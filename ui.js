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

async function loadPeople() {
  try {
    const { people } = await api({ action: 'people' });
    byId('peopleList').replaceChildren(...people.sort((a, b) => b.first - a.first).map((p) =>
      box(p.name + (p.username ? ' @' + p.username : ''), `Регистрация: ${day(p.first)}\nБыл в приложении: ${day(p.last)}`)));
  } catch (e) { byId('adminNote').textContent = e.message; }
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-go="admin"]')) loadCounts();
  const pane = e.target.closest('[data-pane]')?.dataset.pane;
  if (!pane) return;
  document.querySelectorAll('.pane').forEach((el) => { el.hidden = el.id !== pane; });
  if (pane === 'panePeople') loadPeople();
});
