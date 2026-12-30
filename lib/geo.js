// 让经度连续，跨越 180° 经线时路线不会绕地球一圈
export function unwrap(coords) {
  let prev = coords[0][0];
  return coords.map(([lng, lat]) => {
    while (lng - prev > 180) lng -= 360;
    while (lng - prev < -180) lng += 360;
    prev = lng;
    return [lng, lat];
  });
}
