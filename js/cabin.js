/* Семь ветров — вид с капота и из салона. Салон рисуется поверх кадра в увеличенном виде вокруг глаз водителя,
   поэтому не задевает стены и соседей; капот за стеклом настоящий, от самой машины */
(function () {
'use strict';
const SV = window.SV, T = THREE, G = SV.gfx, S = SV.game, { clamp, lerp } = SV, C = G.C, K = 3;
const E = SV.cabin = { NAMES: ['Сзади', 'С капота', 'Из салона'] }, shapes = {};

/* ---------- размеры берём у самой модели: крыша, низ лобового стекла, капот ---------- */
function shape(e) {
  const u = e.mesh.userData, key = SV.CARS[e.car].key; if (shapes[key]) return shapes[key]; const gl = u.body.children.find(m => m.renderOrder === 3), v = new T.Vector3(), l = [], g = [];
  for (const [m, o] of [[u.hi, l], [gl, g]]) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrix); o.push([v.x, v.y, v.z]); } }
  const top = (o, z0, z1, x0, x1) => o.reduce((a, q) => q[2] > z0 && q[2] < z1 && q[0] > x0 && q[0] < x1 && q[1] > a ? q[1] : a, 0), roof = top(l.concat(g), -.4, .1, -.5, .5), low = g.filter(q => Math.abs(q[0]) < .5 && q[2] > .1).sort((a, b) => b[2]-a[2])[0]||[0,.95,.9], cowl = clamp(low[1], roof-.52, roof-.3), w = u.half[0];
  const hz = clamp(low[2]+.02, .75, 1.1), hood = Math.max(top(l, hz-.1, hz+1.5, -.45, .45), low[1]);
  // от своей машины в салоне остаётся только низ: капот и крылья. Крыша, рамки и зеркала салона свои
  const G0 = u.hi.geometry, ix = G0.index.array, ps = G0.attributes.position, h = new Uint8Array(ps.count), cut = new T.BufferGeometry(), id = []; for (let i = 0; i < ps.count; i++) { v.fromBufferAttribute(ps, i).applyMatrix4(u.hi.matrix); h[i] = v.z > hz+.05 || (v.y < cowl && v.z > hz-.35) ? 1 : 0; } for (let i = 0; i < ix.length; i += 3) if (h[ix[i]] && h[ix[i+1]] && h[ix[i+2]]) id.push(ix[i], ix[i+1], ix[i+2]); for (const k in G0.attributes) cut.setAttribute(k, G0.attributes[k]); cut.setIndex(ps.count > 65535 ? new T.Uint32BufferAttribute(id, 1) : new T.Uint16BufferAttribute(id, 1));
  return shapes[key] = { cut, full: G0, gl, roof, cowl, w, front: u.front, eye: [w*.4, clamp(cowl+.19, roof-.29, roof-.19), -.14], hood: [0, hood+.2, hz], one: !!SV.CARS[e.car].one, tall: roof > 1.8, sport: roof < 1.33 };
}

