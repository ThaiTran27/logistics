export function toMapPosition(position) {
  const latitude = Array.isArray(position) ? Number(position[0]) : Number(position?.lat);
  const longitude = Array.isArray(position) ? Number(position[1]) : Number(position?.lng ?? position?.lon);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null;
  }

  return [latitude, longitude];
}

export function parseCoordinate(value) {
  if (typeof value !== 'string') return toMapPosition(value);
  const match = value.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  return match ? toMapPosition([match[1], match[2]]) : null;
}
