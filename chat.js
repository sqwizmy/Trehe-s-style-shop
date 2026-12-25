let chatAdmin = false;
let asUser = false;
let dialogId = '';
let dialogs = [];
let chatFilter = 'all';
let shown = '';

const time = (t) => new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const statusOfText = (d) => (d.called ? '🔔 Вас зовут' : d.last.from === 'bot' ? 'Отвечал бот' : LABEL[statusOf(d)]);
const statusOf = (d) => (d.last.from === 'end' ? 'solved' : d.last.from === 'user' ? 'open' : 'answered');
const LABEL = { solved: 'Решён', open: 'Не отвечен', answered: 'Отвечен' };

// кружок с фото или первой буквой и ник рядом
function person(name, photo) {
  const nick = name.match(/@\S+/)?.[0] || name.trim();
  const row = Object.assign(document.createElement('div'), { className: 'who' });
  const ava = Object.assign(document.createElement('span'), { textContent: nick.replace('@', '')[0].toUpperCase() });
  if (photo) {
    const img = Object.assign(new Image(), { src: photo });
    img.onerror = () => { ava.textContent = nick.replace('@', '')[0].toUpperCase(); };
    ava.replaceChildren(img);
  }
  row.append(ava, Object.assign(document.createElement('b'), { textContent: nick }));
  return row;
}

function bubble(text, side, t, author) {
  const el = Object.assign(document.createElement('div'), { className: 'msg ' + side, textContent: text });
  if (author) el.prepend(Object.assign(document.createElement('em'), { textContent: author }));
  if (t) el.append(Object.assign(document.createElement('small'), { textContent: time(t) }));
  return el;
}

function drawDialogs() {
  const list = dialogs.filter((d) => chatFilter === 'all' || (chatFilter === 'called' ? d.called : chatFilter === 'unread' ? d.unread : chatFilter === 'read' ? !d.unread : statusOf(d) === chatFilter));
  byId('dialogs').replaceChildren(...list.map((d) => {
    const el = box(`${d.unread ? '● ' : ''}${d.name} · №${d.num || 1}`, `${statusOfText(d)} · ${time(d.last.time)}\n${d.last.text}`,
      [['Открыть', () => { dialogId = d.id; shown = ''; loadChat(); }]]);
    el.prepend(person(d.name, d.photo));
    return el;
  }));
  if (!list.length) byId('dialogs').textContent = 'Диалогов нет';
}

let botBusy = false; // пока бот «печатает», экран не перерисовываем

// ✓ отправлено, ✓✓ доставлено, цветные ✓✓ прочитано
function tick(el, state) {
  el.querySelector('.tick')?.remove();
  const mark = { wait: '⏳', sent: '✓', sent2: '✓✓', read: '✓✓' }[state];
  el.querySelector('small').append(Object.assign(document.createElement('span'), { className: 'tick ' + state, textContent: ' ' + mark }));
}

async function loadChat() {
  if (botBusy) return;
  const id = dialogId;
  try {
    const data = await api({ action: 'chat', id, asUser });
    if (id !== dialogId || botBusy) return;
    chatAdmin = data.admin;
    const inbox = chatAdmin && !id;
    byId('chatFilter').hidden = byId('dialogs').hidden = !inbox;
    byId('messages').hidden = byId('chatForm').hidden = inbox;
    byId('chatBack').hidden = !(asUser || (chatAdmin && id));
    byId('chatClose').hidden = !(chatAdmin && id);
    byId('chatTitle').textContent = inbox ? 'Диалоги' : chatAdmin ? data.name : 'Поддержка';
    if (inbox) { dialogs = data.dialogs; drawDialogs(); return; }
    const talk = data.messages.slice(data.messages.map((m) => m.from).lastIndexOf('end') + 1);
    const canClose = ['user', 'shop'].every((f) => talk.some((m) => m.from === f));
    byId('chatClose').disabled = !canClose;
    byId('typing').textContent = data.typing ? `${chatAdmin ? data.name : 'Сотрудник поддержки'} печатает…` : '';
    byId('rateForm').hidden = chatAdmin || !data.solved || data.rated;
    byId('callStaff').hidden = chatAdmin;
    byId('callStaff').disabled = data.called;
    byId('callStaff').textContent = data.called ? 'Сотрудник вызван, ожидайте' : '🔔 Позвать сотрудника';
    const state = `${id}-${data.messages.length}-${data.solved}-${data.read}-${data.called}`;
    if (state === shown) return;
    shown = state;
            const hello = () => bubble('Чем могу помочь?', chatAdmin ? 'mine' : '', 0, 'Бот поддержки');
    const list = data.messages.map((m, n) => {
      if (m.from === 'end') return bubble(m.text, 'sys', m.time);
      const mine = (m.from !== 'user') === chatAdmin;
      const author = m.from === 'bot' ? 'Бот поддержки' : !mine && m.from === 'shop' ? 'Сотрудник поддержки' : '';
      const el = bubble(m.text, mine ? 'mine' : '', m.time, author);
      // бот прочитал вопрос, если сразу ответил на него
      const seen = m.time <= data.read || data.messages[n + 1]?.from === 'bot';
      if (mine && m.from !== 'bot') tick(el, seen ? 'read' : m.time <= data.delivered ? 'sent2' : 'sent');
      if (chatAdmin && !mine) el.prepend(person(data.name, data.photo));
      return el;
    });
    const greeted = data.messages[0]?.from === 'bot';
    if (!greeted && (!chatAdmin || !data.messages.length)) list.unshift(hello());
    if (!chatAdmin) {
      list.splice(1, 0, faqButtons());
      if (data.solved) list.unshift(bubble(data.auto ? 'Чат закрыт через 5 минут: сотрудника не звали. Напишите снова или позовите его.' : `Вопрос №${data.solved} решён. Если не решили ваш вопрос, пишите повторно.`, 'sys'));
    }
    byId('messages').replaceChildren(...list);
    byId('chatSend').scrollIntoView({ block: 'nearest' });
  } catch (e) { byId('chatNote').textContent = e.message; }
}

