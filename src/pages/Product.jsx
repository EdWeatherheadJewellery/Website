import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useProducts } from '../context/ProductsContext';
import CatalogueStatus from '../components/CatalogueStatus';
import AddToCartButton from '../components/AddToCartButton';
import { descrHasHtml, descrToPlainText } from '../utils/descr';
import '../components/ProductCard.css';
import './Product.css';

const SITE_NAME = 'Ed Weatherhead Jewellery';
const SITE_URL = 'https://edweatherheadjewellery.com';

function leadingZero(n) {
  return (n < 10 ? '0' : '') + n;
}

// Only nudge the page down to <main> if the header is still (at least
// partly) in view — if the user has already scrolled past it, leave the
// scroll position alone.
function scrollToMainIfHeaderVisible() {
  const header = document.querySelector('.site-header');
  const main = document.querySelector('main');
  if (header && main && header.getBoundingClientRect().bottom > 0) {
    main.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function Lightbox({ photos, alts, index, onClose, onChange }) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onChange((index + 1) % photos.length);
      if (e.key === 'ArrowLeft') onChange((index - 1 + photos.length) % photos.length);
    }
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [index, photos.length, onClose, onChange]);

  return (
    <div className="lightbox-backdrop" onClick={onClose}>
      <button className="lightbox-close" onClick={onClose} aria-label="Close">&times;</button>

      {photos.length > 1 && (
        <button
          className="lightbox-nav lightbox-prev"
          aria-label="Previous photo"
          onClick={(e) => { e.stopPropagation(); onChange((index - 1 + photos.length) % photos.length); }}
        >
          &#8249;
        </button>
      )}

      <img
        src={photos[index]}
        alt={alts[index]}
        className="lightbox-img"
        onClick={(e) => e.stopPropagation()}
      />

      {photos.length > 1 && (
        <button
          className="lightbox-nav lightbox-next"
          aria-label="Next photo"
          onClick={(e) => { e.stopPropagation(); onChange((index + 1) % photos.length); }}
        >
          &#8250;
        </button>
      )}
    </div>
  );
}

function NotFoundProduct() {
  return (
    <section className="container" style={{ position: 'relative', zIndex: 1, padding: 'var(--space-5) var(--space-3)' }}>
      <Helmet>
        <title>Product not found — {SITE_NAME}</title>
      </Helmet>
      <p className="eyebrow">Jewellery</p>
      <h1 style={{ fontSize: 'var(--size-xl)' }}>We couldn't find that piece</h1>
      <p>It may have been sold, retired, or the link may be out of date.</p>
      <Link to="/shop" className="product-page-back">← Back to shop</Link>
    </section>
  );
}

