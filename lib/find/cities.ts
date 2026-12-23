// The cities Loopd Find covers (openspec loopd-find, design D4). Its own file, so a page can name them without the readers.
// `luma` is the id Luma gives the city; the feed made from it is the one Luma offers under "Add to calendar" on luma.com/<city>.

export const CITIES = {
  'new-york': { name: 'New York', tz: 'America/New_York', luma: 'discplace-Izx1rQVSh8njYpP' },
  lisbon: { name: 'Lisbon', tz: 'Europe/Lisbon', luma: 'discplace-mgGFFo5EDdyekyE' },
  london: { name: 'London', tz: 'Europe/London', luma: 'discplace-QCcNk3HXowOR97j' },
  austin: { name: 'Austin', tz: 'America/Chicago', luma: 'discplace-0tPy8KGz3xMycnt' },
} as const;
export type City = keyof typeof CITIES;
export const CITY_IDS = Object.keys(CITIES) as City[];
export const lumaFeed = (city: City) => `https://api.lu.ma/ics/get?entity=discover&id=${CITIES[city].luma}`;
