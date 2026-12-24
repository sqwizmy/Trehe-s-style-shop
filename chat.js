let chatAdmin = false;
let asUser = false;
let dialogId = '';
let dialogs = [];
let chatFilter = 'all';
let shown = '';

const time = (t) => new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const statusOf = (d) => (d.last.from === 'end' ? 'solved' : d.last.from === 'user' ? 'open' : 'answered');
const LABEL = { solved: 'Решён', open: 'Не отвечен', answered: 'Отвечен' };

function bubble(text, side, t) {
  const el = Object.assign(document.createElement('div'), { className: 'msg ' + side, textContent: text });
  if (t) el.append(Object.assign(document.createElement('small'), { textContent: time(t) }));
  return el;
}

function drawDialogs() {
  const list = dialogs.filter((d) => chatFilter === 'all' || (chatFilter === 'unread' ? d.unread : chatFilter === 'read' ? !d.unread : statusOf(d) === chatFilter));
  byId('dialogs').replaceChildren(...list.map((d) => {
    const el = box(`${d.unread ? '● ' : ''}${d.name} · №${d.num || 1}`, `${LABEL[statusOf(d)]} · ${time(d.last.time)}\n${d.last.text}`,
      [['Открыть', () => { dialogId = d.id; shown = ''; loadChat(); }]]);
    return el;
  }));
  if (!list.length) byId('dialogs').textContent = 'Диалогов нет';
}

async function loadChat() {
  const id = dialogId;
  try {
    const data = await api({ action: 'chat', id, asUser });
    if (id !== dialogId) return;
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
    byId('rateForm').hidden = chatAdmin || !data.solved || data.rated;
    const state = `${id}-${data.messages.length}-${data.solved}-${data.read}`;
    if (state === shown) return;
    shown = state;
    const hello = () => bubble('Чем могу помочь?', chatAdmin ? 'mine' : '');
    const list = data.messages.flatMap((m, n) => {
      if (m.from === 'end') return [bubble(m.text, 'sys', m.time)];
      const mine = (m.from === 'shop') === chatAdmin;
      const el = bubble(m.text, mine ? 'mine' : '', m.time);
      // ✓ доставлено, ✓✓ прочитано
      if (mine) el.querySelector('small')?.append(m.time <= data.read ? ' ✓✓' : ' ✓');
      // у магазина приветствие стоит в начале каждого вопроса
      return chatAdmin && (n === 0 || data.messages[n - 1].from === 'end') ? [hello(), el] : [el];
    });
    if (chatAdmin && !data.messages.length) list.push(hello());
    if (!chatAdmin) {
      if (data.solved) list.push(bubble(`Вопрос №${data.solved} решён. Если не решили ваш вопрос, пишите повторно.`, 'sys'));
      if (data.messages.length) list.unshift(hello()); else list.push(hello());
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
    await api({ action, id: dialogId, text, asUser });
    byId('chatText').value = '';
    shown = '';
    await loadChat();
  } catch (e) { byId('chatNote').textContent = e.message; }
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
  if (e.target.closest('[data-go="chat"]')) { asUser = false; openChat(); }
});
setInterval(() => { if (!byId('chat').hidden && !document.hidden) loadChat(); }, 5000);

byId('rateSend').onclick = async () => {
  try {
    await api({ action: 'rate', rating: byId('rateStars').value, text: byId('rateText').value });
    byId('rateText').value = '';
    byId('rateForm').hidden = true;
    toast('Спасибо за оценку!');
  } catch (e) { byId('chatNote').textContent = e.message; }
};
