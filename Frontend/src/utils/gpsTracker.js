import { Geolocation } from '@capacitor/geolocation';

/**
 * Reverse-geocodes lat/lon into structured municipal address fields using OpenStreetMap Nominatim (3.5s max).
 */
export async function reverseGeocodeCoords(lat, lon) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&addressdetails=1&zoom=18`,
      {
        headers: { Accept: 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
      }
    );
    if (!res.ok) throw new Error('Reverse geocoding API failed');
    const data = await res.json();
    if (!data || !data.address) throw new Error('No address data');

    const addr = data.address;
    const streetParts = [
      addr.house_number,
      addr.road || addr.pedestrian || addr.cycleway || addr.footway,
      addr.neighbourhood,
    ].filter(Boolean);

    const streetName =
      streetParts.length > 0
        ? streetParts.join(', ')
        : data.display_name
          ? data.display_name.split(',').slice(0, 2).join(',').trim()
          : 'Main Street';

    return {
      streetName,
      area: addr.neighbourhood || addr.suburb || addr.city_district || 'City Center',
      city: addr.city || addr.town || addr.village || 'Vijayawada',
      district: addr.county || addr.state_district || 'NTR',
      state: addr.state || 'Andhra Pradesh',
      municipality: addr.city || addr.town || addr.village || addr.county || 'Municipal Corporation',
    };
  } catch {
    return {
      streetName: `GPS (${Number(lat).toFixed(4)}, ${Number(lon).toFixed(4)})`,
      area: 'Detected Zone',
      city: `Lat ${Number(lat).toFixed(4)}`,
      district: 'Local District',
      state: 'Andhra Pradesh',
      municipality: 'Municipal Corporation',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Captures high-accuracy device GPS coordinates (Browser Geolocation -> Capacitor Geolocation fallback).
 */
export async function getCurrentGpsCoords() {
  let lat = null;
  let lon = null;
  let accuracy = null;

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 4500,
          maximumAge: 10000,
        })
      );
      lat = pos?.coords?.latitude ?? null;
      lon = pos?.coords?.longitude ?? null;
      accuracy = pos?.coords?.accuracy ?? null;
    } catch {
      // fall through to Capacitor Geolocation
    }
  }

  if (lat === null || lon === null) {
    try {
      const coordinates = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 4500,
      });
      lat = coordinates?.coords?.latitude ?? null;
      lon = coordinates?.coords?.longitude ?? null;
      accuracy = coordinates?.coords?.accuracy ?? null;
    } catch {
      // ignore and throw unified message below
    }
  }

  if (lat === null || lon === null) {
    throw new Error('Location permission denied or GPS unavailable');
  }

  return { latitude: lat, longitude: lon, accuracy };
}

/**
 * Captures live GPS coordinates and resolves street/area/city address.
 */
export async function captureGpsWithAddress() {
  const coords = await getCurrentGpsCoords();
  const location = await reverseGeocodeCoords(coords.latitude, coords.longitude);
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy,
    location,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Starts continuous GPS watchPosition tracking; returns a cleanup stop function.
 */
export function watchLiveGpsPosition(onFix, onError) {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    if (onError) onError(new Error('Geolocation not supported in this browser'));
    return () => {};
  }

  let lastGeocodeAt = 0;
  let lastLat = null;
  let lastLon = null;

  const watchId = navigator.geolocation.watchPosition(
    async (pos) => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const accuracy = pos.coords.accuracy;
      const now = Date.now();
      const movedEnough =
        lastLat === null ||
        Math.abs(lat - lastLat) > 0.00025 ||
        Math.abs(lon - lastLon) > 0.00025;

      // Immediately notify caller with raw GPS coordinates before reverse-geocoding
      onFix({
        latitude: lat,
        longitude: lon,
        accuracy,
        location: null,
        updatedAt: new Date().toISOString(),
      });

      if (movedEnough || now - lastGeocodeAt > 15000) {
        lastLat = lat;
        lastLon = lon;
        lastGeocodeAt = now;
        const location = await reverseGeocodeCoords(lat, lon);
        onFix({
          latitude: lat,
          longitude: lon,
          accuracy,
          location,
          updatedAt: new Date().toISOString(),
        });
      }
    },
    (err) => {
      if (onError) onError(err);
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
  );

  return () => {
    try {
      navigator.geolocation.clearWatch(watchId);
    } catch {
      // ignore cleanup error
    }
  };
}
