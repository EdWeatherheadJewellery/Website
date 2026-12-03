// Netlify Function — lets the checkout page preview a discount code. It only
// previews: the real discount is worked out again, from database prices, when
// the order is actually created (create-checkout-session / send-payid-order).

import { corsHeadersFor } from './lib/cors.js';
import { evaluateCoupon } from './lib/coupons.js';

export const handler = async (event) => {
  const corsHeaders = corsHeadersFor(event);
  const reply = (statusCode, body) => ({ statusCode, headers: corsHeaders, body: JSON.stringify(body) });

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: corsHeaders, body: 'Method Not Allowed' };
  }

  let data;
  try {
    data = JSON.parse(event.body);
  } catch {
    return reply(400, { error: 'Invalid request body.' });
  }

  const subtotalCents = Number(data?.subtotalCents);
  if (!Number.isInteger(subtotalCents) || subtotalCents < 0) {
    return reply(400, { error: 'Invalid request.' });
  }

  const result = evaluateCoupon(data?.code, subtotalCents);
  if (!result.ok) return reply(200, { valid: false, error: result.error });
  return reply(200, { valid: true, code: result.code, discountCents: result.discountCents });
};
