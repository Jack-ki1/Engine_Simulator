import * as THREE from 'three';

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const mod = (a: number, b: number) => ((a % b) + b) % b;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const sat = (v: number) => clamp(v, 0, 1);
export const smooth = (t: number) => {
  const u = sat(t);
  return u * u * (3 - 2 * u);
};

export function xf(
  g: THREE.BufferGeometry,
  p?: [number, number, number] | null,
  r?: [number, number, number] | null,
  s?: number | [number, number, number] | null,
): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  if (r) q.setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'XYZ'));
  const sc =
    s == null
      ? V3(1, 1, 1)
      : typeof s === 'number'
        ? V3(s, s, s)
        : V3(s[0], s[1], s[2]);
  m.compose(p ? V3(p[0], p[1], p[2]) : V3(0, 0, 0), q, sc);
  g.applyMatrix4(m);
  return g;
}

export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const gs = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const g of gs) {
    if (!g.attributes.normal) g.computeVertexNormals();
    total += g.attributes.position.count;
  }
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  let offset = 0;
  for (const g of gs) {
    const c = g.attributes.position.count;
    pos.set((g.attributes.position.array as Float32Array).subarray(0, c * 3), offset * 3);
    nor.set((g.attributes.normal.array as Float32Array).subarray(0, c * 3), offset * 3);
    offset += c;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

export function axisRot(g: THREE.BufferGeometry, axis?: 'x' | 'y' | 'z'): THREE.BufferGeometry {
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  else if (axis === 'z') g.rotateX(Math.PI / 2);
  return g;
}

export const G = {
  box: (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d),

  /** Chamfered box: crisp 45° bevels catch specular highlights like machined parts */
  cbox(w: number, h: number, d: number, c?: number): THREE.BufferGeometry {
    const ch = Math.min(c == null ? 0.025 : c, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
    const a = w / 2 - ch;
    const b = h / 2 - ch;
    const s = new THREE.Shape();
    s.moveTo(-a, -b);
    s.lineTo(a, -b);
    s.lineTo(a, b);
    s.lineTo(-a, b);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: Math.max(1e-4, d - 2 * ch),
      bevelEnabled: true,
      bevelThickness: ch,
      bevelSize: ch,
      bevelSegments: 1,
      steps: 1,
    });
    g.translate(0, 0, -(d - 2 * ch) / 2);
    return g;
  },

  cyl: (r: number, h: number, seg = 20, axis?: 'x' | 'y' | 'z') =>
    axisRot(new THREE.CylinderGeometry(r, r, h, seg), axis),

  cone: (rt: number, rb: number, h: number, seg = 20, axis?: 'x' | 'y' | 'z') =>
    axisRot(new THREE.CylinderGeometry(rt, rb, h, seg), axis),

  hex: (r: number, h: number, axis?: 'x' | 'y' | 'z') =>
    axisRot(new THREE.CylinderGeometry(r, r, h, 6), axis),

  torus(R: number, r: number, axis?: 'x' | 'y' | 'z', seg = 28, tub = 8) {
    const g = new THREE.TorusGeometry(R, r, tub, seg);
    if (axis === 'x') g.rotateY(Math.PI / 2);
    else if (axis === 'y') g.rotateX(Math.PI / 2);
    return g;
  },

  sphere: (r: number, a = 16, b = 10) => new THREE.SphereGeometry(r, a, b),

  /** Crisp-corner lathe: splits interior profile points so normals never smear across sharp steps */
  lathe(pts: Array<[number, number]>, seg = 28, axis?: 'x' | 'y' | 'z'): THREE.BufferGeometry {
    const out: THREE.Vector2[] = [];
    const e = 0.004;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const a = pts[i - 1];
      const b = pts[i + 1];
      if (a && b) {
        const da = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1;
        const db = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
        const ea = Math.min(e, da / 3);
        const eb = Math.min(e, db / 3);
        out.push(new THREE.Vector2(p[0] + ((a[0] - p[0]) / da) * ea, p[1] + ((a[1] - p[1]) / da) * ea));
        out.push(new THREE.Vector2(p[0] + ((b[0] - p[0]) / db) * eb, p[1] + ((b[1] - p[1]) / db) * eb));
      } else {
        out.push(new THREE.Vector2(p[0], p[1]));
      }
    }
    return axisRot(new THREE.LatheGeometry(out, seg), axis);
  },

  curve: (pts: Array<[number, number, number]>) =>
    new THREE.CatmullRomCurve3(pts.map((p) => V3(p[0], p[1], p[2])), false, 'centripetal'),

  tube(
    pts: Array<[number, number, number]> | THREE.CatmullRomCurve3,
    r: number,
    tubSeg?: number,
    radSeg = 12,
  ) {
    const c = Array.isArray(pts) ? G.curve(pts) : pts;
    const nPts = 'points' in c && Array.isArray(c.points) ? c.points.length : 6;
    return new THREE.TubeGeometry(c, tubSeg || Math.max(12, nPts * 7), r, radSeg, false);
  },

  /** Sub-segment of a curve (silicone hose couplers, flex joints) */
  subTube(c: THREE.CatmullRomCurve3, t0: number, t1: number, r: number, radSeg = 14) {
    const pts: THREE.Vector3[] = [];
    const n = 6;
    for (let i = 0; i <= n; i++) pts.push(c.getPointAt(lerp(t0, t1, i / n)));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, r, radSeg, false);
  },

  rrect(w: number, h: number, r: number): THREE.Shape {
    const s = new THREE.Shape();
    const a = w / 2;
    const b = h / 2;
    const cr = Math.min(r, a - 1e-4, b - 1e-4);
    s.moveTo(-a + cr, -b);
    s.lineTo(a - cr, -b);
    s.absarc(a - cr, -b + cr, cr, -Math.PI / 2, 0, false);
    s.lineTo(a, b - cr);
    s.absarc(a - cr, b - cr, cr, 0, Math.PI / 2, false);
    s.lineTo(-a + cr, b);
    s.absarc(-a + cr, b - cr, cr, Math.PI / 2, Math.PI, false);
    s.lineTo(-a, -b + cr);
    s.absarc(-a + cr, -b + cr, cr, Math.PI, Math.PI * 1.5, false);
    return s;
  },

  poly(pts: Array<[number, number]>): THREE.Shape {
    const s = new THREE.Shape();
    pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
    s.closePath();
    return s;
  },

  hole(shape: THREE.Shape, x: number, y: number, r: number): void {
    const h = new THREE.Path();
    h.absarc(x, y, r, 0, TAU, true);
    shape.holes.push(h);
  },

  ext(shape: THREE.Shape, depth: number, bevel = 0, cs = 12): THREE.ExtrudeGeometry {
    return new THREE.ExtrudeGeometry(
      shape,
      bevel
        ? {
            depth: Math.max(1e-4, depth - 2 * bevel),
            bevelEnabled: true,
            bevelThickness: bevel,
            bevelSize: bevel,
            bevelSegments: 1,
            steps: 1,
            curveSegments: cs,
          }
        : { depth, bevelEnabled: false, steps: 1, curveSegments: cs },
    );
  },

  extrudeY(shape: THREE.Shape, y0: number, y1: number, bevel = 0, cs = 12) {
    const g = G.ext(shape, y1 - y0, bevel, cs);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y0 + bevel, 0);
    return g;
  },

  extrudeX(profile: Array<[number, number]>, x0: number, x1: number, bevel = 0, cs = 12) {
    const g = G.ext(
      G.poly(profile.map((p) => [-p[0], p[1]])),
      x1 - x0,
      bevel,
      cs,
    );
    g.rotateY(Math.PI / 2);
    g.translate(x0 + bevel, 0, 0);
    return g;
  },

  slabX(shape: THREE.Shape, x: number, t: number, bevel = 0, cs = 12) {
    const g = G.ext(shape, t, bevel, cs);
    g.rotateY(Math.PI / 2);
    g.translate(x - t / 2 + bevel, 0, 0);
    return g;
  },

  extrudeZ(shape: THREE.Shape, z0: number, z1: number, bevel = 0, cs = 12) {
    const g = G.ext(shape, z1 - z0, bevel, cs);
    g.translate(0, 0, z0 + bevel);
    return g;
  },

  bolt: (r: number, h: number) =>
    merge([
      xf(G.hex(r, h), [0, h / 2, 0]),
      xf(G.cyl(r * 1.4, h * 0.22, 14), [0, h * 0.02, 0]),
    ]),

  capsuleX(r: number, x0: number, x1: number, seg = 28) {
    const pts: Array<[number, number]> = [];
    const n = 8;
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + ((i / n) * Math.PI) / 2;
      pts.push([Math.max(0.001, r * Math.cos(a)), x0 + r + r * Math.sin(a)]);
    }
    for (let i = 0; i <= n; i++) {
      const a = ((i / n) * Math.PI) / 2;
      pts.push([Math.max(0.001, r * Math.cos(a)), x1 - r + r * Math.sin(a)]);
    }
    const v = pts.map((p) => new THREE.Vector2(p[0], p[1]));
    return axisRot(new THREE.LatheGeometry(v, seg), 'x');
  },

  helix(R: number, r: number, len: number, turns: number) {
    const pts: THREE.Vector3[] = [];
    const n = turns * 14;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * turns * TAU;
      pts.push(V3(R * Math.cos(a), (i / n) * len, R * Math.sin(a)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 5, false);
  },
};

