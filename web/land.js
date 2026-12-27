// Writes src/land.json: outlines of the three countries, small enough to ship with the page.
import { readFileSync, writeFileSync } from 'node:fs';
import { feature, mesh } from 'topojson-client';

const read = (name) =>
  JSON.parse(readFileSync(new URL(`./node_modules/${name}`, import.meta.url), 'utf8'));
const world = read('world-atlas/countries-50m.json');
const states = read('us-atlas/states-10m.json');
const round = (n) => (Array.isArray(n) ? n.map(round) : Math.round(n * 100) / 100);
const tidy = (geometry) => ({ type: geometry.type, coordinates: round(geometry.coordinates) });
const country = (id) =>
  tidy(
    feature(
      world,
      world.objects.countries.geometries.find((g) => g.id === id),
    ).geometry,
  );

const norway = country('578');
// Svalbard, Jan Mayen and Bouvet Island would shrink the mainland to a sliver.
norway.coordinates = norway.coordinates.filter(
  ([ring]) => ring[0][1] < 72 && ring[0][1] > 57 && ring[0][0] > 0,
);
const lower48 = states.objects.states.geometries.filter(
  (g) => !['02', '15', '60', '66', '69', '72', '78'].includes(g.id),
);
const thin = (lines) =>
  lines.map((line) => line.filter((_, i) => i % 6 === 0 || i === line.length - 1));
const inside = { type: 'GeometryCollection', geometries: lower48 };
const usa = mesh(states, inside, (a, b) => a === b);
const borders = mesh(states, inside, (a, b) => a !== b);
writeFileSync(
  new URL('./src/land.json', import.meta.url),
  JSON.stringify({
    NO: { land: norway },
    US: {
      land: { type: 'MultiLineString', coordinates: round(thin(usa.coordinates)) },
      borders: { type: 'MultiLineString', coordinates: round(thin(borders.coordinates)) },
    },
    CA: { land: country('124') },
  }),
);
