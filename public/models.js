// Gráficos 3D: formas suaves, contorno de desenho animado, personagens e cenários (arte própria).
(function () {
  'use strict';
  const { ITEMS } = window.DATA;
  const TAU = Math.PI * 2;
  let gl = null, U = null, meshes = null, bound = null, ink = 0;

  // ---------- matemática ----------
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const tr = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const ry = a => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]);
  const rx = a => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]);
  const rz = a => new Float32Array([Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const sc = (x, y, z) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
  const cache = {};
  const rgb = h => cache[h] || (cache[h] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
  let tinted = null; // variações de cor de um mesmo modelo
  const tint = h => (tinted = h ? rgb(h) : null);
  const color = h => (tinted ? rgb(h).map((v, i) => Math.min(1, v * (0.25 + 1.05 * tinted[i]))) : rgb(h));

  // ---------- malhas (diâmetro/altura 1, centradas) ----------
  // superfície de revolução: perfil = lista de [raio, y, normalR, normalY]
  function lathe(profile, seg) {
    const v = [], p = (q, a) => [q[0] * Math.cos(a), q[1], q[0] * Math.sin(a), q[2] * Math.cos(a), q[3], q[2] * Math.sin(a)];
    for (let i = 0; i < profile.length - 1; i++) for (let s = 0; s < seg; s++) {
      const a = s / seg * TAU, b = (s + 1) / seg * TAU, A = profile[i], B = profile[i + 1];
      v.push(...p(A, a), ...p(B, a), ...p(B, b), ...p(A, a), ...p(B, b), ...p(A, b));
    }
    return v;
  }
  const sphere = (seg, rings) => lathe(Array.from({ length: rings + 1 }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / rings; return [Math.cos(a) / 2, Math.sin(a) / 2, Math.cos(a), Math.sin(a)]; }), seg);
  function cube() {
    const v = [];
    for (const n of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const i = n.findIndex(q => q), a = (i + 1) % 3, b = (i + 2) % 3, flip = n[i] < 0;
      for (const [s, t] of flip ? [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]] : [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0]; q[i] = n[i] / 2; q[a] = s / 2; q[b] = t / 2; v.push(...q, ...n); }
    }
    return v;
  }

  // ruído suave em 3D para deformar pedras e copas
  const h3 = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
  function noise3(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = v => v * v * (3 - 2 * v), u = f(x - i), v = f(y - j), w = f(z - k), L = (a, b, t) => a + (b - a) * t;
    return L(L(L(h3(i, j, k), h3(i + 1, j, k), u), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w) - .5;
  }
  function lumpy(seg, rings, amp, freq, seed) {
    const rad = d => .5 * (1 + amp * noise3(d[0] * freq + seed, d[1] * freq, d[2] * freq) * 2 + amp * .5 * noise3(d[0] * freq * 2.6, d[1] * freq * 2.6 + seed, d[2] * freq * 2.6) * 2);
    const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const base = sphere(seg, rings), out = [];
    for (let q = 0; q < base.length; q += 6) {
      const d = unit([base[q + 3], base[q + 4], base[q + 5]]), r = rad(d), e = .04;
      const t1 = unit(Math.abs(d[1]) < .99 ? [-d[2], 0, d[0]] : [1, 0, 0]), t2 = [d[1] * t1[2] - d[2] * t1[1], d[2] * t1[0] - d[0] * t1[2], d[0] * t1[1] - d[1] * t1[0]];
      const at = t => { const v = unit([d[0] + t[0] * e, d[1] + t[1] * e, d[2] + t[2] * e]), k = rad(v); return [v[0] * k - d[0] * r, v[1] * k - d[1] * r, v[2] * k - d[2] * r]; };
      const a = at(t1), b = at(t2);
      let n = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
      if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) n = [-n[0], -n[1], -n[2]];
      out.push(d[0] * r, d[1] * r, d[2] * r, ...n);
    }
    return out;
  }
  // moita de capim: folhas curvas que afinam
  function tuft() {
    const v = [];
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, lean = .18 + (i % 4) * .11, h = .6 + (i * .37 % 1) * .4, cx = Math.cos(a), cz = Math.sin(a), px = -cz * .05, pz = cx * .05;
      const p = [0, .5, 1].map(t => { const r = .06 + lean * t * t; return [cx * r, h * t * (1 - .15 * t), cz * r, 1 - t * .85]; });
      for (let k = 0; k < 2; k++) {
        const A = p[k], B = p[k + 1], n = [cx * .35, .9, cz * .35];
        const l = q => [q[0] - px * q[3], q[1], q[2] - pz * q[3], ...n], r = q => [q[0] + px * q[3], q[1], q[2] + pz * q[3], ...n];
        v.push(...l(A), ...r(A), ...r(B), ...l(A), ...r(B), ...l(B));
      }
    }
    return v;
  }
  // saia de pinheiro irregular
  function pineSkirt() {
    const seg = 22, v = [], ring = (r, y, jag) => Array.from({ length: seg }, (_, i) => { const a = i / seg * TAU, k = 1 + (i % 2 ? jag : -jag) + noise3(i * 1.7, y * 9, r * 5) * jag; return [Math.cos(a) * r * k, y - (i % 2 ? jag * .28 : 0), Math.sin(a) * r * k, Math.cos(a) * .8, .6, Math.sin(a) * .8]; });
    const rows = [ring(.5, -.5, .16), ring(.3, -.14, .09), ring(.14, .22, .04), ring(.001, .5, 0)];
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) { const n = (i + 1) % seg, A = rows[j], B = rows[j + 1]; v.push(...A[i], ...B[i], ...B[n], ...A[i], ...B[n], ...A[n]); }
    return v;
  }

  function init(ctx) {
    gl = ctx;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, `attribute vec3 a,n; uniform mat4 vp,m; uniform mediump float grow; varying vec3 vn,wp,op; varying float dep;
      void main(){ vec3 s2=vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz));
      vn=normalize(mat3(m)*(n/s2)); op=a*sqrt(s2); vec4 w=m*vec4(a,1.); w.xyz+=vn*grow; wp=w.xyz; gl_Position=vp*w; dep=gl_Position.w; }`));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision mediump float; uniform vec3 col,fog,eye; uniform float glow,alpha,grow,mode,time; uniform vec3 col2; uniform vec2 half_; varying vec3 vn,wp,op; varying float dep;
      float hs(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*4375.55); }
      float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ return vnoise(p)*.55+vnoise(p*2.7)*.3+vnoise(p*7.1)*.15; }
      void main(){ vec3 N=normalize(vn), L=normalize(vec3(.45,.85,.35)), V=normalize(eye-wp);
      float d=max(dot(N,L),0.), band=smoothstep(.0,.2,d)*.35+smoothstep(.45,.65,d)*.3;
      vec3 amb=mix(vec3(.34,.27,.38),vec3(.62,.68,.8),N.y*.5+.5);
      float spec=pow(max(dot(reflect(-L,N),V),0.),24.)*.22, rim=pow(1.-max(dot(N,V),0.),3.)*.28;
      float mott=sin(op.x*17.+sin(op.z*11.))*sin(op.y*19.+sin(op.x*13.))*sin(op.z*15.+sin(op.y*9.));
      vec3 base=col*(1.+mott*.11*(1.-glow)); float a2=alpha;
      if(mode>.5){
        vec2 p=wp.xz;
        if(mode<1.5){ float n=fbm(p*.22), g=fbm(p*1.7); base=mix(col,col2,smoothstep(.38,.66,n))*(.9+g*.22); }
        else if(mode<2.5){ vec2 c=floor(p*.8+vec2(0.,mod(floor(p.x*.8),2.)*.5)), f=fract(p*.8+vec2(0.,mod(floor(p.x*.8),2.)*.5));
          float edge=min(min(f.x,1.-f.x),min(f.y,1.-f.y)); base=mix(col2*.8,col*(.88+hs(c)*.26),smoothstep(.02,.1,edge))*(.94+fbm(p*3.)*.14); }
        else {
          vec2 q=abs(op.xz)-half_+1.1; float d2=length(max(q,0.))+min(max(q.x,q.y),0.)-1.1+(fbm(p*.9)-.5)*1.1;
          if(d2>0.) discard;
          if(mode<3.5){ float w1=fbm(p*.7+vec2(time*.35,time*.18)), w2=fbm(p*1.3-vec2(time*.22,time*.4));
            float line=pow(1.-abs(w1-w2),14.), foam=smoothstep(-.5,-.08,d2+sin(time*2.+p.x*2.+p.y*2.)*.07);
            base=mix(col,col2,smoothstep(-2.2,-.1,d2))+line*.34+foam*.5; a2=.93; }
          else if(mode<4.5){ float n=fbm(p*.9+vec2(time*.12,-time*.09)); base=mix(col2,col,smoothstep(.35,.62,n))+pow(n,5.)*1.3;
            base=mix(base,vec3(.16,.05,.03),smoothstep(-.35,-.02,d2)); }
          else base=col*(.85+fbm(p*2.5)*.3);
        }
      }
      vec3 c=mode>2.5&&mode<4.5 ? base : base*(amb+vec3(d*.62)*vec3(1.05,.95,.82)+band*.12)+spec+rim*vec3(.7,.8,1.);
      c=mix(c,col*1.15,glow*(1.-step(.5,mode))); if(grow>0.) c=col*.28;
      c=mix(c,fog,clamp((dep-24.)/42.,0.,1.)*(1.-glow*.6)); gl_FragColor=vec4(c,a2); }`));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    const A = gl.getAttribLocation(p, 'a'), N = gl.getAttribLocation(p, 'n');
    gl.enableVertexAttribArray(A); gl.enableVertexAttribArray(N);
    const mk = v => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); return { b, n: v.length / 6, A, N }; };
    meshes = {
      box: mk(cube()), ball: mk(sphere(24, 16)), dot: mk(sphere(8, 6)),
      cyl: mk(lathe([[0, -.5, 0, -1], [.5, -.5, 0, -1], [.5, -.5, 1, 0], [.5, .5, 1, 0], [.5, .5, 0, 1], [0, .5, 0, 1]], 22)),
      cone: mk(lathe([[0, -.5, 0, -1], [.5, -.5, 0, -1], [.5, -.5, .9, .45], [0, .5, .9, .45]], 20)),
      rock0: mk(lumpy(18, 12, .3, 2.1, 3)), rock1: mk(lumpy(18, 12, .36, 2.8, 11)), rock2: mk(lumpy(18, 12, .26, 1.6, 29)),
      leaf: mk(lumpy(22, 16, .2, 5.2, 7)), tuft: mk(tuft()), pineskirt: mk(pineSkirt()),
      trunk: mk(lathe([[.5, -.5, .9, .4], [.3, -.36, .95, .25], [.22, .1, 1, .05], [.17, .5, 1, 0]], 12)),
      column: mk(lathe([[0, -.5, 0, -1], [.5, -.5, 1, 0], [.5, -.42, .7, .7], [.34, -.38, .9, .4], [.29, 0, 1, 0], [.31, .36, .9, -.4], [.5, .42, .7, -.7], [.5, .5, 1, 0], [0, .5, 0, 1]], 18)),
      dome: mk(lathe(Array.from({ length: 7 }, (_, i) => { const a = Math.PI / 2 * i / 6; return [Math.cos(a) / 2, Math.sin(a) / 2, Math.cos(a), Math.sin(a)]; }), 16)),
    };
    U = {};
    for (const k of ['vp', 'm', 'col', 'fog', 'eye', 'glow', 'alpha', 'grow', 'mode', 'time', 'col2', 'half_']) U[k] = gl.getUniformLocation(p, k);
    gl.enable(gl.DEPTH_TEST);
    gl.cullFace(gl.FRONT);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    bound = null;
    return U;
  }

  function draw(mesh, m, col, glow = 0, alpha = 1) {
    const q = meshes[mesh];
    if (bound !== q) { gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.vertexAttribPointer(q.A, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(q.N, 3, gl.FLOAT, false, 24, 12); bound = q; }
    gl.uniformMatrix4fv(U.m, false, m);
    gl.uniform3fv(U.col, color(col));
    gl.uniform1f(U.glow, glow); gl.uniform1f(U.alpha, alpha); gl.uniform1f(U.grow, 0);
    gl.drawArrays(gl.TRIANGLES, 0, q.n);
    if (ink && !glow) { // casca escura: contorno de desenho
      gl.enable(gl.CULL_FACE); gl.uniform1f(U.grow, ink * .7); gl.drawArrays(gl.TRIANGLES, 0, q.n); gl.disable(gl.CULL_FACE);
    }
  }
  const prim = mesh => (P, x, y, z, w, h, d, col, glow, alpha) => draw(mesh, mul(P, mul(tr(x, y, z), sc(w, h, d))), col, glow, alpha);
  const rock = (P, x, y, z, w, h, d, col, v = 0, glow) => draw('rock' + (v % 3 + 3) % 3, mul(P, mul(tr(x, y, z), sc(w, h, d))), col, glow);
  const leaf = prim('leaf'), tuftM = prim('tuft'), skirt = prim('pineskirt'), trunk = prim('trunk'), column = prim('column');
  // superfície plana animada: água (3), lava (4) ou margem (5); o contorno é orgânico
  function water(x, z, w, h, y, col, col2, mode, t) {
    gl.uniform1f(U.mode, mode); gl.uniform1f(U.time, t % 600); gl.uniform3fv(U.col2, color(col2)); gl.uniform2fv(U.half_, [w / 2, h / 2]);
    const keep = ink; ink = 0; draw('box', mul(tr(x, y, z), sc(w, .02, h)), col, mode === 3 || mode === 4 ? 1 : 0, mode === 3 ? .93 : 1); ink = keep;
    gl.uniform1f(U.mode, 0);
  }
  const box = prim('box'), ball = prim('ball'), cyl = prim('cyl'), cone = prim('cone'), dome = prim('dome'), dot = prim('dot');
  // membro arredondado pendurado em um ponto; devolve a matriz da mão/pé
  function limb(P, x, y, z, ang, len, th, col, side = 0) {
    const M = mul(P, mul(tr(x, y, z), mul(rz(side), rx(ang))));
    tube(M, [[0, 0, 0, th * .62], [0, -len * .35, 0, th * .58], [0, -len, 0, th * .4]], col);
    return mul(M, tr(0, -len, 0));
  }
  const outline = w => (ink = w);

  // pts: [x, y, z, raio]. Curva suave com pontas arredondadas, gerada na hora (serve para animar).
  const SIDES = 12, tubeData = new Float32Array(60000);
  let tubeBuf = null, tubeGl = null;
  function tube(P, pts, col, glow = 0, alpha = 1) {
    const path = [], at = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 3; k++) {
      const t = k / 3, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      path.push([0, 1, 2, 3].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
    }
    path.push(pts[pts.length - 1].slice());
    const n = path.length, rings = [];
    const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let U1 = null;
    const frames = path.map((p, i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], T = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      let ref = U1 || (Math.abs(T[0]) < .9 ? [1, 0, 0] : [0, 0, 1]);
      const k = ref[0] * T[0] + ref[1] * T[1] + ref[2] * T[2];
      U1 = norm([ref[0] - T[0] * k, ref[1] - T[1] * k, ref[2] - T[2] * k]);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
      return { p, T, U: U1, V: cross(U1, T), slope: (b[3] - a[3]) / len };
    });
    const ring = (f, along, radius, nr, nt) => rings.push({ c: [0, 1, 2].map(j => f.p[j] + f.T[j] * along), r: radius, f, nr, nt });
    const r0 = path[0][3], r1 = path[n - 1][3];
    for (let j = 3; j > 0; j--) { const a = j / 3 * Math.PI / 2; ring(frames[0], -r0 * Math.sin(a), r0 * Math.cos(a), Math.cos(a), -Math.sin(a)); }
    for (const f of frames) { const l = Math.hypot(1, f.slope); ring(f, 0, f.p[3], 1 / l, -f.slope / l); }
    for (let j = 1; j <= 3; j++) { const a = j / 3 * Math.PI / 2; ring(frames[n - 1], r1 * Math.sin(a), r1 * Math.cos(a), Math.cos(a), Math.sin(a)); }
    let o = 0;
    const put = (g, k) => {
      const a = k / SIDES * TAU, ca = Math.cos(a), sa = Math.sin(a), { f } = g;
      for (let j = 0; j < 3; j++) tubeData[o++] = g.c[j] + (f.U[j] * ca + f.V[j] * sa) * g.r;
      for (let j = 0; j < 3; j++) tubeData[o++] = (f.U[j] * ca + f.V[j] * sa) * g.nr + f.T[j] * g.nt;
    };
    for (let i = 0; i < rings.length - 1 && o < tubeData.length - SIDES * 36; i++) for (let k = 0; k < SIDES; k++) {
      const A = rings[i], B = rings[i + 1];
      put(A, k); put(B, k); put(B, k + 1); put(A, k); put(B, k + 1); put(A, k + 1);
    }
    if (tubeGl !== gl) { tubeGl = gl; tubeBuf = gl.createBuffer(); }
    const q = meshes.tube = { b: tubeBuf, n: o / 6, A: meshes.ball.A, N: meshes.ball.N };
    gl.bindBuffer(gl.ARRAY_BUFFER, tubeBuf); gl.bufferData(gl.ARRAY_BUFFER, tubeData.subarray(0, o), gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(q.A, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(q.N, 3, gl.FLOAT, false, 24, 12); bound = q;
    draw('tube', P, col, glow, alpha);
  }

  // ---------- armas ----------
  function weapon(M, type, look, t) {
    const c = look.c || '#dfe7f2', g = look.glow ? 1 : 0;
    if (type === 'sword' || type === 'greatsword') {
      const L = type === 'greatsword' ? 1.7 : 1.15, w = type === 'greatsword' ? .26 : .16;
      cyl(M, 0, 0, .06, .1, .1, .32, '#5a3a22');
      box(M, 0, 0, .2, .5, .1, .1, '#d9ab3f'); ball(M, 0, 0, -.14, .14, .14, .14, '#d9ab3f');
      box(M, 0, 0, .24 + L / 2, w, .06, L, c, g);
      cone(mul(M, mul(tr(0, 0, .24 + L + .11), rx(Math.PI / 2))), 0, 0, 0, w, .24, .07, c, g);
    } else if (type === 'axe' || type === 'hammer' || type === 'mace') {
      cyl(M, 0, 0, .45, .11, .11, 1.15, '#6b4526');
      if (type === 'axe') for (const s of [-1, 1]) { const B = mul(M, tr(s * .22, 0, .92)); box(B, 0, 0, 0, .34, .09, .34, c, g); ball(B, s * .15, 0, 0, .22, .1, .55, c, g); }
      else if (type === 'hammer') { box(M, 0, 0, 1.05, .7, .36, .36, c, g); for (const s of [-1, 1]) cyl(mul(M, mul(tr(s * .36, 0, 1.05), rz(Math.PI / 2))), 0, 0, 0, .42, .1, .42, '#d9ab3f'); }
      else { ball(M, 0, 0, 1.08, .46, .46, .46, c, g); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; cone(mul(M, mul(tr(Math.cos(a) * .26, Math.sin(a) * .26, 1.08), rz(a - Math.PI / 2))), 0, 0, 0, .12, .2, .12, c, g); } }
    } else if (type === 'dagger') {
      cyl(M, 0, 0, .04, .09, .09, .24, '#3a2416'); box(M, 0, 0, .18, .28, .08, .07, '#d9ab3f');
      box(M, 0, 0, .46, .12, .05, .5, c, g); cone(mul(M, mul(tr(0, 0, .8), rx(Math.PI / 2))), 0, 0, 0, .12, .18, .05, c, g);
    } else if (type === 'staff') {
      const S = mul(M, rx(-.15));
      cyl(S, 0, .35, .1, .11, 2.1, .11, '#7a4f2a');
      for (const s of [-1, 1]) cone(mul(S, mul(tr(s * .14, 1.45, .1), rz(s * -.5))), 0, 0, 0, .1, .4, .1, '#d9ab3f');
      ball(S, 0, 1.66 + Math.sin(t * 3) * .04, .1, .32, .32, .32, c, 1);
      for (let i = 0; i < 3; i++) { const a = t * 3 + i * 2.1; dot(S, Math.cos(a) * .3, 1.66, .1 + Math.sin(a) * .3, .08, .08, .08, c, 1); }
    } else if (type === 'bow' || type === 'crossbow') {
      if (type === 'crossbow') { box(M, 0, 0, .35, .14, .14, .9, '#5a3a22'); box(M, 0, 0, .74, 1.05, .08, .1, c, g); box(M, 0, 0, .52, .95, .02, .02, '#eeeeee'); return; }
      for (let i = -4; i <= 4; i++) { const a = i / 4 * 1.15; cyl(mul(M, mul(tr(0, Math.sin(a) * .85, Math.cos(a) * .55 - .3), rx(a))), 0, 0, 0, .1, .24, .1, c, g); }
      box(M, 0, 0, -.07, .02, 1.55, .02, '#f4f4f4');
    }
  }

  // ---------- corpo base (estilo chibi) ----------
  function face(H, o) {
    for (const s of [-1, 1]) {
      if (o.eye) { ball(H, s * .19, .04, .46, .17, .2, .1, o.eye, 1); ball(H, s * .19, .04, .5, .06, .12, .05, '#1a0a0a', 1); }
      else { ball(H, s * .19, .02, .455, .2, .25, .1, '#ffffff', .6); ball(H, s * .185, 0, .495, .12, .17, .06, o.iris || '#3a2414'); ball(H, s * .15, .06, .525, .05, .05, .03, '#ffffff', 1); }
      box(H, s * .2, .19, .47, .18, .035, .04, o.brow || '#4a2c18');
      if (!o.eye) ball(H, s * .32, -.12, .39, .13, .08, .08, '#f08a80', .5);
    }
    box(H, 0, -.19, .485, .14, .04, .03, '#7a2a24');
  }
  function humanoid(P, o) {
    const sw = o.walk ? Math.sin(o.t * 12) * .8 : 0;
    const k = o.anim > 0 ? Math.sin(Math.min(1, o.anim / .35) * Math.PI) : 0;
    const breathe = Math.sin(o.t * 2.5) * .02;
    for (const s of [-1, 1]) { // pernas com joelho e bota
      const bend = o.walk ? Math.max(0, -Math.sin(o.t * 12) * s) * .9 : .04;
      const K = limb(P, s * .19, .92, 0, sw * s * .8, .46, .25, o.legs);
      const F = limb(K, 0, 0, 0, bend, .42, .2, o.legs);
      cyl(F, 0, .12, 0, .25, .24, .25, o.boots || '#3a2618'); ball(F, 0, -.01, .08, .27, .17, .42, o.boots || '#3a2618');
    }
    const U = mul(P, tr(0, .18, 0)); // tronco, braços e cabeça
    tube(mul(U, sc(1, 1, .7)), [[0, .86, 0, .27], [0, 1.03 + breathe, 0, .25], [0, 1.25 + breathe, .02, .38], [0, 1.42 + breathe, 0, .37], [0, 1.54 + breathe, 0, .17]], o.body);
    cyl(U, 0, .88, 0, .66, .13, .48, o.belt || '#3a2416'); box(U, 0, .88, .25, .15, .11, .05, '#e8c45a');
    cyl(U, 0, 1.6 + breathe, 0, .24, .24, .22, o.skin); // pescoço
    for (const s of [-1, 1]) {
      const armed = s === 1;
      const ang = o.draw > 0 ? -1.5 - (armed ? 0 : o.draw * .3) : armed && k ? .4 - k * 2.5 : sw * -s * .7;
      ball(U, s * .42, 1.42 + breathe, 0, .3, .28, .3, o.arm || o.body); // ombro
      const E2 = limb(U, s * .46, 1.4, 0, ang, .36, .18, o.arm || o.body, s * .16);
      const Hd = limb(E2, 0, 0, 0, o.draw > 0 ? -.1 : -.25 - k * .4, .32, .16, o.arm || o.body);
      cyl(Hd, 0, .05, 0, .19, .1, .19, '#5a3a24'); // punho
      ball(Hd, 0, -.06, 0, .19, .21, .19, o.hand || o.skin); ball(Hd, -s * .08, -.02, .07, .08, .1, .08, o.hand || o.skin);
      if (armed && o.weapon) weapon(mul(Hd, tr(0, -.06, .02)), o.weapon.type, o.weapon.look, o.t);
      if (!armed && o.offhand) o.offhand(Hd);
    }
    const H = mul(U, mul(tr(0, 1.9 + breathe, 0), mul(rx(o.wind > 0 ? -.2 : 0), sc(.7, .72, .7))));
    ball(H, 0, 0, 0, .94, 1.04, .94, o.skin);
    ball(H, 0, -.24, .06, .7, .5, .74, o.skin); // queixo
    ball(H, 0, -.06, .47, .15, .2, .16, o.skin); // nariz
    for (const s of [-1, 1]) ball(H, s * .47, 0, -.02, .12, .24, .17, o.skin); // orelhas
    face(H, o);
    return H;
  }

  const gearOf = o => {
    const w = o.gear ? ITEMS[o.gear.weapon] : null, a = o.gear ? ITEMS[o.gear.armor] : null;
    return { weapon: w && { type: w.type, look: w.look || {} }, tint: o.evoTint || (a && a.tint) };
  };
  const cape = (P, o, col) => { const f = .18 + (o.walk ? .45 + Math.sin(o.t * 12) * .08 : Math.sin(o.t * 2) * .04); const C = mul(P, mul(tr(0, 1.66, -.3), rx(f))); box(C, 0, -.55, 0, .82, 1.15, .07, col); ball(C, 0, -1.1, 0, .82, .22, .09, col); };

  // asas que batem, presas às costas
  function wings(P, t, col, size) {
    const flap = Math.sin(t * 7) * .5;
    for (const s of [-1, 1]) {
      const W = mul(P, mul(tr(s * .3 * size, 1.45, -.35), mul(ry(s * .5), rz(s * flap))));
      for (let i = 0; i < 3; i++) box(W, s * (.35 + i * .42) * size, .18 - i * .1, 0, .5 * size, (.62 - i * .15) * size, .07, col);
      cone(mul(W, mul(tr(s * 1.5 * size, -.1, 0), rz(s * -1.3))), 0, 0, 0, .18 * size, .55 * size, .06, col);
    }
  }
  // adereços que distinguem variantes e chefes (y = altura da cabeça do modelo base)
  const crown = (P, y, r, col) => { cyl(P, 0, y, 0, r * 2, .18, r * 2, col); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; cone(P, Math.cos(a) * r, y + .3, Math.sin(a) * r, .2, .45, .2, col); } };
  const horns = (P, y, x, len, col) => { for (const s of [-1, 1]) cone(mul(P, mul(tr(s * x, y, 0), rz(s * -.7))), 0, 0, 0, .2, len, .2, col); };
  const orbit = (P, t, n, r, y, fn) => { for (let i = 0; i < n; i++) { const a = t * 1.6 + i / n * TAU; fn(mul(P, tr(Math.cos(a) * r, y + Math.sin(t * 3 + i) * .12, Math.sin(a) * r))); } };
  const DECOR = {
    orc(P) { for (const s of [-1, 1]) { cone(P, s * .18, 1.45, .48, .1, .3, .1, '#fff6d8'); ball(P, s * .52, 1.25, 0, .4, .3, .45, '#5a5a62'); cone(P, s * .55, 1.5, 0, .14, .35, .14, '#d8d8e0'); } horns(P, 2.15, .2, .35, '#3a1a10'); },
    diabrete(P, o) { horns(P, 2.1, .3, .55, '#2a0a08'); wings(mul(P, sc(.7, .7, .7)), o.t * 2, '#8a1a18', 1); orbit(P, o.t, 3, .8, .5, S => dot(S, 0, 0, 0, .2, .2, .2, '#ff8a20', 1)); },
    xama(P, o) { for (let i = -2; i <= 2; i++) cone(mul(P, mul(tr(i * .2, 2.65, -.1), rz(i * -.28))), 0, 0, 0, .14, .8, .08, i % 2 ? '#ff5a4a' : '#ffe070'); ball(P, 0, 2.05, .46, .5, .55, .14, '#f0e8d0'); for (const s of [-1, 1]) dot(P, s * .12, 2.1, .56, .12, .1, .05, '#102008', 1); orbit(P, o.t, 4, 1, 1.3, S => dot(S, 0, 0, 0, .18, .18, .18, '#8aff8a', 1)); },
    espectro(P, o) { orbit(P, o.t * .7, 6, .85, .6, S => ball(S, 0, 0, 0, .3, .55, .3, '#bff0ff', .8, .5)); ball(P, 0, .25, 0, 1.6, .25, 1.6, '#9ad8ff', 1, .35); },
    golem(P, o) { for (const s of [-1, 1]) { box(P, s * .95, 2.3, 0, .7, .6, .7, '#7a8294'); box(P, s * 1.05, 2.75, .1, .35, .35, .35, '#9aa4b8'); } box(P, 0, 1.6, .7, .36, .36, .12, '#60e0ff', 1); },
    guarda(P) { box(P, -.62, 1.05, .42, .12, 1.3, .85, '#3a4060'); box(P, -.7, 1.05, .42, .04, .7, .16, '#e0ae3c'); ball(P, 0, 2.3, -.05, .85, .6, .85, '#4a5270'); cone(P, 0, 2.8, -.1, .2, .7, .2, '#c03040'); },
    infernal(P, o) { for (let i = 0; i < 5; i++) flame(mul(P, tr(0, 1.15, .7 - i * .36)), o.t, i, .5); },
    viuva(P) { ball(P, 0, 1.25, -.75, .4, .3, .5, '#ff2a40', .7); for (let i = 0; i < 4; i++) cone(P, 0, 1.45, -.3 - i * .3, .14, .45, .14, '#301040'); },
    gruk(P) { crown(P, 2.35, .42, '#ffd23f'); box(P, 0, 1, -.62, 1, 1.2, .1, '#8a1c2a'); for (const s of [-1, 1]) ball(P, s * .6, 1.3, 0, .38, .38, .38, '#f0ead0'); },
    aracne(P, o) { ball(P, 0, 1.15, -1.35, 1.3, 1.05, 1.5, '#e8e0f0', .15); for (let i = 0; i < 7; i++) dot(P, Math.sin(i * 2.4) * .5, 1.55 + Math.sin(i) * .15, -1.35 + Math.cos(i * 2.4) * .5, .24, .24, .24, '#ff4a8a', 1); crown(mul(P, tr(0, 0, .7)), 1.55, .34, '#ff90c0'); },
    ossos(P, o) { for (let i = -2; i <= 2; i++) cone(mul(P, mul(tr(i * .38, 2.7, -.55), rz(i * -.3))), 0, 0, 0, .24, 1.1, .24, '#f8f2dc'); orbit(P, o.t, 5, 1.5, 2.2, S => { ball(S, 0, 0, 0, .36, .34, .36, '#f8f2dc'); for (const s of [-1, 1]) dot(S, s * .08, .02, .17, .09, .09, .05, '#201008', 1); }); },
    colosso(P, o) { for (const s of [-1, 1]) { ball(P, s * 1.05, 2.35, 0, .85, .65, .85, '#3a3f4c'); cone(P, s * 1.15, 2.85, 0, .25, .55, .25, '#c8ccd8'); for (let i = 0; i < 4; i++) box(P, s * (1.15 + i * .06), 1.9 - i * .34, .1, .18, .26, .1, '#8a8f9c'); } box(P, 0, 3.55, .35, 1, .22, .18, '#3a3f4c'); },
    cavaleiro(P, o) { horns(P, 2.55, .42, .9, '#201828'); box(P, 0, 1.2, -.6, 1.1, 1.7, .1, '#4a0c1c'); box(P, .95, 1.9, .3, .16, 2.6, .34, '#7a2a9a', .7); box(P, .95, .75, .3, .6, .16, .2, '#e0ae3c'); for (const s of [-1, 1]) dot(P, s * .15, 2.12, .5, .13, .1, .05, '#ff3020', 1); },
    necro(P, o) { orbit(P, -o.t, 8, 1.7, .3, S => cone(S, 0, 0, 0, .18, .55, .18, '#5dffb0', 1)); },
    dragao(P, o) { orbit(P, o.t * .5, 10, 2.2, .4, S => dot(S, 0, 0, 0, .25, .25, .25, '#ff7a20', 1)); },
    rei(P, o) { crown(P, 3.45, .55, '#ffd23f'); orbit(P, o.t, 4, 1.7, 1.9, S => { box(S, 0, 0, 0, .14, 1.4, .26, '#ff5a20', 1); box(S, 0, -.45, 0, .5, .12, .16, '#3a1010'); }); ball(P, 0, 3, -.5, 2, 2, .12, '#ff3a10', 1, .25); },
  };
  // montarias: corpo, pescoço, cabeça e cauda em peças contínuas
  function mount(P, id, t, walk) {
    const C = { cavalo: ['#8a5a34', '#2a1a10'], javali: ['#6a5250', '#2a1c1c'], grifo: ['#c89848', '#f4f0e4'], dragaom: ['#b0261c', '#ffb030'], unicornio: ['#f4f2ff', '#c48aff'], fenrir: ['#7ab4e8', '#e8f8ff'] }[id], [col, alt] = C;
    const big = id === 'dragaom' || id === 'fenrir' || id === 'unicornio', low = id === 'javali' || id === 'fenrir';
    const M = big ? mul(P, sc(1.18, 1.18, 1.18)) : id === 'javali' ? mul(P, sc(1.35, .9, .94)) : P;
    const gait = walk ? t * 12 : 0, hy = low ? 1.7 : 2.12, breathe = Math.sin(t * 2.4) * .015;
    for (const [x, z, ph] of [[-.3, .62, 0], [.3, .62, Math.PI], [-.32, -.68, Math.PI], [.32, -.68, 0]]) { // pernas com joelho e casco
      const swing = walk ? Math.sin(gait + ph) * .34 : 0, lift = walk ? Math.max(0, Math.cos(gait + ph)) * .18 : 0, back = z < 0 ? -.16 : .06;
      tube(M, [[x * .8, 1.05, z, low ? .26 : .22], [x, .66, z + back + swing * .4, .14], [x, .32 + lift * .5, z + swing * .8, .095], [x, .07 + lift, z + swing, .095]], col);
      ball(M, x, .06 + lift, z + swing + .04, .24, .14, .3, id === 'dragaom' ? '#f0e2bc' : alt);
    }
    tube(mul(M, sc(low ? 1.08 : 1, 1, 1)), [[0, 1.12, -.98, .26], [0, 1.14 + breathe, -.66, .46], [0, 1.06 + breathe, -.08, .43], [0, 1.12 + breathe, .46, low ? .56 : .48], [0, 1.16, .86, .3]], col);
    tube(M, [[0, 1.2, .62, .34], [0, (hy + 1.2) / 2 + .08, 1.02, low ? .29 : .23], [0, hy, 1.34, low ? .25 : .18]], col);
    const H = mul(M, tr(0, hy + Math.sin(t * 2.4) * .03, 1.36));
    const muzzle = id === 'grifo' ? '#ffb020' : col;
    tube(H, [[0, .06, -.06, .25], [0, 0, .2, .22], [0, -.14, .46, .13], [0, -.19, .66, id === 'grifo' ? .03 : .11]], muzzle);
    if (id !== 'grifo') for (const s of [-1, 1]) dot(H, s * .07, -.16, .755, .06, .05, .04, '#1a0c08');
    for (const s of [-1, 1]) {
      tube(H, [[s * .13, .2, -.06, .09], [s * .19, .38, -.1, .05], [s * .22, .5, -.14, .008]], id === 'unicornio' ? col : alt);
      ball(H, s * .19, .09, .17, .11, .1, .07, '#ffffff'); dot(H, s * .2, .09, .215, .065, .07, .03, id === 'dragaom' || id === 'fenrir' ? '#ffb000' : '#140a06', id === 'dragaom' || id === 'fenrir' ? 1 : 0);
    }
    if (id === 'javali') for (const s of [-1, 1]) tube(H, [[s * .12, -.2, .5, .06], [s * .25, -.14, .66, .04], [s * .27, .08, .68, .008]], '#fff6d8');
    if (id === 'unicornio') tube(H, [[0, .24, .1, .065], [0, .56, .26, .035], [0, .84, .38, .006]], '#ffe070', 1);
    if (id === 'dragaom') for (const s of [-1, 1]) tube(H, [[s * .13, .22, -.05, .09], [s * .24, .42, -.34, .05], [s * .28, .44, -.64, .008]], '#f0e2bc');
    for (let i = 0; i < 4; i++) { // crina em mechas
      const z = 1.22 - i * .17, y = hy + .12 - i * (hy - 1.55) / 3.2, sway = Math.sin(t * 4 + i) * .05 + (i % 2 ? .1 : -.1);
      tube(M, [[0, y, z, .09], [sway * .7, y + .06 - i * .01, z - .2, .07], [sway, y - .2, z - .34, .008]], alt, id === 'unicornio' || id === 'dragaom' ? .6 : 0);
    }
    const sw = Math.sin(t * 3) * .16;
    if (id === 'dragaom') { tube(M, [[0, 1.15, -.9, .28], [sw * .5, .86, -1.55, .18], [sw * 1.3, .66, -2.15, .09], [sw * 2, .78, -2.6, .02]], col); tube(M, [[sw * 1.8, .74, -2.45, .11], [sw * 2.2, .9, -2.75, .008]], alt); }
    else tube(M, [[0, 1.32, -.94, .12], [sw * .5, 1.22, -1.34, id === 'fenrir' ? .3 : .17], [sw, .82, -1.54, id === 'fenrir' ? .2 : .13], [sw * 1.4, .42, -1.56, .01]], id === 'fenrir' ? col : alt);
    tube(M, [[0, 1.5, .24, .08], [0, 1.47, -.1, .16], [0, 1.52, -.46, .1]], '#7a2430'); // sela
    for (const s of [-1, 1]) tube(M, [[s * .12, 1.52, -.1, .03], [s * .45, 1.2, -.1, .025], [s * .46, .86, -.1, .02]], '#3a2416');
    if (id === 'grifo' || id === 'dragaom') for (const s of [-1, 1]) wing(mul(M, tr(s * .36, 1.45, .12)), s, Math.sin(t * 7) * .4, id === 'grifo' ? '#f4f0e4' : col, id === 'grifo' ? col : alt);
    if (big) for (let i = 0; i < 6; i++) { const a = t * 2 + i * 1.047; dot(M, Math.cos(a) * 1.25, .25 + (i % 3) * .35, Math.sin(a) * 1.25, .13, .13, .13, id === 'dragaom' ? '#ff7a20' : id === 'fenrir' ? '#bff4ff' : '#ffe070', 1); }
  }
  // asa: osso em arco e penas/membrana que se sobrepõem
  function wing(P, s, flap, main, bone, size = 1) {
    const W = mul(P, mul(rz(s * (.3 + flap)), sc(size, size, size)));
    tube(W, [[0, 0, 0, .12], [s * .7, .3, .06, .08], [s * 1.35, .3, -.05, .05], [s * 1.95, .05, -.3, .01]], bone);
    for (let i = 0; i < 6; i++) { const u = i / 5, x = s * (.2 + u * 1.55), y = .14 + Math.sin(u * 3) * .16; tube(mul(W, sc(1, .45, 1)), [[x, y / .45, 0, .13], [x + s * .06, (y - .08) / .45, -.45 - (1 - u) * .2, .17], [x + s * .2, (y - .2) / .45, -.95 + u * .25, .015]], main); }
  }
  // evolução: ombreiras, capa, emblema na cabeça e, no nível de mestre, asas e auréola
  function evolved(P, col, t, master) {
    for (const s of [-1, 1]) { ball(P, s * .53, 1.68, 0, .46, .34, .5, col); cone(mul(P, mul(tr(s * .66, 1.86, 0), rz(s * -.6))), 0, 0, 0, .16, .42, .16, '#ffe9a0'); }
    const C = mul(P, mul(tr(0, 1.66, -.36), rx(.22 + Math.sin(t * 2) * .05)));
    box(C, 0, -.65, 0, .9, 1.35, .06, col); box(C, 0, -1.34, 0, .94, .1, .08, '#ffe9a0');
    ball(P, 0, 1.45, .3, .2, .24, .12, '#ffe9a0', .6); dot(P, 0, 2.72 + Math.sin(t * 3) * .06, 0, .18, .26, .18, col, 1);
    if (master) { wings(mul(P, tr(0, .15, -.1)), t * .5, col, .9); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + t; dot(P, Math.cos(a) * .42, 2.62, Math.sin(a) * .42, .08, .06, .08, '#ffe070', 1); } }
  }
  // Vyssa: serpente de gelo com três cabeças, corpo enrolado e cristais
  function serpente(P, o) {
    const ice = '#58bce8', deep = '#2a78b8', pale = '#d8f8ff';
    const coil = Array.from({ length: 12 }, (_, i) => { const a = i * .72, r = 1.45 - i * .09; return [Math.cos(a) * r, .34 + i * .075, Math.sin(a) * r - .3, i ? .46 - i * .012 : .06]; });
    tube(P, coil, ice);
    for (let i = 2; i < 12; i += 2) { const q = coil[i]; tube(P, [[q[0], q[1] + .34, q[2], .09], [q[0] * 1.12, q[1] + .82, q[2] * 1.05, .006]], pale, .5); }
    for (const [x, h, k] of [[0, 1, 0], [-1.05, .72, 1.7], [1.05, .72, 3.4]]) {
      const lunge = o.anim > 0 ? .8 : o.wind > 0 ? -.35 : 0, sway = Math.sin(o.t * 2 + k) * .18;
      const neck = q => [x * q + sway * q, .9 + q * 2.1 * h, .1 + Math.sin(q * 3) * .35 + lunge * q];
      tube(P, [0, .25, .5, .75, 1].map((q, i) => neck(q).concat(.4 - i * .045)), deep);
      tube(P, [0, .25, .5, .75, 1].map((q, i) => { const p = neck(q); return [p[0], p[1] - .04, p[2] + .2 - i * .012, .22 - i * .024]; }), pale);
      const H = mul(P, mul(tr(x + sway, .9 + 2.27 * h, .55 + lunge), sc(h < 1 ? .78 : 1, h < 1 ? .78 : 1, h < 1 ? .78 : 1)));
      tube(H, [[0, .02, -.22, .26], [0, .02, .18, .38], [0, -.06, .66, .2], [0, -.08, 1, .09]], ice);
      tube(H, [[0, -.22, .05, .2], [0, -.34 - (o.wind > 0 ? .12 : 0), .76, .08]], deep);
      for (const s of [-1, 1]) {
        tube(H, [[s * .24, .26, -.12, .12], [s * .46, .62, -.5, .07], [s * .5, .7, -1, .006]], pale, .5);
        ball(H, s * .24, .16, .42, .2, .15, .13, '#fff6a0', 1); dot(H, s * .25, .16, .49, .04, .12, .03, '#103050', 1);
        tube(H, [[s * .11, -.16, .86, .045], [s * .12, -.38, .9, .004]], '#ffffff');
        tube(mul(H, sc(.5, 1, 1)), [[s * .6, 0, -.05, .14], [s * 1.5, .1, -.35, .12], [s * 2, .24, -.7, .006]], deep);
      }
      if (o.wind > 0) dot(H, 0, -.2, 1.15, .35, .35, .35, '#e8ffff', 1);
    }
    for (let i = 0; i < 9; i++) { const a = o.t * .8 + i * .7; dot(P, Math.cos(a) * 2.2, .3 + (i % 4) * .6 + Math.sin(o.t * 3 + i) * .15, Math.sin(a) * 2.2, .16, .28, .16, pale, 1, .85); }
  }
  // aura de chefe; na segunda fase vira chamas
  function bossAura(P, t, rage) {
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + t * (rage ? 2.2 : .7); dot(P, Math.cos(a) * 1.9, .08, Math.sin(a) * 1.9, .26, .08, .26, rage ? '#ff3018' : '#c060ff', 1); }
    if (rage) for (let i = 0; i < 6; i++) { const a = i * 1.047 + t; flame(mul(P, tr(Math.cos(a) * 1.7, .1, Math.sin(a) * 1.7)), t, i, .8); }
  }
  const MODEL = {
    serpente,
    guerreiro(P, o) {
      const g = gearOf(o), tint = g.tint || '#9aa6b8';
      cape(P, o, '#b8262e');
      const H = humanoid(P, Object.assign({ body: tint, arm: tint, legs: '#4a5264', skin: '#f2bd92', boots: '#6a7486', weapon: g.weapon, offhand: Hd => { const S = mul(Hd, tr(-.14, .05, .18)); ball(S, 0, 0, 0, .2, 1, .86, '#b8262e'); ball(S, -.08, 0, 0, .12, .36, .32, '#f0c858'); } }, o));
      for (const s of [-1, 1]) ball(P, s * .5, 1.64, 0, .38, .3, .42, tint);
      dome(H, 0, .12, -.03, 1.12, 1, 1.1, tint); cyl(H, 0, .14, -.03, 1.14, .09, 1.12, '#d9ab3f');
      for (let i = 0; i < 5; i++) ball(H, 0, .66 - i * i * .025, .12 - i * .17, .17, .27, .24, '#e0353c');
    },
    mago(P, o) {
      const g = gearOf(o), tint = g.tint || '#4a58d8';
      const H = humanoid(P, Object.assign({ body: tint, arm: tint, legs: '#2b3282', skin: '#f6cfab', iris: '#2a50c0', brow: '#e8e8f0', weapon: g.weapon }, o));
      cone(P, 0, .72, 0, 1.2, .95, 1.02, tint); cyl(P, 0, .28, 0, 1.18, .08, 1, '#e8c45a');
      ball(H, 0, -.4, .28, .62, .62, .34, '#eef0fa'); cone(mul(H, mul(tr(0, -.72, .3), rx(Math.PI))), 0, 0, 0, .34, .42, .2, '#eef0fa');
      cyl(H, 0, .3, 0, 1.62, .08, 1.62, tint); cone(H, 0, .72, -.03, .92, .82, .92, tint); cone(mul(H, mul(tr(0, 1.14, -.14), rx(-.7))), 0, 0, 0, .34, .5, .34, tint);
      cyl(H, 0, .39, 0, .93, .1, .93, '#e8c45a'); ball(H, 0, .46, .47, .16, .16, .08, '#8fe8ff', 1);
    },
    ladino(P, o) {
      const g = gearOf(o), tint = g.tint || '#5c4488';
      cape(P, o, '#2c2040');
      const H = humanoid(P, Object.assign({ body: tint, arm: tint, legs: '#2a2038', skin: '#e0ab80', iris: '#1f8a5a', weapon: g.weapon, offhand: Hd => weapon(mul(Hd, tr(0, -.04, .02)), 'dagger', (g.weapon && g.weapon.look) || {}, o.t) }, o));
      dome(H, 0, .08, -.08, 1.16, 1.14, 1.1, '#3a2a58'); ball(H, 0, -.06, -.2, 1.12, .98, .8, '#3a2a58');
      cone(mul(H, mul(tr(0, .55, -.38), rx(-1.1))), 0, 0, 0, .4, .55, .4, '#3a2a58');
      cyl(P, 0, 1.47, 0, .68, .2, .62, '#d0404a'); ball(H, 0, -.27, .36, .72, .34, .36, '#261c38');
    },
    clerigo(P, o) {
      const g = gearOf(o), tint = g.tint || '#f2ebd6';
      const H = humanoid(P, Object.assign({ body: tint, arm: tint, legs: '#b09a5c', skin: '#c48a60', brow: '#3a2010', weapon: g.weapon, offhand: Hd => { box(Hd, -.05, -.02, .16, .34, .42, .14, '#8a3030'); box(Hd, -.05, -.02, .24, .06, .22, .02, '#ffe070', 1); } }, o));
      cone(P, 0, .7, 0, 1.08, .85, .92, tint);
      box(P, 0, 1.02, .36, .22, .82, .05, '#e0ae3c'); box(P, 0, 1.18, .39, .5, .13, .05, '#e0ae3c');
      dome(H, 0, .1, -.05, 1.1, .96, 1.06, '#5a3418'); ball(H, 0, -.1, -.3, 1.08, .9, .62, '#5a3418');
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + o.t; dot(H, Math.cos(a) * .4, .78 + Math.sin(o.t * 3) * .03, Math.sin(a) * .4, .1, .08, .1, '#ffe070', 1); }
    },
    barbaro(P, o) {
      const g = gearOf(o), skin = '#d99a6c';
      cape(P, o, '#6a3a1c');
      const H = humanoid(mul(P, sc(1.14, 1.06, 1.14)), Object.assign({ body: g.tint || skin, arm: skin, legs: '#5a3a22', skin, brow: '#8a2c10', weapon: { type: 'axe', look: (g.weapon && g.weapon.look) || { c: '#c8ccd4' } } }, o));
      cyl(P, 0, .8, 0, .92, .18, .72, '#3a2414'); for (const s of [-1, 1]) { ball(P, s * .5, 1.45, 0, .46, .34, .5, '#7a5a3a'); cone(mul(H, mul(tr(s * .5, .42, 0), rz(s * -.8))), 0, 0, 0, .2, .55, .2, '#f0e8d0'); }
      dome(H, 0, .1, -.08, 1.14, 1, 1.12, '#a83c18'); ball(H, 0, -.34, .3, .66, .42, .34, '#a83c18'); ball(H, 0, -.2, -.3, 1.1, 1, .6, '#a83c18');
    },
    bardo(P, o) {
      const g = gearOf(o), c = g.tint || '#c2447e';
      cape(P, o, '#5a1c48');
      const H = humanoid(P, Object.assign({ body: c, arm: c, legs: '#3a2a50', skin: '#f2c49a', iris: '#2a7a9a', weapon: g.weapon, offhand: Hd => { ball(Hd, -.06, -.04, .2, .5, .62, .18, '#b07838'); box(Hd, -.06, .36, .2, .08, .5, .06, '#6a4420'); ball(Hd, -.06, -.04, .3, .14, .14, .04, '#2a1808'); } }, o));
      cyl(H, 0, .34, 0, 1.4, .07, 1.3, '#7a2458'); dome(H, 0, .36, -.02, .95, .72, .95, '#7a2458'); cone(mul(H, mul(tr(.45, .72, -.1), rz(-.7))), 0, 0, 0, .18, .8, .08, '#ffe070');
    },
    druida(P, o) {
      const g = gearOf(o), c = g.tint || '#5a8a34';
      cape(P, o, '#2f4a1c');
      const H = humanoid(P, Object.assign({ body: c, arm: c, legs: '#4a3a20', skin: '#b98460', iris: '#3a9a20', weapon: { type: 'staff', look: { c: '#9cf24a' } } }, o));
      cone(P, 0, .7, 0, 1.14, .9, .96, '#46702a'); dome(H, 0, .06, -.08, 1.14, 1.08, 1.1, '#6a4a24');
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; ball(H, Math.cos(a) * .5, .46, Math.sin(a) * .5, .24, .12, .24, i % 3 ? '#7ac23c' : '#ffd86a'); }
      for (const s of [-1, 1]) cone(mul(H, mul(tr(s * .38, .82, -.05), rz(s * -.5))), 0, 0, 0, .14, .6, .14, '#c8a878');
    },
    valquiria(P, o) {
      const g = gearOf(o), tint = g.tint || '#e8eef8';
      wings(P, o.t, '#ffffff', 1.1);
      const H = humanoid(P, Object.assign({ body: tint, arm: tint, legs: '#3a5a8a', skin: '#f6cfab', iris: '#2a80c0', brow: '#e8c060', weapon: { type: 'staff', look: { c: (g.weapon && g.weapon.look && g.weapon.look.c) || '#59c8e8' } } }, o));
      dome(H, 0, .14, -.04, 1.12, .95, 1.1, '#c8d4e8'); cyl(H, 0, .14, -.04, 1.14, .09, 1.12, '#ffd86a'); ball(H, 0, -.2, -.36, .8, 1.2, .5, '#ffd86a');
      for (const s of [-1, 1]) cone(mul(H, mul(tr(s * .58, .5, 0), rz(s * -.7))), 0, 0, 0, .16, .6, .3, '#ffffff');
    },
    morcego(P, o) {
      const B = mul(P, tr(0, .5, 0));
      wings(mul(B, tr(0, -.3, 0)), o.t * 2, '#5a3a6a', 1.3);
      ball(B, 0, 1, 0, .8, .8, .7, '#3a2448'); ball(B, 0, 1.45, .15, .6, .55, .55, '#4a3058');
      for (const s of [-1, 1]) { cone(B, s * .2, 1.85, .1, .2, .45, .15, '#4a3058'); dot(B, s * .14, 1.5, .42, .12, .12, .08, '#ff3030', 1); cone(mul(B, mul(tr(s * .08, 1.25, .42), rx(Math.PI))), 0, 0, 0, .06, .16, .06, '#ffffff'); }
    },
    harpia(P, o) {
      wings(P, o.t * 1.4, '#8a6a4a', 1.25);
      const H = humanoid(P, Object.assign({ body: '#6a4a8a', arm: '#d8a888', legs: '#c8a040', skin: '#d8a888', eye: '#ffd23f', brow: '#3a1a10' }, o));
      ball(H, 0, .1, -.2, 1.2, 1.2, .8, '#a83a5a'); for (let i = -1; i <= 1; i++) cone(H, i * .25, .72, -.1, .18, .5, .18, '#e86a4a');
    },
    gargula(P, o) {
      const G = mul(P, sc(1.2, 1.2, 1.2)), stone = '#8a8f9c';
      wings(G, o.t * .7, '#5a5f6c', 1.35);
      const H = humanoid(G, Object.assign({ body: stone, arm: stone, legs: '#6a6f7c', skin: stone, eye: '#ffb030', brow: '#4a4f5c', hand: stone }, o));
      for (const s of [-1, 1]) cone(mul(H, mul(tr(s * .36, .56, 0), rz(s * -.6))), 0, 0, 0, .2, .55, .2, '#d8d0c0');
    },
    patrulheiro(P, o) {
      const g = gearOf(o), tint = g.tint || '#43895e';
      cape(P, o, '#24573c');
      const H = humanoid(P, Object.assign({ body: tint, legs: '#5a3f26', skin: '#d9a074', iris: '#2a7a34', weapon: g.weapon }, o));
      dome(H, 0, .14, -.06, 1.12, .9, 1.08, '#2f6b46'); cone(mul(H, mul(tr(0, .55, -.2), rx(-.8))), 0, 0, 0, .55, .7, .55, '#2f6b46');
      ball(H, 0, -.08, -.3, 1.06, .86, .6, '#a85a28'); cone(mul(H, mul(tr(.45, .5, 0), rz(-.8))), 0, 0, 0, .14, .62, .08, '#e8483c');
      const Q = mul(P, mul(tr(.2, 1.3, -.46), rz(-.45))); cyl(Q, 0, 0, 0, .28, .85, .28, '#7a4f2a');
      for (const x of [-.06, .06]) { cyl(Q, x, .55, 0, .03, .3, .03, '#eeeeee'); cone(Q, x, .74, 0, .1, .16, .04, '#d9534f'); }
    },
    goblin(P, o, bow) {
      const G = mul(P, sc(.8, .8, .8)), skin = '#8cc652';
      const H = humanoid(G, Object.assign({ body: bow ? '#8a3440' : '#8a6238', legs: '#4a3420', skin, arm: skin, eye: '#ffe234', brow: '#3c5a20', weapon: { type: bow ? 'bow' : 'sword', look: { c: bow ? '#8a5a30' : '#b8c0c8' } } }, o));
      for (const s of [-1, 1]) cone(mul(H, mul(tr(s * .68, .08, 0), rz(s * -1.35))), 0, 0, 0, .3, .66, .14, skin);
      ball(H, 0, -.06, .52, .18, .15, .2, '#79ae44');
      for (const s of [-1, 1]) cone(H, s * .12, -.25, .46, .07, .13, .07, '#fff8d8');
      if (bow) { dome(H, 0, .18, 0, 1.06, .86, 1.02, '#a8323c'); ball(H, 0, .62, 0, .2, .2, .2, '#f0c040'); }
      else { cyl(H, 0, .3, 0, 1, .12, .96, '#b8262e'); }
    },
    arqueiro(P, o) { MODEL.goblin(P, o, true); },
    esqueleto(P, o) {
      const b = '#ece6d0', sw = o.walk ? Math.sin(o.t * 9) * .7 : 0, k = o.anim > 0 ? Math.sin(o.anim / .35 * Math.PI) : 0;
      for (const s of [-1, 1]) { const F = limb(P, s * .2, .75, 0, sw * s, .62, .13, b); ball(F, 0, 0, .1, .22, .14, .34, b); }
      cyl(P, 0, 1.08, -.05, .14, .85, .14, b); ball(P, 0, .76, 0, .52, .26, .36, b);
      for (let i = 0; i < 4; i++) cyl(P, 0, 1.05 + i * .14, 0, .5 + i * .08, .07, .36, b);
      for (const s of [-1, 1]) { const Hd = limb(P, s * .45, 1.45, 0, s === 1 && k ? .4 - k * 2.4 : -sw * s, .55, .12, b, s * .2); ball(Hd, 0, 0, 0, .2, .2, .2, b); if (s === 1) weapon(Hd, 'sword', { c: '#a88a68' }, o.t); }
      ball(P, -.48, 1.5, 0, .3, .2, .34, '#7a5a3a');
      const H = mul(P, tr(0, 1.98, 0));
      ball(H, 0, .04, 0, .86, .8, .82, b); box(H, 0, -.34, .1, .46, .22, .5, b);
      for (const s of [-1, 1]) { ball(H, s * .18, .02, .36, .26, .28, .14, '#1c1424'); ball(H, s * .18, .02, .43, .11, .11, .06, '#66e8ff', 1); }
      cone(mul(H, mul(tr(0, -.13, .42), rx(Math.PI))), 0, 0, 0, .12, .14, .08, '#1c1424');
      for (let i = -2; i <= 2; i++) box(H, i * .08, -.34, .36, .05, .1, .03, '#3a3040');
      dome(H, 0, .24, 0, .9, .66, .88, '#6a6258');
    },
    zumbi(P, o) {
      const skin = '#93b88c';
      const H = humanoid(P, Object.assign({}, o, { body: '#66705a', legs: '#404836', skin, eye: '#fff39a', brow: '#40583a', anim: 0, walk: o.walk }));
      for (const s of [-1, 1]) { const Hd = limb(P, s * .46, 1.34, .1, -1.5 - (o.anim > 0 && s > 0 ? .5 : 0), .7, .23, skin); ball(Hd, 0, 0, 0, .28, .28, .28, skin); }
      ball(P, .18, 1.1, .3, .28, .34, .14, '#8a2a2a'); ball(H, -.2, .4, .2, .4, .2, .4, '#4a5a3a'); ball(H, .3, .2, -.1, .36, .36, .36, '#c87878');
    },
    cultista(P, o) {
      const H = humanoid(P, Object.assign({ body: '#7a2034', legs: '#2a0a12', skin: '#2a1018', eye: '#ff9a2a', brow: '#7a2034', hand: '#c89a82', weapon: { type: 'staff', look: { c: '#d478ff' } } }, o));
      cone(P, 0, .7, 0, 1.18, .98, 1, '#5c1626'); cyl(P, 0, .24, 0, 1.16, .07, .98, '#e0ae3c');
      dome(H, 0, .02, -.1, 1.2, 1.24, 1.14, '#7a2034'); ball(H, 0, -.08, -.24, 1.16, 1.02, .76, '#7a2034'); cone(mul(H, mul(tr(0, .68, -.24), rx(-.6))), 0, 0, 0, .5, .6, .5, '#7a2034');
    },
    ogro(P, o) {
      const G = mul(P, sc(1.55, 1.45, 1.55)), skin = '#c2a672';
      const H = humanoid(G, Object.assign({ body: skin, arm: skin, legs: '#5a4028', skin, iris: '#a01c10', brow: '#3a2410', weapon: { type: 'mace', look: { c: '#7a5a3a' } } }, o));
      ball(G, 0, .98, .12, 1.02, .9, .82, '#d4b886'); cyl(G, 0, .76, .04, 1.04, .24, .92, '#6a4a2c');
      ball(H, 0, -.1, .52, .26, .2, .24, '#b09060');
      for (const s of [-1, 1]) { cone(H, s * .2, -.24, .48, .1, .24, .1, '#fffbe8'); ball(H, s * .54, .02, 0, .22, .3, .16, skin); }
      ball(H, 0, .48, 0, .3, .26, .3, '#3a2410');
    },
    necro(P, o) {
      const G = mul(P, sc(1.25, 1.25, 1.25));
      cape(G, o, '#1c0c34');
      const H = humanoid(G, Object.assign({ body: '#45207a', legs: '#1a0c30', skin: '#e0d8f0', eye: '#5dffb0', brow: '#6a3aa0', weapon: { type: 'staff', look: { c: '#5dffb0' } } }, o));
      cone(G, 0, .7, 0, 1.3, 1, 1.1, '#2a1250');
      for (const s of [-1, 1]) cone(mul(G, mul(tr(s * .62, 1.6, -.1), rz(s * -.6))), 0, 0, 0, .34, .62, .3, '#9b6cff');
      ball(H, 0, -.02, -.22, 1.14, 1.04, .7, '#e8e4ff');
      for (let i = -2; i <= 2; i++) cone(H, i * .22, .55 + (i ? 0 : .12), .1, .15, .42 - Math.abs(i) * .06, .1, '#ffd86a', .4);
      for (let i = 0; i < 3; i++) { const a = o.t * 2 + i * 2.09; const S = mul(G, tr(Math.cos(a) * 1.2, 1.6 + Math.sin(a * 2) * .2, Math.sin(a) * 1.2)); ball(S, 0, 0, 0, .28, .28, .28, '#d8ffe8', .7); for (const s of [-1, 1]) dot(S, s * .07, .02, .13, .07, .08, .05, '#104028', 1); }
    },
    lobo(P, o) {
      const fur = '#7c7c92', dark = '#54546a', light = '#d8d8e4', lunge = o.anim > 0 ? .3 : 0, gait = o.t * 14;
      for (const [x, z, ph] of [[-.26, .52, 0], [.26, .52, 3.14], [-.28, -.56, 3.14], [.28, -.56, 0]]) {
        const sw = o.walk ? Math.sin(gait + ph) * .34 : 0, lift = o.walk ? Math.max(0, Math.cos(gait + ph)) * .16 : 0;
        tube(P, [[x * .8, .92, z, .2], [x, .54, z + (z < 0 ? -.18 : .05) + sw * .4, .1], [x, .24 + lift * .5, z + sw * .8, .075], [x, .08 + lift, z + sw, .08]], dark);
        ball(P, x, .07 + lift, z + sw + .08, .22, .13, .3, light);
      }
      tube(P, [[0, .96, -.78, .2], [0, .98, -.5, .34], [0, .9, -.05, .3], [0, 1, .42, .46], [0, 1.14, .7, .3]], fur);
      tube(P, [[0, .78, -.3, .12], [0, .7, .2, .24], [0, .92, .66, .2]], light);
      tube(P, [[0, 1.1, .56, .3], [0, 1.32, .88 + lunge * .5, .24], [0, 1.4, 1 + lunge, .2]], fur);
      const H = mul(P, tr(0, 1.4, 1.02 + lunge));
      tube(H, [[0, .04, -.08, .3], [0, 0, .14, .25], [0, -.11, .42, .12], [0, -.12, .6, .085]], fur);
      tube(H, [[0, -.2, .1, .14], [0, -.26 - (o.anim > 0 ? .1 : 0), .46, .06]], light); ball(H, 0, -.09, .68, .15, .11, .12, '#141418');
      for (const s of [-1, 1]) { tube(H, [[s * .17, .2, -.04, .12], [s * .25, .42, -.08, .07], [s * .29, .58, -.14, .008]], dark); ball(H, s * .17, .09, .2, .13, .09, .08, '#ff5a2a', 1); dot(H, s * .17, .09, .245, .04, .08, .02, '#200000', 1); tube(H, [[s * .08, -.17, .52, .028], [s * .085, -.29, .53, .004]], '#ffffff'); }
      const sway = Math.sin(o.t * 6) * .18;
      tube(P, [[0, 1.08, -.72, .1], [sway * .4, 1.16, -1.1, .24], [sway, 1.3, -1.42, .16], [sway * 1.4, 1.52, -1.58, .01]], fur);
    },
    aranha(P, o) {
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
        const w = o.walk ? Math.sin(o.t * 13 + i * 2 + s) : Math.sin(o.t * 2 + i) * .12, z = .42 - i * .3, out = (i - 1.5) * -.36;
        tube(P, [[s * .3, .85, z, .13], [s * .9, 1.5 + w * .08, z + out * .6 + w * .08, .09], [s * 1.45, .95, z + out + w * .16, .065], [s * 1.68, .05 + Math.max(0, w) * .18, z + out * 1.3 + w * .2, .018]], '#3a2a48');
        ball(P, s * .9, 1.5 + w * .08, z + out * .6 + w * .08, .2, .2, .2, '#c04050');
      }
      tube(P, [[0, .92, -.05, .2], [0, 1.06, -.45, .56], [0, 1.1, -.86, .62], [0, .96, -1.3, .24]], '#4a3660');
      tube(P, [[0, 1.6, -.4, .07], [0, 1.69, -.75, .12], [0, 1.58, -1.08, .05]], '#e04048');
      tube(P, [[0, .9, -.05, .3], [0, .88, .3, .42], [0, .86, .58, .24]], '#5e4674');
      for (const s of [-1, 1]) {
        ball(P, s * .17, .98, .72, .22, .22, .12, '#ff3838', 1); ball(P, s * .11, 1.15, .66, .12, .12, .08, '#ff3838', 1); ball(P, s * .28, 1.05, .6, .1, .1, .07, '#ff3838', 1); dot(P, s * .2, 1.03, .785, .06, .06, .02, '#ffffff', 1);
        tube(P, [[s * .14, .72, .68, .09], [s * .17, .5, .82, .06], [s * .08, .34, .8, .008]], '#f4ecd8');
      }
    },
    dragao(P, o) {
      const f = Math.sin(o.t * 3) * .38, G = mul(P, sc(1.35, 1.35, 1.35)), red = '#d0442a', dark = '#8a2014', belly = '#f2b45a', bone = '#f0e2bc';
      for (const s of [-1, 1]) {
        for (const z of [.65, -.7]) {
          const sw = o.walk ? Math.sin(o.t * 6 + s * z) * .3 : 0, back = z < 0 ? -.3 : .1;
          tube(G, [[s * .6, 1.45, z, .42], [s * .84, .86, z + back + sw * .5, .25], [s * .86, .4, z + sw * .8, .17], [s * .86, .16, z + sw + .1, .18]], dark);
          for (const c of [-.16, 0, .16]) tube(G, [[s * .86 + c, .14, z + sw + .2, .08], [s * .86 + c * 1.4, .07, z + sw + .56, .008]], bone);
        }
        wing(mul(G, tr(s * .7, 2.05, .25)), s, f, '#a82c1c', dark, 1.45);
      }
      tube(G, [[0, 1.55, -1.1, .5], [0, 1.6, -.6, .86], [0, 1.5, 0, .8], [0, 1.66, .6, .84], [0, 1.9, .98, .5]], red);
      tube(G, [[0, 1.1, -.8, .36], [0, 1.04, -.2, .56], [0, 1.18, .5, .62], [0, 1.6, 1.02, .36]], belly);
      const sway = i => Math.sin(o.t * 2 + i * .7) * .12 * i;
      tube(G, [[0, 1.55, -1, .55], [sway(1), 1.1, -1.9, .36], [sway(2), .75, -2.8, .24], [sway(3), .62, -3.6, .14], [sway(4), .82, -4.3, .03]], red);
      tube(G, [[sway(3.8), .76, -4.1, .16], [sway(4.3), 1.05, -4.55, .12], [sway(4.7), 1.2, -4.9, .008]], bone);
      const lunge = o.anim > 0 ? .6 : o.wind > 0 ? -.35 : 0;
      tube(G, [[0, 1.8, .7, .58], [0, 2.5, 1.2 + lunge * .2, .38], [0, 3.05, 1.3 + lunge * .6, .32], [0, 3.34, 1.75 + lunge, .34]], red);
      tube(G, [[0, 1.6, 1.1, .34], [0, 2.4, 1.46 + lunge * .2, .22], [0, 3.1, 1.66 + lunge * .7, .2]], belly);
      for (let i = 0; i < 9; i++) { const u = i / 8, y = 2.32 + Math.sin(u * 3.1) * .2 - (u > .7 ? (u - .7) * 1.9 : 0), z = .7 - i * .26; tube(G, [[0, y, z, .09], [0, y + .26 - i * .012, z - .2, .008]], bone); }
      const H = mul(G, mul(tr(0, 3.35, 1.8 + lunge), rx(o.wind > 0 ? -.35 : .05)));
      ball(H, 0, 0, 0, 1.15, .95, 1.05, red); ball(H, 0, -.08, .65, .82, .5, .95, red); ball(H, 0, -.4, .5, .7, .26, .95, dark);
      for (const s of [-1, 1]) {
        cone(mul(H, mul(tr(s * .38, .55, -.35), mul(rx(-.7), rz(s * -.3)))), 0, 0, 0, .26, .95, .26, bone);
        ball(H, s * .34, .18, .42, .28, .22, .16, '#ffdc4a', 1); ball(H, s * .34, .18, .505, .07, .2, .03, '#200400', 1); ball(H, s * .34, .34, .42, .4, .13, .26, dark);
        ball(H, s * .2, .06, 1.08, .13, .11, .1, '#3a0a04');
        for (const z of [.6, .9]) cone(mul(H, mul(tr(s * .26, -.3, z), rx(Math.PI))), 0, 0, 0, .09, .2, .09, '#ffffff');
      }
      if (o.wind > 0) { const r = .35 + Math.sin(o.t * 30) * .08; ball(H, 0, -.24, 1.15, r, r, r, '#ffb428', 1); }
    },
  };

  // ---------- cenário ----------
  const THEME = {
    forest: { sky: '#8ab8d0', floor: ['#5f9a44', '#7fae4e'], edge: '#466e30', grass: ['#4f9a3a', '#78bc4a', '#98c858'], rock: ['#8a8c92', '#76787e'], leaf: ['#3c8c3e', '#52a446', '#2f7438'] },
    swamp: { sky: '#3a5448', floor: ['#48663a', '#5c6438'], edge: '#324428', grass: ['#5a7a34', '#7a8a3a', '#465e2c'], rock: ['#5c6454', '#4c5448'], leaf: ['#3e5c30', '#566a34', '#30482a'] },
    snow: { sky: '#a8c4e0', floor: ['#bccbe0', '#a2b4d0'], edge: '#96a8c4', grass: ['#b8c8d4', '#dce8f4', '#8aa0a8'], rock: ['#8c9ab0', '#7a889e'], leaf: ['#3a6a5a', '#4c7c6a', '#2e5a50'] },
    crypt: { sky: '#1a1828', floor: ['#6a6880', '#54526a'], edge: '#3a3850', grass: ['#56604c', '#48523e', '#6a7058'], rock: ['#767490', '#605e78'], leaf: ['#4a5040', '#5a604a', '#3a4034'] },
    mountain: { sky: '#d0906a', floor: ['#9a7a62', '#86664e'], edge: '#664838', grass: ['#a8904a', '#c0a458', '#8a7238'], rock: ['#96705a', '#7e5a48'], leaf: ['#6a7a34', '#84903c', '#54622c'] },
    lair: { sky: '#3a100c', floor: ['#5a342c', '#40241e'], edge: '#2e1712', grass: ['#3a2a24', '#584038', '#2a1c18'], rock: ['#54302a', '#3e221e'], leaf: ['#3a2420', '#4a2c26', '#2a1a16'] },
    town: { sky: '#8cc4ec', floor: ['#c4b290', '#8a7a5e'], edge: '#5a8a48', grass: ['#5a9a40', '#84bc4c', '#a0cc5c'], rock: ['#98948a', '#827e74'], leaf: ['#43943e', '#5cac48', '#348036'] },
  };
  const hash = i => { const v = Math.sin(i * 91.17) * 4375.85; return v - Math.floor(v); };
  const I = tr(0, 0, 0);
  const ground = (x, z, w, d, y, a, b, mode) => { gl.uniform1f(U.mode, mode); gl.uniform3fv(U.col2, color(b)); box(I, x, y - .5, z, w, 1, d, a); gl.uniform1f(U.mode, 0); };

  // ---------- peças do cenário ----------
  function pine(P, t, k, s, th, snowy) {
    trunk(P, 0, .8 * s, 0, .9 * s, 1.6 * s, .9 * s, '#6a4228');
    const C = mul(P, rz(Math.sin(t * .9 + k) * .02));
    for (let i = 0; i < 4; i++) {
      const w = (2.9 - i * .58) * s, y = (1.7 + i * .72) * s;
      skirt(mul(C, mul(tr(0, y, 0), ry(k + i * .7))), 0, 0, 0, w, 1.45 * s, w, th.leaf[i % 3]);
      if (snowy) skirt(mul(C, mul(tr(0, y + .3 * s, 0), ry(k + i * .7))), 0, 0, 0, w * .7, .9 * s, w * .7, '#f4faff');
    }
  }
  function tree(P, t, k, s, th) {
    trunk(P, 0, 1.05 * s, 0, 1.1 * s, 2.1 * s, 1.1 * s, '#76502e');
    const C = mul(P, rz(Math.sin(t * .8 + k) * .025));
    for (const [x, y, z, r, c] of [[0, 2.8, 0, 2.3, 0], [-.85, 2.35, .3, 1.55, 2], [.9, 2.45, -.2, 1.6, 0], [.15, 3.55, .15, 1.5, 1], [-.2, 2.5, -.8, 1.4, 2]]) leaf(C, x * s, y * s, z * s, r * s, r * .86 * s, r * s, th.leaf[c]);
  }
  function deadTree(P, k, s, col) {
    trunk(P, 0, 1.2 * s, 0, 1 * s, 2.4 * s, 1 * s, col);
    for (let i = 0; i < 4; i++) { const B = mul(P, mul(tr(0, (1.5 + i * .35) * s, 0), mul(ry(k + i * 1.9), rz(.9 - i * .1)))); trunk(B, 0, .65 * s, 0, .34 * s, 1.3 * s, .34 * s, col); trunk(mul(B, mul(tr(0, 1.2 * s, 0), rz(-.7))), 0, .35 * s, 0, .18 * s, .7 * s, .18 * s, col); }
  }
  const grass = (x, z, s, col, t, k) => tuftM(mul(tr(x, 0, z), mul(ry(k * 2.1), rz(Math.sin(t * 2 + x * .7 + z * .4) * .07))), 0, 0, 0, s, s, s, col);
  function boulder(P, k, s, th, moss) {
    rock(P, 0, .55 * s, 0, 2.1 * s, 1.55 * s, 1.85 * s, th.rock[0], k);
    rock(P, .85 * s, .32 * s, .5 * s, 1.05 * s, .85 * s, .95 * s, th.rock[1], k + 1);
    rock(P, -.8 * s, .22 * s, -.55 * s, .75 * s, .6 * s, .7 * s, th.rock[0], k + 2);
    if (moss) leaf(P, -.1 * s, 1.17 * s, 0, 1.35 * s, .38 * s, 1.2 * s, moss);
  }

  function flame(P, t, k, s = 1) {
    const f = 1 + Math.sin(t * 11 + k * 3) * .16 + Math.sin(t * 23 + k) * .07;
    ball(P, 0, .22 * s, 0, .52 * s, .5 * s, .52 * s, '#ff6a14', 1);
    cone(P, Math.sin(t * 7 + k) * .06 * s, .58 * s * f, 0, .42 * s, .78 * s * f, .42 * s, '#ff9a20', 1);
    cone(P, 0, .44 * s * f, .03, .24 * s, .48 * s * f, .24 * s, '#ffe27a', 1);
    for (let i = 0; i < 3; i++) { const q = (t * 1.3 + i / 3 + k * .17) % 1; dot(P, Math.sin(i * 2.4 + t) * .28 * s, (.6 + q * 1.3) * s, Math.cos(i * 2.4) * .2 * s, .08 * s, .08 * s, .08 * s, '#ffc040', 1, 1 - q); }
  }

  function scenery(c, t, W, H, T, view) {
    const th = THEME[c.theme] || THEME.forest, th2 = c.theme || 'forest';
    const woods = th2 === 'forest' || th2 === 'town' || th2 === 'snow' || th2 === 'swamp';
    ground(W / 2, H / 2, W + 90, H + 90, -.02, th.edge, th.floor[0], 1);
    ground(W / 2, H / 2, W, H, 0, th.floor[0], th.floor[1], th2 === 'town' || th2 === 'crypt' ? 2 : 1);
    const keep = .03; ink = 0; // enfeites miúdos sem contorno
    for (let i = 0; i < 150; i++) {
      const x = hash(i) * (W + 6) - 3, z = hash(i + 200) * (H + 6) - 3, k = hash(i + 400), inside = x > 1 && x < W - 1 && z > 1 && z < H - 1;
      if ((c.water || []).some(r => x > r.x - .6 && x < r.x + r.w + .6 && z > r.z - .6 && z < r.z + r.h + .6)) continue;
      if (th2 === 'town' && inside && i % 5) continue;
      if (i % 9 === 0) rock(I, x, .08, z, .35 + k * .45, .22 + k * .2, .3 + k * .4, th.rock[i % 2], i);
      else if (i % 11 === 0 && (th2 === 'forest' || th2 === 'town')) { grass(x, z, .45, th.grass[0], t, i); for (let j = 0; j < 4; j++) { const a = j * 1.7 + i, fx = x + Math.cos(a) * .28, fz = z + Math.sin(a) * .28; cyl(I, fx, .16, fz, .03, .32, .03, '#3c7a30'); for (let q = 0; q < 5; q++) dot(I, fx + Math.cos(q * 1.257) * .08, .34, fz + Math.sin(q * 1.257) * .08, .1, .05, .1, ['#ffe45a', '#ff8ac0', '#ffffff', '#b48aff'][i % 4], .5); dot(I, fx, .36, fz, .07, .07, .07, '#ffb020', 1); } }
      else if (i % 13 === 0 && th2 === 'swamp') { cyl(I, x, .25, z, .1, .5, .1, '#d8d0b0'); leaf(I, x, .55, z, .55, .28, .55, i % 2 ? '#b04a6a' : '#8a6ab0'); }
      else if (i % 13 === 0 && th2 === 'crypt') { ball(I, x, .16, z, .34, .3, .34, '#e0dac4'); for (const q of [-1, 1]) dot(I, x + q * .07, .18, z + .15, .09, .09, .05, '#181410'); }
      else if (i % 10 === 0 && th2 === 'lair') { water(x, z, 1.9, .9, .03, '#ff8a20', '#a82008', 4, t); }
      else grass(x, z, (inside ? .34 : .75) + k * .35, th.grass[i % 3], t, i);
    }
    ink = keep;
    // bordas: árvores, rochas e ruínas em camadas, com montanhas ao fundo
    const seen = (x, z) => !view || (x - view.x) * Math.sin(view.yaw) + (z - view.z) * Math.cos(view.yaw) >= -5;
    for (let ringNo = 0; ringNo < 2; ringNo++) {
      const out = ringNo * 3.6, count = ringNo ? 26 : 34, around = 2 * (W + H);
      for (let i = 0; i < count; i++) {
        const k = hash(i + 33 + ringNo * 91), d0 = (i + k * .6) / count * around, off = 2 + out + hash(i + 7) * 1.4;
        const [x, z] = d0 < W ? [d0, -off] : d0 < W + H ? [W + off, d0 - W] : d0 < 2 * W + H ? [2 * W + H - d0, H + off] : [-off, around - d0];
        if (!seen(x, z)) continue;
        const P = tr(x, 0, z), s = .85 + k * .55, id = i + ringNo * 40;
        if (i % 6 === 5 && !ringNo) boulder(P, id, s, th, th2 === 'forest' ? th.leaf[1] : th2 === 'snow' ? '#f4faff' : null);
        else if (th2 === 'snow') pine(P, t, id, s, th, true);
        else if (th2 === 'swamp') (i % 3 ? deadTree(P, id, s, '#4a3c2c') : tree(P, t, id, s, th));
        else if (woods) (i % 3 === 0 ? tree(P, t, id, s, th) : pine(P, t, id, s, th));
        else if (th2 === 'crypt') { if (i % 3 === 0) { column(P, 0, 2.2 * s, 0, 1.7, 4.4 * s, 1.7, '#807e98'); flame(mul(P, tr(0, 4.45 * s, 0)), t, i); } else if (i % 3 === 1) deadTree(P, id, s * .9, '#3c3448'); else { box(P, 0, .8 * s, 0, 1.3, 1.6 * s, .4, '#66647e'); dome(P, 0, 1.6 * s, 0, 1.3, 1.1, .4, '#66647e'); rock(P, .9, .2, .5, .8, .5, .7, th.rock[1], id); } }
        else { rock(P, 0, 1.3 * s, 0, 3 * s, (3.4 + k * 3) * s, 2.8 * s, th.rock[i % 2], id); rock(P, 1.1, .6, .7, 1.6, 1.5, 1.5, th.rock[(i + 1) % 2], id + 1); if (th2 === 'mountain' && i % 4 === 1) deadTree(mul(P, tr(-1.6, 0, .8)), id, .8, '#5a4030'); else grass(x - 1.4, z + 1, 1, th.grass[i % 3], t, i); if (th2 === 'lair' && i % 4 === 0) flame(mul(P, tr(-1.3, .4, 1.2)), t, i, 1.6); }
      }
    }
    ink = 0;
    for (let i = 0; i < 16; i++) { // montanhas distantes
      const a = i / 16 * TAU + .2, x = W / 2 + Math.cos(a) * 44, z = H / 2 + Math.sin(a) * 36, h = 9 + hash(i + 3) * 10;
      if (seen(x, z)) rock(I, x, h * .2, z, 17 + hash(i) * 8, h, 17, th2 === 'snow' ? '#b8cce4' : th.edge, i);
    }
    ink = keep;
    // obstáculos
    for (const [bx, by] of c.blocks) {
      const x = bx * T + T / 2, z = by * T + T / 2, k = bx * 7 + by;
      // entre a câmera e o herói o obstáculo fica baixo, para não escondê-lo
      const along = view ? (x - view.x) * Math.sin(view.yaw) + (z - view.z) * Math.cos(view.yaw) : 1;
      const low = along < .5 && along > -6 && Math.abs((x - view.x) * Math.cos(view.yaw) - (z - view.z) * Math.sin(view.yaw)) < 2.4;
      const P = low ? mul(tr(x, 0, z), sc(1, .35, 1)) : tr(x, 0, z);
      if (th2 === 'crypt') { column(P, 0, 1.6, 0, 1.9, 3.2, 1.9, '#8a88a2'); if (!low) flame(mul(P, tr(0, 3.25, 0)), t, bx); rock(P, .85, .2, .6, .7, .45, .6, th.rock[1], k); }
      else boulder(P, k, 1, th, th2 === 'forest' ? th.leaf[1] : th2 === 'swamp' ? '#66803a' : th2 === 'snow' ? '#f4faff' : null);
      ink = 0; for (let j = 0; j < 4; j++) { const a = j * 1.7 + k; grass(x + Math.cos(a) * 1.2, z + Math.sin(a) * 1.2, .55, th.grass[j % 3], t, k + j); } ink = keep;
      if (th2 === 'lair') for (let j = 0; j < 3; j++) rock(mul(P, rz((j - 1) * -.25)), -.5 + j * .5, 1.5, .2, .42, 1 + (j % 2) * .6, .42, '#ff8a30', j, .7);
    }
  }

  window.Gfx = { water, rock, leaf, column, trunk, tube, mount, evolved, bossAura, DECOR, tint, init, draw, box, ball, cyl, cone, dot, limb, outline, flame, mul, tr, rx, ry, rz, sc, color, MODEL, THEME, scenery };
})();
