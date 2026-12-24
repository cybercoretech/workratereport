/**
 * Checks an uploaded avatar. The browser crops it to a small square JPEG first,
 * so anything else is refused: other file types, other sizes, and files that
 * still carry camera data (EXIF can hold the place a photo was taken).
 */
export function avatarProblem(b: Uint8Array): string | null {
  if (b.length > 100_000) return 'That picture is too big';
  if (b.length < 200 || b[0] !== 0xff || b[1] !== 0xd8 || b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return 'Use a JPEG picture';
  let i = 2, square = false;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return 'Use a JPEG picture';
    const mark = b[i + 1], size = (b[i + 2] << 8) | b[i + 3];
    if (mark === 0xda) return square ? null : 'Use a JPEG picture';
    if ((mark >= 0xe1 && mark <= 0xef && mark !== 0xe2) || mark === 0xfe) return 'That picture still has hidden data in it';
    if (mark >= 0xc0 && mark <= 0xc2) {
      const h = (b[i + 5] << 8) | b[i + 6], w = (b[i + 7] << 8) | b[i + 8];
      if (w !== h || w < 64 || w > 512) return 'The picture must be a square up to 512 pixels';
      square = true;
    }
    if (size < 2) return 'Use a JPEG picture';
    i += 2 + size;
  }
  return 'Use a JPEG picture';
}