/* ---------- материал: свет фонарей набегает спереди, приборы светятся сами ---------- */
let mat, scr, ctx, cvs; const U = { uSun: { value: new T.Color() }, uFw: { value: new T.Vector3(0,0,1) }, uEye: { value: new T.Vector3() }, tScr: { value: null } };
function make() {
  cvs = document.createElement('canvas'); cvs.width = 512; cvs.height = 160; ctx = cvs.getContext('2d'); scr = new T.CanvasTexture(cvs); scr.colorSpace = T.SRGBColorSpace; scr.generateMipmaps = false; scr.minFilter = T.LinearFilter; U.tScr.value = scr;
  mat = G.shader({ side: T.DoubleSide, uniforms: U, vertexShader: 'attribute vec4 aC; attribute float aK; varying vec4 vC; varying float vK; varying vec3 vN2; varying vec2 vU; varying vec3 vP; void main(){ vC=aC; vK=aK; vU=uv; vN2=mat3(modelMatrix)*normal; vP=(modelMatrix*vec4(position,1.)).xyz-cameraPosition; gl_Position=projectionMatrix*svPlace(modelMatrix*vec4(position,1.)); gl_Position.z=mix(-gl_Position.w,gl_Position.z,.04); }',
    fragmentShader: `varying vec4 vC; varying float vK; varying vec3 vN2,vP; varying vec2 vU; uniform vec3 uSun,uFw,uEye; uniform sampler2D tScr;
    void main(){ if(uPass>.5) discard; vec3 V=normalize(-vP),N=normalize(vN2); if(dot(N,V)<0.) N=-N;
     if(vK>1.5){ gl_FragColor=vec4(vK>2.5?texture2D(tScr,vU).rgb*1.5:vC.rgb*vC.a,0.); return; }
     vec3 a=svStat(uEye.xz+uFw.xz*7.)+svDyn(uEye.xz+uFw.xz*4.),b=svStat(uEye.xz-uFw.xz*1.5); a/=1.+.35*max(a.r,max(a.g,a.b)); b/=1.+.5*max(b.r,max(b.g,b.b));
     vec3 D=normalize(uFw+vec3(0.,.75,0.)),H=normalize(D+V); float f=max(0.,dot(N,D)),s=pow(max(0.,dot(N,H)),mix(10.,60.,vK))*mix(.10,.75,vK),fr=pow(1.-max(0.,dot(N,V)),4.);
     vec3 lt=a*(.04+.36*f)+b*(.05+.18*max(0.,N.y))+uAmbU*(1.2+2.*max(0.,N.y))+uAmbH*.7+uSun*max(0.,dot(N,uMoonD))*.35; float gr=vK<.5?.88+.24*svN(vU*170.):1.;
     vec3 c=vC.rgb*gr*lt+(a+uAmbU*2.+uSun*.2)*(s+fr*.10*(.4+vK)); gl_FragColor=vec4(c,0.); }` });
}

/* ---------- сборка из простых тел ---------- */
class Mesh { constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.u = []; }
  add(g, col, kind, glow) { const q = g.index ? g.toNonIndexed() : g, a = q.attributes, n = a.position.count, c = C(col); this.p.push(...a.position.array); this.n.push(...a.normal.array); this.u.push(...a.uv.array); for (let i = 0; i < n; i++) { this.c.push(c.r, c.g, c.b, glow||1); this.k.push(kind||0); } g.dispose(); if (q !== g) q.dispose(); return this; }
  done() { const g = new T.BufferGeometry(), A = (k, l, s) => g.setAttribute(k, new T.Float32BufferAttribute(l, s)); A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.u, 2); A('aC', this.c, 4); A('aK', this.k, 1); const m = new T.Mesh(g, mat); m.layers.set(0); m.frustumCulled = false; m.renderOrder = -5; return m; } }
