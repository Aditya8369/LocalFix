const EARTH_RADIUS_METERS = 6_371_000;
function toRadians(deg) {
    return (deg * Math.PI) / 180;
}
/**
 * Calculates great-circle distance between two coordinates in meters (Haversine formula).
 */
export function haversineDistanceMeters(lat1, lng1, lat2, lng2) {
    const dLat = toRadians(lat2 - lat1);
    const dLng = toRadians(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) *
            Math.cos(toRadians(lat2)) *
            Math.sin(dLng / 2) *
            Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(EARTH_RADIUS_METERS * c);
}
/**
 * Computes an approximate lat/lng bounding box for fast SQL pre-filtering before Haversine.
 */
export function boundingBox(lat, lng, radiusMeters) {
    const latDelta = (radiusMeters / EARTH_RADIUS_METERS) * (180 / Math.PI);
    const cosLat = Math.max(Math.cos(toRadians(lat)), 0.01);
    const lngDelta = latDelta / cosLat;
    return {
        minLat: lat - latDelta,
        maxLat: lat + latDelta,
        minLng: lng - lngDelta,
        maxLng: lng + lngDelta,
    };
}
