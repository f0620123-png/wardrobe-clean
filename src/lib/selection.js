// Approximate geodesic distance by sweeping in both directions. Crossing a
// contrast edge costs more than travelling through a fold of similar color.
export function selectRegion(data, width, height, seeds, strength) {
  const size = width * height;
  const horizontal = new Float32Array(size);
  const vertical = new Float32Array(size);
  function cost(a, b) {
    const difference = Math.max(
      Math.abs(data[a] - data[b]),
      Math.abs(data[a + 1] - data[b + 1]),
      Math.abs(data[a + 2] - data[b + 2]),
      Math.abs(data[a + 3] - data[b + 3]),
    );
    return 0.25 + Math.max(0, difference - 3) ** 2 * 0.4;
  }
  const inside = new Float32Array(size).fill(Infinity);
  const outside = new Float32Array(size).fill(Infinity);
  for (let i = 0; i < size; i++) {
    const x = i % width;
    if (x) horizontal[i] = cost(i * 4, i * 4 - 4);
    if (i >= width) vertical[i] = cost(i * 4, (i - width) * 4);
    if (
      !x ||
      x === width - 1 ||
      i < width ||
      i >= size - width ||
      !data[i * 4 + 3]
    )
      outside[i] = 0;
  }
  for (const [x, y, remove] of seeds) {
    const i = y * width + x;
    inside[i] = remove ? Infinity : 0;
    outside[i] = remove ? 0 : Infinity;
  }
  function sweep(dist) {
    for (let pass = 0; pass < 4; pass++) {
      let changed = false;
      for (let i = 0; i < size; i++) {
        let d = dist[i];
        if (i % width) d = Math.min(d, dist[i - 1] + horizontal[i]);
        if (i >= width) d = Math.min(d, dist[i - width] + vertical[i]);
        if (d < dist[i]) {
          dist[i] = d;
          changed = true;
        }
      }
      for (let i = size - 1; i >= 0; i--) {
        let d = dist[i];
        if (i % width !== width - 1)
          d = Math.min(d, dist[i + 1] + horizontal[i + 1]);
        if (i + width < size)
          d = Math.min(d, dist[i + width] + vertical[i + width]);
        if (d < dist[i]) {
          dist[i] = d;
          changed = true;
        }
      }
      if (!changed) break;
    }
  }
  sweep(inside);
  sweep(outside);
  const bias = 2 ** ((strength - 50) / 25);
  const selected = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    if (data[i * 4 + 3] && inside[i] * bias < outside[i]) selected[i] = 1;
  }
  return selected;
}
