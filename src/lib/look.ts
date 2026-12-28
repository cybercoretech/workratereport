// Turns src/look.json into the settings every page starts with.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import look from '../look.json';
import list from '../themes.json';

type Palette = Record<string, string>;
const box = { exports: {} as { guard: (p: Palette) => { palette: Palette } } };
new Function('module', readFileSync('public/js/contrast.js', 'utf8'))(box);

/** Palette slot → the name the styles use. The theme picker uses the same list. */
export const VARS: Record<string, string> = {
  bg: '--ink', white: '--canvas', panel: '--panel', line: '--line', muted: '--muted', orange: '--accent', red: '--red', cyan: '--blue',
  hot_pink: '--hot', acid_green: '--acid', purple: '--purple', red_text: '--red-text', cyan_text: '--blue-text', red_plate: '--plate',
};
const colors = box.exports.guard(look.palette).palette;
const { strength, quiet, start, scenes, sections, pages } = look.background;
type Scene = (typeof scenes)['stadium'];
/** The address changes with the picture, so browsers never keep an old one. */
const pic = (f: string) => `url(${f}?v=${createHash('sha256').update(readFileSync(`public${f}`)).digest('hex').slice(0, 10)})`;
const paint = (s: Scene) => `--stage:${pic(s.page)};--scene:${pic(s.header)};--scene-at:${s.at};--scene-phone:${s.phone}`;
/** The scene behind a page: its own, or the one for its section of the site, such as /forum/. */
export const sceneOf = (path: string, section?: string) => (pages as Record<string, string>)[path] ?? (sections as Record<string, string>)[section ?? ''] ?? start;
export const theme = look.theme;
export const ink = `#${look.palette.bg}`;
export const picker = JSON.stringify({ ...look.theme, palette: look.palette, vars: VARS });
/** The other themes in the chooser. */
export const themeScript = `window.WRThemes=${JSON.stringify({ groups: list.groups, themes: list.themes })};`;
export const css = `:root{${[
  ...Object.entries(VARS).filter(([k]) => colors[k]).map(([k, v]) => `${v}:#${colors[k]}`),
  ...Object.entries(look.fixed).map(([k, v]) => `--${k}:#${v}`),
  ...Object.entries(look.fonts).map(([k, v]) => `--${k}:${v}`),
  `--stage-strength:${strength}`, `--stage-quiet:${quiet}`,
].join(';')}}${Object.entries(scenes).map(([name, s]) => `html[data-scene=${name}]{${paint(s)}}`).join('')}`;
