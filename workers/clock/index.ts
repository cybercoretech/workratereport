// Rings the site's contracts clock every fifteen minutes. A Pages site can't wake itself up.
// What happens then is in functions/_lib/clock.ts, so this never needs to change. It has no database and no secrets.
export default {
  async scheduled() {
    const r = await fetch('https://workratereport.com/api/clock', { method: 'POST' });
    if (!r.ok) throw new Error(`The clock answered ${r.status}`); // shows as a failed run in Cloudflare
  },
};
