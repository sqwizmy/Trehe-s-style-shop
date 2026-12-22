const API = 'https://functions.yandexcloud.net/d4emvhbjl2mqg5k3vum2';
const byId = (id) => document.getElementById(id);

async function api(body) {
  const res = await fetch(API, { method: 'POST', body: JSON.stringify({ ...body, initData: window.Telegram?.WebApp?.initData }) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Ошибка сервера');
  return data;
}

// textContent вместо innerHTML: чужой текст не выполнится как код
function reviewCard(r, moderation) {
  const box = document.createElement('div');
  box.className = 'order';
  const title = document.createElement('b');
  title.textContent = `${r.name} ${'★'.repeat(r.rating)}`;
  const text = document.createElement('p');
  text.textContent = r.text;
  box.append(title, text);
  if (moderation) {
    for (const [label, approve] of [['Опубликовать', true], ['Отклонить', false]]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'primary-btn';
      button.textContent = label;
      button.onclick = () => api({ action: 'moderate', id: r.id, approve }).then(loadReviews).catch(showError);
      box.append(button);
    }
  }
  return box;
}

const showError = (e) => { byId('reviewNote').textContent = e.message; };

async function loadReviews() {
  try {
    const { reviews, pending } = await api({ action: 'list' });
    byId('pendingTitle').hidden = !pending.length;
    byId('pendingTitle').textContent = `На проверке: ${pending.length}`;
    byId('pendingList').replaceChildren(...pending.map((r) => reviewCard(r, true)));
    byId('reviewList').replaceChildren(...reviews.map((r) => reviewCard(r)));
  } catch (e) { showError(e); }
}

document.addEventListener('click', (e) => { if (e.target.closest('[data-go="reviews"]')) loadReviews(); });

byId('reviewSend').onclick = async () => {
  byId('reviewSend').disabled = true;
  try {
    await api({ action: 'add', text: byId('reviewText').value, rating: byId('reviewRating').value });
    byId('reviewText').value = '';
    byId('reviewNote').textContent = 'Спасибо! Отзыв отправлен на проверку.';
    await loadReviews();
  } catch (e) { showError(e); }
  byId('reviewSend').disabled = false;
};
