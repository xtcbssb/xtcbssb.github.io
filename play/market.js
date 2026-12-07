'use strict';
/** 交易行页面逻辑：价目表 / 仓库挂单 / 卖云玩家 / 市场购买 / 撤单。 */
(function () {
  var TOKEN_KEY = 'cardgame.auth.token';
  var TUT_ASSET = '/assets/tutorial/';
  var $ = function (id) { return document.getElementById(id); };
  var state = { cards: {}, inventory: {}, listings: [], coins: 0, shabi: 0, exchangeRate: 2, myId: -1, taxRate: 0.1 };
  function tax(amount) { return Math.floor(Math.max(0, Math.trunc(amount)) * state.taxRate); }

  function readToken() { try { return window.localStorage.getItem(TOKEN_KEY); } catch (_e) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function msg(text, kind) { var n = $('mktMsg'); n.textContent = text || ''; n.style.color = kind === 'ok' ? 'var(--ok)' : 'var(--error)'; }
  function cardImg(id) { return TUT_ASSET + ((state.cards[id] && state.cards[id].image) || ''); }
  function cardName(id) { return (state.cards[id] && state.cards[id].name) || id; }

  async function api(url, options) {
    var opt = options || {}; var headers = Object.assign({}, opt.headers || {});
    var token = readToken();
    if (token) {
      headers.Authorization = 'Bearer ' + token;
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

  function renderInventory() {
    var grid = $('mktInventory'); var ids = Object.keys(state.inventory).filter(function (id) { return state.inventory[id] > 0; }).sort();
    $('mktEmptyInv').classList.toggle('is-hidden', ids.length > 0);
    grid.innerHTML = ids.map(function (id) {
      var info = state.cards[id] || {};
      return '<div class="mkt-card"><img src="' + cardImg(id) + '" alt="' + esc(cardName(id)) + '">'
        + '<div class="mkt-card-body"><div class="mkt-card-name">' + esc(cardName(id)) + '</div>'
        + '<div class="mkt-card-own">持有 ×' + state.inventory[id] + '</div>'
        + '<div class="mkt-price-row"><span class="p-market">参考价 ' + (info.price || 0) + '</span>'
        + '<span class="p-cloud">云玩家 ' + ((info.cloudPrice || 0) - tax(info.cloudPrice || 0)) + '(税后)</span></div>'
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
          doList(id, input ? input.value : (state.cards[id] || {}).price);
        } else doSellCloud(id);
      });
    });
  }

  function renderListings() {
    var box = $('mktListings');
    $('mktListingCount').textContent = state.listings.length;
    $('mktEmptyList').classList.toggle('is-hidden', state.listings.length > 0);
    box.innerHTML = state.listings.map(function (l) {
      var mine = Number(l.sellerId) === Number(state.myId);
      var total = Number(l.unitPrice) * Number(l.count);
      var pay = total + tax(total); // 买家实付 = 货款 + 10% 税
      var btn = mine
        ? '<button type="button" class="mkt-btn mkt-btn-ghost" data-act="cancel" data-id="' + l.id + '">撤单</button>'
        : '<button type="button" class="mkt-btn" data-act="buy" data-id="' + l.id + '" '
          + (state.shabi < pay ? 'disabled' : '') + ' title="货款' + total + ' + 税' + tax(total) + '">购买 ' + pay + ' 傻币</button>';
      return '<div class="mkt-listing"><img src="' + cardImg(l.cardId) + '" alt="">'
        + '<div class="mkt-listing-info"><b>' + esc(cardName(l.cardId)) + '</b> ×' + l.count
        + '　<span>卖家：' + esc(l.sellerName || l.sellerId) + '</span></div>'
        + '<span class="mkt-listing-price">单价 ' + l.unitPrice + '</span>' + btn + '</div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('button'), function (btn) {
      btn.addEventListener('click', function () {
        var id = Number(btn.getAttribute('data-id'));
        if (btn.getAttribute('data-act') === 'buy') doBuy(id);
        else doCancel(id);
      });
    });
  }

  async function refresh() {
    try {
      var l = await api('/api/market/listings');
      state.listings = l.listings || []; state.myId = l.myId;
      state.coins = l.coins; state.shabi = l.shabi;
      if (typeof l.taxRate === 'number') state.taxRate = l.taxRate;
      if (typeof l.exchangeRate === 'number') state.exchangeRate = l.exchangeRate;
      $('mktShabi').textContent = state.shabi;
      $('mktCoins').textContent = state.coins;
      $('mktExchangeCost').textContent = (Number($('mktExchangeAmount').value) || 1) * state.exchangeRate;
      var inv = await api('/api/tzt/inventory');
      state.inventory = inv.inventory || {};
      renderInventory(); renderListings();
    } catch (e) { msg(e.message); }
  }

  async function doList(cardId, unitPrice) {
    try {
      await api('/api/market/list', { method: 'POST', body: { cardId: cardId, count: 1, unitPrice: Number(unitPrice) } });
      msg('已按 ' + unitPrice + ' 傻币挂单 1 张，等玩家来买', 'ok');
      await refresh();
    } catch (e) { msg(e.message); }
  }
  async function doSellCloud(cardId) {
    try {
      var r = await api('/api/market/sell-cloud', { method: 'POST', body: { cardId: cardId, count: 1 } });
      msg('卖给云玩家：收购价 ' + r.gross + '，税 ' + r.tax + '，实收 ' + r.gained + ' 傻币', 'ok');
      await refresh();
    } catch (e) { msg(e.message); }
  }
  async function doBuy(listingId) {
    try {
      var r = await api('/api/market/buy', { method: 'POST', body: { listingId: listingId } });
      msg('购买成功：货款 ' + r.cost + ' + 税 ' + r.buyerTax + ' = 实付 ' + r.buyerPay + ' 傻币，卡牌已进仓库', 'ok');
      await refresh();
    } catch (e) { msg(e.message); }
  }
  async function doCancel(listingId) {
    if (!window.confirm('确定撤单？卡牌会退回你的仓库。')) return;
    try { await api('/api/market/cancel', { method: 'POST', body: { listingId: listingId } }); msg('已撤单，卡牌已退回仓库', 'ok'); await refresh(); }
    catch (e) { msg(e.message); }
  }

  $('mktRefresh').addEventListener('click', refresh);
  $('mktRefresh2').addEventListener('click', refresh);
  $('mktExchangeAmount').addEventListener('input', function () {
    $('mktExchangeCost').textContent = (Number(this.value) || 1) * state.exchangeRate;
  });
  $('mktExchangeBtn').addEventListener('click', async function () {
    var n = Number($('mktExchangeAmount').value);
    if (!n || n < 1) { msg('请输入要兑换的傻币数量'); return; }
    try {
      var r = await api('/api/market/exchange', { method: 'POST', body: { amount: n } });
      msg('兑换成功：消耗 ' + r.cost + ' 金币，获得 ' + r.amount + ' 傻币', 'ok');
      await refresh();
    } catch (e) { msg(e.message); }
  });

  async function init() {
    if (!readToken()) { window.location.href = 'index.html'; return; }
    try {
      var me = await api('/api/me');
      $('mktUser').textContent = (me.user && me.user.username) || '';
      var cd = await api('/api/market/cards');
      (cd.cards || []).forEach(function (c) { state.cards[c.id] = c; });
      await refresh();
    } catch (e) { msg(e.message); }
  }
  init();
})();
