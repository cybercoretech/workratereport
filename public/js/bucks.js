/* Outlaw Bucks, Outlaw Territory's play money: how an amount is written, and a balance counted out in bills. */
window.WRBucks = {
  say: (n) => `${n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('en-US')} ${Math.abs(n) === 1 ? 'Buck' : 'Bucks'}`,
  pile: (n) => { let left = Math.max(0, n); const bills = [100, 50, 20, 10, 5].map((b) => { const many = Math.floor(left / b); left -= many * b; return [b, many]; }).filter(([, many]) => many); return { bills, change: left }; },
};
