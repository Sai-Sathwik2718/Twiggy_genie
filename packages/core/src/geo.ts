import { CITIES } from "@twiggy/shared";
import { DomainError } from "./errors.ts";

export interface Point { lat: number; lng: number }
type City = (typeof CITIES)[number];

/** Neighbourhoods a user can pick, so an address has coordinates without a geocoding service. The first is the default. */
export const AREAS: Record<City, Record<string, Point>> = {
  Bengaluru: {
    "City centre (MG Road)": { lat: 12.9716, lng: 77.5946 }, Koramangala: { lat: 12.9352, lng: 77.6245 },
    Indiranagar: { lat: 12.9784, lng: 77.6408 }, Jayanagar: { lat: 12.925, lng: 77.5938 }, Malleshwaram: { lat: 13.0035, lng: 77.5709 },
  },
  Mumbai: {
    "City centre (Kurla)": { lat: 19.076, lng: 72.8777 }, Bandra: { lat: 19.0596, lng: 72.8295 },
    Andheri: { lat: 19.1136, lng: 72.8697 }, Dadar: { lat: 19.0178, lng: 72.8478 }, Powai: { lat: 19.1176, lng: 72.906 },
  },
  Delhi: {
    "City centre (India Gate)": { lat: 28.6139, lng: 77.209 }, "Connaught Place": { lat: 28.6315, lng: 77.2167 },
    "Hauz Khas": { lat: 28.5494, lng: 77.2001 }, "Karol Bagh": { lat: 28.6519, lng: 77.1909 }, "Lajpat Nagar": { lat: 28.5677, lng: 77.2433 },
  },
  Hyderabad: {
    "City centre (Abids)": { lat: 17.385, lng: 78.4867 }, "Banjara Hills": { lat: 17.4156, lng: 78.4347 },
    Begumpet: { lat: 17.4447, lng: 78.4664 }, Secunderabad: { lat: 17.4399, lng: 78.4983 }, Charminar: { lat: 17.3616, lng: 78.4747 },
  },
  Chennai: {
    "City centre (Park Town)": { lat: 13.0827, lng: 80.2707 }, "T. Nagar": { lat: 13.0418, lng: 80.2341 },
    Mylapore: { lat: 13.0368, lng: 80.2676 }, "Anna Nagar": { lat: 13.085, lng: 80.2101 }, Egmore: { lat: 13.0732, lng: 80.2609 },
  },
  Pune: {
    "City centre (Shivajinagar)": { lat: 18.5204, lng: 73.8567 }, "Koregaon Park": { lat: 18.5362, lng: 73.894 },
    Kothrud: { lat: 18.5074, lng: 73.8077 }, "Viman Nagar": { lat: 18.5679, lng: 73.9143 }, Aundh: { lat: 18.558, lng: 73.8075 },
  },
};

const ALIASES = new Map<string, City>([["bangalore", "Bengaluru"], ["bombay", "Mumbai"], ["new delhi", "Delhi"], ["madras", "Chennai"], ["poona", "Pune"]]);

export function normalizeCity(raw: string): City {
  const key = raw.trim().toLowerCase();
  const city = ALIASES.get(key) ?? CITIES.find((c) => c.toLowerCase() === key);
  if (!city) throw new DomainError("UNKNOWN_CITY", `Twiggy does not deliver in "${raw}". Cities: ${CITIES.join(", ")}.`);
  return city;
}

export function locate(city: City, area?: string): Point & { area: string } {
  const name = area ?? Object.keys(AREAS[city])[0]!;
  const point = Object.hasOwn(AREAS[city], name) ? AREAS[city][name] : undefined;
  if (!point) throw new DomainError("UNKNOWN_AREA", `Unknown area "${name}" in ${city}. Areas: ${Object.keys(AREAS[city]).join(", ")}.`);
  return { ...point, area: name };
}

/** Great-circle distance. */
export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const ROAD_FACTOR = 1.3; // roads are longer than a straight line
export const RIDER_KMPH = 25; // average speed in city traffic
export const travelMinutes = (a: Point, b: Point) => Math.ceil(((distanceKm(a, b) * ROAD_FACTOR) / RIDER_KMPH) * 60);
