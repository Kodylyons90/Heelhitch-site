(function () {
  'use strict';
  var MSG = {
    waitlist: "You're on the list. We'll email you about the 2027 launch.",
    'logo-inquiry': "Thanks. We got your request and will reply by email.",
    custom: "Thanks. We saved your quote request and will follow up with a quote.",
    error: "Sorry, that didn't go through. Please try again in a minute."
  };

  function formKey(form) {
    return form.getAttribute('data-hh-form') || '';
  }

  function msgEl(form) {
    if (formKey(form) === 'waitlist') return document.getElementById('wl-msg');
    return form.querySelector('.form-msg');
  }

  function wire(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var out = msgEl(form);
      var btn = form.querySelector('button[type=submit]');
      var honey = form.querySelector('[name="bot-field"]');
      if (honey && honey.value) return;
      if (out) { out.classList.remove('err'); out.textContent = 'Sending…'; }
      if (btn) btn.disabled = true;
      var send;
      if (form.getAttribute('data-hh-form') === 'custom') {
        send = fetch(form.action, { method: 'POST', body: new FormData(form) });
      } else {
        var data = {};
        new FormData(form).forEach(function (v, k) { data[k] = v; });
        send = fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
      }
      send.then(function (r) {
        return r.json().then(function (body) { return { ok: r.ok, status: r.status, body: body }; });
      }).then(function (res) {
        if (res.status === 429) throw new Error('slow');
        if (!res.ok) throw new Error('bad');
        if (out) out.textContent = MSG[formKey(form)] || 'Thanks.';
        form.reset();
        if (formKey(form) === 'custom' && window.HHColor && window.HHColor.reset) {
          window.HHColor.reset('cu');
        }
      }).catch(function (err) {
        if (out) {
          out.classList.add('err');
          out.textContent = err && err.message === 'slow'
            ? 'Please wait a few minutes and try again.'
            : MSG.error;
        }
      }).then(function () { if (btn) btn.disabled = false; });
    });
  }

  document.querySelectorAll('form[data-hh-form]').forEach(wire);

  function money(cents) {
    return '$' + (cents / 100).toFixed(2);
  }

  var qty = document.getElementById('pre-qty');
  var total = document.getElementById('pre-total');
  var preForm = document.getElementById('preorder-form');
  var preBtn = document.getElementById('pre-btn');
  var preMsg = document.getElementById('pre-msg');

  function refreshTotal() {
    if (!qty || !total) return;
    var n = Number(qty.value) || 1;
    var sum = n * 2999 + 799;
    total.textContent = n + (n === 1 ? ' unit' : ' units') + ' · ' + money(n * 2999) + ' (reg. ' + money(n * 3499) + ') + $7.99 shipping · ' + money(sum) + ' total';
  }
  if (qty) qty.addEventListener('change', refreshTotal);
  refreshTotal();

  var checkoutOpen = false;
  function currentColor() {
    return window.HHColor && window.HHColor.current ? window.HHColor.current('pre') : { id: '' };
  }
  function setCheckoutState(available) {
    checkoutOpen = Boolean(available);
    if (!preBtn) return;
    var color = currentColor();
    if (color.id === 'other') {
      preBtn.disabled = false;
      preBtn.textContent = 'Request a color quote';
      if (total) total.textContent = 'Other / match my color is a quote request. No payment is taken.';
      return;
    }
    refreshTotal();
    if (available) {
      preBtn.disabled = false;
      preBtn.textContent = 'Pre-order · ships in 2027';
    } else {
      preBtn.disabled = true;
      preBtn.textContent = 'Launching 2027';
      if (preMsg) preMsg.textContent = 'Launching 2027. Pre-order checkout opens once payments are set up. The waitlist is open in the meantime.';
    }
  }
  window.addEventListener('hh-color', function (event) {
    if (event.detail && event.detail.group && event.detail.group !== 'pre') return;
    setCheckoutState(checkoutOpen);
  });

  if (preForm) {
    fetch('/api/checkout-status').then(function (r) { return r.json(); }).then(function (body) {
      setCheckoutState(Boolean(body && body.available));
    }).catch(function () { setCheckoutState(false); });

    preForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var color = currentColor();
      if (!color.id) {
        if (preMsg) { preMsg.classList.add('err'); preMsg.textContent = 'Choose a color.'; }
        return;
      }
      if (color.id === 'other') {
        var match = new FormData();
        match.set('name', (document.getElementById('pre-match-name') || {}).value || '');
        match.set('email', (document.getElementById('pre-match-email') || {}).value || '');
        match.set('quantity', String(Number(qty && qty.value) || 1));
        match.set('match_name', (document.getElementById('pre-match-color') || {}).value || '');
        match.set('match_hex', (document.getElementById('pre-match-hex') || {}).value || '');
        match.set('source', 'preorder');
        var photo = document.getElementById('pre-match-photo');
        if (photo && photo.files && photo.files[0]) match.set('photo', photo.files[0]);
        if (preBtn) preBtn.disabled = true;
        if (preMsg) { preMsg.classList.remove('err'); preMsg.textContent = 'Sending quote request…'; }
        fetch('/api/color-match', { method: 'POST', body: match }).then(function (r) {
          return r.json().then(function (body) { return { ok: r.ok, body: body }; });
        }).then(function (res) {
          if (!res.ok) throw new Error('match');
          if (preMsg) preMsg.textContent = 'Saved. Other / match my color is a quote request, and we will follow up with a quote.';
        }).catch(function () {
          if (preMsg) { preMsg.classList.add('err'); preMsg.textContent = 'Add your name, email, and a color name, hex code, or photo.'; }
        }).then(function () { if (preBtn) preBtn.disabled = false; });
        return;
      }
      if (!preBtn || preBtn.disabled) return;
      preBtn.disabled = true;
      if (preMsg) { preMsg.classList.remove('err'); preMsg.textContent = 'Opening checkout…'; }
      fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: Number(qty && qty.value) || 1, colorId: color.id })
      }).then(function (r) { return r.json().then(function (body) { return { ok: r.ok, body: body }; }); })
        .then(function (res) {
          if (res.body && res.body.url) {
            window.location.href = res.body.url;
            return;
          }
          if (res.body && res.body.openingSoon) {
            setCheckoutState(false);
            return;
          }
          throw new Error('checkout');
        }).catch(function () {
          preBtn.disabled = false;
          if (preMsg) { preMsg.classList.add('err'); preMsg.textContent = 'Checkout could not start. Please try again.'; }
        });
    });
  }

  function applyPrefill() {
    var raw = sessionStorage.getItem('hh-custom-prefill');
    if (!raw) return;
    sessionStorage.removeItem('hh-custom-prefill');
    var data;
    try { data = JSON.parse(raw); } catch (err) { return; }
    var map = {
      name: 'cu-name', email: 'cu-email', phone: 'cu-phone', quantity: 'cu-qty',
      engraving_text: 'cu-engrave', color_preference: 'cu-color', needed_by: 'cu-date', notes: 'cu-notes'
    };
    Object.keys(map).forEach(function (key) {
      var el = document.getElementById(map[key]);
      if (el && data[key]) el.value = data[key];
    });
    if (data.color_preference && window.HHColor && window.HHColor.selectByName) {
      window.HHColor.selectByName(data.color_preference, 'cu');
    }
    var section = document.getElementById('custom');
    if (section) section.scrollIntoView({ behavior: 'smooth' });
  }
  applyPrefill();
  window.addEventListener('hh-prefill-custom', applyPrefill);
})();
