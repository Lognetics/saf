// Check with Paystack whether a donation was actually paid, so the thank-you page only says "received" when it was.
const { send } = require('./_lib');
const KEY = process.env.PAYSTACK_SECRET_KEY || '';

module.exports = async (req, res) => {
  const ref = String((req.query && req.query.reference) || '');
  if (!/^[A-Za-z0-9_.=-]{6,80}$/.test(ref)) return send(res, 400, { error: 'Missing reference.' });
  if (!KEY) return send(res, 503, { error: 'Not available.' });
  try {
    const r = await fetch('https://api.paystack.co/transaction/verify/' + encodeURIComponent(ref), { headers: { Authorization: 'Bearer ' + KEY } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.data) return send(res, 200, { status: 'unknown' });
    const d = j.data, m = d.metadata || {};
    return send(res, 200, {
      status: d.status, amount: (d.amount || 0) / 100, currency: d.currency,
      frequency: m.frequency === 'monthly' || d.plan ? 'monthly' : 'once',
    });
  } catch (e) {
    return send(res, 200, { status: 'unknown' });
  }
};
