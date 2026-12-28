/* The Workrate Report: the contact form. The cards choose the topic; /contact/#security opens one. */
(() => {
  const form = document.querySelector('[data-contact]');
  if (!form) return;
  const f = form.elements, msg = form.querySelector('[role=status]'), to = form.querySelector('[data-to]'), head = document.getElementById('write');
  const pick = () => { const c = form.querySelector('[name=topic]:checked'); to.textContent = c.dataset.mail; head.textContent = c.dataset.label; };
  const jump = () => { const c = form.querySelector(`[name=topic][value="${CSS.escape(location.hash.slice(1))}"]`); if (c) { c.checked = true; pick(); } };
  form.addEventListener('change', (ev) => { if (ev.target.name === 'topic') pick(); });
  addEventListener('hashchange', jump); jump(); pick();
  window.WRMember?.ready?.then((me) => { if (me && !f.name.value) f.name.value = me.name || me.handle; });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const b = form.querySelector('[type=submit]');
    b.disabled = true; msg.className = 'desk-msg'; msg.textContent = 'Sending…';
    let r = null;
    try {
      const res = await fetch('/api/contact', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      r = await res.json();
    } catch { /* the message below covers it */ }
    b.disabled = false;
    if (!r?.ok) { msg.className = 'desk-msg warn'; msg.textContent = r?.error || 'It didn’t go through. Try again, or use one of the email addresses.'; return; }
    f.text.value = ''; msg.textContent = 'Got it. Your message is in, and a real person will read it.';
  });
})();
