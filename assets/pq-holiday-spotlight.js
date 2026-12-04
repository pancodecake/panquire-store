// Orthographic view of a vertical cone. Integrate scattering along the camera's
// depth axis, between the front and back intersections with each circular slice.
const fragment = `
precision highp float;
uniform vec2 size;
uniform vec2 foot;
uniform vec2 halfWheelbase;
uniform float spread;
uniform float opening;
uniform float intensity;

float shadowFalloff(vec2 offset, vec2 radius) {
  vec2 distance = offset / radius;
  return exp(-dot(distance, distance));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size.y;
  float height = foot.y;
  float t = (p.y + 0.085) / (height + 0.085);
  float radius = max(0.001, spread * t);
  float x = p.x - foot.x;
  float chord = sqrt(max(0.0, radius * radius - x * x));
  float depth = 0.0;
  for (int i = 0; i < 16; ++i) {
    float z = chord * ((float(i) + 0.5) / 8.0 - 1.0);
    float r = length(vec2(x, z)) / radius;
    depth += exp(-2.4 * r * r) * (1.0 - smoothstep(0.64, 1.0, r));
  }
  float reach = opening * 1.16;
  float front = 1.0 - smoothstep(reach - 0.16, reach, t);
  float shaft = depth * chord / (8.0 * spread) / (0.26 + t * t);
  // A circular beam meets the horizontal floor as a foreshortened ellipse.
  vec2 floorUV = (p - foot) / (spread * vec2(1.0, 0.39));
  float arrival = smoothstep(0.78, 1.0, opening);
  float distanceOnFloor = length(floorUV) / mix(0.32, 1.0, arrival);
  float pool = (1.0 - smoothstep(0.48, 1.08, distanceOnFloor))
    * exp(-0.48 * distanceOnFloor * distanceOnFloor) * arrival;
  // Soften the cast shadow under the frame and tighten it at the tire contacts.
  vec2 wheelOffset = halfWheelbase / (spread * vec2(1.0, 0.39));
  vec2 wheelAxis = normalize(wheelOffset);
  vec2 frameOffset = vec2(dot(floorUV, wheelAxis), dot(floorUV, vec2(-wheelAxis.y, wheelAxis.x)));
  float frameShadow = shadowFalloff(frameOffset, vec2(length(wheelOffset) * 0.82 + 0.16, 0.25));
  float frontContact = shadowFalloff(floorUV - wheelOffset, vec2(0.15, 0.19));
  float rearContact = shadowFalloff(floorUV + wheelOffset, vec2(0.13, 0.16));
  pool *= (1.0 - 0.45 * frameShadow) * (1.0 - 0.64 * max(frontContact, rearContact));
  float nearRim = sqrt(max(0.0, 1.0 - floorUV.x * floorUV.x));
  shaft *= front * (1.0 - smoothstep(nearRim - 0.5, nearRim, floorUV.y));
  float air = 1.0 - exp(-intensity * opening * 0.52 * shaft);
  float ground = 1.0 - exp(-intensity * opening * 1.9 * pool);
  const vec3 amberBeam = vec3(0.96, 0.68, 0.44);
  const vec3 amberFloor = vec3(0.86, 0.60, 0.43);
  vec3 color = amberBeam * air + amberFloor * ground * (1.0 - air);
  gl_FragColor = vec4(color, air + ground * (1.0 - air));
}`;

