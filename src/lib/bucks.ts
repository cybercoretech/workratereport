/** Outlaw Territory's play money in words. It never gets a dollar sign, so nobody takes it for the real thing. In the browser it's public/js/bucks.js. */
export const bucks = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'Buck' : 'Bucks'}`;
