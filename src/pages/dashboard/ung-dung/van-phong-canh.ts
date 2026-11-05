import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Dựng cảnh văn phòng 3D (three.js, khối low-poly, không tải mô hình ngoài).
 * Mỗi phòng ban một khu sàn màu; người có việc ngồi bàn, người rảnh đi lại ở sảnh/cà phê/game.
 * Trả về `capNhat(trạng thái)` để đổi màu màn hình/đèn mà không dựng lại cảnh, và `huy()`.
 */
export type TT = 'lam' | 'duyet' | 'cho' | 'ranh';
export type NguoiCanh = { id: string; ten: string; ai: boolean; khu: string; tt: TT };
export const MAU_TT: Record<TT, number> = { lam: 0x22c55e, duyet: 0x3b82f6, cho: 0xf59e0b, ranh: 0x64748b };
const MAU_KHU = [0x3f6e4a, 0x3b4f8a, 0x7a4a3a, 0x5b4a8a, 0x2f6f73, 0x80602f, 0x6a3a5a];
const O = 2.4; // khoảng cách bàn

type Nguoi = { goc: THREE.Group; than: THREE.Mesh; den: THREE.Mesh; manHinh?: THREE.Mesh; ngoi: THREE.Vector3; dich: THREE.Vector3; pha: number; tt: TT; ai: boolean };

function chuSan(chu: string, w: number, mau = '#e2e8f0') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = mau; g.font = '600 52px system-ui, sans-serif'; g.textBaseline = 'middle';
  g.fillText(chu.toUpperCase().split('').join(' '), 8, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 96 / 512), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.55, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

function nhanTen(chu: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 112;
  const g = c.getContext('2d')!;
  g.font = '600 46px system-ui, sans-serif';
  const w = Math.min(500, g.measureText(chu).width + 44);
  g.fillStyle = 'rgba(15,23,42,.85)'; g.beginPath(); g.roundRect((512 - w) / 2, 14, w, 84, 30); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(chu, 256, 57);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  s.scale.set(2.6, 0.57, 1); s.renderOrder = 10;
  return s;
}

const vl = (mau: number, them: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: mau, roughness: 0.75, ...them });
function hop(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y + h / 2, z); k.castShadow = k.receiveShadow = true; return k;
}

function cay(x: number, z: number, to = 1) {
  const g = new THREE.Group();
  g.add(hop(0.5 * to, 0.5 * to, 0.5 * to, vl(0xe5e7eb)));
  const la = vl(0x2f7d4a, { flatShading: true });
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 * to, 0), la);
    l.position.set((Math.random() - 0.5) * 0.4 * to, (0.8 + i * 0.28) * to, (Math.random() - 0.5) * 0.4 * to); l.castShadow = true; g.add(l);
  }
  g.position.set(x, 0, z); return g;
}

function denTha(x: number, z: number, canh: THREE.Scene, sang = false) {
  const g = new THREE.Group();
  const day = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 3), vl(0x111827)); day.position.y = 5.5; g.add(day);
  const chao = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.4, 16, 1, true), vl(0xf5c46b, { emissive: 0xf5c46b, emissiveIntensity: 0.9, side: THREE.DoubleSide }));
  chao.position.y = 3.9; g.add(chao);
  g.position.set(x, 0, z); canh.add(g);
  if (sang) { const p = new THREE.PointLight(0xffc977, 6, 9, 1.6); p.position.set(x, 3.6, z); canh.add(p); }
}

function ban(x: number, z: number, ai: boolean) {
  const g = new THREE.Group();
  const trang = vl(0xf1f5f9), chan = vl(0x94a3b8);
  g.add(hop(1.8, 0.08, 0.9, trang, 0, 0.75, 0));
  for (const [a, b] of [[-0.8, -0.38], [0.8, -0.38], [-0.8, 0.38], [0.8, 0.38]]) g.add(hop(0.06, 0.75, 0.06, chan, a, 0, b));
  g.add(hop(0.9, 0.55, 0.05, vl(0x0f172a), 0, 0.95, -0.3));
  const mh = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.47), new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0x000000 }));
  mh.position.set(0, 1.225, -0.27); g.add(mh);
  g.add(hop(0.6, 0.03, 0.22, vl(0x334155), 0, 0.83, 0.1));
  // ghế
  const ghe = vl(ai ? 0x6d28d9 : 0x1f2937);
  g.add(hop(0.6, 0.08, 0.6, ghe, 0, 0.45, 0.85));
  g.add(hop(0.6, 0.6, 0.08, ghe, 0, 0.53, 1.13));
  g.add(hop(0.08, 0.45, 0.08, chan, 0, 0, 0.85));
  g.position.set(x, 0, z);
  return { g, mh };
}

