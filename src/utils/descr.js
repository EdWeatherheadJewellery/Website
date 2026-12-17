// Product descriptions are stored as HTML that the import API has already cleaned down to a
// short list of tags (p, br, ul, ol, li, strong, em, h3, h4, and links). Descriptions saved
// before that change are plain text, so both forms are handled here.

const HTML_TAG = /<\/?(p|br|ul|ol|li|strong|em|a|h3|h4)\b/i;

export function descrHasHtml(text) {
  return HTML_TAG.test(text || '');
}

// Plain text for places that can't show HTML (e.g. the page's meta description).
export function descrToPlainText(text) {
  if (!text) return '';
  if (!descrHasHtml(text)) return text;
  // Keep a gap between paragraphs/list items, then let the browser's parser drop the tags
  // and decode entities (DOMParser never runs scripts).
  const spaced = text.replace(/<\/(p|li|h3|h4)>|<br\s*\/?>/gi, ' ');
  return new DOMParser().parseFromString(spaced, 'text/html').body.textContent || '';
}
