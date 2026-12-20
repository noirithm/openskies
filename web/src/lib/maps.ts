// Builds accurate Google Maps links from a ground's own coordinates (no API
// key needed for these - they're plain Maps URL-scheme deep links).
export function viewOnMapsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
}

export function getDirectionsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}
