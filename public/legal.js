(function () {
  var buttons = document.querySelectorAll('[data-set-lang]');
  function chosen() {
    var query = new URLSearchParams(location.search).get('lang');
    if (query === 'ko' || query === 'en') return query;
    try {
      var saved = sessionStorage.getItem('boardlog-legal-lang');
      if (saved === 'ko' || saved === 'en') return saved;
    } catch (err) {
      /* A blocked session store still follows the device language. */
    }
    return (navigator.language || 'ko').toLowerCase().indexOf('en') === 0 ? 'en' : 'ko';
  }
  function apply(lang) {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-lang]').forEach(function (node) {
      node.hidden = node.getAttribute('data-lang') !== lang;
    });
    buttons.forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-set-lang') === lang ? 'true' : 'false');
    });
    try {
      sessionStorage.setItem('boardlog-legal-lang', lang);
    } catch (err) {
      /* The visible language still changes for this page. */
    }
  }
  buttons.forEach(function (button) {
    button.addEventListener('click', function () {
      apply(button.getAttribute('data-set-lang'));
    });
  });
  apply(chosen());
})();
