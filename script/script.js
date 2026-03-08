'use strict';

// ================================================================
//  CONFIG
// ================================================================
const CONFIG = {
  FESTIVAL_ADDRESS:    '0QBP_FhYMR0QW76tIUw8QwRy07ydPJOqmwS_k590d7xbDFIy',
  CLAIM_AMOUNT_NANO:   '100000000',
  CLAIM_AMOUNT_TON:    0.1,
  TIMER_BONUS_SECONDS: 120
};

const FIREBASE_CONFIG = {
  apiKey:            'AIzaSyBRuqCRHt4pemz38I0VD9gLr5rpFShETyE',
  authDomain:        'test-55d41.firebaseapp.com',
  databaseURL:       'https://test-55d41-default-rtdb.firebaseio.com',
  projectId:         'test-55d41',
  storageBucket:     'test-55d41.firebasestorage.app',
  messagingSenderId: '1084603673897',
  appId:             '1:1084603673897:web:1b9661d39c06c58f955b38'
};

// ================================================================
//  GLOBALS
// ================================================================
let tonConnectUI       = null;
let wallet             = null;
let userAddress        = null;
let leadersData        = [];
let db                 = null;
let isFirebaseConnected = false;

// ================================================================
//  ТАЙМЕР
//  ИСПРАВЛЕНИЕ: один глобальный setInterval, endTime обновляется
//  через переменную — без перезапуска интервала при каждом Firebase event
// ================================================================
let timerEndTime  = 0;
let timerInterval = null;

function pad(n) { return String(n).padStart(2, '0'); }

function fmtSec(totalSec) {
  const abs = Math.abs(Math.floor(totalSec));
  return `${pad(Math.floor(abs/3600))}:${pad(Math.floor((abs%3600)/60))}:${pad(abs%60)}`;
}

// Единственная функция-тик — вызывается раз в секунду
function tickTimer() {
  const rem = Math.max(0, Math.floor((timerEndTime - Date.now()) / 1000));
  const hEl = document.getElementById('hours');
  const mEl = document.getElementById('minutes');
  const sEl = document.getElementById('seconds');
  const rc  = document.getElementById('tc-remaining');
  if (hEl) hEl.textContent = pad(Math.floor(rem / 3600));
  if (mEl) mEl.textContent = pad(Math.floor((rem % 3600) / 60));
  if (sEl) sEl.textContent = pad(rem % 60);
  if (rc)  rc.textContent  = fmtSec(rem);
}

// Запустить интервал один раз
function ensureTimerRunning() {
  if (timerInterval) return;
  timerInterval = setInterval(tickTimer, 1000);
}

// Применить новое endTime БЕЗ перезапуска интервала
function applyEndTime(endTime) {
  timerEndTime = endTime;
  tickTimer(); // мгновенный рендер
}

// Записать endTime в Firebase (или localStorage)
async function writeEndTime(endTime) {
  // Гарантируем минимум = сейчас (таймер не уходит в минус)
  const safe = Math.max(endTime, Date.now());
  if (!isFirebaseConnected || !db) {
    localStorage.setItem('gnomonia_timer_end', safe);
    applyEndTime(safe);
    return;
  }
  try {
    // Firebase listener сам вызовет applyEndTime после записи
    await db.ref('timer/endTime').set(safe);
  } catch (e) {
    console.error('writeEndTime error:', e);
    localStorage.setItem('gnomonia_timer_end', safe);
    applyEndTime(safe);
  }
}

// Добавить/убрать секунды
async function addTimeToTimer(seconds) {
  // Если таймер истёк — база от текущего момента
  const base = timerEndTime < Date.now() ? Date.now() : timerEndTime;
  await writeEndTime(base + seconds * 1000);
  if (seconds > 0) {
    const t = document.getElementById('timerDisplay');
    if (t) { t.classList.add('timer-flash'); setTimeout(() => t.classList.remove('timer-flash'), 800); }
  }
}

