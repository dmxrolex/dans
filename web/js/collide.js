// Flat 2D collisions on the club floor (x, z in world units, seen from above).
// Props register simple shapes; a walker is a circle that gets pushed out of them.
//
//   colliders.push(box(x0, z0, x1, z1)) or colliders.push(circle(x, z, r))
//   [x, z] = resolve(x, z, radius, colliders)     colliders: an array, or a grid()
//
// grid(list) buckets the shapes into 4 m cells so a walker only tests the few
// shapes near it (the club is 68 x 57 m with ~250 props since 2026-12-08).
// An optional `top` (height in m) on a shape is used by the paper planes.

const CELL = 4, REACH = 1.2; // REACH covers the walker radius + a step

export function grid(list) {
  const cells = new Map();
  const key = (i, j) => i * 4096 + j;
  for (const c of list) {
    const x0 = c.r !== undefined ? c.x - c.r : c.x0, x1 = c.r !== undefined ? c.x + c.r : c.x1;
    const z0 = c.r !== undefined ? c.z - c.r : c.z0, z1 = c.r !== undefined ? c.z + c.r : c.z1;
    for (let i = Math.floor((x0 - REACH) / CELL); i <= Math.floor((x1 + REACH) / CELL); i++) {
      for (let j = Math.floor((z0 - REACH) / CELL); j <= Math.floor((z1 + REACH) / CELL); j++) {
        const k = key(i, j);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(c);
      }
    }
  }
  const none = [];
  return { list, near: (x, z) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || none };
}

export const box = (x0, z0, x1, z1) => ({ x0, z0, x1, z1 });
export const circle = (x, z, r) => ({ x, z, r });

export function resolve(x, z, rad, colliders) {
  const list = colliders.near ? colliders.near(x, z) : colliders;
  // three passes so being squeezed between shapes (a chair by a table) settles
  for (let pass = 0; pass < 3; pass++) {
    for (const c of list) {
      if (c.r !== undefined) {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), min = c.r + rad;
        if (d >= min) continue;
        if (d < 1e-6) { x = c.x + min; continue; }
        x = c.x + (dx / d) * min; z = c.z + (dz / d) * min;
      } else {
        // nearest point of the box to the centre
        const nx = Math.max(c.x0, Math.min(c.x1, x)), nz = Math.max(c.z0, Math.min(c.z1, z));
        const dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
        if (d >= rad) continue;
        if (d > 1e-6) { x = nx + (dx / d) * rad; z = nz + (dz / d) * rad; continue; }
        // centre inside the box: leave by the nearest side
        const out = [[c.x0 - rad - x, 0], [c.x1 + rad - x, 0], [0, c.z0 - rad - z], [0, c.z1 + rad - z]]
          .sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0];
        x += out[0]; z += out[1];
      }
    }
  }
  return [x, z];
}
