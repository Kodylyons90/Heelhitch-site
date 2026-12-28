(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function load(video) {
    if (video.getAttribute('src') || video.querySelector('source')) return;
    var src = video.getAttribute('data-src');
    if (!src) return;
    video.src = src;
    video.load();
  }

  document.querySelectorAll('[data-hh-video]').forEach(function (wrap) {
    var video = wrap.querySelector('video');
    var sound = wrap.querySelector('[data-sound]');
    var play = wrap.querySelector('[data-play]');
    var hero = wrap.hasAttribute('data-hero');
    if (!video) return;

    if (!hero) {
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            load(video);
            io.disconnect();
          });
        }, { rootMargin: '280px 0px' });
        io.observe(wrap);
      } else {
        load(video);
      }
    } else if (!reduce) {
      video.muted = true;
      var start = video.play();
      if (start && start.catch) start.catch(function () {});
    }

    if (play) {
      play.addEventListener('click', function () {
        load(video);
        if (video.paused) {
          var started = video.play();
          if (started && started.catch) started.catch(function () {});
        } else {
          video.pause();
        }
      });
      video.addEventListener('play', function () { play.textContent = 'Pause'; });
      video.addEventListener('pause', function () { play.textContent = 'Play'; });
    }

    if (sound) {
      sound.addEventListener('click', function () {
        load(video);
        video.muted = !video.muted;
        sound.textContent = video.muted ? 'Tap for sound' : 'Mute';
        sound.setAttribute('aria-pressed', video.muted ? 'false' : 'true');
        if (video.paused) {
          var started = video.play();
          if (started && started.catch) started.catch(function () {});
        }
      });
    }
  });
})();
