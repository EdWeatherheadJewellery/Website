import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useCart } from '../context/CartContext';
import { useProducts } from '../context/ProductsContext';
import { formatAUD } from '../utils/currency';
import { getCartSessionId } from '../utils/cartSession';
import { functionUrl } from '../utils/functionsBase';
import {functionUrlTestCheckout} from '../utils/functionsBase';
import { calculateShipping, FREE_SHIPPING_THRESHOLD } from '../data/shipping';
import './Checkout.css';

const SITE_NAME = 'Ed Weatherhead Jewellery';

// TODO: replace with your actual PayID (an email or phone number linked to
// your business bank account) and the registered name it's linked to, so
// customers can double-check they're paying the right account.
const BUSINESS_PAYID = '75218463253';
const BUSINESS_PAYID_NAME = 'E F WEATHERHEAD';

const emptyCustomer = {
  name: '', email: '', phone: '',
  address1: '', address2: '', suburb: '', state: '', postcode: '', country: 'Australia',
};

const emptyBilling = {
  name: '', address1: '', address2: '', suburb: '', state: '', postcode: '', country: 'Australia',
};

const COUPON_KEY = 'eww-coupon';

// Facebook/Instagram checkout links look like
//   /checkout?products=12345%3A3%2C23456%3A1&coupon=SUMMERSALE20
// (URLSearchParams has already un-escaped %3A and %2C by the time we see it.)
// The IDs are the ones in the Meta catalogue, which are this site's refnumbers.
// Every piece here is one-of-a-kind, so a quantity above 1 is noted and treated as 1.
function parseProductsParam(raw) {
  const entries = [];
  let skipped = 0;
  for (const part of (raw || '').split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [id, qty = '1'] = trimmed.split(':');
    const quantity = Number.parseInt(qty, 10);
    if (!id.trim() || !Number.isInteger(quantity) || quantity < 1) {
      skipped += 1;
      continue;
    }
    entries.push({ id: id.trim(), quantity });
  }
  return { entries, skipped };
}

function findProduct(products, id) {
  const exact = products.find((p) => String(p.refnumber) === id);
  if (exact) return exact;
  // Tolerate catalogue IDs that lost their leading zeros ("8" vs "008").
  return /^\d+$/.test(id)
    ? products.find((p) => /^\d+$/.test(String(p.refnumber)) && Number(p.refnumber) === Number(id))
    : undefined;
}

function loadSavedCoupon() {
  try {
    return window.sessionStorage.getItem(COUPON_KEY) || '';
  } catch {
    return '';
  }
}

function saveCoupon(code) {
  try {
    if (code) window.sessionStorage.setItem(COUPON_KEY, code);
    else window.sessionStorage.removeItem(COUPON_KEY);
  } catch {
    // Storage unavailable — the code just won't survive a refresh.
  }
}

