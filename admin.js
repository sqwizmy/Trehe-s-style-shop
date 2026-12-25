const day = (t) => new Date(t).toLocaleDateString('ru-RU');
// уменьшаем фото до 600px, чтобы оно помещалось в базу
async function shrink(file, max = 600) {
  if (!file) return '';
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode();
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: img.width * k, height: img.height * k });
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.7);
}

const clean = (s) => String(s ?? '').replace(/[<>"&]/g, '');
const codeProducts = products.map((p) => ({ ...p, pos: 100 })); // товары из script.js
let drops = [];
let newIds = [];
function renderNew() {
  const list = products.filter((p) => newIds.includes(p.id));
  byId('newGrid').innerHTML = list.map(card).join('');
  byId('newEmpty').hidden = list.length > 0;
}
document.addEventListener('click', renderNew);

async function loadContent() {
  try {
    const { admin, owner, items, posts, news } = await api({ action: 'content' });
    const added = items.map((i) => ({
      id: Number(i.id), name: clean(i.name), price: Number(i.price), color: clean(i.color), info: clean(i.info),
      type: clean(i.type), pos: Number(i.pos) || 100, sku: '#' + i.id.slice(-4).padStart(4, '0'), image: i.image,
      sizes: String(i.sizes).split(',').map((s) => clean(s).trim()).filter(Boolean),
    }));
    products.splice(0, products.length, ...[...codeProducts.filter((c) => !added.some((a) => a.id === c.id)), ...added].sort((a, b) => a.pos - b.pos || b.id - a.id));
    newIds = news.map(Number);
    render();
    renderNew();
    byId('adminOpen').hidden = !admin;
    document.body.classList.toggle('not-owner', !owner);

    drops = [];
    byId('postList').replaceChildren(...posts.sort((a, b) => b.id - a.id).map((p) => {
      const el = box('', p.text);
      if (p.image) el.prepend(Object.assign(new Image(), { src: p.image }));
      if (p.drop) drops.push({ time: new Date(p.drop).getTime(), el: el.querySelector('b') });
      return el;
    }));
    tick();

    const remove = (id) => () => api({ action: 'remove', id }).then(loadContent).catch((e) => alert(e.message));
    const flag = (id, value) => () => api({ action: 'flag', id: String(id), value }).then(loadContent).catch((e) => alert(e.message));
    byId('adminList').replaceChildren(
      ...products.map((p) => {
        const isNew = newIds.includes(p.id);
        const added = items.some((i) => Number(i.id) === p.id);
        return box(p.name, `${rub(p.price)}${isNew ? ' · в новинках' : ''}`, [['Изменить', () => editItem(p)], [isNew ? 'Убрать из новинок' : 'В новинки', flag(p.id, !isNew)], ...(added ? [['Удалить', remove(String(p.id))]] : [])]);
      }));
    byId('postAdmin').replaceChildren(
      ...posts.map((p) => box(`Новость от ${day(p.id * 1000)}`, p.text, [['Удалить', remove(p.id)]])));
  } catch (e) { byId('postList').textContent = e.message; }
}

function tick() {
  for (const { time, el } of drops) {
    const s = Math.max(0, Math.floor((time - Date.now()) / 1000));
    el.textContent = s ? `До дропа: ${Math.floor(s / 86400)} д ${Math.floor(s / 3600) % 24} ч ${Math.floor(s / 60) % 60} мин ${s % 60} с` : 'Дроп открыт';
  }
}
setInterval(tick, 1000);

let editingItem = null; // товар, который редактируем
function editItem(p) {
  editingItem = p;
  for (const [field, value] of Object.entries({ Name: p.name, Price: p.price, Sizes: p.sizes.join(', '), Color: p.color, Info: p.info, Type: p.type, Pos: p.pos })) byId('item' + field).value = value;
  byId('itemSave').textContent = 'Сохранить изменения';
  byId('itemName').scrollIntoView({ block: 'center' });
}

async function publish(kind, button, makeData) {
  button.disabled = true;
  try {
    await api({ action: 'save', kind, id: kind === 'item' && editingItem ? String(editingItem.id) : '', data: await makeData() });
    if (kind === 'item') {
      editingItem = null;
      byId('itemSave').textContent = 'Выложить товар';
      for (const f of ['Photo', 'Name', 'Price', 'Sizes', 'Color', 'Info', 'Pos']) byId('item' + f).value = '';
    }
    byId('adminNote').textContent = 'Опубликовано';
    await loadContent();
  } catch (e) { byId('adminNote').textContent = e.message; }
  button.disabled = false;
}

const val = (id) => byId(id).value.trim();
byId('itemSave').onclick = (e) => publish('item', e.target, async () => {
  const image = await shrink(byId('itemPhoto').files[0]) || editingItem?.image;
  if (!image || !val('itemName') || !(Number(val('itemPrice')) > 0) || !val('itemSizes')) throw new Error('Нужны фото, название, цена и размеры');
  return { image, name: val('itemName'), price: Number(val('itemPrice')), sizes: val('itemSizes'), color: val('itemColor'), info: val('itemInfo'), type: val('itemType'), pos: Number(val('itemPos')) };
});
byId('postSave').onclick = (e) => publish('post', e.target, async () => {
  if (!val('postText')) throw new Error('Напишите текст новости');
  return { text: val('postText'), image: await shrink(byId('postPhoto').files[0]), drop: val('postDrop') && new Date(val('postDrop')).toISOString() };
});

document.querySelectorAll('[data-filter]').forEach((b) => {
  if (b.dataset.filter !== 'all') byId('itemType').add(new Option(b.textContent.trim(), b.dataset.filter));
});
loadContent();
