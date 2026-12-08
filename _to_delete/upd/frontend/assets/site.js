// GNG Garage website: fills in site details from the API, sends forms, plays the hero demo once.
document.documentElement.classList.add('js');

const API = '/api';

/* ---------- Site details (name, email, address) come from the server's .env ---------- */
async function loadSite() {
  let site = {};
  try {
    const res = await fetch(`${API}/public/site`);
    if (res.ok) site = await res.json();
  } catch {
    /* page still works with the fallback text */
  }
  document.querySelectorAll('[data-site]').forEach((el) => {
    const v = site[el.dataset.site];
    if (v) el.textContent = v;
  });
  document.querySelectorAll('[data-site-show]').forEach((el) => {
    if (site[el.dataset.siteShow]) el.classList.add('has');
  });
  document.querySelectorAll('[data-site-mail]').forEach((el) => {
    if (site.email) el.href = `mailto:${site.email}`;
  });
}

/* ---------- Forms ---------- */
const messages = {
  pilot: 'Thank you. We will call you within two working days to set up your garage.',
  contact: 'Message sent. We reply within two working days.',
  deletion: 'Request received. We will confirm by phone and delete the account within 30 days.',
};

function wireForms() {
  document.querySelectorAll('form[data-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const kind = form.dataset.form;
      const status = form.querySelector('.status');
      const button = form.querySelector('button[type="submit"]');
      const body = Object.fromEntries(new FormData(form).entries());
      const url = kind === 'deletion' ? `${API}/public/deletion-requests` : `${API}/public/leads`;
      if (kind !== 'deletion') body.kind = kind;
      button.disabled = true;
      status.className = 'status';
      status.textContent = 'Sending…';
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not send. Check the details and try again.');
        status.className = 'status ok';
        status.textContent = messages[kind];
        form.classList.add('done');
      } catch (err) {
        status.className = 'status err';
        status.textContent =
          err instanceof TypeError ? 'No internet connection. Try again when you are online.' : err.message;
      } finally {
        button.disabled = false;
      }
    });
  });
}

/* ---------- Hero demo: the spoken line is "heard", then the job card fills ---------- */
function playDemo() {
  const demo = document.querySelector('.demo');
  if (!demo) return;
  const said = demo.querySelector('.bubble .said');
  const text = said.textContent.trim();
  said.textContent = '';
  text.split(/\s+/).forEach((word, i) => {
    const span = document.createElement('span');
    span.className = 'w';
    span.textContent = word;
    if (i) said.append(' ');
    said.append(span);
  });
  const words = said.querySelectorAll('.w');
  const steps = [...demo.querySelectorAll('[data-step]')].sort((a, b) => a.dataset.step - b.dataset.step);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    words.forEach((w) => w.classList.add('on'));
    steps.forEach((s) => s.classList.add('on'));
    return;
  }
  let t = 400;
  words.forEach((w) => {
    setTimeout(() => w.classList.add('on'), t);
    t += 110;
  });
  t += 350;
  steps.forEach((s) => {
    setTimeout(() => s.classList.add('on'), t);
    t += 200;
  });
}

document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));
loadSite();
wireForms();
playDemo();
