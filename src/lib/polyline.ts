/** Road lines are kept as encoded polylines (precision 5), which is a tenth of the size of a list of coordinates. */
export type LatLngPair = [lat: number, lng: number];

export function decodePolyline(str: string): LatLngPair[] {
  const out: LatLngPair[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  while (i < str.length) {
    for (const which of [0, 1]) {
      let shift = 0;
      let result = 0;
      let b: number;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d;
      else lng += d;
    }
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}

export function encodePolyline(points: readonly (readonly [number, number])[]): string {
  let out = "";
  let lat = 0;
  let lng = 0;
  const put = (value: number) => {
    let v = value < 0 ? ~(value << 1) : value << 1;
    while (v >= 0x20) {
      out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    out += String.fromCharCode(v + 63);
  };
  for (const [a, b] of points) {
    const x = Math.round(a * 1e5);
    const y = Math.round(b * 1e5);
    put(x - lat);
    put(y - lng);
    lat = x;
    lng = y;
  }
  return out;
}

/** Drops points that sit within `metres` of the line without them (Douglas–Peucker). */
export function simplifyLine(points: LatLngPair[], metres: number): LatLngPair[] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const squeeze = Math.cos((points[0][0] * Math.PI) / 180);
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = points[a][1] * squeeze;
    const ay = points[a][0];
    const bx = points[b][1] * squeeze - ax;
    const by = points[b][0] - ay;
    const len = bx * bx + by * by;
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const x = points[i][1] * squeeze - ax;
      const y = points[i][0] - ay;
      const t = len ? Math.max(0, Math.min(1, (x * bx + y * by) / len)) : 0;
      const d = Math.hypot(x - t * bx, y - t * by) * 111_320;
      if (d > far) {
        far = d;
        at = i;
      }
    }
    if (far > metres) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