function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, 'attribute vec2 point; void main(){ gl_Position = vec4(point, 0., 1.); }'],
    [gl.FRAGMENT_SHADER, fragment],
  ];
  for (const [type, source] of shaders) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const point = gl.getAttribLocation(program, 'point');
  gl.enableVertexAttribArray(point);
  gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
  const uniform = Object.fromEntries(['size', 'foot', 'halfWheelbase', 'spread', 'opening', 'intensity']
    .map(name => [name, gl.getUniformLocation(program, name)]));
  gl.uniform1f(uniform.intensity, 0.88);
  return {
    draw(stage, bike, opening, [rearX, rearY, frontX, frontY]) {
      const scale = Math.min(0.85, 1400 / Math.max(stage.width, stage.height));
      const w = Math.max(1, Math.round(stage.width * scale));
      const h = Math.max(1, Math.round(stage.height * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(uniform.size, w, h);
      const dx = bike.width / stage.width * w / h;
      const dy = bike.height / stage.height;
      gl.uniform2f(uniform.foot, (bike.left - stage.left) / stage.width * w / h + dx * (rearX + frontX) / 2,
        (bike.top - stage.top) / stage.height + dy * (rearY + frontY) / 2);
      gl.uniform2f(uniform.halfWheelbase, dx * (frontX - rearX) / 2, dy * (frontY - rearY) / 2);
      gl.uniform1f(uniform.spread, bike.width * 0.61 / stage.height);
      gl.uniform1f(uniform.opening, opening);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    clear() { gl.clear(gl.COLOR_BUFFER_BIT); },
    dispose() { gl.deleteBuffer(buffer); gl.deleteProgram(program); },
  };
}

class HolidaySpotlight extends HTMLElement {
  connectedCallback() {
    const stage = this.parentElement;
    const canvas = this.querySelector('canvas');
    const bikes = [...stage.querySelectorAll('.pq-holiday__bike')];
    const events = new AbortController();
    const listen = (el, type, fn) => el.addEventListener(type, fn, { signal: events.signal });
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const desktop = matchMedia('(min-width: 990px)');
    const centerBike = stage.querySelector('.pq-holiday__model--t-03 .pq-holiday__bike');
    let renderer, active, wanted, hovered, focused, pressed, frame, last;
    let available = true, visible = false, progress = 0;
    const schedule = () => {
      if (visible && available && !frame && (wanted || active)) frame = requestAnimationFrame(draw);
    };
    function select() {
      wanted = pressed || hovered || focused;
      schedule();
    }
    function reset() {
      cancelAnimationFrame(frame);
      frame = last = progress = 0;
      active?.style.removeProperty('--pq-bike-light');
      active = null;
      renderer?.clear();
    }
    function draw(time) {
      frame = 0;
      renderer ??= createRenderer(canvas);
      if (!renderer) { available = false; return; }
      active ||= wanted;
      const opening = active === wanted;
      const dt = last ? Math.min(time - last, 64) : 16;
      last = time;
      progress = reduced.matches ? Number(opening) :
        Math.max(0, Math.min(1, progress + dt * (opening ? 1 / 650 : -1 / 320)));
      if (!progress) { reset(); schedule(); return; }
      const ease = progress * progress * (3 - 2 * progress);
      const bounds = stage.getBoundingClientRect();
      const bike = active.getBoundingClientRect();
      if (bounds.height && bounds.width && bike.width) {
        const wheelContacts = active === centerBike && desktop.matches
          ? [0.44, 0.76, 0.41, 0.97]
          : contacts.get(active);
        renderer.draw(bounds, bike, ease, wheelContacts);
        const arrival = (bike.top + bike.height * 0.3 - bounds.top) / (bike.bottom - bounds.top || 1);
        const illumination = Math.max(0, Math.min(1, (ease - arrival) / Math.max(0.02, 1 - arrival)));
        active.style.setProperty('--pq-bike-light', String(1 + 0.18 * illumination));
      }
      if (progress < 1 || !opening) schedule();
      else last = 0;
    }
    // Rear and front ground contacts in each photograph's normalized coordinates.
    // The front-facing T-03 hides its rear wheel behind the front tire.
    const contacts = new Map();
    for (const bike of bikes) {
      const model = bike.closest('.pq-holiday__model').classList;
      contacts.set(bike, model.contains('pq-holiday__model--t-01') ? [0.11, 0.57, 0.63, 0.93] :
        model.contains('pq-holiday__model--t-02') ? [0.83, 0.60, 0.20, 0.89] : [0.42, 0.76, 0.40, 0.96]);
      listen(bike, 'pointerenter', e => { if (e.pointerType !== 'touch') { hovered = bike; select(); } });
      listen(bike, 'pointerleave', () => { if (hovered === bike) hovered = null; select(); });
      listen(bike, 'pointerdown', e => { if (e.pointerType === 'touch') { pressed = bike; select(); } });
      const release = () => { if (pressed === bike) pressed = null; select(); };
      listen(bike, 'pointerup', release);
      listen(bike, 'pointercancel', release);
      listen(bike, 'focus', () => { if (bike.matches(':focus-visible')) focused = bike; select(); });
      listen(bike, 'blur', () => { focused = null; select(); });
    }
    const resize = new ResizeObserver(schedule);
    [stage, ...bikes].forEach(el => resize.observe(el));
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule(); else reset();
    });
    observer.observe(stage);
    listen(reduced, 'change', schedule);
    listen(canvas, 'webglcontextlost', e => {
      e.preventDefault(); renderer = null; available = false; reset();
    });
    listen(canvas, 'webglcontextrestored', () => { available = true; schedule(); });
    this.cleanup = () => {
      events.abort(); observer.disconnect(); resize.disconnect(); reset(); renderer?.dispose();
    };
  }
  disconnectedCallback() { this.cleanup?.(); }
}

if (!customElements.get('pq-holiday-spotlight')) customElements.define('pq-holiday-spotlight', HolidaySpotlight);