async function initTimer() {
  // 1. Читаем начальное значение
  let initialEnd;
  if (!isFirebaseConnected || !db) {
    const s = localStorage.getItem('gnomonia_timer_end');
    initialEnd = s ? parseInt(s, 10) : Date.now() + 86400000;
    if (!s) localStorage.setItem('gnomonia_timer_end', initialEnd);
  } else {
    try {
      const snap = await db.ref('timer/endTime').once('value');
      if (snap.exists()) {
        initialEnd = snap.val();
      } else {
        initialEnd = Date.now() + 86400000;
        await db.ref('timer/endTime').set(initialEnd);
      }
    } catch (e) {
      initialEnd = Date.now() + 86400000;
    }
  }

  // 2. Применяем и запускаем глобальный интервал (один раз)
  applyEndTime(initialEnd);
  ensureTimerRunning();

  // 3. Realtime listener — только меняет переменную, интервал не трогает
  if (isFirebaseConnected && db) {
    db.ref('timer/endTime').on('value', snap => {
      if (snap.exists()) applyEndTime(snap.val());
    });
  }
}

// ================================================================
//  TIMER CONTROLS UI
// ================================================================
function toggleTimerControls() {
  document.getElementById('timerControls').classList.toggle('open');
}

async function quickAdd(seconds) {
  await addTimeToTimer(seconds);
  showToast(seconds > 0 ? `✅ +${fmtSec(seconds)}` : `✅ −${fmtSec(-seconds)}`);
}

async function setExactTime() {
  const h = Math.max(0, parseInt(document.getElementById('tc-hours').value, 10)   || 0);
  const m = Math.max(0, parseInt(document.getElementById('tc-minutes').value, 10) || 0);
  const s = Math.max(0, parseInt(document.getElementById('tc-seconds').value, 10) || 0);
  const total = h * 3600 + m * 60 + s;
  if (total <= 0) { showToast('Введи время больше 0', 'error'); return; }
  await writeEndTime(Date.now() + total * 1000);
  showToast(`✅ Таймер: ${fmtSec(total)}`);
}

async function resetTimer() {
  if (!confirm('Сбросить таймер до нуля?')) return;
  await writeEndTime(Date.now()); // остаток = 0
  showToast('⏹ Таймер сброшен');
}

// ================================================================
//  FIREBASE
// ================================================================
function initializeFirebase() {
  try {
    if (typeof firebase === 'undefined') { console.error('Firebase not loaded'); return false; }
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    db = firebase.database();
    isFirebaseConnected = true;
    console.log('✅ Firebase ready');
    return true;
  } catch (e) {
    console.error('Firebase init error:', e);
    isFirebaseConnected = false;
    return false;
  }
}

