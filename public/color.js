(function () {
  'use strict';

  var chosen = {
    pre: { id: '', name: '', hex: '#1C1C1C' },
    cu: { id: '', name: '', hex: '#1C1C1C' }
  };
  var sourceImage = null;
  var catalog = [];

  function hexToRgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function safeHex(hex) {
    return /^#[0-9A-Fa-f]{6}$/.test(hex || '') ? hex.toUpperCase() : '#1C1C1C';
  }

  function tintCanvas(canvas, hex) {
    if (!canvas || !sourceImage) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#e7e4de';
    ctx.fillRect(0, 0, w, h);
    var scale = Math.min(w / sourceImage.width, h / sourceImage.height);
    var dw = sourceImage.width * scale;
    var dh = sourceImage.height * scale;
    ctx.drawImage(sourceImage, (w - dw) / 2, (h - dh) / 2, dw, dh);
    var img = ctx.getImageData(0, 0, w, h);
    var data = img.data;
    var target = hexToRgb(safeHex(hex));
    for (var i = 0; i < data.length; i += 4) {
      var r = data[i], g = data[i + 1], b = data[i + 2];
      var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (lum >= 145) continue;
      var t = Math.max(0, Math.min(1, (lum - 11) / (140 - 11)));
      var shade = 0.55 + 0.7 * t;
      data[i] = Math.max(0, Math.min(255, target.r * shade));
      data[i + 1] = Math.max(0, Math.min(255, target.g * shade));
      data[i + 2] = Math.max(0, Math.min(255, target.b * shade));
    }
    ctx.putImageData(img, 0, 0);
    canvas.hidden = false;
  }

  function applyTint(hex) {
    tintCanvas(document.getElementById('hero-tint'), hex);
    tintCanvas(document.getElementById('color-preview'), hex);
    var media = document.querySelector('.hero-media picture');
    if (media && document.getElementById('hero-tint')) media.style.opacity = '0';
  }

  function setOther(isOther, prefix) {
    var box = document.getElementById(prefix + '-match');
    if (box) box.hidden = !isOther;
  }

  function matchHex(group) {
    var typed = (document.getElementById(group === 'cu' ? 'cu-match-hex' : 'pre-match-hex') || {}).value || '';
    if (/^#?[0-9A-Fa-f]{6}$/.test(typed)) return typed.charAt(0) === '#' ? typed.toUpperCase() : '#' + typed.toUpperCase();
    return '#8A8175';
  }

  function choose(color, group) {
    chosen[group] = color;
    document.querySelectorAll('.swatch').forEach(function (btn) {
      if (btn.getAttribute('data-group') !== group) return;
      var on = btn.getAttribute('data-id') === String(color.id);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    if (group === 'cu') {
      var hidden = document.getElementById('cu-color-id');
      if (hidden) hidden.value = String(color.id);
      setOther(color.id === 'other', 'cu');
    }
    if (group === 'pre') setOther(color.id === 'other', 'pre');
    applyTint(color.id === 'other' ? matchHex(group) : color.hex);
    window.dispatchEvent(new CustomEvent('hh-color', { detail: { group: group, color: color } }));
  }

  function render(targetId, group, colors) {
    var root = document.getElementById(targetId);
    if (!root) return;
    root.innerHTML = '';
    colors.forEach(function (color) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.setAttribute('data-group', group);
      btn.setAttribute('data-id', String(color.id));
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', 'false');
      var chip = document.createElement('span');
      chip.className = 'swatch-chip';
      chip.style.background = safeHex(color.hex);
      btn.appendChild(chip);
      btn.appendChild(document.createTextNode(color.name));
      btn.addEventListener('click', function () { choose(color, group); });
      root.appendChild(btn);
    });
    var other = document.createElement('button');
    other.type = 'button';
    other.className = 'swatch';
    other.setAttribute('data-group', group);
    other.setAttribute('data-id', 'other');
    other.setAttribute('role', 'radio');
    other.setAttribute('aria-checked', 'false');
    other.textContent = 'Other / match my color';
    other.addEventListener('click', function () {
      choose({ id: 'other', name: 'Other / match my color', hex: '' }, group);
    });
    root.appendChild(other);
  }

  function loadImage() {
    var img = new Image();
    img.onload = function () {
      sourceImage = img;
      if (chosen.pre.hex) applyTint(chosen.pre.id === 'other' ? matchHex('pre') : chosen.pre.hex);
    };
    img.src = '/img/v4/iso_front.jpg';
  }

  function selectDefault(group) {
    if (catalog[0]) choose(catalog[0], group);
  }

  window.HHColor = {
    current: function (group) { return chosen[group || 'pre']; },
    selectByName: function (name, group) {
      var wanted = String(name || '').trim().toLowerCase();
      if (!wanted) return false;
      if (wanted === 'other' || wanted === 'other / match my color') {
        choose({ id: 'other', name: 'Other / match my color', hex: '' }, group || 'cu');
        return true;
      }
      var found = catalog.filter(function (color) { return color.name.toLowerCase() === wanted; })[0];
      if (!found) return false;
      choose(found, group || 'cu');
      return true;
    },
    reset: function (group) { selectDefault(group || 'cu'); }
  };

  fetch('/api/colors').then(function (r) { return r.json(); }).then(function (body) {
    catalog = (body && body.colors) || [];
    render('pre-colors', 'pre', catalog);
    render('cu-colors', 'cu', catalog);
    selectDefault('pre');
    selectDefault('cu');
    loadImage();
  }).catch(function () { loadImage(); });

  ['pre-match-hex', 'cu-match-hex'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', function () {
      var group = id.indexOf('cu') === 0 ? 'cu' : 'pre';
      if (chosen[group].id === 'other') choose(chosen[group], group);
    });
  });
})();
