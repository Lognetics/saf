// Start a donation. Creates the Paystack checkout on the server (so a monthly gift is a real subscription and
// the amount cannot be altered in the browser), then returns the secure Paystack page address.
const { send } = require('./_lib');

const KEY = process.env.PAYSTACK_SECRET_KEY || '';
const SITE = (process.env.SITE_URL || 'https://www.syniafoundation.org').replace(/\/$/, '');
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function paystack(path, opts) {
  opts = opts || {};
  const r = await fetch('https://api.paystack.co' + path, Object.assign({}, opts, {
    headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
  }));
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok && j.status !== false, j };
}

// One plan per monthly amount, reused whenever someone gives that amount again.
async function monthlyPlan(kobo, naira) {
  const found = await paystack('/plan?interval=monthly&amount=' + kobo + '&perPage=50');
  const plans = (found.ok && found.j.data) || [];
  const hit = plans.find(p => p.currency === 'NGN' && !p.is_archived && String(p.name || '').startsWith('SAF monthly gift'));
  if (hit) return hit.plan_code;
  const made = await paystack('/plan', { method: 'POST', body: JSON.stringify({
    name: 'SAF monthly gift NGN ' + naira, interval: 'monthly', amount: kobo, currency: 'NGN', send_invoices: true, send_sms: false }) });
  if (!made.ok) throw new Error(made.j.message || 'Could not set up the monthly gift.');
  return made.j.data.plan_code;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!KEY) return send(res, 503, { error: 'Card payments are not available just now. Please give by bank transfer.' });

  const b = req.body || {};
  if (b.website) return send(res, 400, { error: 'Something went wrong.' });          // honeypot
  const email = String(b.email || '').trim();
  const name = String(b.name || '').trim().slice(0, 120);
  const amount = Number(b.amount);
  const monthly = b.frequency === 'monthly';
  if (!EMAIL.test(email) || email.length > 160) return send(res, 400, { error: 'Please enter a valid email address.' });
  if (!name) return send(res, 400, { error: 'Please enter your name.' });
  if (!Number.isFinite(amount) || amount <= 0) return send(res, 400, { error: 'Please choose an amount.' });
  if (amount > 50000000) return send(res, 400, { error: 'For a gift this large, please contact us so we can arrange it with you.' });

  const naira = monthly ? Math.round(amount) : Math.round(amount * 100) / 100;
  const kobo = Math.round(naira * 100);
  const reference = 'SAF-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 7).toUpperCase();
  const designation = String(b.designation || '').slice(0, 80);
  try {
    const body = {
      email, amount: kobo, currency: 'NGN', reference,
      callback_url: SITE + '/donate/thank-you/',
      metadata: {
        frequency: monthly ? 'monthly' : 'once', designation, anonymous: b.anonymous ? 'yes' : 'no',
        custom_fields: [
          { display_name: 'Donor name', variable_name: 'donor_name', value: name },
          { display_name: 'Designation', variable_name: 'designation', value: designation },
          { display_name: 'Frequency', variable_name: 'frequency', value: monthly ? 'monthly' : 'once' },
          { display_name: 'Anonymous', variable_name: 'anonymous', value: b.anonymous ? 'yes' : 'no' },
        ],
      },
    };
    if (monthly) body.plan = await monthlyPlan(kobo, naira);
    const init = await paystack('/transaction/initialize', { method: 'POST', body: JSON.stringify(body) });
    if (!init.ok) return send(res, 400, { error: init.j.message || 'The payment page could not be opened.' });
    return send(res, 200, { url: init.j.data.authorization_url, reference });
  } catch (e) {
    return send(res, 502, { error: 'The payment provider could not be reached. Please try again or give by bank transfer.' });
  }
};
