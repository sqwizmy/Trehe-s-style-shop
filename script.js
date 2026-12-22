// ---------- Telegram ----------
const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  if (tg.isVersionAtLeast('6.1')) {
    tg.setHeaderColor('#050505');
    tg.setBackgroundColor('#050505');
  }
  // чтобы приложение не сворачивалось при прокрутке
  if (tg.isVersionAtLeast('7.7')) tg.disableVerticalSwipes();
}

// ---------- Товары ----------
const products = [
  { id: 1, name: 'Пуховик Stussy', type: 'puffer', price: 8990, sku: '#0001', color: 'Чёрный', sizes: ['S', 'M', 'L', 'XL'],
    info: 'Чёрный пуховик с капюшоном, молнией, боковыми карманами и вышитым логотипом.', image: 'assets/stussy-puffer.jpg' },
];
const SUPPORT_ID = '8434410727';
const SUPPORT_USERNAME = ''; // имя без @: тогда текст заказа подставится в чат сам

const $ = (id) => document.getElementById(id);
const rub = (n) => n.toLocaleString('ru-RU') + ' ₽';
const load = (key) => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

let favorites = load('favorites');
let cart = load('cart').filter((item) => item.size); // [{ id, size, quantity }]
let current = { id: 1, size: '', qty: 1 };
let filter = 'all';

// ---------- Отрисовка ----------
const card = (p) => `<article class="card">
  <button class="open" type="button" data-open="${p.id}"><img src="${p.image}" alt="${p.name}">
    <span class="card-body">${p.name}<b>${rub(p.price)}</b></span></button>
  <button class="like" type="button" data-like="${p.id}" aria-label="В избранное" aria-pressed="${favorites.includes(p.id)}">
    <svg viewBox="0 0 24 24">${document.querySelector('.tabbar [data-go="favorites"] path').outerHTML}</svg>
  </button>
</article>`;

function renderProduct() {
  const p = products.find((item) => item.id === current.id);
  $('productBody').innerHTML = `<img class="product-photo" src="${p.image}" alt="${p.name}">
    <h3>${p.name}</h3><p class="price">${rub(p.price)}</p>
    <p class="info">${p.info}<br>Цвет: ${p.color}<br>Артикул: ${p.sku}</p>
    <p>Размер</p>
    <div class="chips">${p.sizes.map((size) => `<button type="button" data-size="${size}" aria-pressed="${size === current.size}">${size}</button>`).join('')}</div>
    <div class="qty">Количество <button type="button" data-qty="-1" aria-label="Меньше">−</button><b>${current.qty}</b><button type="button" data-qty="1" aria-label="Больше">+</button></div>
    <p class="muted" id="productNote" aria-live="polite"></p>
    <button class="primary-btn" type="button" data-buy="order">Заказать</button>
    <button class="primary-btn outline-btn" type="button" data-buy="cart">В корзину</button>`;
}

function makeOrder(items) {
  let total = 0;
  const lines = items.map(({ id, size, quantity }) => {
    const p = products.find((item) => item.id === id);
    total += p.price * quantity;
    return `Товар: ${p.name}\nАртикул: ${p.sku}\nЦвет: ${p.color}\nРазмер: ${size}\nКоличество: ${quantity} шт.\nЦена: ${rub(p.price)} за шт.`;
  });
  $('orderText').textContent = `Здравствуйте! Хочу заказать:\n\n${lines.join('\n\n')}\n\nИтого: ${rub(total)}`;
  $('orderNote').textContent = '';
  $('sendOrder').textContent = SUPPORT_USERNAME ? 'Отправить в поддержку' : 'Скопировать и открыть чат';
  show('order');
}

function openSupport(text = '') {
  if (SUPPORT_USERNAME) {
    const url = `https://t.me/${SUPPORT_USERNAME}?text=${encodeURIComponent(text)}`;
    if (tg?.initData) tg.openTelegramLink(url);
    else window.open(url, '_blank');
  } else {
    window.location.href = `tg://user?id=${SUPPORT_ID}`;
  }
}

function copy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  document.body.append(area);
  area.select();
  const ok = document.execCommand('copy');
  area.remove();
  return ok;
}

function render() {
  const shown = products.filter((p) => filter === 'all' || p.type === filter);
  $('grid').innerHTML = shown.map(card).join('');
  $('noItems').hidden = shown.length > 0;

  $('homeGrid').innerHTML = products.map(card).join('');

  const liked = products.filter((p) => favorites.includes(p.id));
  $('favGrid').innerHTML = liked.map(card).join('');
  $('favEmpty').hidden = liked.length > 0;

  let count = 0;
  let total = 0;
  $('cartList').innerHTML = cart.map(({ id, size, quantity }) => {
    const p = products.find((item) => item.id === id);
    if (!p) return '';
    count += quantity;
    total += p.price * quantity;
    return `<div class="row"><img src="${p.image}" alt=""><div>${p.name}, ${size}<br>${quantity} × ${rub(p.price)}</div></div>`;
  }).join('') + (total ? `<p class="total">Итого: ${rub(total)}</p><button class="primary-btn" type="button" data-checkout="1">Заказать</button>` : '');
  $('cartEmpty').hidden = count > 0;
  $('cartCount').textContent = count > 99 ? '99+' : count;
}

