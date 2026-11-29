function buildGoogleMapsEmbedUrl({
  origin,
  destination,
  waypoints = [],
  center,
  point,
  query,
  zoom = 14,
  nationwide = false
}) {
  if (nationwide) return 'https://maps.google.com/maps?output=embed&q=Vietnam&z=6';
  if (origin && destination) {
    const params = new URLSearchParams({ output: 'embed', saddr: origin, dirflg: 'd' });
    params.set('daddr', [...waypoints, destination].join(' to:'));
    params.set('z', String(zoom));
    return `https://maps.google.com/maps?${params.toString()}`;
  }
  if (center) {
    const params = new URLSearchParams({ output: 'embed', ll: center, z: String(zoom) });
    return `https://maps.google.com/maps?${params.toString()}`;
  }
  if (point) {
    return `https://maps.google.com/maps?output=embed&q=${encodeURIComponent(point)}&z=${zoom}`;
  }
  if (query) {
    return `https://maps.google.com/maps?output=embed&q=${encodeURIComponent(query)}&z=${zoom}`;
  }
  return 'https://maps.google.com/maps?output=embed&q=Vietnam&z=6';
}

export function GoogleMapsEmbed({
  origin,
  destination,
  waypoints = [],
  center,
  point,
  query,
  zoom = 14,
  nationwide = false,
  className = 'h-full w-full border-0',
  title = 'Google Maps'
}) {
  const src = buildGoogleMapsEmbedUrl({
    origin,
    destination,
    waypoints,
    center,
    point,
    query,
    zoom,
    nationwide
  });
  return (
    <iframe
      title={title}
      src={src}
      className={className}
      referrerPolicy="no-referrer-when-downgrade"
      allowFullScreen
      loading="lazy"
    />
  );
}
