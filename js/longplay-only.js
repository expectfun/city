/**
 * Posts fetched live from the longplay site (expectfun.github.io/longplay) may carry parts that belong
 * to longplay only. Mark anything with data-longplay-only in a post to keep it out of the City.
 * The blue/red pills (and the paragraph or list introducing them, right before) are dropped even unmarked:
 * the red one leads to the City, and here the reader is already in it. So is the # beside each section
 * heading, a link to share from longplay.
 * A post's contents (nav.toc: its own heading and a list of the sections' full titles) stays: its links scroll
 * the reader in place (#top, the page top on longplay, goes to the start of the post) instead of changing
 * the scene's address.
 */
(function () {
  'use strict';
  var style = document.createElement('style');
  style.textContent = 'nav.toc ol { list-style: none; padding-left: 0; } nav.toc li { margin-bottom: 0.35em; }';
  document.head.appendChild(style);

  window.dropLongplayOnly = function (root) {
    root.querySelectorAll('.pills').forEach(function (pills) {
      var intro = pills.previousElementSibling;
      if (intro && /^(P|UL)$/.test(intro.tagName) && /таблет|pill/i.test(intro.textContent)) intro.remove();
      pills.remove();
    });
    root.querySelectorAll('[data-longplay-only], .h-link').forEach(function (n) { n.remove(); });
    root.querySelectorAll('nav.toc a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = decodeURIComponent(a.getAttribute('href').slice(1));
        var to = id === 'top' ? root.firstElementChild : root.querySelector('[id="' + id.replace(/"/g, '') + '"]');
        if (!to) return;
        e.preventDefault();
        to.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  };
})();