// ---------- Профиль ----------
// Данные о пользователе присылает сам Telegram
const user = tg?.initDataUnsafe?.user;
let orders = load('orders'); // [{ date, text }]

function renderProfile() {
  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(' ') : 'Гость';
  $('userName').textContent = name; // textContent не выполняет чужой HTML

  if (user?.photo_url) {
    const img = document.createElement('img');
    img.src = user.photo_url;
    img.alt = '';
    img.onerror = () => { $('avatar').textContent = name[0]; };
    $('avatar').replaceChildren(img);
  } else {
    $('avatar').textContent = name[0]; // нет фото: первая буква имени
  }
}

function renderOrders() {
  $('orderList').innerHTML = orders.length
    ? orders.map((o) => `<div class="order"><b>${o.date}</b><p>${o.text}</p></div>`).join('')
    : '<p class="muted">Заказов пока нет</p>';
}

// ---------- Меню и экраны ----------
const menu = $('menu');
function toggleMenu(open) {
  menu.inert = !open;
  menu.classList.toggle('open', open);
  $('overlay').classList.toggle('open', open);
  $('menuOpen').setAttribute('aria-expanded', open);
  document.body.classList.toggle('locked', open);
  if (!open) $('menuNote').textContent = '';
}

function show(id) {
  toggleMenu(false);
  document.querySelectorAll('main > *').forEach((el) => { el.hidden = el.id !== id; });
  $('cartOpen').style.visibility = ['home', 'catalog'].includes(id) ? '' : 'hidden';
  $('profileOpen').style.visibility = id === 'home' ? '' : 'hidden';
  $('tabbar').hidden = false;
  document.querySelectorAll('.tabbar button').forEach((b) =>
    b.classList.toggle('active', b.dataset.go === (id === 'support' ? 'info' : id)));
  window.scrollTo({ top: 0, behavior: 'instant' });
}

$('menuOpen').addEventListener('click', () => toggleMenu(true));
$('menuClose').addEventListener('click', () => toggleMenu(false));
$('overlay').addEventListener('click', () => toggleMenu(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggleMenu(false); });

$('scrollDown').addEventListener('click', () => $('about').scrollIntoView({ behavior: 'smooth' }));
$('writeUs').addEventListener('click', () => openSupport());
$('sendOrder').addEventListener('click', () => {
  const text = $('orderText').textContent;

  // запоминаем заказ (новые сверху), повтор того же текста не добавляем
  if (orders[0]?.text !== text) {
    orders.unshift({ date: new Date().toLocaleDateString('ru-RU'), text });
    save('orders', orders);
    renderOrders();
  }
  $('orderNote').textContent = copy(text)
    ? 'Текст скопирован. Вставьте его в чат поддержки.'
    : 'Выделите текст заказа и скопируйте его вручную.';
  openSupport(text);
});

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { go, section, filter: type, like, open, size, qty, buy, checkout, clear } = button.dataset;

  if (go) show(go);
  if (section) {
    if ($(section)) show(section);
    else $('menuNote').textContent = `Раздел «${button.textContent}» скоро появится`;
  }
  if (type) {
    filter = type;
    document.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', b === button));
  }
  if (like) {
    const id = Number(like);
    favorites = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
  }
  if (open) {
    current = { id: Number(open), size: '', qty: 1 };
    renderProduct();
    show('product');
  }
  if (size) { current.size = size; renderProduct(); }
  if (qty) { current.qty = Math.min(10, Math.max(1, current.qty + Number(qty))); renderProduct(); }
  if (buy) {
    const item = { id: current.id, size: current.size, quantity: current.qty };
    if (!item.size) $('productNote').textContent = 'Сначала выберите размер';
    else if (buy === 'order') makeOrder([item]);
    else {
      const found = cart.find((x) => x.id === item.id && x.size === item.size);
      if (found) found.quantity += item.quantity;
      else cart.push(item);
      $('productNote').textContent = 'Добавлено в корзину';
      tg?.HapticFeedback?.impactOccurred('light');
    }
  }
  if (checkout) makeOrder(cart);
  if (clear === 'cart') cart = [];
  if (clear === 'favorites') favorites = [];

  save('cart', cart);
  save('favorites', favorites);
  render();
});

render();
renderProfile();
renderOrders();
show('home');
