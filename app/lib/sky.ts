// The shared vocabulary of Waterloo's weather and daylight (data/weather.ts):
// what the server sends (/api/weather) and what the bar's time and weather
// show. Plain types, no React, so the server, the pages and the tests can
// all read it.

// The kind of weather, broadly (a thunderstorm counts as rain)
export type WeatherPreset = "clear" | "cloudy" | "rain" | "snow" | "neutral";

// Time of day, from Waterloo's clock and that date's sunrise and
// sunset. Independent of the weather: a rainy night is "rain" + "night".
export type Daylight = "dawn" | "day" | "dusk" | "night";

// One reading, as /api/weather returns it. Every time is Unix seconds
// (UTC); Waterloo's local time is derived with America/Toronto, so
// daylight-saving changes are handled by the platform, never by hand.
export type WeatherReading = {
  observedAt: number; // Open-Meteo's `current.time`: the reading's own time
  fetchedAt: number; // when our server fetched it from Open-Meteo
  temperatureC: number;
  weatherCode: number; // WMO code
  cloudCover: number; // percent
  isDay: boolean;
  // Today's and the next days' sun, by local date (YYYY-MM-DD in Toronto)
  sun: { date: string; sunrise: number; sunset: number }[];
};

export type WeatherResponse =
  | { ok: true; reading: WeatherReading }
  | { ok: false; error: "timeout" | "upstream" | "malformed" };

// The icons the display can show (components/weather/WeatherIcon.tsx)
export type WeatherIconId =
  | "sun"
  | "moon"
  | "partly-sun"
  | "partly-moon"
  | "cloud"
  | "fog"
  | "drizzle"
  | "rain"
  | "freezing-rain"
  | "snow"
  | "thunder"
  | "unknown";

// How the display should treat what it has: still waiting for the first
// reading; a reading recent enough to show as is; an older one, shown
// and labelled stale; or none usable ("Weather unavailable").
export type WeatherStatus = "loading" | "fresh" | "stale" | "unavailable";

// What the client hook (components/weather/useRichmondHill.ts) gives the
// display (and the day/night, isDaytime). The clock part changes once a minute; the
// weather part only when a reading arrives, so a tick never refetches.
export type RichmondHillNow = {
  now: number; // ms since the epoch, at the last minute boundary
  time: string; // Waterloo's local time, e.g. "3:07 PM"
  date: string; // Waterloo's local date, YYYY-MM-DD
  status: WeatherStatus;
  reading: WeatherReading | null;
  condition: { label: string; preset: WeatherPreset; icon: WeatherIconId } | null;
  daylight: { phase: Daylight; progress: number; sunrise: number; sunset: number };
};