function taoNguoi(ai: boolean, i: number): Nguoi {
  const goc = new THREE.Group();
  const ao = ai ? 0x7c3aed : [0x2563eb, 0xdc2626, 0x0d9488, 0xea580c, 0x334155, 0xbe185d][i % 6];
  const than = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 4, 10), vl(ao));
  than.position.y = 0.85; than.castShadow = true; goc.add(than);
  const dau = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), vl(ai ? 0xc4b5fd : [0xf1c27d, 0xe0ac69, 0xc68642][i % 3], ai ? { emissive: 0x7c3aed, emissiveIntensity: 0.25 } : {}));
  dau.position.y = 1.42; dau.castShadow = true; goc.add(dau);
  if (!ai) { const toc = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), vl(0x1f1a17)); toc.position.y = 1.45; goc.add(toc); }
  else { const ang = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22), vl(0xa78bfa)); ang.position.y = 1.7; goc.add(ang); }
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.4, 3, 6), vl(0x1e293b)); c.position.set(0.1 * s, 0.3, 0); c.name = 'chan'; goc.add(c); }
  const den = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: MAU_TT.ranh }));
  den.position.y = 1.95; goc.add(den);
  return { goc, than, den, ngoi: new THREE.Vector3(), dich: new THREE.Vector3(), pha: Math.random() * 10, tt: 'ranh', ai };
}

