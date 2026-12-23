const API = 'https://functions.yandexcloud.net/d4emvhbjl2mqg5k3vum2';
const byId = (id) => document.getElementById(id);

async function api(body) {
  const res = await fetch(API, { method: 'POST', keepalive: body.action === 'order', body: JSON.stringify({ ...body, initData: window.Telegram?.WebApp?.initData }) });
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

const make = (tag, className = '', text = '') => Object.assign(document.createElement(tag), { className, textContent: text });

function reviewBox(r, admin, reload) {
  const el = make('div', 'order rv');
  const head = make('div', 'rv-head');
  const who = make('div');
  who.append(make('b', '', r.name), make('small', '', r.num ? `Покупатель · №${r.num}` : 'Покупатель'));
  head.append(make('span', 'rv-ava', r.name[0]), who, make('b', 'rv-score', `${r.rating}.0 ★`));
  el.append(head, make('div', 'stars', '★'.repeat(r.rating)));
  if (r.time) el.append(make('small', '', day(r.time)));
  if (r.title && r.product) el.append(make('small', '', r.title));
  el.append(make('p', '', r.text));
  if (r.photo) el.append(Object.assign(new Image(), { src: r.photo }));
  if (r.answer) el.append(make('p', 'rv-answer', 'Ответ магазина:\n' + r.answer));
  if (admin) {
    const input = Object.assign(make('input', 'review-field'), { placeholder: 'Ваш ответ', value: r.answer || '' });
    const button = (label, run) => Object.assign(make('button', 'primary-btn', label), { type: 'button', onclick: run });
    el.append(input, button('Ответить', () => api({ action: 'answer', id: r.id, text: input.value }).then(reload).catch((e) => alert(e.message))));
    if (!r.num) el.append(button('Опубликовать', act('approve', r.id, reload)));
    el.append(button('Удалить', act('delete', r.id, reload)));
  }
  return el;
}

async function loadReviews() {
  try {
    const { admin, reviews, pending, mine, canReview } = await api({ action: 'list' });
    editing = '';
    byId('shopForm').hidden = true;
    byId('myShop').replaceChildren(...mine.filter((r) => !r.product).map((r) => myBox(r, 'shopText', 'shopRating', 'shopForm', 'reviewNote')));
    byId('pendingTitle').hidden = !pending.length;
    byId('pendingTitle').textContent = `На проверке: ${pending.length}`;
    byId('pendingList').replaceChildren(...pending.map((r) => reviewBox(r, admin, loadReviews)));
    const shop = reviews.filter((r) => !r.product);
    byId('avg').textContent = shop.length ? (shop.reduce((s, r) => s + r.rating, 0) / shop.length).toFixed(1) : '—';
    byId('total').textContent = `Отзывов: ${shop.length}`;
    byId('writeShop').hidden = !canReview;
    byId('reviewList').replaceChildren(...shop.map((r) => reviewBox(r, admin, loadReviews)));
    byId('itemReviewList').replaceChildren(...reviews.filter((r) => r.product).map((r) => reviewBox(r, admin, loadReviews)));
    byId('reviewNote').textContent = reviews.length ? '' : 'Отзывов пока нет';
  } catch (e) { byId('reviewNote').textContent = e.message; }
}

let editing = ''; // id отзыва, который правим

function myBox(r, textId, ratingId, form, note) {
  return box(`Мой отзыв ${'★'.repeat(r.rating)}`, `${r.status === 'ok' ? 'Опубликован' : r.status === 'new' ? 'На проверке' : 'Отклонён'}\n${r.text}`,
    [['Редактировать', () => {
      editing = r.id;
      byId(textId).value = r.text;
      byId(ratingId).value = r.rating;
      byId(form).hidden = false;
      byId(note).textContent = 'Измените отзыв и нажмите «Отправить». Он снова пройдёт проверку.';
    }]]);
}

let goods = [];
function drawGoods() {
  const sort = byId('sort').value;
  const list = goods.filter((r) => !byId('onlyPhoto').checked || r.photo).sort((a, b) =>
    sort === 'old' ? a.num - b.num : sort === 'high' ? b.rating - a.rating : sort === 'low' ? a.rating - b.rating : b.num - a.num);
  byId('productReviews').replaceChildren(...list.map((r) => reviewBox(r, isAdmin, loadProductReviews)));
}
let isAdmin = false;
byId('sort').onchange = byId('onlyPhoto').onchange = drawGoods;

async function loadProductReviews() {
  const product = current.id;
  editing = '';
  goods = [];
  byId('reviewForm').hidden = true;
  byId('myProduct').replaceChildren();
  drawGoods();
  try {
    const { admin, reviews, mine, canReview } = await api({ action: 'list', product });
    if (product !== current.id) return;
    isAdmin = admin;
    goods = reviews.filter((r) => r.product === product);
    byId('productScore').textContent = byId('goodsScore').textContent = score('Отзывы о товаре', goods);
    byId('myProduct').replaceChildren(...mine.filter((r) => r.product === product).map((r) => myBox(r, 'reviewText', 'reviewRating', 'reviewForm', 'productReviewNote')));
    byId('reviewForm').hidden = !canReview;
    byId('productReviewNote').textContent = canReview ? '' : 'Новый отзыв можно оставить после получения товара';
    drawGoods();
  } catch (e) { byId('productReviewNote').textContent = e.message; }
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-go="reviews"]')) loadReviews();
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
    await api({ action: 'add', photo, id: editing, product: current.id, title, text: byId('reviewText').value, rating: byId('reviewRating').value });
    byId('reviewText').value = '';
    byId('reviewPhoto').value = '';
    await loadProductReviews();
    byId('productReviewNote').textContent = 'Спасибо! Отзыв отправлен на проверку.';
  } catch (e) { byId('productReviewNote').textContent = e.message; }
  byId('reviewSend').disabled = false;
};

byId('shopSend').onclick = async () => {
  byId('shopSend').disabled = true;
  try {
    await api({ action: 'add', id: editing, product: 0, title: 'Магазин', text: byId('shopText').value, rating: byId('shopRating').value });
    byId('shopText').value = '';
    await loadReviews();
    byId('reviewNote').textContent = 'Спасибо! Отзыв отправлен на проверку.';
  } catch (e) { byId('reviewNote').textContent = e.message; }
  byId('shopSend').disabled = false;
};