// ================================================================
//  SAVE / LOAD
// ================================================================
async function saveToFirebase(address, amount, name) {
  if (!isFirebaseConnected || !db) return saveToLocalStorage(address, amount, name);
  try {
    const key  = address.replace(/[.#$[\]]/g, '_');
    const ref  = db.ref('leaders/' + key);
    const snap = await ref.once('value');
    if (snap.exists()) {
      const d = snap.val();
      await ref.update({
        lastTransaction:  Date.now(),
        transactionCount: (d.transactionCount || 0) + 1,
        totalAmount:      (d.totalAmount || 0) + amount
      });
    } else {
      await ref.set({ address, name, amount, transactionCount: 1, totalAmount: amount, firstTransaction: Date.now(), lastTransaction: Date.now() });
    }
    await db.ref('transactions').push().set({ address, amount, name, timestamp: Date.now() });
    console.log('✅ Saved to Firebase');
    return true;
  } catch (e) {
    console.error('saveToFirebase error:', e);
    return saveToLocalStorage(address, amount, name);
  }
}

function saveToLocalStorage(address, amount, name) {
  try {
    const leaders = JSON.parse(localStorage.getItem('gnomonia_local_leaders') || '{}');
    const key = address.replace(/[.#$[\]]/g, '_');
    if (leaders[key]) {
      leaders[key].transactionCount++;
      leaders[key].totalAmount += amount;
      leaders[key].lastTransaction = Date.now();
    } else {
      leaders[key] = { address, name, amount, transactionCount: 1, totalAmount: amount, firstTransaction: Date.now(), lastTransaction: Date.now() };
    }
    localStorage.setItem('gnomonia_local_leaders', JSON.stringify(leaders));
    // обновляем in-memory
    const i = leadersData.findIndex(l => l.address === address);
    if (i !== -1) { leadersData[i].transactionCount++; leadersData[i].totalAmount += amount; }
    else leadersData.push({ address, name, amount, transactionCount: 1, totalAmount: amount, firstTransaction: Date.now(), lastTransaction: Date.now() });
    return true;
  } catch (e) { console.error('saveToLocalStorage error:', e); return false; }
}

async function loadLeadersFromFirebase() {
  if (!isFirebaseConnected || !db) return loadFromLocalStorage();
  try {
    const snap = await db.ref('leaders').once('value');
    leadersData = [];
    if (snap.exists()) {
      Object.entries(snap.val()).forEach(([key, d]) => {
        leadersData.push({
          id:               key,
          address:          d.address          || '',
          name:             d.name             || 'Anonymous',
          amount:           d.amount           || 0,
          transactionCount: d.transactionCount || 0,
          totalAmount:      d.totalAmount      || 0,
          lastTransaction:  new Date(d.lastTransaction  || Date.now()),
          firstTransaction: new Date(d.firstTransaction || Date.now())
        });
      });
    }
    return leadersData;
  } catch (e) { console.error('loadLeaders error:', e); return loadFromLocalStorage(); }
}

function loadFromLocalStorage() {
  try {
    const raw = JSON.parse(localStorage.getItem('gnomonia_local_leaders') || '{}');
    leadersData = Object.entries(raw).map(([key, d]) => ({
      id: key, address: d.address || '', name: d.name || 'Anonymous',
      amount: d.amount || 0, transactionCount: d.transactionCount || 0,
      totalAmount: d.totalAmount || 0,
      lastTransaction:  new Date(d.lastTransaction  || Date.now()),
      firstTransaction: new Date(d.firstTransaction || Date.now())
    }));
    return leadersData;
  } catch (e) { return []; }
}

// ================================================================
//  HELPERS
// ================================================================
const NAMES = ['tonmaster','capcollector','festivalfan','tonenthusiast','blockchainhero',
               'capshunter','tonvoyager','festivalking','capsqueen','tonpioneer','festivalchamp','capslegend'];

function generateRandomName() {
  return `${NAMES[Math.floor(Math.random() * NAMES.length)]}${Math.floor(Math.random() * 1000)}.ton`;
}

function getSortedLeaders() { return [...leadersData].sort((a, b) => b.totalAmount - a.totalAmount); }
function getTotalPool()     { return leadersData.reduce((s, l) => s + (l.totalAmount || 0), 0); }

// ================================================================
//  PRIZES
// ================================================================
function calcPrizes(pool, n) {
  return {
    first:       pool * 0.25,
    second:      pool * 0.15,
    third:       pool * 0.10,
    eachOther:   n > 3 ? (pool * 0.45) / (n - 3) : 0,
    othersTotal: pool * 0.45
  };
}

function getPrizeForRank(rank, pool, n) {
  const p = calcPrizes(pool, n);
  if (rank === 1) return p.first;
  if (rank === 2) return p.second;
  if (rank === 3) return p.third;
  return p.eachOther;
}

function updatePrizeDisplay() {
  const pool   = getTotalPool();
  const total  = leadersData.length;
  const prizes = calcPrizes(pool, total);
  const fmt    = v => v > 0 ? `${v.toFixed(2)} TON` : '– TON';
  const p1 = document.getElementById('prize-1');
  const p2 = document.getElementById('prize-2');
  const p3 = document.getElementById('prize-3');
  const po = document.getElementById('prize-others');
  if (p1) p1.textContent = fmt(prizes.first);
  if (p2) p2.textContent = fmt(prizes.second);
  if (p3) p3.textContent = fmt(prizes.third);
  if (po) po.textContent = total > 3 ? `${prizes.eachOther.toFixed(2)} TON / чел.` : fmt(prizes.othersTotal);
}

function updateMyPosition() {
  const card = document.getElementById('my-position-card');
  if (!card) return;
  if (!wallet || !userAddress) { card.style.display = 'none'; return; }
  card.style.display = 'block';

  const sorted  = getSortedLeaders();
  const normAddr = a => (a || '').toLowerCase().replace(/^0:/, '');
  const myIndex = sorted.findIndex(l => normAddr(l.address) === normAddr(userAddress));
  const pool    = getTotalPool();
  const total   = leadersData.length;

  const rankEl  = document.getElementById('my-rank-badge');
  const nameEl  = document.getElementById('my-pos-name');
  const prizeEl = document.getElementById('my-prize-ton');
  const contEl  = document.getElementById('my-contributed');
  const txEl    = document.getElementById('my-tx-count');

  if (myIndex === -1) {
    if (rankEl)  rankEl.textContent  = '#–';
    if (nameEl)  nameEl.textContent  = 'Нет транзакций';
    if (prizeEl) prizeEl.textContent = '0 TON';
    if (contEl)  contEl.textContent  = '0 TON';
    if (txEl)    txEl.textContent    = '0';
    return;
  }

  const me    = sorted[myIndex];
  const rank  = myIndex + 1;
  const prize = getPrizeForRank(rank, pool, total);
  if (rankEl)  rankEl.textContent  = `#${rank}`;
  if (nameEl)  nameEl.textContent  = me.name;
  if (prizeEl) prizeEl.textContent = `${prize.toFixed(2)} TON`;
  if (contEl)  contEl.textContent  = `${me.totalAmount.toFixed(2)} TON`;
  if (txEl)    txEl.textContent    = me.transactionCount;
}

// ================================================================
//  TON CONNECT
// ================================================================
async function initializeTonConnect() {
  try {
    if (typeof TON_CONNECT_UI === 'undefined') {
      showToast('TON Connect not loaded', 'error');
      return false;
    }
    tonConnectUI = new TON_CONNECT_UI.TonConnectUI({
      manifestUrl: 'https://raw.githubusercontent.com/MatveyVue/caps/refs/heads/main/tonconnect-manifest.json',
      buttonRootId: 'ton-connect'
    });
    return true;
  } catch (e) { console.error('TonConnect init error:', e); return false; }
}

// ================================================================
//  UI
// ================================================================
function updateWalletInfo() {
  const wi = document.getElementById('wallet-info');
  const cb = document.getElementById('claim-button');
  if (!wi || !cb) return;
  if (wallet && userAddress) {
    wi.textContent = `${userAddress.slice(0, 4)}…${userAddress.slice(-4)}`;
    wi.style.color = '#c8ffda';
    cb.disabled = false;
  } else {
    wi.textContent = 'Connect wallet';
    wi.style.color = '';
    cb.disabled = true;
  }
  updateMyPosition();
}

function showTopUsers() {
  const grid = document.getElementById('top-users');
  if (!grid) return;
  const top3  = getSortedLeaders().slice(0, 3);
  const pool  = getTotalPool();
  const total = leadersData.length;
  if (!top3.length) { grid.innerHTML = ''; return; }
  grid.innerHTML = top3.map((l, i) => `
    <div class="user-container">
      <span class="rank-badge">${['🥇','🥈','🥉'][i]}</span>
      <img src="https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(l.address)}" alt="" loading="lazy">
      <p class="name">${l.name}</p>
      <p class="win">${getPrizeForRank(i + 1, pool, total).toFixed(2)} TON</p>
    </div>`).join('');
}

function showLeaders() {
  const list = document.getElementById('leaders-list');
  if (!list) return;
  const leaders = getSortedLeaders();
  const pool    = getTotalPool();
  const total   = leadersData.length;
  if (!leaders.length) {
    list.innerHTML = '<div class="loading">No transactions yet. Be the first!</div>';
    return;
  }
  list.innerHTML = leaders.map((l, i) => {
    const rank  = i + 1;
    const prize = getPrizeForRank(rank, pool, total);
    const normAddr = a => (a || '').toLowerCase().replace(/^0:/, '');
    const isMe  = !!(wallet && userAddress && normAddr(l.address) === normAddr(userAddress));
    return `
    <div class="leader${isMe ? ' is-me' : ''}" style="animation-delay:${i * 35}ms">
      <span class="leader-rank">${rank}</span>
      <a class="leader-name" href="https://tonviewer.com/${l.address}" target="_blank" rel="noopener">${l.name}${isMe ? ' 👤' : ''}</a>
      <div class="leader-right">
        <span class="leader-amount">${l.totalAmount.toFixed(2)} TON</span>
      </div>
    </div>`;
  }).join('');
}

function updateTotalPool() {
  const el = document.getElementById('total-pool');
  if (el) el.textContent = `${getTotalPool().toFixed(2)} TON`;
  updatePrizeDisplay();
  updateMyPosition();
}

function showToast(message, type = 'success') {
  let el = document.getElementById('__toast__');
  if (!el) {
    el = document.createElement('div');
    el.id = '__toast__';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.className = `toast toast-${type}`;
  // двойной rAF чтобы transition сработал после смены класса
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
  clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function showError(msg)   { showToast(msg, 'error'); }
function showSuccess(msg) { showToast(msg, 'success'); }

function setClaimButtonLoading(loading, text = null) {
  const btn = document.getElementById('claim-button');
  if (!btn) return;
  if (loading) {
    btn.disabled = true;
    btn.textContent = text || 'Processing…';
    btn.style.opacity = '0.65';
  } else {
    btn.disabled = !wallet;
    btn.textContent = 'Send 0.1 TON';
    btn.style.opacity = '';
  }
}

// ================================================================
//  TRANSACTION
// ================================================================
async function sendTransaction() {
  if (!wallet) { showError('Connect your wallet first'); return; }
  setClaimButtonLoading(true, 'Confirm in wallet…');
  try {
    const result = await tonConnectUI.sendTransaction({
      validUntil: Math.floor(Date.now() / 1000) + 300,
      messages: [{ address: CONFIG.FESTIVAL_ADDRESS, amount: CONFIG.CLAIM_AMOUNT_NANO }]
    });

    // ИСПРАВЛЕНИЕ: result.boc — строка, проверяем явно
    if (result && typeof result.boc === 'string' && result.boc.length > 0) {
      const name  = generateRandomName();
      const saved = await saveToFirebase(userAddress, CONFIG.CLAIM_AMOUNT_TON, name);
      if (saved) {
        await addTimeToTimer(CONFIG.TIMER_BONUS_SECONDS);
        await loadLeadersFromFirebase();
        showSuccess('🎉 +2 мин! Ты получил 1 CAP!');
        showLeaders(); showTopUsers(); updateTotalPool();
      } else {
        showError('Не удалось сохранить в лидерборд');
      }
    } else {
      showError('Транзакция не подтверждена');
    }
  } catch (e) {
    console.error('sendTransaction error:', e);
    const msg = e.message || '';
    if      (msg.includes('User rejected'))   showError('Транзакция отменена');
    else if (msg.includes('insufficient'))    showError('Недостаточно TON');
    else if (msg.includes('Not connected'))   showError('Кошелёк отключён. Переподключись.');
    else                                      showError(`Ошибка: ${msg || 'неизвестная'}`);
  } finally {
    setClaimButtonLoading(false);
  }
}

async function refreshLeaderboard() {
  await loadLeadersFromFirebase();
  showLeaders(); showTopUsers(); updateTotalPool();
}

// ================================================================
//  INIT
// ================================================================
async function initApp() {
  console.log('🚀 CapsGift starting…');

  initializeFirebase();
  await initTimer();
  await loadLeadersFromFirebase();
  showLeaders(); showTopUsers(); updateTotalPool();

  // Кнопки вешаем сразу — кнопка claim остаётся disabled пока кошелёк не подключён
  const cb = document.getElementById('claim-button');
  const rb = document.getElementById('refresh-leaders');
  if (cb) cb.addEventListener('click', sendTransaction);
  if (rb) rb.addEventListener('click', async () => {
    await refreshLeaderboard();
    showToast('Обновлено!');
  });

  // TON Connect
  setTimeout(async () => {
    const ok = await initializeTonConnect();
    if (!ok || !tonConnectUI) return;

    // Проверяем текущее состояние сразу после инициализации
    const currentWallet = tonConnectUI.wallet;
    if (currentWallet) {
      wallet      = currentWallet;
      userAddress = currentWallet.account.address;
      updateWalletInfo();
      showLeaders();
    }

    // Слушаем изменения
    tonConnectUI.onStatusChange(info => {
      if (info && info.account) {
        wallet      = info;
        userAddress = info.account.address;
      } else {
        wallet      = null;
        userAddress = null;
      }
      updateWalletInfo();
      showLeaders();
    });
  }, 500);

  // Авто-обновление лидерборда
  setInterval(refreshLeaderboard, 30000);

  // Утилиты в консоли
  window.addTime            = sec => addTimeToTimer(sec);
  window.setTimerExact      = (h, m, s) => writeEndTime(Date.now() + (h*3600 + m*60 + s) * 1000);
  window.refreshLeaderboard = refreshLeaderboard;
  window.clearData          = () => {
    if (!confirm('Очистить все локальные данные?')) return;
    localStorage.removeItem('gnomonia_local_leaders');
    localStorage.removeItem('gnomonia_timer_end');
    leadersData = [];
    showLeaders(); showTopUsers(); updateTotalPool();
  };
  window.exportData = async () => {
    await loadLeadersFromFirebase();
    const json = JSON.stringify({ leaders: leadersData, totalPool: getTotalPool(), exportedAt: new Date().toISOString() }, null, 2);
    const uri  = 'data:application/json;charset=utf-8,' + encodeURIComponent(json);
    Object.assign(document.createElement('a'), { href: uri, download: `capsgift-${Date.now()}.json` }).click();
  };

  console.log('✅ CapsGift ready!');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}