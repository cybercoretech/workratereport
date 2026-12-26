// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://workratereport.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