function openChat() {
  dialogId = '';
  shown = '';
  byId('messages').replaceChildren();
  byId('chatForm').hidden = true;
  loadChat();
}

async function sendChat(action) {
  const text = byId('chatText').value.trim();
  if (!text && action === 'send') return;
  byId('chatSend').disabled = byId('chatClose').disabled = true;
  try {
    if (!chatAdmin) window.Telegram?.WebApp?.requestWriteAccess?.(); // чтобы бот мог написать
    if (action === 'send') {
      const wait = bubble(text, 'mine', Date.now());
      tick(wait, 'wait');
      byId('messages').append(wait);
      byId('chatText').value = '';
    }
    await api({ action, id: dialogId, text, asUser });
    byId('chatText').value = '';
    shown = '';
    await loadChat();
  } catch (e) {
    byId('chatNote').textContent = e.message;
    byId('chatText').value = text; // не отправилось: возвращаем текст
    shown = '';
    loadChat();
  }
  byId('chatSend').disabled = false; // кнопку завершения включает loadChat
}

byId('chatSend').onclick = () => sendChat('send');
byId('chatClose').onclick = () => sendChat('close');
byId('chatBack').onclick = () => { asUser = false; openChat(); };

document.addEventListener('click', (e) => {
  const f = e.target.closest('[data-f]');
  if (f) {
    chatFilter = f.dataset.f;
    document.querySelectorAll('[data-f]').forEach((b) => b.setAttribute('aria-pressed', b === f));
    drawDialogs();
  }
  if (e.target.closest('[data-go="chat"]')) {
    chatFilter = e.target.closest('[data-called]') ? 'called' : 'all';
    document.querySelectorAll('[data-f]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === chatFilter));
    asUser = false;
    openChat();
  }
});
setInterval(() => { if (!byId('chat').hidden && !document.hidden) loadChat(); }, 3000);

byId('rateSend').onclick = async () => {
  try {
    await api({ action: 'rate', rating: byId('rateStars').value, text: byId('rateText').value });
    byId('rateText').value = '';
    byId('rateForm').hidden = true;
    toast('Спасибо за оценку!');
  } catch (e) { byId('chatNote').textContent = e.message; }
};

// ---------- частые вопросы ----------
const FAQ = [
  ['Размер', 'Размеры можно посмотреть в карточке товара, кнопка «Размерная сетка».'],
  ['Наличие', 'Наличие размеров указано в карточке товара.'],
  ['Получение', 'Заказы выдаются только в Ижевске. В будущем появится доставка.'],
  ['Оплата', 'Оплата только вживую, при получении заказа.'],
  ['Примерка и бронь', 'Информацию о примерке и брони добавим позже. Пока напишите нам в этот чат.'],
  ['Обмен и возврат', 'Подробные условия готовим. Напишите нам в этот чат, ваши права по закону сохраняются.'],
];
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function askBot(n) {
  if (botBusy) return;
  botBusy = true;
  const mine = bubble(FAQ[n][0], 'mine', Date.now());
  tick(mine, 'wait');
  byId('messages').append(mine);
  try {
    await api({ action: 'faq', n });
    tick(mine, 'sent');
    await pause(600);
    tick(mine, 'read'); // бот «прочитал»
    await pause(400);
    const dots = bubble('', 'dots', 0, 'Бот поддержки печатает');
    dots.append(...[1, 2, 3].map(() => document.createElement('i')));
    byId('messages').append(dots);
    dots.scrollIntoView({ block: 'nearest' });
    await pause(1600);
  } catch (e) { byId('chatNote').textContent = e.message; }
  botBusy = false;
  shown = '';
  await loadChat();
  byId('chatSend').scrollIntoView({ block: 'nearest' });
}

function faqButtons() {
  const box = Object.assign(document.createElement('div'), { className: 'chips faq-chips' });
  box.append(...FAQ.map(([question], n) => Object.assign(document.createElement('button'), { type: 'button', textContent: question, onclick: () => askBot(n) })));
  return box;
}

byId('faqList').replaceChildren(...FAQ.map(([question, answer]) => {
  const item = Object.assign(document.createElement('details'), { className: 'order faq' });
  item.append(Object.assign(document.createElement('summary'), { textContent: question }),
    Object.assign(document.createElement('p'), { textContent: answer }));
  return item;
}));

byId('callStaff').onclick = async () => {
  byId('callStaff').disabled = true;
  try {
    window.Telegram?.WebApp?.requestWriteAccess?.();
    await api({ action: 'call' });
    shown = '';
    await loadChat();
  } catch (e) { byId('chatNote').textContent = e.message; byId('callStaff').disabled = false; }
};

// сообщаем собеседнику, что печатаем (не чаще раза в 3 секунды)
let typedAt = 0;
byId('chatText').oninput = () => {
  if (Date.now() - typedAt < 3000) return;
  typedAt = Date.now();
  api({ action: 'typing', id: dialogId, asUser }).catch(() => {});
};
