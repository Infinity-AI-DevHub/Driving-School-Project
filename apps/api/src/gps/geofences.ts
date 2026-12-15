type Coordinate = [longitude: number, latitude: number];
const bounds = (lat: number, lng: number) => Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180;
const radians = Math.PI / 180;
const earthRadius = 6371000;

export function geofenceBoundary(area: string): Coordinate[] | null {
  const circle = /^CIRCLE\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*,\s*([\d.]+)\s*\)$/i.exec(area);
  if (circle) {
    const [, latText, lngText, radiusText] = circle;
    const lat = Number(latText), lng = Number(lngText), radius = Number(radiusText);
    if (!bounds(lat,lng) || !Number.isFinite(radius) || radius <= 0 || radius > earthRadius) return null;
    const distance = radius / earthRadius;
    const latitude = lat * radians;
    return Array.from({ length: 65 }, (_, index) => {
      const bearing = index % 64 * Math.PI / 32;
      const nextLat = Math.asin(Math.sin(latitude) * Math.cos(distance) +
        Math.cos(latitude) * Math.sin(distance) * Math.cos(bearing));
      const offset = Math.atan2(Math.sin(bearing) * Math.sin(distance) * Math.cos(latitude),
        Math.cos(distance) - Math.sin(latitude) * Math.sin(nextLat));
      return [((lng + offset / radians + 540) % 360) - 180, nextLat / radians];
    });
  }
  const polygon = /^POLYGON\s*\(\(\s*([\d.,\s-]+)\s*\)\)$/i.exec(area);
  if (!polygon) return null;
  const coordinates: Coordinate[] = [];
  for (const point of polygon[1].split(',')) {
    const values = point.trim().split(/\s+/).map(Number);
    if (values.length !== 2 || !bounds(values[0], values[1])) return null;
    coordinates.push([values[1], values[0]]);
  }
  if (coordinates.length < 3 || coordinates.length > 3000) return null;
  const first = coordinates[0], last = coordinates.at(-1);
  if (last?.[0] !== first[0] || last[1] !== first[1]) coordinates.push(first);
  return coordinates.length >= 4 ? coordinates : null;
}

