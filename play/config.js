/* 三国傻网页版统一配置：独立页面（整活镇 / 交易行）共用。 */
(function () {
  var DEFAULT_BACKEND = 'https://sanguosha-backend.app.workbuddy.host';
  var DEFAULT_SHARE_CODE = 'RESH73FFX4';
  var urlParam = '';
  try {
    var m = window.location.search.match(/[?&]backend=([^&]+)/);
    if (m) urlParam = decodeURIComponent(m[1]);
  } catch (_e) { /* 忽略 */ }
  window.SGS_CONFIG = {
    BACKEND_URL: urlParam || DEFAULT_BACKEND || '',
    SHARE_CODE: DEFAULT_SHARE_CODE,
  };
})();
