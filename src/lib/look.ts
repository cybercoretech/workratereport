// Turns src/look.json into the settings every page starts with.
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
const { picture, strength, quiet } = look.background;
export const theme = look.theme;
export const ink = `#${look.palette.bg}`;
export const picker = JSON.stringify({ ...look.theme, palette: look.palette, vars: VARS });
/** The other themes in the chooser. */
export const themeScript = `window.WRThemes=${JSON.stringify({ groups: list.groups, themes: list.themes })};`;
export const css = `:root{${[
  ...Object.entries(VARS).filter(([k]) => colors[k]).map(([k, v]) => `${v}:#${colors[k]}`),
  ...Object.entries(look.fixed).map(([k, v]) => `--${k}:#${v}`),
  ...Object.entries(look.fonts).map(([k, v]) => `--${k}:${v}`),
  `--stage:url(${picture})`, `--stage-strength:${strength}`, `--stage-quiet:${quiet}`,
].join(';')}}`;
