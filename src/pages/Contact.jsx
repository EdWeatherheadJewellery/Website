import { useState } from 'react';
import './Contact.css';

// TODO: replace with your deployed function's URL once you've set up the
// Netlify site (see deployment steps) — it'll look like:
// https://your-site-name.netlify.app/.netlify/functions/send-contact-email
const CONTACT_ENDPOINT = 'https://incomparable-genie-e06daa.netlify.app/.netlify/functions/send-contact-email';

const REASONS = [
  { value: '', label: 'Select a reason\u2026' },
  { value: 'custom', label: 'Request a custom commission' },
  { value: 'question', label: 'Question about a piece in the shop' },
  { value: 'repair', label: 'Question about a purchase' },
  { value: 'wholesale', label: 'Wholesale or press inquiry' },
  { value: 'other', label: 'Something else' },
];

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]); // strip the data: URL prefix
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function Contact() {
  const [reason, setReason] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isCustom = reason === 'custom';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    const formData = new FormData(e.target);
    const reasonLabel = REASONS.find((r) => r.value === reason)?.label || reason;

    const payload = {
      name: formData.get('name'),
      email: formData.get('email'),
      reason: reasonLabel,
      message: formData.get('message'),
    };

    try {
      if (imageFile) {
        payload.imageBase64 = await fileToBase64(imageFile);
        payload.imageName = imageFile.name;
      }

      const res = await fetch(CONTACT_ENDPOINT, {
        method: 'POST',
        // text/plain (rather than application/json) keeps this a CORS
        // "simple request", so the browser skips the OPTIONS preflight
        // entirely — sidesteps a Netlify quirk where the preflight route
        // 404s even though the function itself works fine. The function
        // still JSON.parses the body regardless of this header's value.
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error('Request failed');

      setSent(true);
    } catch (err) {
      setError("Something went wrong sending your message — please try again, or email me directly.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="container contact-section">
      <p className="eyebrow">Contact & Requests</p>
      <h1 className="contact-title">I'd love to hear from you.</h1>
      <p>
        Do you have a specific design in mind, or a stone you'd like set? A question about an item in the shop, or about something else? Drop me a line and I'll follow up by email.
      </p>

      {sent ? (
        <p className="contact-success">
          Thanks — your message is in. I'll be in touch soon.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="contact-form">
          <label className="contact-label">
            Reason for contact
            <select
              name="reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="contact-input"
            >
              {REASONS.map((r) => (
                <option key={r.value} value={r.value} disabled={r.value === ''}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>

          <label className="contact-label">
            Name
            <input type="text" name="name" required className="contact-input" />
          </label>

          <label className="contact-label">
            Email
            <input type="email" name="email" required className="contact-input" />
          </label>

          <label className="contact-label">
            {isCustom ? "Tell me about the piece you're picturing" : 'Message'}
            <textarea name="message" rows={5} required className="contact-input" />
          </label>

          {isCustom && (
            <label className="contact-label">
              Reference photo (optional)
              <input
                type="file"
                name="image"
                accept="image/*"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                className="contact-input contact-input-file"
              />
              {imageFile && (
                <span className="contact-file-name">
                  Selected: {imageFile.name}
                </span>
              )}
            </label>
          )}

          {error && (
            <p className="contact-error">{error}</p>
          )}

          <button type="submit" disabled={submitting} className="contact-submit">
            {submitting ? 'Sending\u2026' : `Send ${isCustom ? 'request' : 'message'}`}
          </button>
        </form>
      )}
    </section>
  );
}