export function dungCanh(khung: HTMLElement, ds: NguoiCanh[], chonNguoi: (id: string) => void) {
  const rd = new THREE.WebGLRenderer({ antialias: true });
  rd.setPixelRatio(Math.min(2, devicePixelRatio)); rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFSoftShadowMap;
  rd.outputColorSpace = THREE.SRGBColorSpace; rd.toneMapping = THREE.ACESFilmicToneMapping;
  khung.appendChild(rd.domElement);
  const canh = new THREE.Scene(); canh.background = new THREE.Color(0x151c2e); canh.fog = new THREE.Fog(0x151c2e, 70, 160);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const dk = new OrbitControls(cam, rd.domElement);
  dk.enableDamping = true; dk.maxPolarAngle = Math.PI * 0.44; dk.minDistance = 8; dk.maxDistance = 60;

  canh.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2e24, 1.5)); canh.add(new THREE.AmbientLight(0xffffff, 0.35));
  rd.toneMappingExposure = 1.15;
  const mt = new THREE.DirectionalLight(0xfff1dc, 1.6); mt.position.set(15, 25, 10); mt.castShadow = true;
  mt.shadow.mapSize.set(2048, 2048); Object.assign(mt.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40 }); canh.add(mt);

  // ── Xếp khu: phòng ban theo số người, cộng 3 khu chung (sảnh, cà phê, game) ──
  const nhom = new Map<string, NguoiCanh[]>();
  for (const n of ds) nhom.set(n.khu, [...(nhom.get(n.khu) || []), n]);
  const khu = [...nhom.entries()].map(([ten, ng]) => {
    const cot = Math.min(5, Math.max(2, Math.ceil(Math.sqrt(ng.length * 1.3))));
    return { ten, ng, cot, w: cot * O + 1.6, d: Math.ceil(ng.length / cot) * (O + 0.4) + 2, x: 0, z: 0, chung: '' };
  });
  const chung = [{ ten: 'Sảnh', chung: 'sanh', w: 8, d: 7 }, { ten: 'Cà phê', chung: 'caphe', w: 7, d: 6 }, { ten: 'Game zone', chung: 'game', w: 6, d: 6 }]
    .map((k) => ({ ...k, ng: [] as NguoiCanh[], cot: 0, x: 0, z: 0 }));
  const tat = [...khu, ...chung], RONG = Math.max(22, Math.sqrt(tat.reduce((s, k) => s + k.w * k.d, 0)) * 1.25);
  let x = 0, z = 0, sau = 0;
  for (const k of tat) { if (x + k.w > RONG && x > 0) { x = 0; z += sau + 1.5; sau = 0; } k.x = x; k.z = z; x += k.w + 1.5; sau = Math.max(sau, k.d); }
  const tongW = Math.max(...tat.map((k) => k.x + k.w)), tongD = Math.max(...tat.map((k) => k.z + k.d));
  const lech = new THREE.Vector3(-tongW / 2, 0, -tongD / 2);

  const san = new THREE.Mesh(new THREE.PlaneGeometry(tongW + 8, tongD + 8), vl(0x4a3b30, { roughness: 0.85 }));
  san.rotation.x = -Math.PI / 2; san.receiveShadow = true; canh.add(san);
  // tường kính phía sau + hai bên
  const kinh = new THREE.MeshStandardMaterial({ color: 0x1e293b, transparent: true, opacity: 0.55, roughness: 0.2 });
  canh.add(hop(tongW + 8, 4.5, 0.15, kinh, 0, 0, -tongD / 2 - 4));
  canh.add(hop(0.15, 4.5, tongD + 8, kinh, -tongW / 2 - 4, 0, 0));

  const nguoi = new Map<string, Nguoi>(), diem: Record<string, THREE.Vector3[]> = { sanh: [], caphe: [], game: [] };
  const trungTam = (k: { x: number; z: number; w: number; d: number }) => new THREE.Vector3(k.x + k.w / 2, 0, k.z + k.d / 2).add(lech);
  tat.forEach((k, i) => {
    const c = trungTam(k);
    const nen = new THREE.Mesh(k.chung === 'sanh' ? new THREE.CircleGeometry(Math.min(k.w, k.d) / 2, 40) : new THREE.PlaneGeometry(k.w, k.d),
      vl(k.chung === 'caphe' ? 0x3b2a20 : k.chung === 'game' ? 0x7a3b3b : k.chung === 'sanh' ? 0x1f2430 : MAU_KHU[i % MAU_KHU.length], { roughness: 0.95 }));
    nen.rotation.x = -Math.PI / 2; nen.position.set(c.x, 0.01, c.z); nen.receiveShadow = true; canh.add(nen);
    const chu = chuSan(`${k.ten}${k.ng.length ? ' · ' + k.ng.length : ''}`, Math.min(k.w * 0.9, 9));
    chu.position.set(c.x, 0.02, k.z + lech.z + k.d - 0.45); canh.add(chu);
    denTha(c.x, c.z, canh, true);
    if (k.chung === 'sanh') {
      const sofa = vl(0xe5e7eb);
      canh.add(hop(3.2, 0.45, 1, sofa, c.x, 0, c.z - 1.6), hop(3.2, 0.5, 0.3, sofa, c.x, 0.45, c.z - 2));
      for (const s of [-1, 1]) canh.add(hop(0.9, 0.45, 0.9, vl(0xea580c), c.x + 2.2 * s, 0, c.z - 0.4));
      canh.add(hop(1.4, 0.35, 0.8, vl(0x7c5a3c), c.x, 0, c.z - 0.3));
      canh.add(cay(c.x + 3, c.z + 2), cay(c.x - 3, c.z + 2));
    } else if (k.chung === 'caphe') {
      canh.add(hop(k.w - 1, 1.05, 0.8, vl(0x8b5a2b), c.x, 0, k.z + lech.z + 0.8));
      canh.add(hop(k.w - 1, 0.06, 0.95, vl(0xd6d3d1), c.x, 1.05, k.z + lech.z + 0.8));
      for (let j = 0; j < 3; j++) canh.add(hop(0.35, 0.5, 0.35, vl(0x1f2937), c.x - 1.5 + j * 1.5, 1.1, k.z + lech.z + 0.6));
      for (const [a, b] of [[-1.5, 1.2], [1.5, 1.2]]) {
        canh.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 20), vl(0xf8fafc)).translateX(c.x + a).translateY(0.75).translateZ(c.z + b));
        canh.add(hop(0.08, 0.75, 0.08, vl(0x334155), c.x + a, 0, c.z + b));
      }
    } else if (k.chung === 'game') {
      for (let j = 0; j < 2; j++) {
        const may = new THREE.Group();
        may.add(hop(0.9, 1.9, 0.8, vl(0x1e1b4b)));
        const mh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.55), new THREE.MeshBasicMaterial({ color: [0xec4899, 0x22d3ee][j] }));
        mh.position.set(0, 1.4, 0.41); may.add(mh);
        may.position.set(c.x - 1.2 + j * 2.4, 0, k.z + lech.z + 0.7); canh.add(may);
      }
      const tv = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.3), new THREE.MeshBasicMaterial({ color: 0x6d28d9 }));
      tv.position.set(c.x, 1.6, k.z + lech.z + 0.2); canh.add(tv);
      canh.add(hop(2.2, 0.4, 0.9, vl(0x0f766e), c.x, 0, c.z + 1));
    } else {
      canh.add(cay(k.x + lech.x + 0.5, k.z + lech.z + 0.5, 0.9));
      k.ng.forEach((n, j) => {
        const bx = k.x + lech.x + 1.6 + (j % k.cot) * O, bz = k.z + lech.z + 1.2 + Math.floor(j / k.cot) * (O + 0.4);
        const b = ban(bx, bz, n.ai); canh.add(b.g);
        const p = taoNguoi(n.ai, nguoi.size);
        p.ngoi.set(bx, 0, bz + 0.85); p.manHinh = b.mh;
        p.goc.position.copy(p.ngoi); p.goc.userData.id = n.id;
        canh.add(p.goc); nguoi.set(n.id, p);
      });
    }
    if (k.chung) for (let j = 0; j < 8; j++) diem[k.chung].push(new THREE.Vector3(c.x + (Math.random() - 0.5) * (k.w - 2), 0, c.z + (Math.random() - 0.3) * (k.d - 2.5)));
  });
  const tatDiem = [...diem.sanh, ...diem.caphe, ...diem.game];
  for (let i = 0; i < 6; i++) canh.add(cay(lech.x - 2.5 + Math.random() * (tongW + 5), lech.z + tongD + 2.5, 1.2));

  // Toàn cảnh: lùi camera vừa đủ để cả mặt sàn lọt khung, tính theo cả góc dọc lẫn góc ngang (khung dọc trên điện thoại).
  let daXoay = false; dk.addEventListener('start', () => { daXoay = true; });
  const toanCanh = () => {
    const r = Math.hypot(tongW + 4, tongD + 4) / 2, doc = THREE.MathUtils.degToRad(cam.fov) / 2;
    const ngang = Math.atan(Math.tan(doc) * cam.aspect), kc = (r / Math.sin(Math.min(doc, ngang))) * 1.02;
    dk.maxDistance = Math.max(60, kc * 1.6);
    cam.position.copy(new THREE.Vector3(0.12, 0.95, 1).normalize().multiplyScalar(kc)); dk.target.set(0, 0, 0); dk.update(); daXoay = false;
  };

  // ── Tương tác ──
  const tia = new THREE.Raycaster(), chuot = new THREE.Vector2();
  let nhan: THREE.Sprite | null = null, chon = '', luot = '';
  const timNguoi = (e: PointerEvent) => {
    const r = rd.domElement.getBoundingClientRect();
    chuot.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    tia.setFromCamera(chuot, cam);
    for (const h of tia.intersectObjects([...nguoi.values()].map((p) => p.goc), true)) {
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData.id) o = o.parent;
      if (o) return o.userData.id as string;
    }
    return '';
  };
  const datNhan = (id: string) => {
    if (nhan) { nhan.parent?.remove(nhan); nhan.material.map?.dispose(); nhan.material.dispose(); nhan = null; }
    const p = nguoi.get(id), n = ds.find((d) => d.id === id);
    if (p && n) { nhan = nhanTen(n.ten); nhan.position.y = 2.45; p.goc.add(nhan); }
  };
  let xuong = { x: 0, y: 0 };
  const onDown = (e: PointerEvent) => { xuong = { x: e.clientX, y: e.clientY }; };
  const onUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - xuong.x, e.clientY - xuong.y) > 5) return;
    const id = timNguoi(e); if (!id) return;
    chon = id; datNhan(id); chonNguoi(id);
  };
  const onMove = (e: PointerEvent) => {
    const id = timNguoi(e); rd.domElement.style.cursor = id ? 'pointer' : 'grab';
    if (id !== luot) { luot = id; datNhan(id || chon); }
  };
  rd.domElement.addEventListener('pointerdown', onDown);
  rd.domElement.addEventListener('pointerup', onUp);
  rd.domElement.addEventListener('pointermove', onMove);

  const doiCo = () => { const w = khung.clientWidth, h = khung.clientHeight; rd.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); if (!daXoay) toanCanh(); };
  const ro = new ResizeObserver(doiCo); ro.observe(khung); doiCo();

  const dongHo = new THREE.Clock(), tamDung = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let khungHinh = 0;
  const ve = () => {
    khungHinh = requestAnimationFrame(ve);
    const dt = Math.min(0.05, dongHo.getDelta()), t = dongHo.elapsedTime;
    for (const p of nguoi.values()) {
      const ngoi = p.tt !== 'ranh';
      const dich = ngoi ? p.ngoi : p.dich;
      const kc = p.goc.position.distanceTo(dich);
      const chay = kc > 0.08 && !tamDung;
      if (chay) {
        const v = dich.clone().sub(p.goc.position).setY(0).normalize();
        p.goc.position.addScaledVector(v, Math.min(kc, dt * 1.6));
        p.goc.rotation.y = Math.atan2(v.x, v.z);
      } else if (tamDung) p.goc.position.copy(dich);
      if (!ngoi && kc <= 0.08 && tatDiem.length && Math.random() < dt * 0.25) p.dich.copy(tatDiem[(Math.random() * tatDiem.length) | 0]);
      if (ngoi && kc <= 0.08) p.goc.rotation.y = Math.PI;
      p.goc.children.forEach((c) => { if (c.name === 'chan') c.rotation.x = chay ? Math.sin(t * 9 + p.pha + c.position.x * 30) * 0.5 : 0; });
      p.than.position.y = 0.85 + (ngoi && kc <= 0.08 ? -0.25 : 0) + (chay ? Math.abs(Math.sin(t * 9 + p.pha)) * 0.04 : 0);
      if (p.tt === 'lam' && !tamDung) p.den.scale.setScalar(1 + Math.sin(t * 4 + p.pha) * 0.3);
    }
    dk.update(); rd.render(canh, cam);
  };
  ve();

  return {
    capNhat(moi: NguoiCanh[]) {
      for (const n of moi) {
        const p = nguoi.get(n.id); if (!p) continue;
        if (n.tt === 'ranh' && p.tt !== 'ranh' && tatDiem.length) p.dich.copy(tatDiem[(Math.random() * tatDiem.length) | 0]);
        p.tt = n.tt;
        (p.den.material as THREE.MeshBasicMaterial).color.setHex(MAU_TT[n.tt]); p.den.scale.setScalar(1);
        const mh = p.manHinh?.material as THREE.MeshStandardMaterial | undefined;
        if (mh) { mh.emissive.setHex(n.tt === 'ranh' ? 0x000000 : n.tt === 'lam' ? 0x16a34a : n.tt === 'duyet' ? 0x2563eb : 0x92400e); mh.emissiveIntensity = n.tt === 'ranh' ? 0 : 1.2; }
      }
    },
    chon(id: string) { chon = id; datNhan(id); },
    toanCanh,
    huy() {
      cancelAnimationFrame(khungHinh); ro.disconnect(); dk.dispose();
      rd.domElement.removeEventListener('pointerdown', onDown); rd.domElement.removeEventListener('pointerup', onUp); rd.domElement.removeEventListener('pointermove', onMove);
      canh.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mt = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mt) ? mt : mt ? [mt] : []).forEach((x) => { (x as THREE.MeshBasicMaterial).map?.dispose(); x.dispose(); }); });
      rd.dispose(); rd.domElement.remove();
    },
  };
}
