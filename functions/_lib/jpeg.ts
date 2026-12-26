/**
 * Checks an uploaded picture. The browser shrinks it to a clean JPEG first, so
 * anything else is refused: other file types, other sizes, and files that still
 * carry camera data (EXIF can hold the place a photo was taken).
 */
function problem(b: Uint8Array, most: number, fits: (w: number, h: number) => boolean, size: string): string | null {
  if (b.length > most) return 'That picture is too big';
  if (b.length < 200 || b[0] !== 0xff || b[1] !== 0xd8 || b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return 'Use a JPEG picture';
  let i = 2, sized = false;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return 'Use a JPEG picture';
    const mark = b[i + 1], length = (b[i + 2] << 8) | b[i + 3];
    if (mark === 0xda) return sized ? null : 'Use a JPEG picture';
    if ((mark >= 0xe1 && mark <= 0xef && mark !== 0xe2) || mark === 0xfe) return 'That picture still has hidden data in it';
    if (mark >= 0xc0 && mark <= 0xc2) {
      const h = (b[i + 5] << 8) | b[i + 6], w = (b[i + 7] << 8) | b[i + 8];
      if (!fits(w, h)) return size;
      sized = true;
    }
    if (length < 2) return 'Use a JPEG picture';
    i += 2 + length;
  }
  return 'Use a JPEG picture';
}
export const avatarProblem = (b: Uint8Array) => problem(b, 100_000, (w, h) => w === h && w >= 64 && w <= 512, 'The picture must be a square up to 512 pixels');
export const pictureProblem = (b: Uint8Array) => problem(b, 700_000, (w, h) => Math.min(w, h) >= 40 && Math.max(w, h) <= 1600, 'Pictures can be 40 to 1,600 pixels on each side');
