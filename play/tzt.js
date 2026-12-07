'use strict';
/** 整活镇大战独立页面逻辑：仓库 / 个人牌堆 / 多人房间 / 对局 / 舔包。 */

(function () {
  var TOKEN_KEY = 'cardgame.auth.token';
  var TUT_ASSET = '/assets/tutorial/';
  var CARDS = {
    elbow: { name: '肘击', image: 'card-elbow.png' },
    flash: { name: '闪现', image: 'card-flash.png' },
    radar: { name: '爸爸的雷达', image: 'card-radar.png' },
    dingdongji: { name: '叮咚鸡', image: 'card-dingdongji.png' },
    miaocuijiao: { name: '妙脆角猫', image: 'card-miaocuijiao.png' },
    kaihe: { name: '开盒', image: 'card-kaihe.png' },
    hongwen: { name: '红温', image: 'card-hongwen.png' },
    pao: { name: '跑', image: 'card-pao.png' },
    tieshankao: { name: '铁山靠', image: 'card-tieshankao.png' },
    zhengtai: { name: '隔壁班来了一个正太', image: 'card-zhengtai.png' },
    shejiao: { name: '社交的手腕', image: 'card-shejiao.png' },
    haocha: { name: '来杯好茶摇一摇', image: 'card-haocha.png' },
    jiantou: { name: '头顶怎么尖尖的', image: 'card-jiantou.png' },
  };
  var $ = function (id) { return document.getElementById(id); };
  var state = {
    inventory: {}, loadout: [], room: null,
    char: 'lururenjia', unlockedCharacters: ['lururenjia'],
    // 交易行（仅整活镇模式内）
    market: { cards: {}, listings: [], coins: 0, shabi: 0, exchangeRate: 2, myId: -1, taxRate: 0.1 },
  };
  function mktTax(amount) { return Math.floor(Math.max(0, Math.trunc(amount)) * state.market.taxRate); }

  function readToken() { try { return window.localStorage.getItem(TOKEN_KEY); } catch (_e) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function msg(text, kind) { var n = $('tztMsg'); n.textContent = text || ''; n.style.color = kind === 'ok' ? 'var(--ok)' : 'var(--error)'; }
  function cardName(id) { return (CARDS[id] && CARDS[id].name) || id; }
  function cardImg(id) { return TUT_ASSET + ((CARDS[id] && CARDS[id].image) || ''); }

  async function api(url, options) {
    var opt = options || {};
    var headers = Object.assign({}, opt.headers || {});
    var token = readToken();
    if (token) {
      headers.Authorization = 'Bearer ' + token;
      // 云网关会覆盖 Authorization，另带自定义头；并补上分享码。
      headers['X-SGS-Token'] = token;
    }
    try {
      var sc = (window.SGS_CONFIG && window.SGS_CONFIG.SHARE_CODE) || '';
      if (sc && /^\/(api\/)/.test(url)) {
        url += (url.indexOf('?') >= 0 ? '&' : '?') + 'sharecode=' + encodeURIComponent(sc);
      }
    } catch (_e) {}
    if (opt.body !== undefined) headers['Content-Type'] = 'application/json';
    // 独立页默认连云端后端；本地部署时可用 ?backend= 覆盖。
    if (/^\/api\//.test(url)) {
      try {
        var b = (window.SGS_CONFIG && window.SGS_CONFIG.BACKEND_URL) || '';
        if (b) url = b.replace(/\/+$/, '') + url;
      } catch (_e) {}
    }
    var res = await fetch(url, { method: opt.method || 'GET', headers: headers,
      body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined });
    var data = null; try { data = await res.json(); } catch (_e) { data = {}; }
    if (!res.ok) {
      var e = new Error((data.error && data.error.message) || ('HTTP ' + res.status));
      if (res.status === 401) { try { window.localStorage.removeItem(TOKEN_KEY); } catch (_e2) {} window.location.href = 'index.html'; }
      throw e;
    }
    return data;
  }

  /* ---------- 仓库 / 牌堆 ---------- */
  function renderInventory() {
    var grid = $('tztInventory'); var ids = Object.keys(state.inventory).sort();
    $('tztEmptyInv').classList.toggle('is-hidden', ids.length > 0);
    grid.innerHTML = ids.map(function (id) {
      return '<div class="tzt-card" data-card="' + esc(id) + '" title="点击加入牌堆"><img src="' + cardImg(id)
        + '" alt="' + esc(cardName(id)) + '"><div class="tzt-card-name">' + esc(cardName(id))
        + '</div><span class="tzt-card-num">持有 ×' + state.inventory[id] + '</span></div>';
    }).join('');
    Array.prototype.forEach.call(grid.querySelectorAll('.tzt-card'), function (node) {
      node.addEventListener('click', function () {
        var id = node.getAttribute('data-card');
        var used = state.loadout.filter(function (x) { return x === id; }).length;
        if (used >= (state.inventory[id] || 0)) { msg('「' + cardName(id) + '」仓库里的已经全带上了'); return; }
        state.loadout.push(id); saveLoadout();
      });
    });
  }
  function renderLoadout() {
    var grid = $('tztLoadout');
    $('tztLoadoutCount').textContent = state.loadout.length + ' 张';
    if (!state.loadout.length) { grid.innerHTML = '<p class="tzt-hint">还没有携带任何牌，从上方仓库点选。</p>'; return; }
    var grouped = {}; state.loadout.forEach(function (id) { grouped[id] = (grouped[id] || 0) + 1; });
    grid.innerHTML = Object.keys(grouped).map(function (id) {
      return '<div class="tzt-card tzt-card-selected" data-card="' + esc(id) + '" title="点击移除一张"><img src="'
        + cardImg(id) + '" alt="' + esc(cardName(id)) + '"><div class="tzt-card-name">' + esc(cardName(id))
        + '</div><span class="tzt-card-num">携带 ×' + grouped[id] + '</span></div>';
    }).join('');
    Array.prototype.forEach.call(grid.querySelectorAll('.tzt-card'), function (node) {
      node.addEventListener('click', function () {
        var id = node.getAttribute('data-card'); var idx = state.loadout.lastIndexOf(id);
        if (idx >= 0) state.loadout.splice(idx, 1); saveLoadout();
      });
    });
  }
  async function saveLoadout() {
    renderLoadout();
    try { await api('/api/tzt/loadout', { method: 'POST', body: { cardIds: state.loadout } }); msg('已保存个人牌堆', 'ok'); }
    catch (e) { msg(e.message); }
  }
  async function loadInventory() {
    var data = await api('/api/tzt/inventory');
    state.inventory = data.inventory || {}; state.loadout = data.loadout || [];
    renderInventory(); renderLoadout();
  }

  /* ---------- 视图切换 ---------- */
  function show(which) {
    ['tztPrep','tztWait','tztGame'].forEach(function (id) { $(id).classList.add('is-hidden'); });
    if (which) $(which).classList.remove('is-hidden');
  }

  /* ---------- 房间 ---------- */
  function chosenDiff() {
    var r = document.querySelector('input[name="diff"]:checked');
    return r ? r.value : 'normal';
  }
  var matchPoll = null; // 匹配 / 对局轮询定时器
  function stopMatchPoll() { if (matchPoll) { clearInterval(matchPoll); matchPoll = null; } }

  async function applyRoom(room, message) {
    state.room = room;
    if (!room) { stopGameAnimation(); show('tztPrep'); return; }
    if (room.phase === 'lobby') {
      show('tztWait');
      $('tztWaitPlayers').innerHTML = room.players.map(function (p) {
        return '<div class="tzt-wait-player">' + esc(p.name) + ' 已就位</div>';
      }).join('');
      startMatchPoll();
      if (message) msg(message, 'ok');
    } else {
      renderGame(room);
      if (message) msg(message, 'ok');
      startGamePoll();
    }
  }

  /** 对局中：每 1.5 秒同步一次，让人机行动/小兵攻击实时反映。 */
  function startGamePoll() {
    stopMatchPoll();
    matchPoll = setInterval(async function () {
      try {
        var data = await api('/api/tzt/state');
        if (!data.room || data.room.phase !== 'playing') {
          stopMatchPoll();
          if (data.room) showGameResult(data.room);
          return;
        }
        renderGame(data.room);
      } catch (_e) { /* 忽略网络抖动 */ }
    }, 1500);
  }

  function showGameResult(room) {
    var me = room.me || {};
    var title, desc;
    if (me.escaped) {
      title = '🏃 成功撤离！'; desc = '你带着战利品全身而退，卡牌已存入仓库。';
    } else if (room.endReason === 'turn_limit') {
      title = '⏰ 时间到 · 撤离失败'; desc = '20 回合内未能撤离，本局判负，携带的牌按难度部分退回仓库。';
    } else if (!me.alive) {
      title = '💀 被淘汰'; desc = '你被打倒了，部分牌已退回仓库。';
    } else {
      title = '对局结束'; desc = '本局已结束。';
    }
    $('tzResultTitle').textContent = title;
    $('tzResultDesc').textContent = desc;
    $('tzResult').classList.remove('is-hidden');
    loadInventory();
  }
  $('tzResultBack').addEventListener('click', async function () {
    $('tzResult').classList.add('is-hidden');
    stopMatchPoll(); stopGameAnimation();
    // 结束的对局需清理房间，否则下次匹配会提示已在局中
    try { await api('/api/tzt/leave', { method: 'POST', body: {} }); } catch (_e) {}
    state.room = null; await loadInventory(); show('tztPrep');
  });

  /** 匹配中：每 1 秒查一次状态，开局后自动进入对局。 */
  function startMatchPoll() {
    stopMatchPoll();
    matchPoll = setInterval(async function () {
      try {
        var data = await api('/api/tzt/state');
        if (data.room && data.room.phase !== 'lobby') {
          stopMatchPoll();
          applyRoom(data.room, '匹配成功，开局！');
        }
      } catch (_e) { /* 网络抖动忽略，下轮再试 */ }
    }, 1000);
  }

  // 各难度牌堆价值门槛（与后端 src/tzt.js 的 DIFFICULTIES.minLoadoutValue 一致）
  var DIFF_GATE = { easy: 0, normal: 100, hard: 200 };
  function localLoadoutValue() {
    return state.loadout.reduce(function (sum, cid) {
      var c = state.market.cards[cid];
      return sum + (c && c.price ? c.price : 0);
    }, 0);
  }
  async function doMatch() {
    var diff = chosenDiff();
    var need = DIFF_GATE[diff] || 0;
    var val = localLoadoutValue();
    if (val < need) {
      msg('【' + ({ easy: '简单', normal: '基础', hard: '困难' }[diff]) + '】需携带价值≥' + need + ' 的牌堆（当前 ' + val + '），请在「个人牌堆」里加牌', 'ok');
      return;
    }
    try {
      var data = await api('/api/tzt/match', { method: 'POST', body: { difficulty: diff, characterId: state.char } });
      applyRoom(data.room, data.matched ? '匹配成功，开局！' : '正在匹配，凑满 3 人或超时后自动开局…');
    } catch (e) { msg(e.message); }
  }
  async function cancelMatch() {
    stopMatchPoll(); stopGameAnimation();
    try { await api('/api/tzt/cancel-match', { method: 'POST', body: {} }); } catch (_e) {}
    state.room = null; show('tztPrep'); msg('已取消匹配', 'ok');
  }

  /* ---------- 对局 ---------- */
  /* ===== 对战视觉：玩家卡 / 出牌动画 / 伤害飘字（与常规对战风格一致） ===== */
  var tztAnim = { lastLogLen: 0, lastHp: {}, inited: false };
  var tztTargeting = { active: false, cardIndex: -1, cardId: '' };
  // 整活镇里带伤害效果的卡（需要选目标）
  var DAMAGE_CARDS = ['elbow', 'dingdongji', 'kaihe', 'tieshankao', 'jiantou'];
  function isDamageCard(id) { return DAMAGE_CARDS.indexOf(id) >= 0; }
  function clearTargeting() {
    tztTargeting = { active: false, cardIndex: -1, cardId: '' };
    document.body.classList.remove('tz-targeting');
  }

  // 整活镇玩家卡：立绘 + 心形血量 + 血条 + 状态（复用常规对战语言）。
  function tztPlayerCard(p, room) {
    var isYou = p.seat === room.you;
    var cls = ['tz-player'];
    if (!p.alive) cls.push('is-dead');
    if (isYou) cls.push('is-you');
    if (p.seat === room.turnSeat) cls.push('is-turn');
    var tag = p.escaped ? '已撤离' : (!p.alive ? '已淘汰' : (p.seat === room.turnSeat ? '行动中' : ''));
    // 立绘：整活镇玩家用路人甲素材，坤坤账号用专属立绘。
    var portrait = p.characterId === 'kunkun'
      ? '/assets/characters/char-kunkun-portrait.png'
      : TUT_ASSET + 'enemy-lurenjia.png';
    var maxHp = p.maxHp || 4, hp = Math.max(0, p.hp == null ? maxHp : p.hp);
    var hearts = '';
    for (var i = 0; i < maxHp; i += 1) {
      hearts += '<img class="tz-heart' + (i >= hp ? ' is-empty' : '') + '" src="' + TUT_ASSET + 'hp-heart.png" alt="">';
    }
    return '<div class="' + cls.join(' ') + '" data-seat="' + p.seat + '" data-name="' + esc(p.name) + '">'
      + '<span class="tz-p-name">' + esc(p.name) + (isYou ? '（你）' : '') + '</span>'
      + '<img class="tz-p-portrait" src="' + portrait + '" alt="">'
      + '<div class="tz-p-hearts">' + hearts + '</div>'
      + '<div class="tz-p-hpbar"><span style="width:' + (maxHp ? hp / maxHp * 100 : 0) + '%"></span></div>'
      + '<span class="tz-p-info">♥' + hp + '/' + maxHp + ' · 手' + p.handCount + ' · 牌' + p.personalCount + '</span>'
      + '<span class="tz-p-runs">跑 ' + p.runsPlayed + '/3</span>'
      + ((p.judgeCount || 0) > 0 || (p.buffCount || 0) > 0
          ? '<span class="tz-p-zones">⚖' + (p.judgeCount || 0) + ' 🔥' + (p.buffCount || 0) + '</span>' : '')
      + (tag ? '<span class="tz-p-tag">' + tag + '</span>' : '')
      + '</div>';
  }

  // 出牌大卡动画（中央弹出，与常规对战 showPlayFlash 同款）。
  function tztShowPlayFlash(cardId, who, targetName) {
    var ci = CARDS[cardId] || {};
    var el = $('tzPlayFlash');
    if (!el) {
      el = document.createElement('div'); el.id = 'tzPlayFlash'; el.className = 'tz-play-flash';
      document.body.appendChild(el);
    }
    var sub = targetName ? '对 ' + esc(targetName) + ' 使用' : '打出';
    el.innerHTML = '<div class="tz-play-flash-card">'
      + '<div class="tz-play-flash-who">' + esc(who) + ' ' + sub + '</div>'
      + (ci.image ? '<img src="' + cardImg(cardId) + '" alt="">' : '')
      + '<div class="tz-play-flash-name">' + esc(ci.name || cardId) + '</div></div>';
    el.classList.remove('is-show'); void el.offsetWidth; el.classList.add('is-show');
    setTimeout(function () { el.classList.remove('is-show'); }, 1300);
  }

  // 伤害飘字（扣血时在玩家卡上冒出 -N）。
  function tztShowDamage(seat, amount) {
    var card = document.querySelector('#tztPlayers .tz-player[data-seat="' + seat + '"]');
    if (!card || !card.getBoundingClientRect || amount <= 0) return;
    var r = card.getBoundingClientRect();
    var f = document.createElement('div');
    f.className = 'tz-dmg-float'; f.textContent = '-' + amount;
    f.style.left = (r.left + r.width / 2) + 'px';
    f.style.top = (r.top + r.height * 0.3) + 'px';
    document.body.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1100);
  }

  // 根据新增战报文本触发动画（真人/人机统一）。
  function tztPlayAnimations(room, newLogs) {
    newLogs.forEach(function (line) {
      var m = line.match(/^(.+?) 打出「(.+?)」/);
      if (m) { tztShowPlayFlash(cardIdByName(m[2]), m[1]); return; }
      var r = line.match(/^(.+?) 打出一「跑」/);
      if (r) { tztShowPlayFlash('pao', r[1]); return; }
    });
    // 检测血量下降 → 飘字
    room.players.forEach(function (p) {
      var prev = tztAnim.lastHp[p.seat];
      if (prev != null && p.hp != null && p.hp < prev) tztShowDamage(p.seat, prev - p.hp);
      tztAnim.lastHp[p.seat] = p.hp;
    });
  }
  function cardIdByName(name) {
    for (var id in CARDS) if (CARDS[id].name === name) return id;
    return '';
  }

  function renderGame(room) {
    show('tztGame');
    document.body.classList.add('tzt-landscape'); // 横屏战场，与常规对战 game-landscape 同款体验
    $('tztTurn').textContent = room.turn;
    $('tztTurnMax').textContent = room.turnMax || 20;
    $('tztDiff').textContent = room.difficultyName || room.difficulty;
    var me = room.me || {};
    var cur = room.players[room.turnSeat];
    $('tztTurnPlayer').textContent = cur ? cur.name : '—';
    $('tztRuns').textContent = me.runsPlayed || 0;
    $('tztRunsNeed').textContent = me.runsNeeded || 3;
    $('tztCommunityCount').textContent = room.communityCount || 0;
    $('tztHandCount').textContent = (me.hand || []).length + ' 张';

    // 玩家卡（带立绘 + 心形血量）
    $('tztPlayers').innerHTML = room.players.map(function (p) { return tztPlayerCard(p, room); }).join('');
    // 选目标：点击对手玩家卡
    Array.prototype.forEach.call($('tztPlayers').querySelectorAll('.tz-player'), function (node) {
      node.addEventListener('click', function () {
        if (!tztTargeting.active) return;
        var seat = Number(node.getAttribute('data-seat'));
        if (seat === room.you) { msg('不能打自己，请选择对手或小兵', 'ok'); return; }
        playAtTarget({ type: 'player', id: seat });
      });
    });

    // 小兵
    var minions = room.minions || [];
    $('tztMinionWrap').classList.toggle('is-hidden', minions.length === 0);
    $('tztMinionList').innerHTML = minions.map(function (m, mi) {
      return '<div class="tz-minion" data-minion="' + esc(m.id) + '" data-midx="' + mi + '">'
        + '<img class="tz-minion-portrait" src="' + TUT_ASSET + 'enemy-lurenjia.png" alt="">'
        + '<span class="tz-minion-name">' + esc(m.name) + '</span>'
        + '<span class="tz-minion-hp">♥' + m.hp + ' ⚔' + m.atk + (m.hasRun ? ' 🎴跑' : '') + '</span></div>';
    }).join('');
    // 选目标：点击小兵
    Array.prototype.forEach.call($('tztMinionList').querySelectorAll('.tz-minion'), function (node) {
      node.addEventListener('click', function () {
        if (!tztTargeting.active) return;
        playAtTarget({ type: 'minion', id: Number(node.getAttribute('data-minion')) });
      });
    });

    // 战报（结构化，新增条目高亮）
    var logs = room.log || [];
    $('tztLog').innerHTML = logs.map(function (t, i) {
      var isNew = i >= tztAnim.lastLogLen;
      return '<li' + (isNew && tztAnim.inited ? ' class="is-new"' : '') + '>' + esc(t) + '</li>';
    }).join('');
    var logBox = $('tztLog'); logBox.scrollTop = logBox.scrollHeight;

    // 播放动画（对比新增日志 + 血量变化）
    if (tztAnim.inited) {
      tztPlayAnimations(room, logs.slice(tztAnim.lastLogLen));
    }
    tztAnim.lastLogLen = logs.length;
    tztAnim.inited = true;

    // 手牌（卡面图横排）
    $('tztHand').innerHTML = (me.hand || []).map(function (id, i) {
      var sel = (tztTargeting.active && tztTargeting.cardIndex === i) ? ' is-selected' : '';
      return '<div class="tz-card' + sel + '" data-index="' + i + '" title="点击打出"><img src="' + cardImg(id)
        + '" alt="' + esc(cardName(id)) + '"><div class="tz-card-name">' + esc(cardName(id)) + '</div></div>';
    }).join('');
    Array.prototype.forEach.call($('tztHand').querySelectorAll('.tz-card'), function (node) {
      node.addEventListener('click', function () {
        var idx = Number(node.getAttribute('data-index'));
        var cid = (me.hand || [])[idx];
        // 正太：二选一（弃对手指定区 / 让一人对另一人打伤害牌）
        if (cid === 'zhengtai') {
          openZhengtaiDialog(idx);
          return;
        }
        // 社交的手腕：独自用 / 与他人合作（各两轮）
        if (cid === 'shejiao') {
          openShejiaoDialog(idx);
          return;
        }
        // 来杯好茶摇一摇：指定玩家 + 牌类（物理/语言）
        if (cid === 'haocha') {
          openHaochaDialog(idx);
          return;
        }
        // 伤害牌：进入选目标模式，高亮战场上的目标
        if (isDamageCard(cid)) {
          if (tztTargeting.active && tztTargeting.cardIndex === idx) { clearTargeting(); msg('已取消出牌', 'ok'); return; }
          tztTargeting = { active: true, cardIndex: idx, cardId: cid };
          document.body.classList.add('tz-targeting');
          msg('请点击战场上的小兵或对手作为目标（再点此牌取消）', 'ok');
          return;
        }
        clearTargeting();
        doAction('play', { cardIndex: idx });
      });
    });

    // 判定区：打出的伤害牌，回合结束时判定
    var judge = me.judgeZone || [];
    $('tztJudgeCount').textContent = judge.length;
    $('tztJudgeZone').innerHTML = judge.length
      ? judge.map(function (j) {
          return '<div class="tz-zone-card" title="回合结束时判定伤害">'
            + '<img src="' + cardImg(j.cardId) + '" alt="">'
            + '<span>' + esc(cardName(j.cardId)) + '</span>'
            + '<b>⚔' + j.amount + ' → ' + esc(j.target && j.target.type === 'player' ? ('座位' + j.target.id) : (j.target && j.target.type === 'minion' ? '小兵' : '自动')) + '</b></div>';
        }).join('')
      : '<span class="tz-zone-empty">空</span>';

    // Buff 区：红温等增益
    var buffs = me.buffZone || [];
    $('tztBuffCount').textContent = buffs.length;
    $('tztBuffZone').innerHTML = buffs.length
      ? buffs.map(function (b) {
          return '<div class="tz-zone-card tz-buff-card" title="增益效果">'
            + '<img src="' + cardImg(b.cardId) + '" alt="">'
            + '<span>' + esc(b.name) + '</span><b>+' + b.value + '</b></div>';
        }).join('')
      : '<span class="tz-zone-empty">空</span>';

    var myTurn = room.you === room.turnSeat && room.phase === 'playing';
    $('tztSkip').disabled = !myTurn;
    $('tztKnockout').disabled = !myTurn;
    $('tztExtract').disabled = !myTurn || !me.canEscape;
    $('tztExtract').textContent = me.canEscape ? '撤离（带走手牌 + 个人牌堆）' : '撤离（需 3 张「跑」）';
    $('tztBackPrep').classList.toggle('is-hidden', room.phase === 'playing');

    // 舔包
    var bodies = room.bodies || [];
    $('tztLootWrap').classList.toggle('is-hidden', bodies.length === 0 || !myTurn);
    $('tztLootBtns').innerHTML = bodies.map(function (b) {
      return '<button type="button" class="tz-btn" data-body="' + b.index + '">' + esc(b.ownerName)
        + ' 的遗物（' + b.count + ' 张）</button>';
    }).join('');
    Array.prototype.forEach.call($('tztLootBtns').querySelectorAll('button'), function (btn) {
      btn.addEventListener('click', function () { doAction('loot', { bodyIndex: Number(btn.getAttribute('data-body')) }); });
    });
    if (me.escaped) msg('撤离成功！战利品已存入仓库', 'ok');
  }
  function stopGameAnimation() {
    document.body.classList.remove('tzt-landscape');
    var el = $('tzPlayFlash'); if (el && el.parentNode) el.parentNode.removeChild(el);
    tztAnim.inited = false; tztAnim.lastLogLen = 0; tztAnim.lastHp = {};
  }

  /** 「来杯好茶摇一摇」对话框：指定玩家 + 牌类。 */
  function openHaochaDialog(cardIndex) {
    var you = state.room.you;
    var others = (state.room.players || []).filter(function (p) { return p.seat !== you && p.alive && !p.escaped; });
    if (!others.length) { msg('场上没有其他玩家可选', 'ok'); return; }
    var opts = others.map(function (p) {
      return '<option value="' + p.seat + '">' + esc(p.name) + '</option>';
    }).join('');
    var box = document.createElement('div');
    box.className = 'tz-modal';
    box.innerHTML = '<div class="tz-modal-card">'
      + '<h3>来杯好茶摇一摇</h3>'
      + '<p>茶需慢慢摇，心急则味散。指定一名玩家与牌类，你与他各须打出一张该类别牌；未打出者受 1 点伤害。</p>'
      + '<div class="sj-partner">玩家 <select id="hcPlayer">' + opts + '</select>　'
      + '牌类 <select id="hcCat"><option value="physics">物理牌（肘击、铁山靠、红温等）</option>'
      + '<option value="language">语言牌（正太、叮咚鸡、雷达等）</option></select></div>'
      + '<div class="tz-modal-btns"><button type="button" class="tz-btn" id="hcCancel">取消</button>'
      + '<button type="button" class="tz-btn tz-btn-primary" id="hcOk">确定</button></div>'
      + '</div>';
    document.body.appendChild(box);
    $('hcCancel').addEventListener('click', function () { box.remove(); });
    $('hcOk').addEventListener('click', function () {
      var extra = { partnerSeat: Number($('hcPlayer').value), category: $('hcCat').value };
      box.remove();
      doAction('play', { cardIndex: cardIndex, target: extra });
    });
  }

  /** 「社交的手腕」交互对话框：独自用 / 与他人合作。 */
  function openShejiaoDialog(cardIndex) {
    var you = state.room.you;
    var others = (state.room.players || []).filter(function (p) { return p.seat !== you && p.alive && !p.escaped; });
    var box = document.createElement('div');
    box.className = 'tz-modal';
    var opts = others.map(function (p) {
      return '<option value="' + p.seat + '">' + esc(p.name) + (p.isBot ? '（人机·可能背刺！）' : '') + '</option>';
    }).join('');
    box.innerHTML = '<div class="tz-modal-card">'
      + '<h3>社交的手腕</h3>'
      + '<p>选择使用方式：</p>'
      + '<label><input type="radio" name="sjMode" value="solo" checked> 独自用：抽 1 张牌、回 1 滴血</label>'
      + '<label><input type="radio" name="sjMode" value="duo"' + (others.length ? '' : ' disabled') + '> 与他人合作：各抽 2 张、各回 2 滴血</label>'
      + (others.length ? '<div class="sj-partner">　搭档 <select id="sjPartner">' + opts + '</select>'
        + '<p class="sj-warn">⚠ 与人机合作时，它可能真心帮忙，也可能背刺你！</p></div>' : '<p class="sj-warn">场上没有其他人可合作</p>')
      + '<div class="tz-modal-btns"><button type="button" class="tz-btn" id="sjCancel">取消</button>'
      + '<button type="button" class="tz-btn tz-btn-primary" id="sjOk">确定</button></div>'
      + '</div>';
    document.body.appendChild(box);
    $('sjCancel').addEventListener('click', function () { box.remove(); });
    $('sjOk').addEventListener('click', function () {
      var mode = document.querySelector('input[name="sjMode"]:checked').value;
      var extra = { option: mode };
      if (mode === 'duo') extra.partnerSeat = Number($('sjPartner').value);
      box.remove();
      doAction('play', { cardIndex: cardIndex, target: extra });
    });
  }

  /** 「正太」二选一交互对话框。 */
  function openZhengtaiDialog(cardIndex) {
    var you = state.room.you;
    var others = (state.room.players || []).filter(function (p) { return p.seat !== you && p.alive && !p.escaped; });
    if (!others.length) { msg('场上没有其他玩家可选', 'ok'); return; }
    var box = document.createElement('div');
    box.className = 'tz-modal';
    var opts = others.map(function (p) { return '<option value="' + p.seat + '">' + esc(p.name) + '</option>'; }).join('');
    box.innerHTML = '<div class="tz-modal-card">'
      + '<h3>隔壁班来了一个正太</h3>'
      + '<p>选择效果：</p>'
      + '<label><input type="radio" name="ztMode" value="discard" checked> 弃对手指定区一张牌</label>'
      + '<div class="zt-discard-opts">'
      + '　对手 <select id="ztVictim">' + opts + '</select>'
      + '　区域 <select id="ztZone"><option value="hand">手牌区</option><option value="judge">判定区</option><option value="buff">Buff区</option></select>'
      + '</div>'
      + '<label><input type="radio" name="ztMode" value="attack"> 使一人对另一人打出伤害牌</label>'
      + '<div class="zt-attack-opts">'
      + '　出牌者 <select id="ztActor">' + opts + '</select>'
      + '　目标 <select id="ztVictim2">' + opts + '</select>'
      + '　伤害牌（出牌者手牌） <select id="ztCard"></select>'
      + '</div>'
      + '<div class="tz-modal-btns"><button type="button" class="tz-btn" id="ztCancel">取消</button>'
      + '<button type="button" class="tz-btn tz-btn-primary" id="ztOk">确定</button></div>'
      + '</div>';
    document.body.appendChild(box);

    // 出牌者变化时刷新其可选伤害牌
    function refreshCards() {
      var actorSeat = Number($('ztActor').value);
      var actor = (state.room.players || []).find(function (p) { return p.seat === actorSeat; });
      // 只能看到自己的手牌详情；他人手牌用占位（借刀由系统从对手手牌自动选，见后端兜底）
      var dmgIds = ['elbow', 'dingdongji', 'kaihe', 'tieshankao'];
      var sel = $('ztCard');
      if (actorSeat === state.room.you) {
        var hand = (state.room.me && state.room.me.hand) || [];
        var picks = hand.map(function (cid, i) { return { cid: cid, i: i }; })
          .filter(function (x) { return dmgIds.indexOf(x.cid) >= 0; });
        sel.innerHTML = picks.length
          ? picks.map(function (x) { return '<option value="' + x.i + '">' + esc(cardName(x.cid)) + '</option>'; }).join('')
          : '<option value="-1">（你没有伤害牌）</option>';
      } else {
        sel.innerHTML = '<option value="-1">（由对方自选伤害牌）</option>';
      }
    }
    refreshCards();
    $('ztActor').addEventListener('change', refreshCards);
    $('ztCancel').addEventListener('click', function () { box.remove(); });
    $('ztOk').addEventListener('click', function () {
      var mode = document.querySelector('input[name="ztMode"]:checked').value;
      var extra;
      if (mode === 'discard') {
        extra = { option: 'discard', victimSeat: Number($('ztVictim').value), zone: $('ztZone').value };
      } else {
        extra = { option: 'attack', actorSeat: Number($('ztActor').value), victimSeat: Number($('ztVictim2').value), cardIndex: Number($('ztCard').value) };
      }
      box.remove();
      doAction('play', Object.assign({ cardIndex: cardIndex, target: extra }, {}));
    });
  }

  /** 选定目标后打出伤害牌。 */
  async function playAtTarget(target) {
    if (!tztTargeting.active) return;
    var idx = tztTargeting.cardIndex;
    clearTargeting();
    await doAction('play', { cardIndex: idx, target: target });
  }

  async function doAction(action, extra) {
    try {
      var body = Object.assign({ action: action }, extra || {});
      var data = await api('/api/tzt/action', { method: 'POST', body: body });
      renderGame(data.room);
      if (action === 'extract') { msg('撤离成功，带回 ' + (data.loot || []).length + ' 张牌！', 'ok'); loadInventory(); }
      if (action === 'knockout') { msg('你被淘汰，' + (data.returned || []).length + ' 张牌退回仓库，其余留在场上', 'ok'); loadInventory(); }
      if (action === 'loot') { msg('舔包拿到 ' + ((data.looted && data.looted.taken) || []).length + ' 张牌', 'ok'); }
      if (action === 'play') {
        var minions = (data.played && data.played.minions) || null;
        if (minions && minions.killed > 0) msg('打掉 ' + minions.killed + ' 个整活镇小兵，它掉的「跑」已留在场上！', 'ok');
        if (data.room.me && !data.room.me.alive) { msg('你被小兵打倒了，部分牌已退回仓库', 'ok'); loadInventory(); }
      }
    } catch (e) { msg(e.message); }
  }

  /* ---------- 事件绑定 ---------- */
  $('tztClear').addEventListener('click', function () { state.loadout = []; saveLoadout(); });
  $('tztMatchBtn').addEventListener('click', doMatch);
  $('tztCancelMatch').addEventListener('click', cancelMatch);
  $('tztSkip').addEventListener('click', function () { doAction('skip'); });
  $('tztKnockout').addEventListener('click', function () { doAction('knockout'); });
  $('tztExtract').addEventListener('click', function () { doAction('extract'); });
  $('tztBackPrep').addEventListener('click', async function () { stopMatchPoll(); stopGameAnimation(); state.room = null; try { await loadInventory(); } catch (_e) {} show('tztPrep'); msg('', 'ok'); });
  $('tztLeave').addEventListener('click', async function () {
    if (!window.confirm('放弃本局将带不走任何牌，确定吗？')) return;
    try { await api('/api/tzt/leave', { method: 'POST', body: {} }); stopMatchPoll(); stopGameAnimation(); state.room = null; await loadInventory(); show('tztPrep'); msg('已放弃本局', 'ok'); }
    catch (e) { msg(e.message); }
  });

  /* ---------- 镇内 / 交易行 标签切换 ---------- */
  function switchTab(tab) {
    var town = tab === 'town', market = tab === 'market', shop = tab === 'shop';
    $('tztTownView').classList.toggle('is-hidden', !town);
    $('tztMarketView').classList.toggle('is-hidden', !market);
    $('tztShopView').classList.toggle('is-hidden', !shop);
    $('tztTabTown').classList.toggle('active', town);
    $('tztTabMarket').classList.toggle('active', market);
    $('tztTabShop').classList.toggle('active', shop);
    msg('', 'ok');
    if (market) refreshMarket();
    if (shop) refreshShop();
  }
  $('tztTabTown').addEventListener('click', function () { switchTab('town'); });
  $('tztTabMarket').addEventListener('click', function () { switchTab('market'); });
  $('tztTabShop').addEventListener('click', function () { switchTab('shop'); });

  /* ---------- 卡牌商店（云玩家小商店 / 每周限定）---------- */
  function shopCardHtml(item, kind, bought) {
    var info = state.market.cards[item.cardId] || {};
    var limitTxt = '', disabled = '';
    if (kind === 'weekly') {
      var left = Math.max(0, item.limit - bought);
      limitTxt = ' 本周 ' + left + '/' + item.limit;
      if (left <= 0) disabled = ' disabled';
    }
    if (state.market.shabi < item.price) disabled = ' disabled';
    var saleTag = (kind === 'weekly' && item.onSale) ? '<span class="shop-sale-tag">特价</span>' : '';
    var origTag = (kind === 'weekly' && item.onSale && item.originalPrice > item.price)
      ? '<s class="shop-orig">' + item.originalPrice + '</s>' : '';
    return '<div class="shop-card"><img src="' + cardImg(item.cardId) + '" alt="">'
      + '<div class="shop-card-body"><b>' + esc(cardName(item.cardId)) + '</b>' + saleTag
      + '<span class="shop-price">' + origTag + ' ' + item.price + ' 傻币</span>'
      + '<span class="shop-limit">' + limitTxt + '</span>'
      + '<button type="button" class="mkt-btn" data-kind="' + kind + '" data-card="' + esc(item.cardId) + '"' + disabled + '>购买</button>'
      + '</div></div>';
  }
  async function refreshShop() {
    try {
      var d = await api('/api/shop/cards');
      state.market.shabi = d.shabi;
      $('shopShabi').textContent = d.shabi;
      $('shopWeekKey').textContent = '本周 ' + d.weekKey;
      var bought = d.bought || {};
      $('shopCloudList').innerHTML = (d.goods.cloud || []).map(function (it) { return shopCardHtml(it, 'cloud', 0); }).join('');
      $('shopWeeklyList').innerHTML = (d.goods.weekly || []).map(function (it) { return shopCardHtml(it, 'weekly', bought[it.cardId] || 0); }).join('');
      Array.prototype.forEach.call(document.querySelectorAll('#tztShopView .shop-card button'), function (btn) {
        btn.addEventListener('click', function () { buyShop(btn.getAttribute('data-kind'), btn.getAttribute('data-card')); });
      });
    } catch (e) { msg(e.message); }
  }
  async function buyShop(kind, cardId) {
    try {
      var r = await api('/api/shop/buy-card', { method: 'POST', body: { kind: kind, cardId: cardId } });
      msg('购买成功：' + cardName(cardId) + ' 已进仓库，花费 ' + r.price + ' 傻币', 'ok');
      await loadInventory(); await refreshShop();
    } catch (e) { msg(e.message); }
  }

  /* ---------- 交易行（整活镇模式内）---------- */
  function renderMktInventory() {
    var grid = $('mktInventory');
    var ids = Object.keys(state.inventory).filter(function (id) { return state.inventory[id] > 0; }).sort();
    $('mktEmptyInv').classList.toggle('is-hidden', ids.length > 0);
    grid.innerHTML = ids.map(function (id) {
      var info = state.market.cards[id] || {};
      return '<div class="mkt-card"><img src="' + cardImg(id) + '" alt="' + esc(cardName(id)) + '">'
        + '<div class="mkt-card-body"><div class="mkt-card-name">' + esc(cardName(id)) + '</div>'
        + '<div class="mkt-card-own">持有 ×' + state.inventory[id] + '</div>'
        + '<div class="mkt-price-row"><span class="p-market">参考价 ' + (info.price || 0) + '</span>'
        + '<span class="p-cloud">云玩家 ' + ((info.cloudPrice || 0) - mktTax(info.cloudPrice || 0)) + '(税后)</span></div>'
        + '<div class="mkt-price-input"><span>售价</span><input type="number" min="1" max="99999" '
        + 'value="' + (info.price || 1) + '" data-price="' + esc(id) + '" aria-label="挂单单价"></div>'
        + '<div class="mkt-card-btns"><button type="button" class="mkt-btn" data-act="list" data-card="' + esc(id) + '">挂单1张</button>'
        + '<button type="button" class="mkt-btn mkt-btn-cloud" data-act="cloud" data-card="' + esc(id) + '">卖云玩家</button></div></div></div>';
    }).join('');
    Array.prototype.forEach.call(grid.querySelectorAll('button'), function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-card');
        if (btn.getAttribute('data-act') === 'list') {
          var input = grid.querySelector('input[data-price="' + id + '"]');
          mktList(id, input ? input.value : (state.market.cards[id] || {}).price);
        } else mktSellCloud(id);
      });
    });
  }

  function renderMktListings() {
    var box = $('mktListings'); var m = state.market;
    $('mktListingCount').textContent = m.listings.length;
    $('mktEmptyList').classList.toggle('is-hidden', m.listings.length > 0);
    box.innerHTML = m.listings.map(function (l) {
      var mine = Number(l.sellerId) === Number(m.myId);
      var total = Number(l.unitPrice) * Number(l.count);
      var pay = total + mktTax(total);
      var btn = mine
        ? '<button type="button" class="mkt-btn mkt-btn-ghost" data-act="cancel" data-id="' + l.id + '">撤单</button>'
        : '<button type="button" class="mkt-btn" data-act="buy" data-id="' + l.id + '" '
          + (m.shabi < pay ? 'disabled' : '') + ' title="货款' + total + ' + 税' + mktTax(total) + '">购买 ' + pay + ' 傻币</button>';
      return '<div class="mkt-listing"><img src="' + cardImg(l.cardId) + '" alt="">'
        + '<div class="mkt-listing-info"><b>' + esc(cardName(l.cardId)) + '</b> ×' + l.count
        + '　<span>卖家：' + esc(l.sellerName || l.sellerId) + '</span></div>'
        + '<span class="mkt-listing-price">单价 ' + l.unitPrice + '</span>' + btn + '</div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('button'), function (btn) {
      btn.addEventListener('click', function () {
        var id = Number(btn.getAttribute('data-id'));
        if (btn.getAttribute('data-act') === 'buy') mktBuy(id);
        else mktCancel(id);
      });
    });
  }

  async function refreshMarket() {
    try {
      var l = await api('/api/market/listings');
      var m = state.market;
      m.listings = l.listings || []; m.myId = l.myId;
      m.coins = l.coins; m.shabi = l.shabi;
      if (typeof l.taxRate === 'number') m.taxRate = l.taxRate;
      if (typeof l.exchangeRate === 'number') m.exchangeRate = l.exchangeRate;
      $('mktShabi').textContent = m.shabi;
      $('mktCoins').textContent = m.coins;
      $('mktExchangeCost').textContent = (Number($('mktExchangeAmount').value) || 1) * m.exchangeRate;
      // 仓库数据复用整活镇已加载的 inventory（同一份）
      renderMktInventory(); renderMktListings();
    } catch (e) { msg(e.message); }
  }

  async function mktList(cardId, unitPrice) {
    try {
      await api('/api/market/list', { method: 'POST', body: { cardId: cardId, count: 1, unitPrice: Number(unitPrice) } });
      msg('已按 ' + unitPrice + ' 傻币挂单 1 张，等玩家来买', 'ok');
      await loadInventory(); await refreshMarket();
    } catch (e) { msg(e.message); }
  }
  async function mktSellCloud(cardId) {
    try {
      var r = await api('/api/market/sell-cloud', { method: 'POST', body: { cardId: cardId, count: 1 } });
      msg('卖给云玩家：收购价 ' + r.gross + '，税 ' + r.tax + '，实收 ' + r.gained + ' 傻币', 'ok');
      await loadInventory(); await refreshMarket();
    } catch (e) { msg(e.message); }
  }
  async function mktBuy(listingId) {
    try {
      var r = await api('/api/market/buy', { method: 'POST', body: { listingId: listingId } });
      msg('购买成功：货款 ' + r.cost + ' + 税 ' + r.buyerTax + ' = 实付 ' + r.buyerPay + ' 傻币，卡牌已进仓库', 'ok');
      await loadInventory(); await refreshMarket();
    } catch (e) { msg(e.message); }
  }
  async function mktCancel(listingId) {
    if (!window.confirm('确定撤单？卡牌会退回你的仓库。')) return;
    try {
      await api('/api/market/cancel', { method: 'POST', body: { listingId: listingId } });
      msg('已撤单，卡牌已退回仓库', 'ok');
      await loadInventory(); await refreshMarket();
    } catch (e) { msg(e.message); }
  }

  $('mktRefresh').addEventListener('click', refreshMarket);
  $('mktRefresh2').addEventListener('click', refreshMarket);
  $('mktExchangeAmount').addEventListener('input', function () {
    $('mktExchangeCost').textContent = (Number(this.value) || 1) * state.market.exchangeRate;
  });
  $('mktExchangeBtn').addEventListener('click', async function () {
    var n = Number($('mktExchangeAmount').value);
    if (!n || n < 1) { msg('请输入要兑换的傻币数量'); return; }
    try {
      var r = await api('/api/market/exchange', { method: 'POST', body: { amount: n } });
      msg('兑换成功：消耗 ' + r.cost + ' 金币，获得 ' + r.amount + ' 傻币', 'ok');
      await refreshMarket();
    } catch (e) { msg(e.message); }
  });

  /* ---------- 云玩家新手教程（整活镇专属）---------- */
  var TUT_KEY = 'tzt.tutorial.done';
  var TUT_STEPS = [
    '哟，新来的？我是云玩家，整活镇的门道我门儿清。想在这儿全身而退？听我唠两句。',
    '第一招，<b>摸物资</b>。跳过回合能从公共牌堆捞 3 张；带个人牌堆的话，每回合开始还能白嫖 1 张。手牌就是你的命，摸就完事了。',
    '第二招，<b>干人</b>。打出攻击牌削对手，把他打没了他就「倒下」，剩下的牌留在场上变成包。这时候记得<b>舔包</b>，白捡 3 张，真香。',
    '第三招，<b>跑路</b>。打出 3 张「跑」就能撤离，手牌和牌堆全带回仓库。记住——活着出去，才算赢。',
    '记住口诀：<b>敲诈勒索，搞定就撤！</b> 整活镇讲究的就是一个全身而退。去吧，摸物资去！',
  ];
  var tutStep = 0;
  function tutDone() { try { return window.localStorage.getItem(TUT_KEY) === '1'; } catch (_e) { return false; } }
  function setTutDone() { try { window.localStorage.setItem(TUT_KEY, '1'); } catch (_e) {} }
  function openTutorial() {
    tutStep = 0;
    renderTutStep();
    $('tztTutorial').classList.remove('is-hidden');
  }
  function renderTutStep() {
    $('tztTutText').innerHTML = TUT_STEPS[tutStep];
    $('tztTutStep').textContent = '第 ' + (tutStep + 1) + ' / ' + TUT_STEPS.length + ' 步';
    $('tztTutNext').textContent = tutStep === TUT_STEPS.length - 1 ? '开摸！' : '下一步';
  }
  function closeTutorial() {
    $('tztTutorial').classList.add('is-hidden');
    setTutDone();
    msg('教程结束，去摸物资吧！', 'ok');
  }
  $('tztTutNext').addEventListener('click', function () {
    if (tutStep < TUT_STEPS.length - 1) { tutStep += 1; renderTutStep(); }
    else closeTutorial();
  });
  $('tztTutSkip').addEventListener('click', closeTutorial);
  // 整备页加一个「重看教程」入口
  var tutReplay = document.createElement('button');
  tutReplay.type = 'button';
  tutReplay.className = 'tzt-btn tzt-btn-ghost';
  tutReplay.textContent = '📖 云玩家课堂';
  tutReplay.addEventListener('click', openTutorial);
  document.querySelector('.tzt-create-row').appendChild(tutReplay);

  /* ---------- 初始化 ---------- */
  /* ---------- 角色选择（整活镇）---------- */
  var CHAR_DESC = {
    lururenjia: '路人甲：没技能，纯靠手牌硬刚。',
    kunkun: '坤坤：4 血 · 受伤时抽两张牌（ikun）。',
  };
  function renderCharSelect() {
    var kunUnlocked = state.unlockedCharacters.indexOf('kunkun') >= 0;
    // 未解锁则回退路人甲
    if (state.char === 'kunkun' && !kunUnlocked) state.char = 'lururenjia';
    $('tztCharLururenjia').classList.toggle('is-active', state.char === 'lururenjia');
    $('tztCharKunkun').classList.toggle('is-active', state.char === 'kunkun');
    $('tztCharKunkun').classList.toggle('is-locked', !kunUnlocked);
    $('tztCharKunkunLock').classList.toggle('is-hidden', kunUnlocked);
    $('tztCharKunkunImg').src = '/assets/characters/char-kunkun-portrait.png';
    $('tztCharDesc').textContent = CHAR_DESC[state.char] || '';
  }
  $('tztCharLururenjia').addEventListener('click', function () { state.char = 'lururenjia'; renderCharSelect(); });
  $('tztCharKunkun').addEventListener('click', function () {
    if (state.unlockedCharacters.indexOf('kunkun') < 0) { msg('坤坤尚未解锁，请去主界面商店或兑换码解锁', 'ok'); return; }
    state.char = 'kunkun'; renderCharSelect();
  });

  async function init() {
    if (!readToken()) { window.location.href = 'index.html'; return; }
    try {
      var me = await api('/api/me');
      $('tztUser').textContent = (me.user && me.user.username) || '';
      if (me.user && Array.isArray(me.user.unlockedCharacters) && me.user.unlockedCharacters.length) {
        state.unlockedCharacters = me.user.unlockedCharacters.slice();
      }
      renderCharSelect();
      // 加载交易行价目表（价格 / 云玩家收购价）
      try {
        var cd = await api('/api/market/cards');
        (cd.cards || []).forEach(function (c) { state.market.cards[c.id] = c; });
      } catch (_e) { /* 价目加载失败不影响镇内玩法 */ }
      await loadInventory();
      var st = await api('/api/tzt/state');
      if (st.room) applyRoom(st.room); else show('tztPrep');
      // 首次进入自动弹云玩家教程（已完成则不弹，可从「云玩家课堂」重看）
      if (!tutDone()) openTutorial();
    } catch (e) { msg(e.message); }
  }
  init();
})();