export default function Checkout() {
  const { items, subtotal, clearCart, replaceItems, loading, unavailable } = useCart();
  const { products } = useProducts();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // --- Arriving from a Facebook/Instagram checkout link -------------------
  // `fromLink` holds what the link asked for until it has been applied.
  const [linkNotices, setLinkNotices] = useState([]);
  const [linkFailed, setLinkFailed] = useState(false);
  const linkHandled = useRef(false);
  const hasLink = searchParams.has('products');

  // --- Discount code -------------------------------------------------------
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState(null); // { code, discountCents } once validated
  const [couponError, setCouponError] = useState(null);
  const [couponChecking, setCouponChecking] = useState(false);
  const [pendingCode, setPendingCode] = useState(loadSavedCoupon); // code waiting to be (re)validated

  const [method, setMethod] = useState('card');
  const [customer, setCustomer] = useState(emptyCustomer);
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
  const [billing, setBilling] = useState(emptyBilling);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  // Apply a Facebook link once the catalogue is ready: validate every product
  // against the live database, fill the cart with the ones that can be bought,
  // and tell the customer about any that can't. The link's query string is then
  // cleared, so a refresh (or editing the cart) doesn't re-apply it.
  useEffect(() => {
    if (!hasLink || linkHandled.current || loading || unavailable) return;
    linkHandled.current = true;

    const { entries, skipped } = parseProductsParam(searchParams.get('products'));
    const notices = [];
    const valid = [];
    if (skipped > 0) notices.push('Part of the link wasn\u2019t understood and was ignored.');

    for (const { id, quantity } of entries) {
      const product = findProduct(products, id);
      if (!product) {
        notices.push(`We couldn\u2019t find item ${id}.`);
      } else if (product.sold || product.archived) {
        notices.push(`${product.title} is no longer available.`);
      } else if (!product.price) {
        notices.push(`${product.title} isn\u2019t available for direct purchase \u2014 please get in touch via the contact page.`);
      } else {
        valid.push(product.refnumber);
        if (quantity > 1) {
          notices.push(`${product.title} is a one-of-a-kind piece, so we\u2019ve added just one.`);
        }
      }
    }

    if (valid.length > 0) {
      replaceItems(valid);
    } else {
      setLinkFailed(true);
    }
    setLinkNotices(notices);

    const code = searchParams.get('coupon');
    if (code && valid.length > 0) {
      saveCoupon(code.trim());
      setPendingCode(code.trim());
    }

    const next = new URLSearchParams(searchParams);
    next.delete('products');
    next.delete('coupon');
    setSearchParams(next, { replace: true });
  }, [hasLink, loading, unavailable, products, searchParams, setSearchParams, replaceItems]);

  // Validate (and re-validate whenever the subtotal changes) the pending code.
  // This is a preview only; the real discount is recalculated on the server
  // when the order is created.
  useEffect(() => {
    if (!pendingCode || loading || unavailable || items.length === 0) return undefined;
    let cancelled = false;
    setCouponChecking(true);
    fetch(functionUrl('validate-coupon'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: pendingCode, subtotalCents: Math.round(subtotal * 100) }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.valid) {
          setCoupon({ code: data.code, discountCents: data.discountCents });
          setCouponError(null);
        } else {
          setCoupon(null);
          setCouponError(data.error || 'That discount code isn\u2019t valid.');
          saveCoupon('');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setCoupon(null);
        setCouponError('We couldn\u2019t check that discount code just now. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setCouponChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pendingCode, subtotal, items.length, loading, unavailable]);

  function applyCouponInput(e) {
    e.preventDefault();
    const code = couponInput.trim();
    if (!code) return;
    setCouponError(null);
    saveCoupon(code);
    setPendingCode(code);
    setCouponInput('');
  }

  function removeCoupon() {
    saveCoupon('');
    setPendingCode('');
    setCoupon(null);
    setCouponError(null);
  }

  // Wait for the catalogue before deciding the cart is empty — otherwise
  // refreshing this page would bounce you to the cart while products load.
  if (loading || unavailable) {
    return (
      <section className="container checkout-page" style={{ position: 'relative', zIndex: 1, padding: 'var(--space-5) var(--space-3)' }}>
        <p role={unavailable ? 'alert' : 'status'}>
          {unavailable ? 'We couldn\u2019t load your order just now. Please refresh the page to try again.' : 'Loading\u2026'}
        </p>
      </section>
    );
  }

  // The link is applied in an effect, so give it a moment before treating the
  // cart as empty.
  if (hasLink && !linkHandled.current) {
    return (
      <section className="container checkout-page" style={{ position: 'relative', zIndex: 1, padding: 'var(--space-5) var(--space-3)' }}>
        <p role="status">Loading&hellip;</p>
      </section>
    );
  }

  if (items.length === 0) {
    if (linkFailed) {
      return (
        <section className="container checkout-page" style={{ position: 'relative', zIndex: 1, padding: 'var(--space-5) var(--space-3)' }}>
          <h1 style={{ fontSize: 'var(--size-xl)' }}>Checkout</h1>
          <div role="alert">
            <p>Sorry, none of the items in that link are available to buy.</p>
            {linkNotices.map((n) => <p key={n} className="checkout-summary-note">{n}</p>)}
          </div>
          <Link to="/shop" className="product-page-back">← Browse jewellery</Link>
        </section>
      );
    }
    return <Navigate to="/cart" replace />;
  }

  const discount = coupon ? coupon.discountCents / 100 : 0;
  const shipping = calculateShipping(subtotal - discount);
  const total = subtotal - discount + shipping;

  function updateField(field, value) {
    setCustomer((c) => ({ ...c, [field]: value }));
  }

  function updateBillingField(field, value) {
    setBilling((b) => ({ ...b, [field]: value }));
  }

  function validatePayidForm() {
    const required = { name: 'Name', email: 'Email', address1: 'Address', suburb: 'Suburb', state: 'State', postcode: 'Postcode' };
    const next = {};
    for (const [field, label] of Object.entries(required)) {
      if (!customer[field].trim()) next[field] = `${label} is required.`;
    }
    if (customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
      next.email = 'Enter a valid email address.';
    }
    if (!billingSameAsShipping) {
      const billingRequired = { name: 'Billing name', address1: 'Billing address', suburb: 'Billing suburb', state: 'Billing state', postcode: 'Billing postcode' };
      for (const [field, label] of Object.entries(billingRequired)) {
        if (!billing[field].trim()) next[`billing.${field}`] = `${label} is required.`;
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleCardCheckout() {
    setSubmitError(null);
    setSubmitting(true);
    try {
      // const res = await fetch(functionUrlTestCheckout('create-checkout-session'), {
      const res = await fetch(functionUrl('create-checkout-session'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map(({ product }) => ({ refnumber: product.refnumber, quantity: 1 })),
          cartSessionId: getCartSessionId(),
          coupon: coupon?.code,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not start checkout.');
      window.location.href = data.url; // hands off to Stripe's hosted, secure payment page
    } catch (err) {
      setSubmitError(err.message);
      setSubmitting(false);
    }
  }

  async function handlePayidOrder(e) {
    e.preventDefault();
    setSubmitError(null);
    if (!validatePayidForm()) return;

    setSubmitting(true);
    try {
      const res = await fetch(functionUrl('send-payid-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map(({ product }) => ({ refnumber: product.refnumber, quantity: 1 })),
          customer,
          billing: billingSameAsShipping ? null : billing,
          cartSessionId: getCartSessionId(),
          coupon: coupon?.code,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not place order.');

      clearCart();
      saveCoupon('');
      navigate('/order-success', { state: { method: 'payid', order: data } });
    } catch (err) {
      setSubmitError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <section className="container checkout-page" style={{ position: 'relative', zIndex: 1, padding: 'var(--space-5) var(--space-3)' }}>
      <Helmet>
        <title>Checkout — {SITE_NAME}</title>
      </Helmet>

      <p className="eyebrow">Checkout</p>
      <Link to="/shop" className="product-page-back">← Back to jewellery</Link>
      <h1 style={{ fontSize: 'var(--size-xl)' }}>Checkout</h1>

      {linkNotices.length > 0 && (
        <div className="checkout-link-notices" role="status">
          {linkNotices.map((n) => <p key={n}>{n}</p>)}
        </div>
      )}

      <div className="checkout-layout">
        <div className="checkout-main">
          <fieldset className="payment-method-fieldset">
            <legend className="eyebrow">Payment method</legend>

            <label className={'payment-method-option' + (method === 'card' ? ' is-selected' : '')}>
              <input type="radio" name="method" value="card" checked={method === 'card'} onChange={() => setMethod('card')} />
              <span>
                <strong>Card</strong>
                <span className="payment-method-sub">Visa or Mastercard · secure payment via Stripe</span>
              </span>
            </label>

            <label className={'payment-method-option' + (method === 'payid' ? ' is-selected' : '')}>
              <input type="radio" name="method" value="payid" checked={method === 'payid'} onChange={() => setMethod('payid')} />
              <span>
                <strong>PayID</strong>
                <span className="payment-method-sub">Instant bank transfer using your banking app</span>
              </span>
            </label>
          </fieldset>

          {submitError && (
            <p className="checkout-error" role="alert">{submitError}</p>
          )}

          {method === 'card' && (
            <div className="checkout-card-panel">
              <p className="checkout-security-note">
                🔒 You'll be taken to Stripe's secure payment page to enter your card details and shipping address. {SITE_NAME} never sees or stores your card number.
              </p>
              <button
                type="button"
                className="add-to-cart-button checkout-submit"
                onClick={handleCardCheckout}
                disabled={submitting}
                aria-busy={submitting}
              >
                {submitting ? 'Redirecting to secure payment…' : <>Continue to secure payment — <span className="no-wrap">{formatAUD(total)}</span></>}
              </button>
            </div>
          )}

          {method === 'payid' && (
            <form className="checkout-payid-panel" onSubmit={handlePayidOrder} noValidate>
              <p className="checkout-security-note">
                PayID payments are made directly through your own banking app, so we ask for your shipping details here first. After placing your order you'll see the PayID to pay, and your unique reference — your order is confirmed once we see the transfer arrive (usually within one business day).
              </p>

              <p className="form-section-label">Shipping details</p>
              <div className="form-grid">
                <Field label="Full name" name="name" value={customer.name} onChange={updateField} error={errors.name} autoComplete="name" />
                <Field label="Email" name="email" type="email" value={customer.email} onChange={updateField} error={errors.email} autoComplete="email" />
                <Field label="Phone (optional)" name="phone" type="tel" value={customer.phone} onChange={updateField} autoComplete="tel" />
                <Field label="Address" name="address1" value={customer.address1} onChange={updateField} error={errors.address1} autoComplete="address-line1" />
                <Field label="Address line 2 (optional)" name="address2" value={customer.address2} onChange={updateField} autoComplete="address-line2" />
                <Field label="Suburb" name="suburb" value={customer.suburb} onChange={updateField} error={errors.suburb} autoComplete="address-level2" />
                <Field label="State" name="state" value={customer.state} onChange={updateField} error={errors.state} autoComplete="address-level1" placeholder="e.g. VIC" />
                <Field label="Postcode" name="postcode" value={customer.postcode} onChange={updateField} error={errors.postcode} autoComplete="postal-code" />
                <Field label="Country" name="country" value={customer.country} onChange={updateField} autoComplete="country-name" />
              </div>

              <label className="billing-toggle">
                <input
                  type="checkbox"
                  checked={billingSameAsShipping}
                  onChange={(e) => setBillingSameAsShipping(e.target.checked)}
                />
                Billing name and address same as shipping
              </label>

              {!billingSameAsShipping && (
                <>
                  <p className="form-section-label">Billing details</p>
                  <div className="form-grid">
                    <Field idPrefix="billing-" label="Addressee's name" name="name" value={billing.name} onChange={updateBillingField} error={errors['billing.name']} autoComplete="name" />
                    <Field idPrefix="billing-" label="Address" name="address1" value={billing.address1} onChange={updateBillingField} error={errors['billing.address1']} autoComplete="address-line1" />
                    <Field idPrefix="billing-" label="Address line 2 (optional)" name="address2" value={billing.address2} onChange={updateBillingField} autoComplete="address-line2" />
                    <Field idPrefix="billing-" label="Suburb" name="suburb" value={billing.suburb} onChange={updateBillingField} error={errors['billing.suburb']} autoComplete="address-level2" />
                    <Field idPrefix="billing-" label="State" name="state" value={billing.state} onChange={updateBillingField} error={errors['billing.state']} autoComplete="address-level1" placeholder="e.g. VIC" />
                    <Field idPrefix="billing-" label="Postcode" name="postcode" value={billing.postcode} onChange={updateBillingField} error={errors['billing.postcode']} autoComplete="postal-code" />
                    <Field idPrefix="billing-" label="Country" name="country" value={billing.country} onChange={updateBillingField} autoComplete="country-name" />
                  </div>
                </>
              )}

              <button
                type="submit"
                className="add-to-cart-button checkout-submit"
                disabled={submitting}
                aria-busy={submitting}
              >
                {submitting ? 'Placing order…' : <>Place order — <span className="no-wrap">{formatAUD(total)}</span></>}
              </button>
            </form>
          )}

          <p className="checkout-policy-note">
            By placing an order you agree to our <Link to="/shipping-returns">shipping &amp; returns policy</Link>.
          </p>
        </div>

        <aside className="checkout-summary" aria-label="Order summary">
          <h2>Order summary</h2>
          <ul className="checkout-summary-list">
            {items.map(({ product }) => (
              <li key={product.refnumber}>
                <img
                  src={`/gallery/${product.name}_01.jpg`}
                  alt=""
                  className="checkout-summary-thumb"
                  loading="lazy"
                />
                <span className="checkout-summary-item-text">
                  <span className="checkout-summary-item-title">{product.title}</span>
                  <span className="checkout-summary-item-price">{formatAUD(product.price)}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="checkout-summary-row">
            <span>Subtotal</span>
            <span>{formatAUD(subtotal)}</span>
          </div>
          {coupon && (
            <div className="checkout-summary-row">
              <span>Discount ({coupon.code})</span>
              <span>&minus;{formatAUD(discount)}</span>
            </div>
          )}
          <div className="checkout-summary-row">
            <span>Shipping</span>
            <span>{shipping === 0 ? 'Free' : formatAUD(shipping)}</span>
          </div>
          {shipping > 0 && (
            <p className="checkout-summary-note">Free shipping on orders over {formatAUD(FREE_SHIPPING_THRESHOLD)}.</p>
          )}
          <div className="checkout-summary-row checkout-summary-total">
            <span>Total</span>
            <span>{formatAUD(total)}</span>
          </div>

          <div className="checkout-coupon">
            {coupon ? (
              <p className="checkout-summary-note">
                Code <strong>{coupon.code}</strong> applied.{' '}
                <button type="button" className="checkout-coupon-remove" onClick={removeCoupon}>Remove</button>
              </p>
            ) : (
              <form onSubmit={applyCouponInput} className="checkout-coupon-form">
                <label htmlFor="checkout-coupon-input" className="checkout-summary-note">Discount code</label>
                <div className="checkout-coupon-row">
                  <input
                    id="checkout-coupon-input"
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    autoComplete="off"
                    autoCapitalize="characters"
                  />
                  <button type="submit" disabled={couponChecking || !couponInput.trim()}>
                    {couponChecking ? 'Checking\u2026' : 'Apply'}
                  </button>
                </div>
              </form>
            )}
            {couponError && <p className="form-field-error" role="alert">{couponError}</p>}
          </div>

          {method === 'payid' && (
            <div className="payid-info-box">
              <p className="eyebrow">Pay to</p>
              <p className="payid-id">{BUSINESS_PAYID}</p>
              <p className="payid-name">{BUSINESS_PAYID_NAME}</p>
              <p className="checkout-summary-note">A payment reference will be shown after you place your order — please include it so we can match your payment.</p>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

function Field({ label, name, type = 'text', value, onChange, error, autoComplete, placeholder, idPrefix = '' }) {
  const id = `checkout-${idPrefix}${name}`;
  const errorId = `${id}-error`;
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={(e) => onChange(name, e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error && <p id={errorId} className="form-field-error" role="alert">{error}</p>}
    </div>
  );
}
