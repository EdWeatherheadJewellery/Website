// Discount codes. The single source of truth for what a coupon is worth: the
// browser only ever sends the CODE, and the amount is always worked out here,
// on the server, from the database-priced subtotal — so a code can't be
// edited into a bigger discount.
//
// To add or retire a code, edit COUPONS below and redeploy the functions.
// Each code supports:
//   percentOff         e.g. 20  -> 20% off the items
//   amountOffCents     e.g. 1000 -> $10.00 off the items   (use one of the two)
//   expires            optional, 'YYYY-MM-DD' — valid through the end of that day (Melbourne time)
//   minSubtotalCents   optional, minimum item subtotal required
//   active             optional, set false to switch a code off without deleting it
//
// No codes are live until you add them. Example:
//   SUMMERSALE20: { percentOff: 20, expires: '2026-12-31' },
export const COUPONS = {
  FAMILY25: { percentOff: 25, expires: '2030-01-01' },
};

const CODE_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;

export function normaliseCouponCode(code) {
  return typeof code === 'string' ? code.trim().toUpperCase() : '';
}

// Returns { ok: true, code, discountCents } or { ok: false, error }.
// The discount never exceeds the subtotal.
export function evaluateCoupon(rawCode, subtotalCents, now = new Date()) {
  const code = normaliseCouponCode(rawCode);
  if (!code || !CODE_PATTERN.test(code)) {
    return { ok: false, error: 'That discount code isn\u2019t valid.' };
  }
  const coupon = Object.prototype.hasOwnProperty.call(COUPONS, code) ? COUPONS[code] : null;
  if (!coupon || coupon.active === false) {
    return { ok: false, error: 'That discount code isn\u2019t valid.' };
  }
  if (coupon.expires) {
    // Valid through the end of the stated day in Melbourne (+11:00 is the
    // furthest the offset ever goes, so this errs on the generous side).
    const endOfDay = /^\d{4}-\d{2}-\d{2}$/.test(String(coupon.expires))
      ? new Date(`${coupon.expires}T23:59:59+11:00`)
      : new Date(NaN);
    if (Number.isNaN(endOfDay.getTime())) {
      // A mistake in this file, not the customer's: say so in the function logs
      // and show customers the same message as for any other unusable code.
      console.error(`Coupon ${code} has an unreadable "expires" value (${JSON.stringify(coupon.expires)}); use 'YYYY-MM-DD'. The code is being refused until it is fixed.`);
      return { ok: false, error: 'That discount code isn\u2019t valid.' };
    }
    if (now > endOfDay) {
      return { ok: false, error: 'That discount code has expired.' };
    }
  }
  if (coupon.minSubtotalCents && subtotalCents < coupon.minSubtotalCents) {
    return {
      ok: false,
      error: `That code needs a minimum order of $${(coupon.minSubtotalCents / 100).toFixed(2)}.`,
    };
  }

  let discountCents = 0;
  if (coupon.percentOff) discountCents = Math.round((subtotalCents * coupon.percentOff) / 100);
  else if (coupon.amountOffCents) discountCents = coupon.amountOffCents;
  discountCents = Math.max(0, Math.min(discountCents, subtotalCents));
  if (discountCents === 0) {
    return { ok: false, error: 'That discount code isn\u2019t valid.' };
  }
  return { ok: true, code, discountCents };
}
