// Command matching for the assistant. Speech recognition turns audio into a
// string; everything below is plain pattern matching, no model involved.

const WEATHER_CODES = {
  0: 'clear sky', 1: 'mostly clear', 2: 'partly cloudy', 3: 'overcast',
  45: 'fog', 48: 'freezing fog', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle',
  61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain',
  71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains',
  80: 'rain showers', 81: 'rain showers', 82: 'violent rain showers',
  85: 'snow showers', 86: 'snow showers', 95: 'a thunderstorm',
  96: 'a thunderstorm with hail', 99: 'a thunderstorm with hail',
};

export function describeWeather(code) {
  return WEATHER_CODES[code] ?? 'unclear weather';
}

export function parseCommand(input) {
  const text = input.trim().replace(/[.?!]+$/, '');
  const lower = text.toLowerCase();

  if (!lower) return { intent: 'empty' };
  if (/^(help|what can you do|commands)$/.test(lower)) return { intent: 'help' };

  const timer = lower.match(/^(?:set |start )?(?:a )?timer (?:for )?(\d+)\s*(second|minute|hour)s?$/);
  if (timer) {
    const scale = { second: 1, minute: 60, hour: 3600 }[timer[2]];
    return { intent: 'timer', seconds: Number(timer[1]) * scale };
  }

  const weather = lower.match(/weather(?:.*?\bin\s+([a-z\s'-]+))?$/) ||
    lower.match(/^(?:what'?s|how'?s) it like in ([a-z\s'-]+)$/);
  if (weather) {
    const city = (weather[1] || '').trim();
    return { intent: 'weather', city: city || null };
  }

  if (/what time|current time|time is it/.test(lower)) return { intent: 'time' };
  if (/what('s| is) the date|today'?s date|what day is it/.test(lower)) return { intent: 'date' };

  if (/^(clear|empty|reset)\b/.test(lower) && /list/.test(lower)) return { intent: 'clearList' };
  if (/how many (things|items|tasks)/.test(lower)) return { intent: 'countList' };
  if (/^(read|show)\b.*\blist$|what'?s on (my|the) list/.test(lower)) return { intent: 'readList' };

  const add = text.match(/^(?:add|put|note)\s+(.+?)(?:\s+(?:to|on)\s+(?:my|the)\s+(?:shopping |to-?do )?list)?$/i);
  if (add) return { intent: 'add', item: add[1].trim() };

  const remove = text.match(/^(?:remove|delete|take off|tick off)\s+(.+?)(?:\s+(?:from|off)\s+(?:my|the)\s+list)?$/i);
  if (remove) return { intent: 'remove', item: remove[1].trim() };

  return { intent: 'unknown', text };
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export function countWord(n) {
  return NUMBER_WORDS[n] ?? String(n);
}

export async function fetchWeather(city) {
  const geo = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
  ).then((response) => response.json());

  const place = geo.results?.[0];
  if (!place) throw new Error(`I could not find a place called ${city}.`);

  const forecast = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto',
  ).then((response) => response.json());

  const current = forecast.current;
  if (!current) throw new Error('The weather service did not answer.');

  return {
    place: [place.name, place.country].filter(Boolean).join(', '),
    temperature: Math.round(current.temperature_2m),
    feels: Math.round(current.apparent_temperature),
    humidity: current.relative_humidity_2m,
    wind: Math.round(current.wind_speed_10m),
    summary: describeWeather(current.weather_code),
  };
}