const v = (x, y, z) => new T.Vector3(x, y, z), tube = (pts, r, n, m) => new T.TubeGeometry(new T.CatmullRomCurve3(pts), n||16, r, m||8), box = (w, h, d, x, y, z, rx, ry) => { const g = new T.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); return g.translate(x, y, z); };
// профиль [z, y] тянем поперёк машины; у гладких стыков нормали общие
function sweep(pts, x0, x1, bow) { const n = pts.length, m = 10, p = [], u = [], ix = []; for (let i = 0; i <= m; i++) { const k = i/m, x = lerp(x0, x1, k), b = (bow||0)*(1-Math.pow(2*k-1, 2)); pts.forEach((q, j) => { p.push(x, q[1], q[0]+b); u.push(k*2, j/n); }); } for (let i = 0; i < m; i++) for (let j = 0; j < n-1; j++) { const a = i*n+j, b = a+n; ix.push(a, b, a+1, b, b+1, a+1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; }
let rig = null;
function build(e) {
  if (!mat) make(); drop(); const Z = shape(e), [ex, ey, ez] = Z.eye, col = new T.Color(SV.COLORS[e.col][1]), g = new T.Group(), a = new Mesh(), cy = Math.max(Z.cowl-ey, -.19), ry = Z.roof-ey-.015, L = Z.w-ex, Rr = -Z.w-ex, dark = '#191a1d', mid = '#26272b', trim = '#8d9298', acc = '#'+col.clone().lerp(new T.Color('#777777'), .15).getHexString();
  // торпедо и полка под стеклом
  a.add(sweep([[1.22,cy-.01],[.98,cy],[.78,cy-.012],[.68,cy-.035],[.635,cy-.075],[.64,cy-.13]], L, Rr, .05), dark); a.add(sweep([[.64,cy-.13],[.632,cy-.142],[.64,cy-.155]], L, Rr, .05), acc, 1); a.add(sweep([[.64,cy-.155],[.60,cy-.2],[.62,cy-.34],[.78,cy-.6]], L, Rr, .05), mid);
  // козырёк приборов и сами приборы
  const by = cy-.055; a.add(sweep([[.80,by+.03],[.66,by+.078],[.565,by+.072],[.55,by+.058]], .17, -.17, .0), '#141518'); for (const s of [-1,1]) a.add(tube([v(s*.17,by+.07,.56), v(s*.185,by+.03,.565), v(s*.18,by-.03,.6)], .011, 8, 6), '#141518'); a.add(box(.335,.125,.02,0,by-.002,.615,.22), '#08090b', 1);
  const face = (w, h, x, y, z, rx, u0, u1) => { const q = new T.PlaneGeometry(w, h); q.rotateY(Math.PI); q.rotateX(rx); q.translate(x, y, z); const uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, lerp(u0, u1, uv.getX(i))); return q; }; a.add(face(.315, .108, 0, by, .602, .22, 0, .66), '#fff', 3);
  // экран посередине: у электромобиля крупный
  const cx = -ex-.04, big = Z.one ? 1.55 : 1; a.add(box(.2*big,.13*big,.018,cx,cy-.02-(big-1)*.05,.655,.16,-.22), '#0a0b0d', 1); { const q = face(.185*big,.115*big,0,0,-.0105,0,.67,1); q.rotateX(.16); q.rotateY(-.22); q.translate(cx, cy-.02-(big-1)*.05, .655); a.add(q, '#fff', 3); }
  // дефлекторы
  for (const x of [L-.1, cx+.19*big, cx-.19*big, Rr+.13]) { a.add(new T.TorusGeometry(.034, .004, 6, 20).translate(x, cy-.095, .642), '#5a5f66', 1); a.add(new T.CircleGeometry(.034, 16).rotateY(Math.PI).translate(x, cy-.095, .645), '#070708'); a.add(box(.064,.004,.008,x,cy-.095,.64), '#5a5f66', 1); }
  // стойки, рамка стекла, крыша, двери
  const tw = Z.w*.74, tl = tw-ex, tr = -tw-ex, pr = Z.tall ? .047 : .038; for (const [b, t, s] of [[L-.01, tl, 1], [Rr+.01, tr, -1]]) { a.add(tube([v(b,cy-.05,1.12), v(lerp(b,t,.45),lerp(cy,ry,.52),.78), v(t,ry-.005,.36), v(t-s*.005,ry+.012,-.1), v(t,ry,-.9)], pr, 26, 10), '#1b1c20'); a.add(sweep([[1.2,0],[.6,0],[0,.012],[-.8,.02]], 0, .07, 0).rotateY(0).translate(b-(s > 0 ? .05 : .02), cy-.035, 0), dark); a.add(new T.PlaneGeometry(2, .62).rotateY(-s*Math.PI/2).translate(b, cy-.34, .2), mid); a.add(box(.012,.01,.5,b-s*.03,cy-.075,.3), acc, 1);
    a.add(new T.SphereGeometry(1,18,12).scale(.09,.052,.045).translate(b+s*.15,cy+.05,.78), acc, 1); a.add(tube([v(b,cy-.02,.82), v(b+s*.08,cy+.02,.8)], .016, 4, 6), '#141518'); a.add(new T.CircleGeometry(1, 24).scale(.078,.042,1).rotateY(Math.PI).translate(b+s*.15,cy+.05,.732), '#4a5666', 1); }
  a.add(sweep([[.40,ry-.018],[.34,ry-.012],[.1,ry+.014],[-.9,ry+.02]], tl, tr, .06), '#202126'); for (const s of [0, -ex*2]) a.add(box(.34,.012,.13,s,ry-.012,.3,.12), '#26272c');
  const body = a.done(); g.add(body);
  // руль
  const w = new Mesh(), r = Z.tall ? .192 : .176, flat = !Z.tall && !Z.one, ring = []; for (let i = 0; i < 40; i++) { const q = i/40*Math.PI*2; ring.push(v(Math.cos(q)*r, Math.max(Math.sin(q)*r, flat ? -r*.8 : -9), 0)); } const rim = new T.TubeGeometry(new T.CatmullRomCurve3(ring, true), 64, .0145, 10, true); w.add(rim, '#15161a'); w.add(box(.026,.034,.031,0,r,0), acc, 1);
  for (const q of Z.one ? [0, Math.PI] : [.12, Math.PI-.12, -Math.PI/2]) { const x = Math.cos(q), y = Math.sin(q), d = flat && y < -.9 ? r*.8 : r; w.add(tube([v(x*.03,y*.03,.014), v(x*d*.6,y*d*.6,.01), v(x*d,y*d,0)], .0115, 8, 6), trim, 1); } w.add(new T.CylinderGeometry(.056,.062,.03,24).rotateX(Math.PI/2), '#1c1d21'); w.add(new T.TorusGeometry(.053,.003,6,28).translate(0,0,-.016), acc, 1); for (const s of [-1,1]) for (const y of [.012,-.014]) w.add(box(.026,.012,.01,s*.088,y,-.006), '#0b0c0e', 1);
  // руки в перчатках держат обод
  for (const s of [-1,1]) { const q = .22, x = s*Math.cos(q)*r, y = Math.sin(q)*r; w.add(new T.SphereGeometry(1,14,10).scale(.031,.044,.026).rotateZ(-s*.2).translate(x+s*.012,y,-.017), '#23262c'); for (let i = 0; i < 4; i++) { const t = (i-1.4)*.0205; w.add(tube([v(x+s*.03,y+t,-.012), v(x+s*.022,y+t,.021), v(x-s*.012,y+t*.95,.024), v(x-s*.024,y+t*.9,.004)], .0098, 8, 6), '#23262c'); } w.add(tube([v(x-s*.004,y+.026,-.026), v(x-s*.024,y+.047,-.02), v(x-s*.03,y+.058,-.004)], .0105, 7, 6), '#23262c'); w.add(new T.TorusGeometry(.029,.0045,6,16).rotateX(1.1).translate(x+s*.022,y-.043,-.034), '#4a4f58'); }
  const col2 = new T.Group(), wh = w.done(); col2.position.set(0, cy-.128, .455); col2.rotation.x = .34; col2.add(wh); g.add(col2); const arms = [-1,1].map(s => { const q = new Mesh(); q.add(new T.CylinderGeometry(.056,.031,1,14,1,true).rotateX(-Math.PI/2).translate(0,0,.5), '#1d2230'); const m = q.done(); m.userData.s = s; g.add(m); return m; });
  g.scale.setScalar(K); G.scene.add(g); rig = { g, wh, col2, arms, id: e.id+'|'+e.car+'|'+e.col, Z, a: 0, at: 0, r }; return rig;
}
function drop() { if (!rig) return; back(rig); G.scene.remove(rig.g); rig.g.traverse(m => m.geometry && m.geometry.dispose()); rig = null; }
E.clear = drop;

/* ---------- экран приборов ---------- */
function screen(e, Z) {
  const x = ctx, sp = Math.round(Math.hypot(e.vx, e.vz)*3.6), q = SV.gauge.rev(e, SV.rules.raceTime()), k = clamp(q.rpm/8.8, 0, 1), hot = SV.COLORS[e.col][1]; x.fillStyle = '#05070b'; x.fillRect(0,0,512,160); x.textBaseline = 'alphabetic';
  for (let i = 0; i < 26; i++) { const on = i/26 < k; x.fillStyle = i > 21 ? (on ? '#ff3b30' : '#40110f') : on ? '#eef4ff' : '#1d2530'; x.fillRect(14+i*12, 14+Math.max(0, 9-i)*1.4, 9, 26-Math.max(0, 9-i)*1.4); }
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '600 74px "Unbounded",sans-serif'; x.fillText(String(sp), 172, 118); x.font = '500 17px "Golos Text",sans-serif'; x.fillStyle = '#9fb0c4'; x.fillText('км/ч', 172, 146); x.font = '600 44px "Unbounded",sans-serif'; x.fillStyle = '#ffb14a'; x.fillText(Z.one ? 'D' : String((q.gear|0)+1), 296, 110);
  const h = clamp(e.hp/SV.rules.maxHp(e), 0, 1); x.fillStyle = '#1d2530'; x.fillRect(16,60,12,88); x.fillStyle = h < .3 ? '#ff3b30' : '#38d68a'; x.fillRect(16,60+88*(1-h),12,88*h);
  x.fillStyle = '#0b1420'; x.fillRect(343,0,169,160); x.fillStyle = hot; x.fillRect(343,0,169,5); const p = S.rank.indexOf(e)+1; x.fillStyle = '#fff'; x.font = '600 70px "Unbounded",sans-serif'; x.fillText(String(p||1), 428, 96); x.font = '500 20px "Golos Text",sans-serif'; x.fillStyle = '#9fb0c4'; x.fillText('место', 428, 132); scr.needsUpdate = true;
}

/* ---------- каждый кадр: куда поставить камеру. Возвращает угол обзора ---------- */
const m4 = new T.Matrix4(), q4 = new T.Quaternion(), e4 = new T.Euler(0,0,0,'YXZ'), p3 = new T.Vector3(), at = new T.Vector3(), a3 = new T.Vector3();
let lean = 0, nod = 0, turn = 0;
E.place = (mode, e, cam, look, dt, tall) => {
  const Z = shape(e), u = e.mesh.userData, in3 = mode === 2, o = in3 ? Z.eye : Z.hood, sp = Math.hypot(e.vx, e.vz), k = 1-Math.exp(-dt*7); lean = lerp(lean, clamp((e.yaw||0)*sp*.0022, -.06, .06), k); nod = lerp(nod, u.pitch||0, k); turn = lerp(turn, clamp((e.yaw||0)*.13, -.16, .16), 1-Math.exp(-dt*5));
  e4.set((u.gp||0)+nod*.6, e.h, (u.roll||0)*.8); q4.setFromEuler(e4); p3.set(o[0]+(in3 ? lean*.5 : 0), o[1]+(u.sy||0)*.7, o[2]).applyQuaternion(q4); at.set(e.x, e.y, e.z).add(p3); cam.position.copy(at); a3.set(Math.sin(turn)*10, in3 ? (tall ? .5 : -.62) : -.75, Math.cos(turn)*10).applyQuaternion(q4); look.copy(at).add(a3);
  if (in3) { const id = e.id+'|'+e.car+'|'+e.col; if (!rig || rig.id !== id) build(e); const r = rig; r.g.visible = true; if (u.hi.geometry !== Z.cut) { u.hi.geometry = Z.cut; r.u = u; r.gl = u.body.children.find(m => m.renderOrder === 3); r.gl.visible = false; } r.g.position.copy(at); if (tall) r.g.position.y -= .06; r.g.quaternion.copy(q4); U.uEye.value.copy(at); U.uFw.value.set(Math.sin(e.h), 0, Math.cos(e.h)); const L = S.w && S.w.look; if (L) U.uSun.value.set(L.moonC).multiplyScalar(L.moonI||0);
    r.a = lerp(r.a, clamp(e.st||0, -1, 1)*1.45, 1-Math.exp(-dt*9)); r.wh.rotation.z = r.a; r.col2.updateMatrix(); for (const m of r.arms) { const s = m.userData.s, q = .22; a3.set(s*(Math.cos(q)*r.r+.02), Math.sin(q)*r.r-.045, -.036).applyAxisAngle(ZA, r.a).applyMatrix4(r.col2.matrix); m.position.copy(a3); p3.set(s*.33, a3.y-.36, .02); m.scale.set(1, 1, a3.distanceTo(p3)); m.up.set(0, 1, 0); m4.lookAt(p3, a3, m.up); m.quaternion.setFromRotationMatrix(m4); }
    r.at -= dt; if (r.at <= 0) { r.at = .1; screen(e, Z); } }
  return in3 ? (tall ? 78 : 64)+clamp(sp/66, 0, 1.3)*4+(e.tail > 0 ? 7 : 0) : (tall ? 74 : 60)+clamp(sp/66, 0, 1.3)*12+(e.tail > 0 ? 12 : 0);
};
const ZA = new T.Vector3(0, 0, 1);
const back = r => { if (r.u) { r.u.hi.geometry = r.Z.full; r.gl.visible = true; r.u = null; } };
E.hide = () => { if (rig && rig.g.visible) { rig.g.visible = false; back(rig); } };
})();
