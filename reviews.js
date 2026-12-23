const API = 'https://functions.yandexcloud.net/d4emvhbjl2mqg5k3vum2';
const byId = (id) => document.getElementById(id);

async function api(body) {
  const res = await fetch(API, { method: 'POST', keepalive: true, body: JSON.stringify({ ...body, initData: window.Telegram?.WebApp?.initData }) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Ошибка сервера');
  return data;
}

// карточка с кнопками; textContent не выполняет чужой код
function box(title, text, buttons = []) {
  const el = document.createElement('div');
  el.className = 'order';
  const b = document.createElement('b');
  b.textContent = title;
  const p = document.createElement('p');
  p.textContent = text;
  el.append(b, p);
  for (const [label, run] of buttons) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'primary-btn';
    button.textContent = label;
    button.onclick = run;
    el.append(button);
  }
  return el;
}

const act = (action, id, reload) => () => api({ action, id }).then(reload).catch((e) => alert(e.message));

function reviewBox(r, admin, reload) {
  const title = `${r.num ? '№' + r.num + ' · ' : ''}${r.name} ${'★'.repeat(r.rating)}`;
  const buttons = !admin ? [] : [...(r.num ? [] : [['Опубликовать', act('approve', r.id, reload)]]), ['Удалить', act('delete', r.id, reload)]];
  const el = box(title, r.title ? `${r.title}\n${r.text}` : r.text, buttons);
  if (r.photo) el.append(Object.assign(new Image(), { src: r.photo }));
  if (r.answer) el.append(Object.assign(document.createElement('p'), { textContent: 'Ответ магазина: ' + r.answer }));
  if (admin) {
    const input = Object.assign(document.createElement('input'), { className: 'review-field', placeholder: 'Ваш ответ', value: r.answer || '' });
    const send = Object.assign(document.createElement('button'), { type: 'button', className: 'primary-btn', textContent: 'Ответить' });
    send.onclick = () => api({ action: 'answer', id: r.id, text: input.value }).then(reload).catch((e) => alert(e.message));
    el.append(input, send);
  }
  return el;
}

const score = (label, list) => list.length
  ? `${label}: ★ ${(list.reduce((sum, r) => sum + r.rating, 0) / list.length).toFixed(1)} (${list.length})`
  : `${label}: пока нет оценок`;

async function loadReviews() {
  try {
    const { admin, reviews, pending } = await api({ action: 'list' });
    byId('pendingTitle').hidden = !pending.length;
    byId('pendingTitle').textContent = `На проверке: ${pending.length}`;
    byId('pendingList').replaceChildren(...pending.map((r) => reviewBox(r, admin, loadReviews)));
    const shop = reviews.filter((r) => !r.product);
    byId('shopScore').textContent = score('Оценка магазина', shop);
    byId('reviewList').replaceChildren(...shop.map((r) => reviewBox(r, admin, loadReviews)));
    byId('itemReviewList').replaceChildren(...reviews.filter((r) => r.product).map((r) => reviewBox(r, admin, loadReviews)));
    byId('reviewNote').textContent = reviews.length ? '' : 'Отзывов пока нет';
  } catch (e) { byId('reviewNote').textContent = e.message; }
}

async function loadProductReviews() {
  const product = current.id;
  byId('reviewForm').hidden = true;
  byId('productReviews').replaceChildren();
  try {
    const { admin, reviews, canReview } = await api({ action: 'list', product });
    if (product !== current.id) return;
    const own = reviews.filter((r) => r.product === product);
    byId('productReviews').replaceChildren(...own.map((r) => reviewBox(r, admin, loadProductReviews)));
    byId('productScore').textContent = score('Оценка товара', own);
    byId('reviewForm').hidden = !canReview;
    byId('productReviewNote').textContent = canReview ? '' : 'Отзыв можно оставить после получения товара';
  } catch (e) { byId('productReviewNote').textContent = e.message; }
}

async function loadOrders() {
  try {
    const { admin, orders } = await api({ action: 'orders' });
    orders.sort((a, b) => (a.status === 'done') - (b.status === 'done'));
    byId('orderList').replaceChildren(...orders.map((o) => box(
      o.status === 'done' ? 'Выдан' : 'Ожидает выдачи',
      admin ? `${o.name}\n${o.info}` : o.info,
      admin && o.status !== 'done' ? [['Выдан', act('done', o.id, loadOrders)], ['Отменить', act('cancel', o.id, loadOrders)]] : [])));
    if (!orders.length) byId('orderList').textContent = 'Заказов пока нет';
  } catch (e) { byId('orderList').textContent = e.message; }
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-go="reviews"]')) loadReviews();
  if (e.target.closest('[data-go="profile"]')) loadOrders();
  if (e.target.closest('[data-open]')) loadProductReviews();
});

// заказ сохраняется на сервере, чтобы админ мог отметить «Выдан»
byId('sendOrder').addEventListener('click', () => {
  const items = orderItems.map(({ id, size, quantity }) => {
    const p = products.find((x) => x.id === id);
    return { product: id, info: `${p.name}, ${size}, ${quantity} шт.` };
  });
  orderItems = [];
  if (items.length) api({ action: 'order', items }).catch((e) => { byId('orderNote').textContent = 'Заказ не сохранён: ' + e.message; });
});

byId('reviewSend').onclick = async () => {
  byId('reviewSend').disabled = true;
  try {
    const title = products.find((p) => p.id === current.id).name;
    const photo = await shrink(byId('reviewPhoto').files[0]);
    await api({ action: 'add', photo, product: current.id, title, text: byId('reviewText').value, rating: byId('reviewRating').value });
    byId('reviewText').value = '';
    byId('productReviewNote').textContent = 'Спасибо! Отзыв отправлен на проверку.';
  } catch (e) { byId('productReviewNote').textContent = e.message; }
  byId('reviewSend').disabled = false;
};

byId('shopSend').onclick = async () => {
  byId('shopSend').disabled = true;
  try {
    await api({ action: 'add', product: 0, title: 'Магазин', text: byId('shopText').value, rating: byId('shopRating').value });
    byId('shopText').value = '';
    byId('reviewNote').textContent = 'Спасибо! Отзыв отправлен на проверку.';
  } catch (e) { byId('reviewNote').textContent = e.message; }
  byId('shopSend').disabled = false;
};
