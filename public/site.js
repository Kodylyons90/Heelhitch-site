/* HeelHitch site behaviour: header state, scroll reveals, inquiry-type shortcuts. No dependencies. */
(function () {
  'use strict';
  var head = document.querySelector('.site-head');
  if (head) {
    var onScroll = function () { head.classList.toggle('scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }
  var els = document.querySelectorAll('.reveal');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('IntersectionObserver' in window) || reduce) {
    els.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
  }
  // Links like <a href="#pro-shops" data-inquiry="club-logo"> preselect the inquiry type.
  document.querySelectorAll('[data-inquiry]').forEach(function (a) {
    a.addEventListener('click', function () {
      var r = document.querySelector('input[name="inquiry_type"][value="' + a.getAttribute('data-inquiry') + '"]');
      if (r) r.checked = true;
    });
  });
})();
