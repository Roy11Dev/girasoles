// Ramo de girasoles hecho de letras: la geometría se ilumina en baja resolución
// y cada celda de 3x5 muestras se convierte en el carácter que mejor la dibuja.
const canvas = document.getElementById('flor');
const audio = document.getElementById('musica');
const VIEW_W = 650, VIEW_H = 985, BUILD = 14.2, PARTICLES = 7000;
const prueba = window.FLOR_PRUEBA;

/* ---------- música: suena al abrir si el navegador lo permite; si no, al primer toque ---------- */
let sonando = false;
const gestos = ['pointerup', 'touchend', 'click', 'keydown'];
const sonar = () => audio.play().then(() => {
  sonando = true;
  gestos.forEach(g => removeEventListener(g, sonar));
}).catch(() => {});
gestos.forEach(g => addEventListener(g, sonar));
sonar();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.pause(); else if (sonando) audio.play().catch(() => {});
});

/* ---------- shaders ---------- */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;
#define ENC(c) sqrt(clamp((c) * .25, 0., 1.))
#define DEC(c) ((c) * (c) * 4.)
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
`;
const VIEW = `
uniform mat3 uRot; uniform vec2 uScale; uniform float uT;
vec4 project(vec3 v) { float f = 2100. / (2100. - v.z); return vec4(v.x * uScale.x * f, -v.y * uScale.y * f, -v.z / 800., 1.); }
`;
const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;

const MESH_V = HEAD + VIEW + `
layout(location=0) in vec3 aP; layout(location=1) in float aBirth; layout(location=2) in vec3 aN; layout(location=3) in float aKind;
layout(location=4) in vec4 aC; layout(location=5) in vec2 aPart; layout(location=6) in float aStart; layout(location=7) in vec2 aUV;
uniform vec3 uCenter[9], uAxis[9], uDrift[11], uTie, uAlong; uniform float uDisc[9];
out vec3 vN; out vec4 vC; out vec2 vUV; out float vBirth; flat out int vKind;
vec3 spin(vec3 p, vec3 k, float a) { return p * cos(a) + cross(k, p) * sin(a) + k * dot(k, p) * (1. - cos(a)); }
void main() {
  vec3 p = aP / 32., n = aN; int id = int(aPart.x), mode = int(aPart.y);
  vBirth = aBirth / 1000.; float start = aStart / 1000.;
  if (mode == 1) {                                   // pétalo: nace cerrado sobre el disco y se abre
    float q = clamp((uT - start) / 1.7, 0., 1.), grow = 1. - pow(1. - clamp(q * 1.5, 0., 1.), 3.);
    float open = q * q * (3. - 2. * q); open += .10 * sin(3.14159 * open) * open;
    vec3 k = uAxis[id], d = p - uCenter[id]; float h = dot(d, k); vec3 flat_ = d - h * k;
    float r = max(length(flat_), 1e-3); vec3 dir = flat_ / r, hinge = normalize(cross(dir, k));
    float a = 1.45 * (1. - open), r0 = uDisc[id];
    a += .035 * sin(uT * 1.3 + float(id) * 2. + r * .02) * smoothstep(r0, r0 * 2.4, r) * q;
    vec3 base = uCenter[id] + dir * r0;
    p = base + spin((p - base) * grow, hinge, a); n = spin(n, hinge, a);
    vBirth = q > 0. ? start : 1e6;
  } else if (mode == 2) {                            // papel: llega desde fuera y envuelve el ramo
    float q = clamp((uT - start) / 1.3, 0., 1.); q = 1. - pow(1. - q, 3.);
    vec3 d = p - uTie, c = uAlong * dot(d, uAlong);
    p = uTie + c + (d - c) * (1. + .55 * (1. - q));
  } else if (mode == 3) {                            // pétalos que caen
    float f = float(id), t = max(uT - 10.5, 0.), s = smoothstep(0., 1.5, t - f * .35);
    vec3 axis = normalize(vec3(sin(f * 2.1), .6, cos(f * 1.7)));
    float a = t * (.35 + .05 * f);
    p = spin(p, axis, a) * s; n = spin(n, axis, a);
    vec3 c = uDrift[id];
    c.y = mod(c.y + t * (16. + 2. * f) + 640., 1280.) - 640.;
    c.x += 24. * (sin(t * .6 + f) - sin(f));
    p += c; vBirth = s > 0. ? 0. : 1e6;
  }
  vC = vec4(aC.rgb * 1.25, aC.a); vUV = aUV; vKind = int(aKind); vN = uRot * n;
  gl_Position = project(uRot * p);
}`;
const GOUT = `
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oE;`;
const MESH_F = HEAD + GOUT + `
in vec3 vN; in vec4 vC; in vec2 vUV; in float vBirth; flat in int vKind;
uniform float uT; uniform sampler2D uPaper, uNote;
void main() {
  float age = uT - vBirth - .28 * hash(floor(gl_FragCoord.xy / vec2(3., 5.)));   // aparece letra por letra
  if (age < 0.) discard;
  vec3 c = vC.rgb;
  if (vKind == 3) { vec4 t = texture(uPaper, vUV); if (t.a < .5) discard; c = t.rgb; }
  if (vKind == 11 && vN.z > 0.) {                    // la dedicatoria se escribe de izquierda a derecha
    vec3 t = texture(uNote, vUV).rgb; float line = vUV.y > .38 && vUV.x > .30 ? 1. : 0.;
    c = mix(c, t, smoothstep(0., .06, (uT - 13.5 - line * .8) / 1. - vUV.x));
  }
  vec3 n = normalize(vN); if (n.z < 0.) n = -n;
  oA = vec4(c / 1.25, float(vKind) / 255.); oN = vec4(n * .5 + .5, vC.a);
  oE = vec4(vKind == 1 ? 0. : (vKind == 11 ? .12 : .55) * exp(-age * 4.), 0., 0., 1.);
}`;
const DUST_V = HEAD + VIEW + `
layout(location=0) in vec3 aP; layout(location=1) in float aBirth; layout(location=3) in float aKind; layout(location=4) in vec4 aC; layout(location=6) in vec3 aSeed;
uniform float uDot; out vec3 vCol; flat out int vKind; out float vLight;
void main() {
  float life = 1.5 + aSeed.x, q = (uT - aBirth + life) / life;
  vKind = int(aKind); vCol = aC.rgb * 1.25; vLight = .25 + .9 * q * q;
  if (q <= 0. || q >= 1.) { gl_Position = vec4(3., 3., 0., 1.); gl_PointSize = 1.; return; }
  float e = pow(1. - q, 1.7), a = e * (2.4 + 2. * aSeed.y), c = cos(a), s = sin(a);
  vec3 p = aP / 32.; p.xz = mat2(c, s, -s, c) * p.xz * (1. + 1.6 * e);
  p += (aSeed - .5) * vec3(260., 420., 260.) * e; p.y += 330. * e;
  gl_Position = project(uRot * p); gl_PointSize = uDot;
}`;
const DUST_F = HEAD + GOUT + `
in vec3 vCol; flat in int vKind; in float vLight;
void main() { oA = vec4(vCol / 1.25, float(vKind) / 255.); oN = vec4(.5, .5, 1., 0.); oE = vec4(vLight, 0., 0., 1.); }`;

const FX_V = HEAD + VIEW + `
layout(location=0) in vec4 aSpot; layout(location=1) in vec3 aInfo; uniform float uK;
out vec2 vD; out float vLight, vStar, vArm;
void main() {
  vec2 q = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2. - 1.;
  vec3 p = aSpot.xyz; float light, half_; vStar = aInfo.x;
  if (vStar > .5) {
    light = pow(.5 + .5 * cos(uT * (.7 + .9 * aInfo.y) + 6.283 * aInfo.z), 7.) * smoothstep(11.5, 13.5, uT);
    vArm = aSpot.w * (.45 + .55 * light); half_ = vArm * 1.5; vLight = 3. * light;
  } else {
    float h = fract(uT * (.05 + .06 * aInfo.y) + aInfo.z);
    p.y -= 150. * (h - .3); p.x += 22. * sin(6.283 * (h + aInfo.z));
    vArm = aSpot.w * 1.2; half_ = vArm * 2.5; vLight = .75 * pow(sin(3.14159 * h), 1.5) * smoothstep(1., 5., uT);
  }
  half_ = max(half_, 2. / uK); vD = q * half_;
  vec4 c = project(uRot * p + vec3(0., 0., 14.)); c.xy += q * half_ * uScale; 
  gl_Position = vLight < .02 ? vec4(3., 3., 0., 1.) : c;
}`;
const FX_F = HEAD + `
in vec2 vD; in float vLight, vStar, vArm; uniform float uK; out vec4 o;
void main() {
  vec2 d = vD; float r = dot(d, d), s; vec3 c;
  if (vStar > .5) {
    float thin = max(1., .75 / uK), arm = .55 * vArm;
    s = exp(-pow(d.y / thin, 2.) - pow(d.x / arm, 2.)) + exp(-pow(d.x / thin, 2.) - pow(d.y / arm, 2.)) + .8 * exp(-r / 4.84);
    c = vec3(1., .933, .8);
  } else { float z = max(vArm, .75 / uK); s = exp(-r / (z * z)); c = vec3(1., .769, .376); }
  o = vec4(c * s * vLight * .25, 1.);
}`;

const SHADE_F = HEAD + `
uniform sampler2D uA, uN, uE, uZ, uFx, uMist; uniform vec2 uSize; uniform float uK, uT; out vec4 o;
const vec3 L = vec3(-.7197, -.5198, .4598), KEY = vec3(1., .9255, .8039);
const float STEP[10] = float[10](3., 6., 10., 15., 21., 28., 37., 48., 62., 78.);
float depth(vec2 px) { float d = texelFetch(uZ, ivec2(clamp(px, vec2(0.), uSize - 1.)), 0).r; return d > .9999 ? -200. : (.5 - d) * 1600.; }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec2 px = gl_FragCoord.xy;
  vec4 a = texelFetch(uA, at, 0); int kind = int(a.a * 255. + .5);
  vec2 pos = (px - uSize * .5) / uK * vec2(1., -1.);
  vec3 color;
  if (kind == 0) {
    vec2 m = (pos + vec2(285., 470.) - vec2(-400., -350.)) / vec2(1400., 1200.);
    m += .012 * vec2(sin(uT * .21 + m.y * 9.), cos(uT * .17 + m.x * 8.));
    vec3 s = texture(uMist, m).rgb; vec2 e = smoothstep(vec2(0.), vec2(.12), m) * smoothstep(vec2(0.), vec2(.12), 1. - m);
    color = s * s * e.x * e.y * smoothstep(.5, 8., uT);
    if (max(color.r, color.b) > .02) kind = 10;
  } else {
    vec4 nn = texelFetch(uN, at, 0); vec3 n = normalize(nn.xyz * 2. - 1.), albedo = a.rgb * 1.25;
    float z = depth(px), nook = nn.a, thin = kind == 1 ? 1. : kind == 3 ? .35 : kind == 5 ? .5 : kind == 6 ? .6 : 0.;
    float gloss = kind == 1 ? .14 : kind == 2 ? .1 : kind == 3 ? .05 : kind == 5 ? .16 : kind == 6 ? .1 : .22;
    float around = 0.;
    for (int i = 0; i < 12; i++) { float t = float(i) * 2.39996; around += max(depth(px + vec2(cos(t), sin(t)) * sqrt((float(i) + .5) / 12.) * 12. * uK), -160.); }
    nook *= 1. - .70 * smoothstep(0., 34., around / 12. - z);
    float dark = 0.;
    for (int i = 0; i < 10; i++) {
      float s = STEP[i], up = depth(px + vec2(L.x, -L.y) * s * uK) - z - L.z * s;
      if (up < 70.) dark = max(dark, clamp((up - 1.2) / (5. + .12 * s), 0., 1.));
    }
    float f = dot(n, L), lit = clamp((f + .12) / 1.12, 0., 1.) + .30 * thin * clamp(.35 - f, 0., 1.);
    vec2 q = (pos + vec2(35., 90.)) / vec2(330., 470.);
    if (kind == 11) { dark *= .35; nook = max(nook, .85); q *= .5; }
    float power = 1.34 * (.30 + .70 * exp(-.5 * pow(dot(q, q), 1.4))) * (1. - .78 * dark);
    float gleam = gloss * pow(clamp(dot(n, normalize(L + vec3(0., 0., 1.))), 0., 1.), 14.);
    vec3 light = lit * power * (.35 + .65 * nook) * KEY + .10 * nook * vec3(1., .839, .667)
      + .16 * nook * clamp(dot(n, normalize(vec3(.75, .15, .62))), 0., 1.) * vec3(.588, .667, .863);
    color = albedo * light + gleam * power * nook * KEY + albedo * texelFetch(uE, at, 0).r * 1.6;
  }
  vec3 fx = texelFetch(uFx, at, 0).rgb * 4.; color += fx;
  if (fx.r > .35) kind = fx.b / fx.r > .6 ? 9 : 8;
  o = vec4(ENC(color), float(kind) / 255.);
}`;

const BRIGHT_F = HEAD + `
uniform sampler2D uS; out vec4 o;
void main() {
  vec3 c = vec3(0.); ivec2 b = ivec2(gl_FragCoord.xy) * 4, m = textureSize(uS, 0) - 1;
  for (int i = 0; i < 16; i++) { vec3 s = texelFetch(uS, min(b + ivec2(i & 3, i >> 2), m), 0).rgb; c += min(DEC(s), 1.); }
  c /= 16.; float p = max(c.r, max(c.g, c.b));
  o = vec4(ENC(c * clamp((p - .42) / .58, 0., 1.)), 1.);
}`;
const BLUR_F = HEAD + `
uniform sampler2D uS; uniform vec2 uDir; uniform float uSigma; out vec4 o;
void main() {
  vec2 s = vec2(textureSize(uS, 0)); vec3 c = vec3(0.); float w = 0.;
  for (int i = -8; i <= 8; i++) { float x = float(i) / 3.2, g = exp(-.5 * x * x); vec3 t = texture(uS, (gl_FragCoord.xy + uDir * x * uSigma) / s).rgb; c += DEC(t) * g; w += g; }
  o = vec4(ENC(c / w), 1.);
}`;
const AVG_F = HEAD + `
uniform sampler2D uS, uB1, uB2; uniform vec2 uGrid; out vec4 o;
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy) * ivec2(3, 5); vec3 c = vec3(0.);
  for (int i = 0; i < 15; i++) c += DEC(texelFetch(uS, b + ivec2(i % 3, i / 3), 0).rgb);
  o = vec4(ENC(c / 15.), 1.);
}`;
const GLOW = `
uniform sampler2D uB1, uB2;
const vec3 LUMA = vec3(.30, .59, .11);
vec3 expose(vec3 c) {
  float g = dot(c, LUMA); c = max(g + (c - g) * 1.18, 0.) * 1.25;
  float p = max(max(c.r, max(c.g, c.b)), 1e-6), s = p > .75 ? 1. - .25 * exp(-(p - .75) / .25) : p;
  c *= s / p; return c + (s - c) * .6 * smoothstep(.85, 2.2, p);
}
vec3 glow(vec2 uv) { vec3 a = texture(uB1, uv).rgb, b = texture(uB2, uv).rgb; return max((DEC(a) * .30 + DEC(b) * .13) * vec3(1., .82, .56) - .003, 0.); }
`;
const CELL_F = HEAD + GLOW + `
uniform sampler2D uS, uAvg, uShape; uniform usampler2D uWords; uniform vec2 uGrid; uniform int uEdges;
layout(location=0) out vec4 oF; layout(location=1) out vec4 oB;
void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy), b = cell * ivec2(3, 5), last = ivec2(uGrid) - 1;
  vec3 s[15], add = .25 * glow(gl_FragCoord.xy / uGrid), color = vec3(0.); float l[15], lo = 1e6, hi = 0.; int kind = 0;
  for (int i = 0; i < 15; i++) {
    vec4 t = texelFetch(uS, b + ivec2(i % 3, 4 - i / 3), 0); s[i] = DEC(t.rgb) + add; color += s[i];
    l[i] = dot(s[i], LUMA); lo = min(lo, l[i]); hi = max(hi, l[i]); kind = max(kind, int(t.a * 255. + .5));
  }
  color /= 15.;
  int row = last.y - cell.y, len = int(texelFetch(uWords, ivec2(31, kind), 0).r);
  int code = int(texelFetch(uWords, ivec2((cell.x + 5 * row) % len, kind), 0).r);
  if (max(color.r, max(color.g, color.b)) < .03) code = 0;
  float level = max(dot(color, LUMA), 1e-4), around = 0.;
  for (int i = 0; i < 9; i++) { vec3 t = texelFetch(uAvg, clamp(cell + ivec2(i % 3 - 1, i / 3 - 1), ivec2(0), last), 0).rgb; around += dot(DEC(t) + add, LUMA); }
  vec3 front = expose(color * clamp(1. + .8 * (1. - around / 9. / level), .65, 1.5)), back = front * .62;
  if (kind != 11 && hi - lo > max(.07, .26 * hi)) {                // borde: el signo cuya forma más se parece
    float best = -1e6, mean = 0., wb = 0., wd = 0.; int pick = 0; vec3 bright = vec3(0.), dark = vec3(0.), plain = color;
    for (int i = 0; i < 15; i++) {
      l[i] = (l[i] - lo) / (hi - lo); mean += l[i] / 15.;
      float u = l[i] * l[i], v = (1. - l[i]) * (1. - l[i]); bright += s[i] * u; wb += u; dark += s[i] * v; wd += v;
    }
    for (int e = 0; e < uEdges; e++) {
      float m = 0.; for (int i = 0; i < 15; i++) m += (l[i] - mean) * texelFetch(uShape, ivec2(i, e), 0).r;
      if (m > best) { best = m; pick = e; }
    }
    if (kind != 9 || code == 0) code = pick + 1;
    bright /= wb; dark /= wd;
    front = expose(bright * 1.12); back = expose(dark + (plain - dark) * .35) * .62;
  }
  oF = vec4(front, float(code) / 255.); oB = vec4(back, kind == 11 ? 0. : 1.);
}`;
const FINAL_F = HEAD + GLOW + `
uniform sampler2D uF, uB, uAtlas, uS; uniform vec2 uGrid; uniform ivec2 uCell; uniform vec2 uOff; out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy - uOff), cell = p / uCell, in_ = p - cell * uCell;
  if (p.x < 0 || p.y < 0 || cell.x >= int(uGrid.x) || cell.y >= int(uGrid.y)) { o = vec4(0., 0., 0., 1.); return; }
  vec4 f = texelFetch(uF, cell, 0); int code = int(f.a * 255. + .5);
  float ink = texelFetch(uAtlas, ivec2(code * uCell.x + in_.x, uCell.y - 1 - in_.y), 0).r;
  vec4 b = texelFetch(uB, cell, 0); vec3 c = mix(b.rgb, f.rgb, ink);
  if (b.a < .5) {                                    // tarjeta: trazo fino para que la dedicatoria se lea
    vec2 q = (vec2(p) + .5) / vec2(uCell) * vec2(3., 5.) - .5, w = fract(q); ivec2 i = ivec2(floor(q)), m = textureSize(uS, 0) - 1;
    #define AT(x, y) DEC(texelFetch(uS, clamp(i + ivec2(x, y), ivec2(0), m), 0).rgb)
    c = expose(mix(mix(AT(0, 0), AT(1, 0), w.x), mix(AT(0, 1), AT(1, 1), w.x), w.y)) * (.86 + .14 * ink);
  }
  o = vec4(max(c, glow(vec2(p) / (uGrid * vec2(uCell)))), 1.);
}`;

/* ---------- utilidades WebGL ---------- */
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
const respaldo = () => {
  const img = new Image(); img.src = 'respaldo.png'; img.className = 'respaldo'; img.alt = 'Ramo de girasoles dibujado con letras';
  canvas.replaceWith(img);
};
function program(vs, fs) {
  const p = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
  return { p, u };
}
function texture(w, h, { inner = gl.RGBA8, format = gl.RGBA, type = gl.UNSIGNED_BYTE, filter = gl.NEAREST, data = null } = {}) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, data);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}
function target(w, h, colors, depth) {
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  colors.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers(colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  return { f, w, h };
}
const bindTo = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height); };
function use(prog, textures = {}) {
  gl.useProgram(prog.p); let unit = 0;
  for (const [name, t] of Object.entries(textures)) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(prog.u[name], unit++); }
  return prog.u;
}
const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
async function picture(url, filter) {
  const img = new Image(); img.src = url; await img.decode();
  const t = texture(1, 1, { filter }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return t;
}

async function main() {
  const [meta, bin] = await Promise.all([fetch('flor.json').then(r => r.json()), fetch('flor.bin').then(r => r.arrayBuffer())]);
  const paper = await picture('papel.webp', gl.LINEAR), mist = await picture('niebla.webp', gl.LINEAR), note = await picture('tarjeta.webp', gl.LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, paper); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  const P = {
    mesh: program(MESH_V, MESH_F), dust: program(DUST_V, DUST_F), fx: program(FX_V, FX_F), shade: program(FULL, SHADE_F),
    bright: program(FULL, BRIGHT_F), blur: program(FULL, BLUR_F), avg: program(FULL, AVG_F), cell: program(FULL, CELL_F), final: program(FULL, FINAL_F),
  };

  /* mallas */
  const index = [];
  for (let g = 0; g < meta.grids.length; g += 3) {
    const [first, rows, cols] = meta.grids.slice(g, g + 3);
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const i = first + r * cols + c; index.push(i, i + 1, i + cols, i + 1, i + cols + 1, i + cols); }
  }
  for (let g = 0; g < meta.fans.length; g += 2) for (let k = 0; k < meta.fans[g + 1]; k++) { const i = meta.fans[g] + 7 * k; for (let j = 0; j < 6; j++) index.push(i, i + 1 + j, i + 1 + (j + 1) % 6); }
  const buffer = (kind, data) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
  const attr = (loc, size, type, norm, stride, offset) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, stride, offset); };
  const meshVao = gl.createVertexArray(); gl.bindVertexArray(meshVao);
  buffer(gl.ARRAY_BUFFER, bin); buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index));
  attr(0, 3, gl.SHORT, false, 24, 0); attr(1, 1, gl.UNSIGNED_SHORT, false, 24, 6); attr(2, 3, gl.BYTE, true, 24, 8); attr(3, 1, gl.UNSIGNED_BYTE, false, 24, 11);
  attr(4, 4, gl.UNSIGNED_BYTE, true, 24, 12); attr(5, 2, gl.UNSIGNED_BYTE, false, 24, 16); attr(6, 1, gl.UNSIGNED_SHORT, false, 24, 18); attr(7, 2, gl.UNSIGNED_SHORT, true, 24, 20);

  /* letras que vuelan hasta su lugar */
  const view = new DataView(bin), dust = new DataView(new ArrayBuffer(PARTICLES * 28));
  for (let i = 0; i < PARTICLES;) {
    const v = Math.floor(Math.random() * meta.count) * 24, mode = view.getUint8(v + 17), kind = view.getUint8(v + 11);
    if (mode === 3 || (mode === 2 && view.getInt16(v + 2, true) < -8000)) continue;
    const o = i++ * 28;
    for (let k = 0; k < 6; k += 2) dust.setInt16(o + k, view.getInt16(v + k, true), true);
    dust.setFloat32(o + 8, mode === 1 ? view.getUint16(v + 18, true) / 1000 + .7 : view.getUint16(v + 6, true) / 1000 + .15, true);
    for (let k = 0; k < 3; k++) { dust.setUint8(o + 12 + k, mode === 2 ? [190, 174, 147][k] : view.getUint8(v + 12 + k)); dust.setFloat32(o + 16 + 4 * k, Math.random(), true); }
    dust.setUint8(o + 6, kind);
  }
  const dustVao = gl.createVertexArray(); gl.bindVertexArray(dustVao); buffer(gl.ARRAY_BUFFER, dust);
  attr(0, 3, gl.SHORT, false, 28, 0); attr(3, 1, gl.UNSIGNED_BYTE, false, 28, 6); attr(1, 1, gl.FLOAT, false, 28, 8); attr(4, 4, gl.UNSIGNED_BYTE, true, 28, 12); attr(6, 3, gl.FLOAT, false, 28, 16);

  /* destellos y polvo */
  const spots = [];
  for (const [list, star] of [[meta.sparkles, 1], [meta.motes, 0]]) for (let i = 0; i < list.length; i += 4) spots.push(...list.slice(i, i + 4), star, Math.random(), Math.random());
  const fxVao = gl.createVertexArray(), fxCount = spots.length / 7; gl.bindVertexArray(fxVao); buffer(gl.ARRAY_BUFFER, new Float32Array(spots));
  attr(0, 4, gl.FLOAT, false, 28, 0); attr(1, 3, gl.FLOAT, false, 28, 16); gl.vertexAttribDivisor(0, 1); gl.vertexAttribDivisor(1, 1);
  const emptyVao = gl.createVertexArray();

  use(P.mesh);
  for (const [name, list] of [['uCenter', meta.centers], ['uAxis', meta.axes], ['uDrift', meta.drift], ['uTie', meta.tie], ['uAlong', meta.along]]) gl.uniform3fv(P.mesh.u[name], list);
  gl.uniform1fv(P.mesh.u.uDisc, meta.discs);

  /* alfabeto: el índice 0 es el espacio, luego los signos de borde, luego el resto */
  const chars = [' ', ...meta.edge]; for (const c of meta.words.join('')) if (!chars.includes(c)) chars.push(c);
  const words = new Uint8Array(32 * 12);
  meta.words.forEach((w, k) => { [...w].forEach((c, i) => { words[k * 32 + i] = chars.indexOf(c); }); words[k * 32 + 31] = w.length; });
  const wordTex = texture(32, 12, { inner: gl.R8UI, format: gl.RED_INTEGER, data: words });
  const FONT = '"DejaVu Sans Mono", Menlo, Consolas, "Roboto Mono", "Courier New", monospace';
  function glyphs(cw, ch) {
    const draw = (w, h) => {
      const c = document.createElement('canvas'); c.width = w * chars.length; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, h); x.fillStyle = '#fff';
      x.font = `bold 100px ${FONT}`; const size = 100 * w / x.measureText('0').width;
      x.font = `bold ${size}px ${FONT}`; x.textBaseline = 'alphabetic';
      chars.forEach((g, i) => { x.save(); x.beginPath(); x.rect(i * w, 0, w, h); x.clip(); x.fillText(g, i * w, h * .5 + size * .32); x.restore(); });
      return x.getImageData(0, 0, c.width, h);
    };
    const small = draw(cw, ch), ink = new Uint8Array(small.width * ch); for (let i = 0; i < ink.length; i++) ink[i] = small.data[i * 4];
    const big = draw(30, 50), n = meta.edge.length, shape = new Float32Array(15 * n);
    for (let e = 0; e < n; e++) {
      const v = shape.subarray(e * 15, e * 15 + 15);
      for (let y = 0; y < 50; y++) for (let x = 0; x < 30; x++) v[Math.floor(y / 10) * 3 + Math.floor(x / 10)] += big.data[(y * big.width + (e + 1) * 30 + x) * 4];
      const mean = v.reduce((a, b) => a + b) / 15; let norm = 0;
      for (let i = 0; i < 15; i++) { v[i] -= mean; norm += v[i] * v[i]; }
      norm = Math.sqrt(norm) || 1; for (let i = 0; i < 15; i++) v[i] /= norm;
    }
    return { atlas: texture(small.width, ch, { inner: gl.R8, format: gl.RED, data: ink }), shape: texture(15, n, { inner: gl.R32F, format: gl.RED, type: gl.FLOAT, data: shape }) };
  }

  /* tamaños */
  let S = null, coarse = 0;
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 3), W = Math.max(1, Math.round(innerWidth * dpr)), H = Math.max(1, Math.round(innerHeight * dpr));
    if (S) { S.tex.forEach(t => gl.deleteTexture(t)); S.fbo.forEach(t => gl.deleteFramebuffer(t.f)); }
    canvas.width = W; canvas.height = H;
    const unit = Math.min(W / VIEW_W, H / VIEW_H), cw = Math.max(4, Math.round(unit * VIEW_W / 210)) + coarse, ch = Math.round(cw * 5 / 3);
    const cols = Math.ceil(W / cw), rows = Math.ceil(H / ch), w = cols * 3, h = rows * 5, k = unit * 3 / cw, ky = unit * 5 / ch;
    const lin = { filter: gl.LINEAR }, w4 = Math.ceil(w / 4), h4 = Math.ceil(h / 4), tex = [], fbo = [];
    const T = (...a) => { const t = texture(...a); tex.push(t); return t; }, F = (...a) => { const f = target(...a); fbo.push(f); return f; };
    const A = T(w, h), N = T(w, h), E = T(w, h), Z = T(w, h, { inner: gl.DEPTH_COMPONENT24, format: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT });
    const Fx = T(w, h), L = T(w, h), b0 = T(w4, h4, lin), b1 = T(w4, h4, lin), b2 = T(w4, h4, lin), tmp = T(w4, h4, lin), avg = T(cols, rows), cf = T(cols, rows), cb = T(cols, rows);
    const g = glyphs(cw, ch); tex.push(g.atlas, g.shape);
    S = { W, H, cw, ch, cols, rows, w, h, k, ky, tex, fbo, A, N, E, Z, Fx, L, b0, b1, b2, tmp, avg, cf, cb, ...g,
      off: [Math.floor((W - cols * cw) / 2), Math.floor((H - rows * ch) / 2)],
      fG: F(w, h, [A, N, E], Z), fFx: F(w, h, [Fx], Z), fL: F(w, h, [L]), f0: F(w4, h4, [b0]), f1: F(w4, h4, [b1]), f2: F(w4, h4, [b2]), fT: F(w4, h4, [tmp]), fAvg: F(cols, rows, [avg]), fC: F(cols, rows, [cf, cb]) };
  }
  resize();
  let pending = 0; addEventListener('resize', () => { clearTimeout(pending); pending = setTimeout(resize, 120); });

  /* giro con el dedo o el ratón */
  let yaw = -2 * Math.PI, pitch = 0, vy = 0, vp = 0, held = null, px = 0, py = 0, auto = 1, idle = 9, sway = 0;
  canvas.addEventListener('pointerdown', e => { if (held !== null) return; held = e.pointerId; canvas.setPointerCapture(held); px = e.clientX; py = e.clientY; vy = vp = 0; canvas.classList.add('girando'); });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== held) return;
    const f = 2 * Math.PI / Math.min(innerWidth, 700), dx = (e.clientX - px) * f, dy = (e.clientY - py) * f * .6;
    px = e.clientX; py = e.clientY; yaw += dx; pitch = Math.max(-1.35, Math.min(1.35, pitch + dy));
    vy = vy * .6 + dx * 60 * .4; vp = vp * .6 + dy * 60 * .4; idle = 0;
  });
  const release = e => { if (e.pointerId !== held) return; held = null; idle = 0; canvas.classList.remove('girando'); };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);

  /* cuadro */
  let T = 0, before = 0, slow = 0, frames = 0;
  function frame(now) {
    const gap = before ? (now - before) / 1000 : 0, dt = Math.min(gap, .05); before = now; T += dt;
    if (held === null) {
      idle += dt; yaw += vy * dt; pitch = Math.max(-1.35, Math.min(1.35, pitch + vp * dt)); vy *= Math.exp(-2.2 * dt); vp *= Math.exp(-3 * dt);
      if (idle > 3) pitch *= Math.exp(-.5 * dt);
    } else if (now - (frame.last || 0) > 0) { vy *= Math.exp(-8 * dt); vp *= Math.exp(-8 * dt); }
    auto += ((held === null && idle > 2.5 ? 1 : 0) - auto) * Math.min(1, dt * 2);
    if (T < BUILD) yaw += auto * dt * 4 * Math.PI / BUILD * (1 - T / BUILD);         // una vuelta completa mientras se arma
    else { sway += dt * auto; yaw += auto * dt * .20 * Math.cos(sway * .45); }        // luego se mece suavemente
    if (prueba) { T = prueba.t; yaw = prueba.yaw; pitch = prueba.pitch || 0; }
    render();
    if (gap < .2 && ++frames > 20 && coarse < 3) { slow = slow * .95 + gap * .05; if (frames > 80 && slow > .034) { coarse++; frames = 0; slow = 0; resize(); } }
    if (!prueba) requestAnimationFrame(frame);
  }
  function render() {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const rot = [cy, -sy * sp, -sy * cp, 0, cp, -sp, sy, cy * sp, cy * cp], scale = [2 * S.k / S.w, 2 * S.ky / S.h];
    const camera = u => { gl.uniformMatrix3fv(u.uRot, false, rot); gl.uniform2fv(u.uScale, scale); gl.uniform1f(u.uT, T); };
    let u;
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS);
    bindTo(S.fG); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    u = use(P.mesh, { uPaper: paper, uNote: note }); camera(u); gl.bindVertexArray(meshVao); gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0);
    if (T < BUILD + 1) { u = use(P.dust); camera(u); gl.uniform1f(u.uDot, 3); gl.bindVertexArray(dustVao); gl.drawArrays(gl.POINTS, 0, PARTICLES); }

    bindTo(S.fFx); gl.clear(gl.COLOR_BUFFER_BIT); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    u = use(P.fx); camera(u); gl.uniform1f(u.uK, S.k); gl.bindVertexArray(fxVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fxCount);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(emptyVao);

    bindTo(S.fL); u = use(P.shade, { uA: S.A, uN: S.N, uE: S.E, uZ: S.Z, uFx: S.Fx, uMist: mist }); gl.uniform2f(u.uSize, S.w, S.h); gl.uniform1f(u.uK, S.k); gl.uniform1f(u.uT, T); quad();
    bindTo(S.f0); use(P.bright, { uS: S.L }); quad();
    const blur = (from, to, sigma) => {
      bindTo(S.fT); u = use(P.blur, { uS: from }); gl.uniform1f(u.uSigma, sigma); gl.uniform2f(u.uDir, 1, 0); quad();
      bindTo(to); u = use(P.blur, { uS: S.tmp }); gl.uniform2f(u.uDir, 0, 1); quad();
    };
    blur(S.b0, S.f1, 4.5 * S.k); blur(S.b1, S.f2, 13 * S.k);
    bindTo(S.fAvg); use(P.avg, { uS: S.L }); quad();
    bindTo(S.fC); u = use(P.cell, { uS: S.L, uAvg: S.avg, uShape: S.shape, uWords: wordTex, uB1: S.b1, uB2: S.b2 }); gl.uniform2f(u.uGrid, S.cols, S.rows); gl.uniform1i(u.uEdges, meta.edge.length); quad();
    bindTo(null); u = use(P.final, { uF: S.cf, uB: S.cb, uAtlas: S.atlas, uS: S.L, uB1: S.b1, uB2: S.b2 }); gl.uniform2f(u.uGrid, S.cols, S.rows); gl.uniform2i(u.uCell, S.cw, S.ch); gl.uniform2f(u.uOff, ...S.off); quad();
  }
  requestAnimationFrame(frame);
}

if (!gl) respaldo();
else {
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  main().catch(e => { console.error(e); respaldo(); });
}
