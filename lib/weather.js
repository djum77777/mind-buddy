// Live weather for the buddy: free Open-Meteo service (no key). Only the city's coordinates are sent.
export function kindOf({ code = 0, temp = 20, isDay = 1, wind = 0 } = {}){
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (wind >= 38) return 'wind';
  if (code === 3) return 'cloudy';
  if (!isDay) return code <= 1 ? 'night' : 'cloudy';
  if (temp >= 33 && code <= 2) return 'hot';
  return code === 2 ? 'partly' : 'sun';
}
export const WX = { sun: ['☀️', 'sunny'], hot: ['🥵', 'hot'], partly: ['⛅', 'partly cloudy'], cloudy: ['☁️', 'cloudy'], rain: ['🌧️', 'raining'], storm: ['⛈️', 'a thunderstorm'], snow: ['❄️', 'snowing'], fog: ['🌫️', 'foggy'], wind: ['💨', 'windy'], night: ['🌙', 'a clear night'] };
// "my city is Jakarta", "I moved to Bali", "set my location to Kuala Lumpur, Malaysia"
const CITY_RE = /\b(?:my (?:city|location|town) is|set (?:my |the )?(?:city|location) (?:to|as)|change (?:my |the )?(?:city|location) to|i(?:'ve| have)? moved to|i(?:'m| am) now (?:living |staying |based )?in|i live in|kotaku|lokasi(?:ku| saya)? (?:di|sekarang di)|aku (?:sekarang )?tinggal di)\s+([\p{L}][\p{L} .,'-]{1,50})/iu;
export function cityIn(text){ const m = String(text || '').match(CITY_RE); if (!m) return null;
  const c = m[1].replace(/\b(now|today|right now|sekarang|please|ya|dong)\b.*$/i, '').replace(/[ .,'-]+$/, '').trim(); return c.length >= 2 && !/^(a|the|my|an)\b/i.test(c) ? c : null; }
export async function geocode(q, f = fetch){
  const [city, ...rest] = String(q).split(','), country = rest.join(',').trim().toLowerCase();
  const r = await f(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city.trim())}&count=5&language=en&format=json`, { signal: AbortSignal.timeout(15000) });
  const j = await r.json(), list = j.results || []; if (!list.length) return null;
  const hit = (country && list.find(x => (x.country || '').toLowerCase().includes(country) || (x.country_code || '').toLowerCase() === country)) || list[0];
  return { city: hit.name, country: hit.country || '', lat: hit.latitude, lon: hit.longitude, timeZone: hit.timezone || '' };
}
export async function current({ lat, lon }, f = fetch){
  const r = await f(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day,wind_speed_10m&timezone=auto`, { signal: AbortSignal.timeout(15000) });
  const c = (await r.json()).current; if (!c) throw new Error('no weather data');
  return { code: c.weather_code, temp: c.temperature_2m, isDay: c.is_day, wind: c.wind_speed_10m };
}
export const cityQuestion = () => `[location, not a chat — no mood tags] Which city does the user live or stay in right now, as far as you remember? Reply with ONLY one line: CITY|city name|country   (for example CITY|Kuala Lumpur|Malaysia). If you don't know, reply exactly: UNKNOWN`;
export function parseCity(t){ const m = String(t || '').match(/CITY\s*\|\s*([^|\n]{2,50})\|\s*([^|\n]{0,40})/i); return m ? `${m[1].trim()}${m[2].trim() ? ', ' + m[2].trim() : ''}` : null; }
