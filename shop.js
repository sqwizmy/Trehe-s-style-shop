let stock = {}; // наличие открытого товара: { S: 'low', M: 'no' }

// отмечаем размеры: «немного» подписываем, «нет» выключаем
function paintStock() {
  document.querySelectorAll('#productBody [data-size]').forEach((b) => {
    const state = stock[b.dataset.size];
    b.disabled = state === 'no';
    b.textContent = b.dataset.size + (state === 'low' ? ' · мало' : '');
    if (state === 'no' && current.size === b.dataset.size) { current.size = ''; b.setAttribute('aria-pressed', 'false'); }
  });
}
// страница товара перерисовывается при выборе размера: красим заново
new MutationObserver(paintStock).observe(byId('productBody'), { childList: true });

function questionBox(q, admin, reload) {
  const name = products.find((p) => p.id === q.product)?.name || '';
  const el = box(`${q.name} · ${name} · ${day(Number(q.id.split('_')[2]))}`, `${q.text}\n${q.answer ? 'Ответ магазина: ' + q.answer : 'Ждёт ответа'}`);
  if (admin) {
    const input = Object.assign(document.createElement('input'), { className: 'review-field', placeholder: 'Ваш ответ', value: q.answer });
    const send = Object.assign(document.createElement('button'), { type: 'button', className: 'primary-btn', textContent: 'Ответить' });
    send.onclick = () => api({ action: 'reply', id: q.id, text: input.value }).then(reload).catch((e) => alert(e.message));
    el.append(input, send);
  }
  return el;
}

async function loadInfo() {
  const product = current.id;
  stock = {};
  byId('chartBtn').hidden = byId('chartImg').hidden = true;
  byId('askList').replaceChildren();
  byId('askCount').textContent = 'Вопросы';
  try {
    const data = await api({ action: 'product', product });
    if (product !== current.id) return;
    stock = data.stock;
    paintStock();
    byId('chartBtn').hidden = !data.chart;
    if (data.chart) byId('chartImg').src = data.chart;
    byId('askCount').textContent = `Вопросы (${data.questions.length})`;
    byId('askList').replaceChildren(...data.questions.reverse().map((q) => questionBox(q, data.admin, loadInfo)));
  } catch (e) { byId('askNote').textContent = e.message; }
}

byId('chartBtn').onclick = () => { byId('chartImg').hidden = !byId('chartImg').hidden; };
byId('askSend').onclick = async () => {
  try {
    await api({ action: 'ask', product: current.id, text: byId('askText').value });
    byId('askText').value = '';
    byId('askNote').textContent = 'Вопрос отправлен. Ответ появится здесь.';
    await loadInfo();
  } catch (e) { byId('askNote').textContent = e.message; }
};

// ---------- админ ----------
async function loadInbox() {
  const select = byId('stockProduct');
  const chosen = select.value;
  select.replaceChildren(...products.map((p) => new Option(p.name, p.id)));
  if (chosen) select.value = chosen;
  loadStock();
  try {
    const { admin, questions } = await api({ action: 'product' });
    const open = admin ? questions.filter((q) => !q.answer) : [];
    byId('inbox').replaceChildren(...open.map((q) => questionBox(q, true, loadInbox)));
    if (!open.length) byId('inbox').textContent = 'Все вопросы отвечены';
  } catch (e) { byId('inbox').textContent = e.message; }
}

async function loadStock() {
  const p = products.find((x) => x.id === Number(byId('stockProduct').value));
  byId('stockSizes').replaceChildren();
  byId('stockSave').disabled = true; // пока не загрузили, сохранять нельзя
  if (!p) return;
  try {
    const data = await api({ action: 'product', product: p.id });
    if (p.id !== Number(byId('stockProduct').value)) return;
    byId('stockSizes').replaceChildren(...p.sizes.map((size) => {
      const label = Object.assign(document.createElement('label'), { className: 'muted', textContent: size });
      const select = Object.assign(document.createElement('select'), { className: 'review-field' });
      select.dataset.stock = size;
      select.add(new Option('Есть', 'yes'));
      select.add(new Option('Немного', 'low'));
      select.add(new Option('Нет', 'no'));
      select.value = data.stock[size] || 'yes';
      label.append(select);
      return label;
    }));
    byId('stockSave').disabled = false;
  } catch (e) { byId('stockNote').textContent = e.message; }
}

byId('stockProduct').onchange = loadStock;
byId('stockSave').onclick = async () => {
  const id = byId('stockProduct').value;
  const data = Object.fromEntries([...document.querySelectorAll('[data-stock]')].map((s) => [s.dataset.stock, s.value]));
  try {
    await api({ action: 'stock', id, data });
    const file = byId('chartFile').files[0];
    if (file) await api({ action: 'chart', id, photo: await shrink(file, 900) });
    byId('chartFile').value = '';
    byId('stockNote').textContent = 'Сохранено';
  } catch (e) { byId('stockNote').textContent = e.message; }
};

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-open]')) loadInfo();
  if (e.target.closest('[data-go="admin"]')) loadInbox();
});