export default function Product() {
  const { name } = useParams();
  const navigate = useNavigate();
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef(null);
  const videoRef = useRef(null);

  // Start at the first photo whenever we navigate to a different product.
  useEffect(() => {
    setActiveIndex(0);
    setLightboxIndex(null);
  }, [name]);

  // Pause the video whenever the user moves to a different slide.
  useEffect(() => {
    videoRef.current?.pause();
  }, [activeIndex]);

  const { products, status, reload } = useProducts();

  const product = products.find((p) => p.name === name);

  if (!product) {
    // Don't claim a piece doesn't exist just because the catalogue hasn't arrived.
    if (status !== 'ready') {
      return (
        <section className="container" style={{ position: 'relative', zIndex: 1, padding: 'var(--space-5) var(--space-3)' }}>
          <CatalogueStatus status={status} onRetry={reload} />
        </section>
      );
    }
    return <NotFoundProduct />;
  }

  const photos = Array.from(
    { length: product.pics },
    (_, i) => `/gallery/${product.name}_${leadingZero(i + 1)}.jpg`
  );

  // Alt text for photo i: the text saved for that photo, or a plain default when there isn't any.
  const photoAlt = (i) => (product.photoAlts?.[i] || '').trim() || `${product.title} — photo ${i + 1}`;

  // The video (if any) is one extra slide after the photos. "#t=0.1" makes browsers show a frame as its poster.
  const videoSrc = `/gallery/${product.name}.mp4#t=0.1`;
  const slideCount = photos.length + (product.has_video ? 1 : 0);
  const stop = (e) => e.stopPropagation(); // keep video-control keys/touches from changing slides

  const goTo = (i) => setActiveIndex((i + slideCount) % slideCount);

  function onCarouselKey(e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(activeIndex + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(activeIndex - 1); }
  }

  function onTouchStart(e) {
    touchStartX.current = e.touches[0].clientX;
  }

  function onTouchEnd(e) {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 40) goTo(activeIndex + (dx < 0 ? 1 : -1));
  }

  // Links inside a description that point to other pages on this site: use the router
  // (no full page reload). Anything else (external links, modified clicks) behaves normally.
  function onDescrClick(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a');
    if (!link || link.target) return;
    const href = link.getAttribute('href');
    if (href && href.startsWith('/') && !href.startsWith('//')) {
      e.preventDefault();
      navigate(href);
    }
  }

  const metaDescription = (descrToPlainText(product.descr) || `${product.title} — handmade jewellery.`)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
  const ogImage = `${SITE_URL}${photos[0]}`;

  return (
    <section className="container product-page" style={{ position: 'relative', zIndex: 1, padding: 'var(--space-5) var(--space-3)' }}>
      <Helmet>
        <title>{product.title} — {SITE_NAME}</title>
        <meta name="description" content={metaDescription} />
        <meta property="og:title" content={`${product.title} — ${SITE_NAME}`} />
        <meta property="og:description" content={metaDescription} />
        <meta property="og:image" content={ogImage} />
        <meta property="og:type" content="product" />
      </Helmet>

      <Link to="/shop" className="product-page-back">← Back to shop</Link>

      <p className="eyebrow">Jewellery</p>
      <h1 style={{ fontSize: 'var(--size-xl)' }}>{product.title}</h1>

      {/* {product.commission ? (
        <p className="product-page-badge product-page-commission">Available by request</p>
      ) : (
        product.sold && <p className="product-page-badge product-page-sold">Sold</p>
      )} */}

      {product.sold && <p className="product-page-badge product-page-sold">Sold</p>}


      <div className="product-card-meta">
        {product.stone.map((tag) => <span key={tag}>{tag}</span>)}
        {product.metal.map((tag) => <span key={tag}>{tag}</span>)}
      </div>

       {!product.sold && !product.archived && product.price && (
        <p className="product-page-price">${product.price}</p>
      )}

      <AddToCartButton product={product} />

      <div
        className="product-carousel"
        role="group"
        aria-roledescription="carousel"
        aria-label={`${product.title} photos`}
        tabIndex={0}
        onKeyDown={onCarouselKey}
      >
        <div
          className="product-carousel-stage"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <div
            className="product-carousel-track"
            style={{ transform: `translateX(-${activeIndex * 100}%)` }}
          >
            {photos.map((src, i) => (
              <button
                key={src}
                type="button"
                className="product-carousel-slide"
                onClick={() => { setLightboxIndex(i); scrollToMainIfHeaderVisible(); }}
                aria-label={`${photoAlt(i)} — view full size`}
                aria-hidden={i !== activeIndex}
                tabIndex={i === activeIndex ? 0 : -1}
              >
                <img
                  src={src}
                  alt={photoAlt(i)}
                  className="product-carousel-img"
                  loading={i === 0 ? 'eager' : 'lazy'}
                  draggable={false}
                />
              </button>
            ))}

            {product.has_video && (
              <div className="product-carousel-slide" aria-hidden={activeIndex !== photos.length}>
                <video
                  ref={videoRef}
                  src={videoSrc}
                  className="product-carousel-img"
                  controls={activeIndex === photos.length}
                  playsInline
                  preload="metadata"
                  onKeyDown={stop}
                  onTouchStart={stop}
                />
              </div>
            )}
          </div>

          {slideCount > 1 && (
            <>
              <button
                type="button"
                className="product-carousel-nav product-carousel-prev"
                onClick={() => goTo(activeIndex - 1)}
                aria-label="Previous photo"
              >
                &#8249;
              </button>
              <button
                type="button"
                className="product-carousel-nav product-carousel-next"
                onClick={() => goTo(activeIndex + 1)}
                aria-label="Next photo"
              >
                &#8250;
              </button>
              <span className="product-carousel-count" aria-live="polite">
                {activeIndex + 1} / {slideCount}
              </span>
            </>
          )}
        </div>

        {slideCount > 1 && (
          <div className="product-carousel-thumbs">
            {photos.map((src, i) => (
              <button
                key={src}
                type="button"
                className={`product-carousel-thumb${i === activeIndex ? ' is-active' : ''}`}
                onClick={() => setActiveIndex(i)}
                aria-label={`Show photo ${i + 1} of ${photos.length}`}
                aria-current={i === activeIndex}
              >
                <img src={src} alt="" loading="lazy" draggable={false} />
              </button>
            ))}

            {product.has_video && (
              <button
                type="button"
                className={`product-carousel-thumb${activeIndex === photos.length ? ' is-active' : ''}`}
                onClick={() => setActiveIndex(photos.length)}
                aria-label="Show video"
                aria-current={activeIndex === photos.length}
              >
                <video src={videoSrc} preload="metadata" muted playsInline />
                <span className="product-carousel-play" />
              </button>
            )}
          </div>
        )}
      </div>

      {product.descr && (descrHasHtml(product.descr) ? (
        // Safe to insert as HTML: the import API only ever stores a short list of allowed tags.
        <div
          className="product-page-descr"
          onClick={onDescrClick}
          dangerouslySetInnerHTML={{ __html: product.descr }}
        />
      ) : (
        <p className="product-page-descr product-page-descr--plain">{product.descr}</p>
      ))}

      {lightboxIndex !== null && (
        <Lightbox
          photos={photos}
          alts={photos.map((_, i) => photoAlt(i))}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onChange={(i) => { setLightboxIndex(i); setActiveIndex(i); }}
        />
      )}
    </section>
  );
}