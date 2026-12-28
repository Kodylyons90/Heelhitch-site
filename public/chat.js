(function () {
  'use strict';
  if (document.getElementById('hh-chat')) return;

  var root = document.createElement('div');
  root.id = 'hh-chat';
  root.innerHTML =
    '<button type="button" class="hh-chat-bubble" id="hh-chat-open" aria-expanded="false" aria-controls="hh-chat-panel">Chat</button>' +
    '<section class="hh-chat-panel" id="hh-chat-panel" hidden>' +
      '<header><strong>HeelHitch</strong><button type="button" id="hh-chat-close" aria-label="Close chat">Close</button></header>' +
      '<div class="hh-chat-log" id="hh-chat-log" role="log" aria-live="polite"></div>' +
      '<form id="hh-chat-form" class="hh-chat-form">' +
        '<label class="sr" for="hh-chat-input">Message</label>' +
        '<input id="hh-chat-input" maxlength="500" autocomplete="off" placeholder="Ask about pre-orders or a custom quote">' +
        '<button type="submit">Send</button>' +
      '</form>' +
      '<label class="hh-chat-file" id="hh-chat-file-label">Photo of a collar, logo, or reference <input id="hh-chat-file" type="file" accept="image/png,image/jpeg,image/webp"></label>' +
      '<form id="hh-chat-fallback" class="hh-chat-fallback" hidden>' +
        '<p>Leave your question and email. We will follow up.</p>' +
        '<label for="hh-chat-email">Email</label>' +
        '<input id="hh-chat-email" type="email" required autocomplete="email">' +
        '<label for="hh-chat-question">Question</label>' +
        '<textarea id="hh-chat-question" rows="3" required maxlength="1000"></textarea>' +
        '<button type="submit">Send</button>' +
        '<p class="hh-chat-note" id="hh-chat-fallback-msg" role="status"></p>' +
      '</form>' +
    '</section>';
  document.body.appendChild(root);

  var panel = document.getElementById('hh-chat-panel');
  var openBtn = document.getElementById('hh-chat-open');
  var log = document.getElementById('hh-chat-log');
  var form = document.getElementById('hh-chat-form');
  var input = document.getElementById('hh-chat-input');
  var fallback = document.getElementById('hh-chat-fallback');
  var sessionId = sessionStorage.getItem('hh-chat-session') || '';
  var ai = false;

  function add(role, text) {
    var p = document.createElement('p');
    p.className = 'hh-chat-' + role;
    p.textContent = text;
    log.appendChild(p);
    log.scrollTop = log.scrollHeight;
  }

  function showFallback() {
    form.hidden = true;
    fallback.hidden = false;
  }

  openBtn.addEventListener('click', function () {
    panel.hidden = false;
    openBtn.setAttribute('aria-expanded', 'true');
    if (!log.childElementCount) {
      add('bot', 'HeelHitch is launching in 2027. I can help with a pre-order or a custom quote request. I never take card details in chat.' + colorLine);
    }
    (ai ? input : document.getElementById('hh-chat-email')).focus();
  });
  document.getElementById('hh-chat-close').addEventListener('click', function () {
    panel.hidden = true;
    openBtn.setAttribute('aria-expanded', 'false');
    openBtn.focus();
  });

  var colorLine = '';
  fetch('/api/chat-status').then(function (r) { return r.json(); }).then(function (body) {
    ai = Boolean(body && body.ai);
    var colors = (body && body.colors) || [];
    colorLine = colors.length
      ? ' Colors offered right now: ' + colors.join(', ') + '. Other / match my color is a quote request.'
      : ' No stocked color is listed right now. A color match is a quote request.';
    if (!ai) {
      var note = fallback.querySelector('p');
      if (note) note.textContent = 'Leave your question and email. We will follow up.';
      var fileLabel = document.getElementById('hh-chat-file-label');
      if (fileLabel) fileLabel.hidden = true;
      showFallback();
    }
    if (log.childElementCount === 1 && log.firstChild) {
      log.firstChild.textContent = 'HeelHitch is launching in 2027. I can help with a pre-order or a custom quote request. I never take card details in chat.' + colorLine;
    }
  }).catch(function () { showFallback(); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = (input.value || '').trim();
    var fileInput = document.getElementById('hh-chat-file');
    var photo = fileInput && fileInput.files && fileInput.files[0];
    if (!text && !photo) return;
    input.value = '';
    add('you', photo ? text + ' (photo attached)' : text);
    var payload;
    var headers;
    if (photo) {
      payload = new FormData();
      payload.set('sessionId', sessionId);
      payload.set('message', text);
      payload.set('photo', photo);
      fileInput.value = '';
    } else {
      headers = { 'Content-Type': 'application/json' };
      payload = JSON.stringify({ sessionId: sessionId, message: text });
    }
    fetch('/api/chat', {
      method: 'POST',
      headers: headers,
      body: payload
    }).then(function (r) { return r.json().then(function (body) { return { ok: r.ok, status: r.status, body: body }; }); })
      .then(function (res) {
        if (res.body && res.body.sessionId) {
          sessionId = res.body.sessionId;
          sessionStorage.setItem('hh-chat-session', sessionId);
        }
        if (res.body && res.body.fallback) { showFallback(); return; }
        if (!res.ok) throw new Error('chat');
        add('bot', res.body.reply || 'Thanks.');
        if (res.body.prefill) {
          sessionStorage.setItem('hh-custom-prefill', JSON.stringify(res.body.prefill));
          window.dispatchEvent(new Event('hh-prefill-custom'));
          if (location.pathname !== '/') location.href = '/#custom';
        }
        if (res.body.designPrefill) {
          sessionStorage.setItem('hh-design-prefill', JSON.stringify(res.body.designPrefill));
          window.dispatchEvent(new Event('hh-prefill-design'));
          if (location.pathname !== '/') location.href = '/#design-preview';
        }
        if (res.body.checkoutUrl) {
          var a = document.createElement('a');
          a.href = res.body.checkoutUrl;
          a.textContent = 'Continue to pre-order checkout';
          a.className = 'hh-chat-link';
          log.appendChild(a);
        } else if (res.body.goCheckout) {
          var link = document.createElement('a');
          link.href = '/#preorder';
          link.textContent = 'Go to the pre-order form';
          link.className = 'hh-chat-link';
          log.appendChild(link);
        }
      }).catch(function () {
        add('bot', 'Sorry, that did not go through. You can leave your email and question instead.');
        showFallback();
      });
  });

  fallback.addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = document.getElementById('hh-chat-fallback-msg');
    fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: document.getElementById('hh-chat-email').value,
        question: document.getElementById('hh-chat-question').value
      })
    }).then(function (r) {
      if (!r.ok) throw new Error('contact');
      msg.textContent = 'Saved. We will follow up by email.';
      fallback.reset();
    }).catch(function () {
      msg.textContent = 'Sorry, that did not save. Please try again.';
    });
  });
})();
