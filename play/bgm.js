'use strict';
/**
 * 背景音乐（跨页面）：默认无音乐；玩家在设置页选择后写入 localStorage，
 * 所有引入本脚本的页面在用户首次交互后自动循环播放所选曲目。
 */
(function () {
  var KEY = 'cardgame.bgm';
  var VOL_KEY = 'cardgame.bgm.volume';
  var TRACKS = {
    mieba: '/assets/bgm/mieba.aac',
    pinhaoge: '/assets/bgm/pinhaoge.aac',
  };
  var audio = null;
  var current = '';

  function read() {
    try { return window.localStorage.getItem(KEY) || ''; } catch (_e) { return ''; }
  }
  function write(v) {
    try { window.localStorage.setItem(KEY, v); } catch (_e) { /* ignore */ }
  }
  function readVolume() {
    var v = 70;
    try { v = Number(window.localStorage.getItem(VOL_KEY) || 70); } catch (_e) { /* ignore */ }
    if (!isFinite(v) || v < 0 || v > 100) v = 70;
    return v / 100;
  }
  function writeVolume(v) {
    try { window.localStorage.setItem(VOL_KEY, String(v)); } catch (_e) { /* ignore */ }
    if (audio) audio.volume = Math.max(0, Math.min(100, Number(v) || 0)) / 100;
  }
  // 供设置面板调用
  window.BGMSetVolume = writeVolume;
  window.BGMGetVolume = function () { return Math.round(readVolume() * 100); };
  window.BGMSetTrack = function (v) { write(v); apply(v, true); };

  function apply(v, forcePlay) {
    current = v || '';
    if (!current || !TRACKS[current]) {
      if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
      return;
    }
    if (!audio) {
      audio = new Audio();
      audio.loop = true;
      audio.preload = 'auto';
      audio.setAttribute('hidden', '');
      audio.style.display = 'none';
      // 插入 DOM，确保浏览器正常预加载（部分环境对游离 audio 不发起请求）
      try { document.body.appendChild(audio); } catch (_e) { /* body 未就绪时忽略 */ }
    }
    if (audio.getAttribute('src') !== TRACKS[current]) {
      audio.src = TRACKS[current];
      audio.load();
    }
    audio.volume = readVolume();
    if (forcePlay) tryPlay();
  }

  function tryPlay() {
    if (!audio || !current) return;
    var p = audio.play();
    if (p && typeof p.catch === 'function') p.catch(function () { /* 等待用户交互 */ });
  }

  // 首次交互后启动（绕过浏览器自动播放限制）
  function onFirstInteraction() {
    tryPlay();
    document.removeEventListener('click', onFirstInteraction);
    document.removeEventListener('keydown', onFirstInteraction);
  }
  document.addEventListener('click', onFirstInteraction);
  document.addEventListener('keydown', onFirstInteraction);

  // 设置页 radio：初始化选中态 + 切换即时生效
  function bindRadios() {
    var radios = document.querySelectorAll('input[name="bgm"]');
    if (!radios.length) return;
    var saved = read();
    Array.prototype.forEach.call(radios, function (r) { r.checked = (r.value === saved); });
    apply(saved, false);
    Array.prototype.forEach.call(radios, function (r) {
      r.addEventListener('change', function () {
        if (!r.checked) return;
        write(r.value);
        apply(r.value, true);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindRadios);
  } else {
    bindRadios();
  }

  // 其它页面（无 radio）恢复选择并尝试播放（被浏览器拦截时等首次交互兜底）
  apply(read(), true);
})();
