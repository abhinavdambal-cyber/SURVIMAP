/**
 * Requests browser geolocation with Windows/Wi-Fi-friendly options and clear error messages.
 * @returns {Promise<{ latitude: string, longitude: string }>}
 */
export function getBrowserLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('GPS is not supported in this browser. Pick on the map or search a place instead.'));
      return;
    }

    const onSuccess = (pos) => {
      resolve({
        latitude: pos.coords.latitude.toFixed(6),
        longitude: pos.coords.longitude.toFixed(6),
      });
    };

    const onError = (err) => {
      if (err.code === err.PERMISSION_DENIED) {
        reject(
          new Error(
            'Location permission denied. Allow location in the browser address bar, or pick on the map.'
          )
        );
      } else if (err.code === err.POSITION_UNAVAILABLE) {
        reject(
          new Error(
            'Location unavailable on this PC (turn on Windows Settings -> Privacy -> Location, or pick on the map).'
          )
        );
      } else {
        reject(new Error('Location request timed out. Try picking on the map or searching a place.'));
      }
    };

    // Try high-accuracy GPS first (3.5s), then fast Wi-Fi/network positioning (3.5s)
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      () => {
        navigator.geolocation.getCurrentPosition(onSuccess, onError, {
          enableHighAccuracy: false,
          timeout: 3500,
          maximumAge: 60000,
        });
      },
      { enableHighAccuracy: true, timeout: 3500, maximumAge: 30000 }
    );
  });
}

/**
 * Fallback approximate location via IP when browser GPS is unavailable on desktop PCs.
 * @returns {Promise<{ latitude: string, longitude: string, city?: string }>}
 */
export async function getApproximateIpLocation() {
  const res = await fetch('https://get.geojs.io/v1/ip/geo.json');
  if (!res.ok) {
    throw new Error('Approximate IP location unavailable.');
  }
  const data = await res.json();
  const lat = Number(data.latitude);
  const lng = Number(data.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error('Invalid approximate location response.');
  }
  return {
    latitude: lat.toFixed(6),
    longitude: lng.toFixed(6),
    city: [data.city, data.region].filter(Boolean).join(', '),
  };
}

/**
 * Reverse-geocodes coordinates into a human-readable street/area name.
 * @param {number|string} latitude
 * @param {number|string} longitude
 * @returns {Promise<string>}
 */
export async function reverseGeocode(latitude, longitude) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
      latitude
    )}&lon=${encodeURIComponent(longitude)}`
  );
  if (!res.ok) return '';
  const data = await res.json();
  return data?.display_name || '';
}

/**
 * Searches OpenStreetMap Nominatim for a place or landmark name.
 * @param {string} query
 * @returns {Promise<{ latitude: string, longitude: string, displayName: string }>}
 */
export async function searchPlaceCoordinates(query) {
  const trimmed = String(query || '').trim();
  if (!trimmed) {
    throw new Error('Enter a place, street, or city name to search.');
  }

  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`
  );
  if (!res.ok) {
    throw new Error('Place search service is temporarily unavailable.');
  }
  const results = await res.json();
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error(`No location found for "${trimmed}". Try adding the city name.`);
  }

  return {
    latitude: Number(results[0].lat).toFixed(6),
    longitude: Number(results[0].lon).toFixed(6),
    displayName: results[0].display_name,
  };
}
