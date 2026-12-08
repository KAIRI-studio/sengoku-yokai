/* A recovery code is a bearer secret. Only its hash is used as a document ID. */
import {exportProgress, validateProgress, restoreProgress} from './game-state-v187.mjs?v=balance1';
(() => {
  const game = 'sengoku-yokai';
  const saveKey = 'sengoku-yokai-progress-v070';
  const metaKey = saveKey + '-cloud-v1';
  const dialog = document.getElementById('cloudDialog');
  const status = dialog.querySelector('[role=status]');
  const output = dialog.querySelector('output');
  const input = dialog.querySelector('input');
  const encoder = new TextEncoder();
  let clientPromise, timer, busy = false, retry = 5000;

  const hex = bytes => Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('');
  const digest = async text => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text))));
  const metadata = () => JSON.parse(localStorage.getItem(metaKey) || 'null');
  const persist = data => localStorage.setItem(metaKey, JSON.stringify(data));
  const envelope = progress => JSON.stringify({game, version:1, progress});
  function snapshot() {
    const raw = localStorage.getItem(saveKey);
    return JSON.stringify(validateProgress(raw ? envelope(JSON.parse(raw)) : exportProgress()));
  }
  const lock = (key, fn) => navigator.locks ? navigator.locks.request(key, fn) : fn();

  function client() {
    if (!clientPromise) clientPromise = Promise.all(['app', 'auth', 'firestore'].map(name =>
      import('https://www.gstatic.com/firebasejs/12.18.0/firebase-' + name + '.js')
    )).then(async ([apps, auths, db]) => {
      const app = apps.getApps().find(item => item.name === game + '-save') || apps.initializeApp({
        projectId: 'castor-kanji-quest-8def2', apiKey: 'AIzaSyC_pFjqjfzpxexW9t4swhaNJoXZOlDeDbc',
        appId: '1:314149178071:web:17ff623bf02b5f59babe92'
      }, game + '-save');
      const auth = auths.getAuth(app);
      await auth.authStateReady();
      if (!auth.currentUser) await auths.signInAnonymously(auth);
      return {db, store: db.getFirestore(app)};
    }).catch(err => { clientPromise = null; throw err; });
    return clientPromise;
  }

  async function address(code) {
    const {db, store} = await client();
    const id = await digest(game + '/' + code);
    const bytes = Uint8Array.from(code.match(/../g), pair => parseInt(pair, 16));
    const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
    return {db, store, ref: db.doc(store, 'kairiGameSaves', id), key};
  }

  function showCode(meta) {
    output.textContent = meta?.base ? meta.code.toUpperCase().match(/.{4}/g).join('-') : '';
  }

  // Only offer recovery on the title screen, never over a question or a reward.
  const title = document.getElementById('title-screen');
  const noticeKey = metaKey + '-notice-seen';
  const returningPlayer = Boolean(localStorage.getItem(saveKey) || localStorage.getItem('sengoku-yokai-team-v1'));
  function offerRecovery(saved, meta) {
    if (!meta?.base || localStorage.getItem(noticeKey) || document.hidden || title.hidden) return;
    if (!meta.returningPlayer && !(saved.wins || saved.owned.length > 2 || saved.coins !== 100 || saved.quiz?.answers?.length)) return;
    if (dialog.open) {
      localStorage.setItem(noticeKey, '1');
      return;
    }
    const notice = document.createElement('dialog');
    notice.setAttribute('aria-label', 'ふくげんコードのおしらせ');
    notice.style.cssText = 'max-width:min(85vw,24rem);padding:1rem;border-radius:12px;color:#403322;background:#fffcf3';
    notice.innerHTML = '<p>つづきから遊べるように、ふくげんコードをスクショしておこう。</p><button type="button">コードを見る</button> <button type="button">あとで</button>';
    const [view, later] = notice.querySelectorAll('button');
    notice.addEventListener('close', () => notice.remove(), {once:true});
    view.onclick = () => { notice.close(); document.getElementById('openCloudSave').click(); };
    later.onclick = () => notice.close();
    document.body.append(notice);
    notice.showModal();
    localStorage.setItem(noticeKey, '1');
  }

  function schedule(delay = 1000) {
    clearTimeout(timer);
    timer = setTimeout(sync, delay);
  }

  async function sync() {
    if (busy) { schedule(); return; }
    busy = true;
    try {
      await lock(metaKey, async () => {
        let meta = metadata();
        if (!meta) {
          meta = {code: hex(crypto.getRandomValues(new Uint8Array(16))), base: null, returningPlayer: Boolean(returningPlayer)};
          persist(meta);
        }
        showCode(meta);
        const raw = snapshot();
        const hash = await digest(raw);
        if (hash !== meta.base) {
          const {db, store, ref, key} = await address(meta.code);
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const encrypted = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, encoder.encode(raw));
          await db.runTransaction(store, async tx => {
            const record = await tx.get(ref);
            const remote = record.exists() ? record.data().hash : null;
            if (remote === hash) return;
            if (remote !== meta.base) throw Error('save-conflict');
            tx.set(ref, {hash, iv:db.Bytes.fromUint8Array(iv), data:db.Bytes.fromUint8Array(new Uint8Array(encrypted))});
          });
          if (metadata()?.code !== meta.code) return;
          persist({...meta, base:hash});
          if (snapshot() !== raw) schedule();
        }
        showCode(metadata());
        status.textContent = 'この端末の進みぐあいを保存しました。';
        offerRecovery(JSON.parse(raw), metadata());
        retry = 5000;
      });
    } catch (error) {
      if (error.message === 'save-conflict') {
        status.textContent = 'ほかの端末の記録があります。その記録で続けるには、このコードで復元してください。';
      } else {
        status.textContent = 'クラウド保存は未確認です。通信できるときに再試行します。';
        schedule(retry);
        retry = Math.min(120000, retry * 2);
      }
    } finally { busy = false; }
  }

  async function restore() {
    const code = input.value.normalize('NFKC').replace(/[\s-]/g, '').toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(code)) { status.textContent = 'このゲームの復元コードをすべて入力してください。'; return; }
    const button = dialog.querySelector('[data-restore]');
    button.disabled = true;
    try {
      await lock(metaKey, async () => {
        const {db, ref, key} = await address(code);
        const record = await db.getDocFromServer(ref);
        if (!record.exists()) throw Error();
        const {iv, data, hash} = record.data();
        const plain = await crypto.subtle.decrypt({name:'AES-GCM', iv:iv.toUint8Array()}, key, data.toUint8Array());
        const raw = new TextDecoder().decode(plain);
        if (await digest(raw) !== hash) throw Error();
        const saved = JSON.parse(raw);
        const restored = validateProgress(envelope(saved));
        const summary = 'ぶしょう ' + restored.owned.length + ' 人・クリア ' + restored.cleared.length + ' 面';
        if (!confirm(summary + ' の記録で、この端末の進みぐあいを置きかえますか？')) return;
        await lock(saveKey, () => {
          const previousMeta = localStorage.getItem(metaKey);
          persist({code, base:hash});
          try { restoreProgress(envelope(restored)); }
          catch (error) {
            if (previousMeta === null) localStorage.removeItem(metaKey);
            else localStorage.setItem(metaKey, previousMeta);
            throw error;
          }
          try { localStorage.setItem(noticeKey, '1'); } catch {}
          location.reload();
        });
      });
    } catch { status.textContent = '復元できませんでした。通信と、このゲームのコードを確認してください。'; }
    finally { button.disabled = false; }
  }

  document.getElementById('openCloudSave').onclick = () => {
    dialog.showModal();
    if (metadata()?.base) localStorage.setItem(noticeKey, '1');
    showCode(metadata());
    schedule(0);
  };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.querySelector('[data-restore]').onclick = restore;
  document.addEventListener('kairi-save', () => schedule());
  window.addEventListener('online', () => schedule(0));
  window.addEventListener('storage', event => { if (event.key === saveKey) schedule(); });
  new MutationObserver(() => { if (!title.hidden) schedule(0); }).observe(title, {attributes:true, attributeFilter:['hidden']});
  document.addEventListener('visibilitychange', () => { if (document.hidden) sync(); else schedule(0); });
  schedule(0);
})();