/** Mathematical spiral turbocharger scroll winding around the X axis */
export interface VoluteOptions {
  R0: number;
  r0: number;
  r1: number;
  a0: number;
  a1: number;
  stub: number;
  ax?: number;
  seg?: number;
  rad?: number;
}

export function volute(o: VoluteOptions): {
  geo: THREE.BufferGeometry;
  end: [number, number];
  dir: [number, number];
} {
  const seg = o.seg || 60;
  const rad = o.rad || 16;
  const st = 4;
  const rings = seg + 1 + st;
  const pos: number[] = [];
  const idx: number[] = [];
  const sgn = Math.sign(o.a1 - o.a0) || 1;
  let cy = 0;
  let cz = 0;
  let a = 0;
  for (let j = 0; j < rings; j++) {
    const u = Math.min(1, j / seg);
    a = lerp(o.a0, o.a1, u);
    const rt = lerp(o.r0, o.r1, Math.pow(u, 0.75));
    const Rc = o.R0 + rt;
    cy = Rc * Math.cos(a);
    cz = Rc * Math.sin(a);
    if (j > seg) {
      const d = ((j - seg) / st) * o.stub;
      cy += -Math.sin(a) * sgn * d;
      cz += Math.cos(a) * sgn * d;
    }
    for (let k = 0; k < rad; k++) {
      const b = (k / rad) * TAU;
      pos.push(
        Math.sin(b) * rt * (o.ax || 1.15),
        cy + Math.cos(b) * rt * Math.cos(a),
        cz + Math.cos(b) * rt * Math.sin(a),
      );
    }
  }
  for (let j = 0; j < rings - 1; j++) {
    for (let k = 0; k < rad; k++) {
      const p = j * rad + k;
      const q = j * rad + ((k + 1) % rad);
      const r = p + rad;
      const s = q + rad;
      idx.push(p, r, q, q, r, s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { geo: g, end: [cy, cz], dir: [-Math.sin(a) * sgn, Math.cos(a) * sgn] };
}

export interface PulleyDef {
  z: number;
  y: number;
  R: number;
}

export interface BeltPath {
  pts: Array<[number, number]>;
  len: number;
  tan: Array<{ a: [number, number]; b: [number, number]; ang: number }>;
  at(s: number): { z: number; y: number; tz: number; ty: number };
}

/** Tangent-arc belt wrap around pulleys ordered CCW in (z, y) plane */
export function wrapPath(pul: PulleyDef[], pad = 0): BeltPath {
  const n = pul.length;
  const tan: Array<{ a: [number, number]; b: [number, number]; ang: number }> = [];
  const pts: Array<[number, number]> = [];
  const step = 0.012;
  for (let i = 0; i < n; i++) {
    const A = pul[i];
    const B = pul[(i + 1) % n];
    const RA = A.R + pad;
    const RB = B.R + pad;
    const dz = B.z - A.z;
    const dy = B.y - A.y;
    const d = Math.hypot(dz, dy) || 1e-4;
    const ux = dz / d;
    const uy = dy / d;
    const sb = clamp((RA - RB) / d, -0.999, 0.999);
    const cb = Math.sqrt(1 - sb * sb);
    const nx = sb * ux + cb * uy;
    const ny = sb * uy - cb * ux;
    tan.push({
      a: [A.z + RA * nx, A.y + RA * ny],
      b: [B.z + RB * nx, B.y + RB * ny],
      ang: Math.atan2(ny, nx),
    });
  }
  for (let i = 0; i < n; i++) {
    const t = tan[i];
    const B = pul[(i + 1) % n];
    const RB = B.R + pad;
    const len = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]);
    const k = Math.max(1, Math.round(len / step));
    for (let j = 0; j < k; j++) {
      pts.push([lerp(t.a[0], t.b[0], j / k), lerp(t.a[1], t.b[1], j / k)]);
    }
    const a0 = t.ang;
    let a1 = tan[(i + 1) % n].ang;
    while (a1 < a0) a1 += TAU;
    const m = Math.max(1, Math.round(((a1 - a0) * RB) / step));
    for (let j = 0; j < m; j++) {
      const a = lerp(a0, a1, j / m);
      pts.push([B.z + RB * Math.cos(a), B.y + RB * Math.sin(a)]);
    }
  }
  const cum = [0];
  for (let i = 0; i < pts.length; i++) {
    const q = pts[(i + 1) % pts.length];
    cum.push(cum[i] + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
  }
  const totalLen = cum[pts.length];
  return {
    pts,
    len: totalLen,
    tan,
    at(s: number) {
      const ss = mod(s, totalLen);
      let lo = 0;
      let hi = pts.length;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (cum[m] <= ss) lo = m;
        else hi = m;
      }
      const p = pts[lo];
      const q = pts[(lo + 1) % pts.length];
      const f = (ss - cum[lo]) / Math.max(1e-6, cum[lo + 1] - cum[lo]);
      const tz = q[0] - p[0];
      const ty = q[1] - p[1];
      const tl = Math.hypot(tz, ty) || 1;
      return { z: lerp(p[0], q[0], f), y: lerp(p[1], q[1], f), tz: tz / tl, ty: ty / tl };
    },
  };
}

export function beltRibbon(path: BeltPath, x0: number, x1: number, thick: number): THREE.BufferGeometry {
  const P = path.pts;
  const n = P.length;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = P[i];
    const q = P[(i + 1) % n];
    const o = P[(i - 1 + n) % n];
    let tz = q[0] - o[0];
    let ty = q[1] - o[1];
    const l = Math.hypot(tz, ty) || 1;
    tz /= l;
    ty /= l;
    const nz = ty;
    const ny = -tz;
    pos.push(
      x0, p[1], p[0],
      x1, p[1], p[0],
      x1, p[1] + ny * thick, p[0] + nz * thick,
      x0, p[1] + ny * thick, p[0] + nz * thick,
    );
  }
  for (let i = 0; i < n; i++) {
    const a = i * 4;
    const b = ((i + 1) % n) * 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      idx.push(a + k, b + k, a + k2, a + k2, b + k, b + k2);
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g = g.toNonIndexed();
  g.computeVertexNormals();
  return g;
}

export function clipY(poly: Array<[number, number]>, y: number, above: boolean): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const inside = (p: [number, number]) => (above ? p[1] >= y : p[1] <= y);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ia = inside(a);
    const ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = (y - a[1]) / (b[1] - a[1]);
      out.push([lerp(a[0], b[0], t), y]);
    }
  }
  return out;
}

