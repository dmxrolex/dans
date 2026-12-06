// Flat 2D collisions on the club floor (x, z in world units, seen from above).
// Props register simple shapes; a walker is a circle that gets pushed out of them.
//
//   colliders.push(box(x0, z0, x1, z1)) or colliders.push(circle(x, z, r))
//   [x, z] = resolve(x, z, radius, colliders)

export const box = (x0, z0, x1, z1) => ({ x0, z0, x1, z1 });
export const circle = (x, z, r) => ({ x, z, r });

export function resolve(x, z, rad, colliders) {
  // two passes so being squeezed between two shapes settles
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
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
