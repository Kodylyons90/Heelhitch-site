(function () {
  'use strict';
  var form = document.getElementById('design-form');
  if (!form) return;

  var msg = document.getElementById('design-msg');
  var canvas = document.getElementById('design-canvas');
  var review = document.getElementById('design-review');
  var colorBox = document.getElementById('ds-colors');
  var colorId = document.getElementById('ds-color-id');
  var chosenHex = '#1C1C1C';

  function setMsg(text, bad) {
    if (!msg) return;
    msg.textContent = text;
    msg.classList.toggle('err', Boolean(bad));
  }

  fetch('/api/colors').then(function (r) { return r.json(); }).then(function (body) {
    var colors = (body && body.colors) || [];
    colors.forEach(function (color) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', 'false');
      btn.innerHTML = '<span class="swatch-chip" style="background:' + color.hex + '"></span>' + color.name;
      btn.addEventListener('click', function () {
        colorId.value = String(color.id);
        chosenHex = color.hex;
        Array.prototype.forEach.call(colorBox.querySelectorAll('button'), function (other) {
          other.setAttribute('aria-checked', other === btn ? 'true' : 'false');
        });
      });
      colorBox.appendChild(btn);
    });
    var other = document.createElement('button');
    other.type = 'button';
    other.className = 'swatch';
    other.setAttribute('role', 'radio');
    other.textContent = 'Other / match my color';
    other.addEventListener('click', function () {
      colorId.value = 'other';
      chosenHex = '#8A8175';
      Array.prototype.forEach.call(colorBox.querySelectorAll('button'), function (node) {
        node.setAttribute('aria-checked', node === other ? 'true' : 'false');
      });
    });
    colorBox.appendChild(other);
  }).catch(function () {});

  function applyDesignPrefill() {
    var raw = sessionStorage.getItem('hh-design-prefill');
    if (!raw) return;
    sessionStorage.removeItem('hh-design-prefill');
    var data;
    try { data = JSON.parse(raw); } catch (err) { return; }
    var map = {
      name: 'ds-name', email: 'ds-email', collarShape: 'ds-shape', collarDiameterMm: 'ds-diameter',
      collarThicknessMm: 'ds-thickness', slotWidthMm: 'ds-slot-w', slotDepthMm: 'ds-slot-d',
      shoeSize: 'ds-shoe', heelWidthMm: 'ds-heel', engravingText: 'ds-engrave', engraveDepthMm: 'ds-depth'
    };
    Object.keys(map).forEach(function (key) {
      var el = document.getElementById(map[key]);
      if (el && data[key]) el.value = data[key];
    });
    var section = document.getElementById('design-preview');
    if (section) section.scrollIntoView({ behavior: 'smooth' });
  }
  applyDesignPrefill();
  window.addEventListener('hh-prefill-design', applyDesignPrefill);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!colorId.value) {
      setMsg('Choose a color.', true);
      return;
    }
    var button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setMsg('Checking the measurements and saving the v4 design request…', false);
    var body = new FormData(form);
    fetch('/api/design', { method: 'POST', body: body }).then(function (r) {
      return r.json().then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
    }).then(function (res) {
      button.disabled = false;
      var data = res.data || {};
      if (res.status === 429) {
        setMsg('Please wait a few minutes and try again.', true);
        return;
      }
      if (!data.ok && data.error && !(data.issues || []).length) {
        var known = {
          missing: 'Add your name and email.',
          color: 'Choose a color.',
          engraving: 'Add engraving text or a logo image.',
          'file too large': 'That photo is too large.',
          'file type': 'Use a PNG, JPEG, or WebP photo.'
        };
        setMsg((known[data.error] || 'That request could not be saved. Check the measurements and try again.') + ' No file was made.', true);
        if (review) review.hidden = true;
        if (canvas) canvas.hidden = true;
        return;
      }
      if (!data.ok) {
        var issues = (data.issues || []).map(function (issue) { return issue.message; }).join(' ');
        if (data.blocked) {
          setMsg((issues || 'Your measurements were saved. A print file is not ready yet.') + ' Pending owner review. Not guaranteed to fit. This is a quote request, and no price is set.', false);
          if (review) review.hidden = !data.id;
        } else {
          setMsg((issues || 'That request could not be saved. Check the measurements and try again.') + ' No file was made. This is a quote request, and no price is set.', true);
          if (review) review.hidden = true;
        }
        if (canvas) canvas.hidden = true;
        return;
      }
      var flags = (data.flags || []).join(' ');
      setMsg('Preview ready. Pending owner review. Not guaranteed to fit. This is a quote request, and no price is set.' + (flags ? ' ' + flags : ''), false);
      if (review) review.hidden = false;
      return fetch('/api/design/preview?id=' + encodeURIComponent(data.id) + '&token=' + encodeURIComponent(data.previewToken))
        .then(function (r) { if (!r.ok) throw new Error('preview'); return r.arrayBuffer(); })
        .then(function (buffer) { showStl(buffer, data.colorHex || chosenHex); });
    }).catch(function () {
      button.disabled = false;
      setMsg('The preview could not be loaded. Your request may still be saved for owner review.', true);
    });
  });

  function showStl(buffer, hex) {
    if (!canvas) return;
    var mesh = parseStl(buffer);
    if (!mesh) {
      setMsg('The file was saved, but the preview could not read it.', true);
      return;
    }
    canvas.hidden = false;
    drawMesh(canvas, mesh, hex);
  }

  function parseStl(buffer) {
    var view = new DataView(buffer);
    if (buffer.byteLength >= 84) {
      var count = view.getUint32(80, true);
      if (84 + count * 50 === buffer.byteLength) {
        var positions = new Float32Array(count * 9);
        var normals = new Float32Array(count * 9);
        var offset = 84;
        for (var i = 0; i < count; i += 1) {
          var nx = view.getFloat32(offset, true);
          var ny = view.getFloat32(offset + 4, true);
          var nz = view.getFloat32(offset + 8, true);
          offset += 12;
          for (var v = 0; v < 3; v += 1) {
            var p = i * 9 + v * 3;
            positions[p] = view.getFloat32(offset, true);
            positions[p + 1] = view.getFloat32(offset + 4, true);
            positions[p + 2] = view.getFloat32(offset + 8, true);
            normals[p] = nx; normals[p + 1] = ny; normals[p + 2] = nz;
            offset += 12;
          }
          offset += 2;
        }
        return { positions: positions, normals: normals };
      }
    }
    return null;
  }

  function drawMesh(canvas, mesh, hex) {
    var gl = canvas.getContext('webgl');
    if (!gl) return;
    var vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, 'attribute vec3 p;attribute vec3 n;uniform mat4 m;uniform mat3 r;varying float l;void main(){vec3 nn=normalize(r*n);float key=max(dot(nn,normalize(vec3(0.35,0.8,0.5))),0.0);float fill=max(dot(nn,normalize(vec3(-0.55,0.15,0.7))),0.0);l=0.46+0.42*key+0.18*fill;gl_Position=m*vec4(p,1.0);}');
    gl.compileShader(vs);
    var fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, 'precision mediump float;uniform vec3 c;varying float l;void main(){gl_FragColor=vec4(c*l,1.0);}');
    gl.compileShader(fs);
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    var pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
    var pl = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(pl);
    gl.vertexAttribPointer(pl, 3, gl.FLOAT, false, 0, 0);
    var nb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, nb);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
    var nl = gl.getAttribLocation(prog, 'n');
    gl.enableVertexAttribArray(nl);
    gl.vertexAttribPointer(nl, 3, gl.FLOAT, false, 0, 0);

    var min = [Infinity, Infinity, Infinity];
    var max = [-Infinity, -Infinity, -Infinity];
    for (var i = 0; i < mesh.positions.length; i += 3) {
      for (var k = 0; k < 3; k += 1) {
        min[k] = Math.min(min[k], mesh.positions[i + k]);
        max[k] = Math.max(max[k], mesh.positions[i + k]);
      }
    }
    var center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    var span = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1;
    var yaw = 0.7;
    var pitch = 0.45;
    var color = hexToRgb(hex);
    var lum = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
    if (lum < 0.28) {
      color = color.map(function (channel) { return Math.min(1, channel * 1.7 + 0.16); });
    }

    function frame() {
      var aspect = canvas.width / canvas.height;
      var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      var rot = [cy, sy * sp, sy * cp, 0, cp, -sp, -sy, cy * sp, cy * cp];
      var scale = 1.6 / span;
      var m = new Float32Array(16);
      // column-major: rotate, then scale and center, with a simple perspective divide via w
      m[0] = rot[0] * scale / aspect; m[1] = rot[1] * scale; m[2] = rot[2] * 0.002; m[3] = 0;
      m[4] = rot[3] * scale / aspect; m[5] = rot[4] * scale; m[6] = rot[5] * 0.002; m[7] = 0;
      m[8] = rot[6] * scale / aspect; m[9] = rot[7] * scale; m[10] = rot[8] * 0.002; m[11] = 0;
      var tx = -(rot[0] * center[0] + rot[3] * center[1] + rot[6] * center[2]);
      var ty = -(rot[1] * center[0] + rot[4] * center[1] + rot[7] * center[2]);
      var tz = -(rot[2] * center[0] + rot[5] * center[1] + rot[8] * center[2]);
      m[12] = tx * scale / aspect; m[13] = ty * scale; m[14] = 0.6; m[15] = 1;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0.96, 0.94, 0.90, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'm'), false, m);
      gl.uniformMatrix3fv(gl.getUniformLocation(prog, 'r'), false, new Float32Array(rot));
      gl.uniform3f(gl.getUniformLocation(prog, 'c'), color[0], color[1], color[2]);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.positions.length / 3);
    }

    var dragging = false;
    var lastX = 0;
    var lastY = 0;
    canvas.onpointerdown = function (event) {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    };
    canvas.onpointermove = function (event) {
      if (!dragging) return;
      yaw += (event.clientX - lastX) * 0.01;
      pitch += (event.clientY - lastY) * 0.01;
      pitch = Math.max(-1.2, Math.min(1.2, pitch));
      lastX = event.clientX;
      lastY = event.clientY;
      frame();
    };
    canvas.onpointerup = function () { dragging = false; };
    frame();
  }

  function loadBaseModel() {
    if (!canvas) return;
    var section = document.getElementById('design-preview');
    var start = function () {
      fetch('/models/heelhitch_v4_assembly.stl').then(function (r) {
        if (!r.ok) throw new Error('stl');
        return r.arrayBuffer();
      }).then(function (buffer) {
        showStl(buffer, '#1C1C1C');
      }).catch(function () {});
    };
    if (section && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          io.disconnect();
          start();
        });
      }, { rootMargin: '240px 0px' });
      io.observe(section);
    } else {
      start();
    }
  }
  loadBaseModel();

  function hexToRgb(hex) {
    var safe = /^#[0-9A-Fa-f]{6}$/.test(hex || '') ? hex : '#1C1C1C';
    var n = parseInt(safe.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
})();