export function thin<T>(poly: T[], every: number): T[] {
  return poly.filter((_, i) => i % every === 0);
}

export interface InstItem {
  p: [number, number, number];
  r?: [number, number, number];
  q?: THREE.Quaternion;
  s?: number | [number, number, number];
}

export function setInst(m: THREE.InstancedMesh, i: number, it: InstItem): void {
  const q =
    it.q ||
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(it.r ? it.r[0] : 0, it.r ? it.r[1] : 0, it.r ? it.r[2] : 0, 'XYZ'),
    );
  const s =
    it.s == null
      ? V3(1, 1, 1)
      : typeof it.s === 'number'
        ? V3(it.s, it.s, it.s)
        : V3(it.s[0], it.s[1], it.s[2]);
  m.setMatrixAt(i, new THREE.Matrix4().compose(V3(it.p[0], it.p[1], it.p[2]), q, s));
}

export function ringItems(
  n: number,
  R: number,
  x: number,
  extra?: Partial<InstItem>,
): InstItem[] {
  const out: InstItem[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    out.push({
      p: [x, R * Math.cos(a), R * Math.sin(a)],
      r: [a, 0, 0],
      ...(extra || {}),
    });
  }
  return out;
}

export function disposeObjectTree(root: THREE.Object3D, skipMaterials?: Set<THREE.Material>): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (mat) {
      const list = Array.isArray(mat) ? mat : [mat];
      for (const m of list) {
        if (skipMaterials && skipMaterials.has(m)) continue;
        m.dispose();
      }
    }
  });
}
