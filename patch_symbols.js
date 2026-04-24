function mapUV(axis, u, v, g) {
  let x = 0, y = 0, z = 0;
  if (axis === 'x') { x = u; y = v; z = 0; }
  else if (axis === 'z') { x = 0; y = v; z = u; }
  else if (axis === 'y') { x = v; y = u; z = 0; }
  return { x: g.gx + x, y: g.gy + y, z: g.gz + z };
}
