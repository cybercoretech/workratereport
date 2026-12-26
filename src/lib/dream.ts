// Who can be in a dream match bracket, and the photo each of them gets.
// src/data/dream-photos.json holds free photos of legends in their prime, where their profile shows them today.
import { getCollection } from 'astro:content';
import PRIME from '../data/dream-photos.json';
import tributes from '../data/tributes.json';
import { factsFor, type Photo } from './facts';

/** The name fans use, where the full one is too long for a card. */
const SHORT: Record<string, string> = { 'steve-austin': 'Stone Cold' };
const prime = PRIME as Record<string, Photo>;
export const allDreamPhotos = () => Object.values(prime);
export async function dreamers() {
  const quiet = JSON.stringify(tributes);
  return (await getCollection('wrestlers')).flatMap((w) => {
    const photo = prime[w.id] ?? factsFor(w.id).photo;
    if (!photo || !w.data.eras.length) return [];
    return [{
      id: w.id, name: SHORT[w.id] ?? w.data.name.replace(/"[^"]*"\s*/g, ''), sides: w.data.eras, src: photo.src, credit: photo.credit, license: photo.license, source: photo.source,
      // The random draw skips small photos, and anybody with a memorial page.
      draw: photo.width >= 300 && !quiet.includes(`"${w.id}"`),
    }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}
