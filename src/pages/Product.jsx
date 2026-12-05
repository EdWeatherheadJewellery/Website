import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useProducts } from '../context/ProductsContext';
import CatalogueStatus from '../components/CatalogueStatus';
import AddToCartButton from '../components/AddToCartButton';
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

function Lightbox({ photos, index, onClose, onChange }) {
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

      {slides.length > 1 && (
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
        alt=""
        className="lightbox-img"
        onClick={(e) => e.stopPropagation()}
      />

      {slides.length > 1 && (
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
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef(null);
  const videoRef = useRef(null);

  // Start at the first photo whenever we navigate to a different product.
  useEffect(() => {
    setActiveIndex(0);
    setLightboxIndex(null);
  }, [name]);

  // Pause the video whenever the carousel moves off its slide.
  useEffect(() => {
    const v = videoRef.current;
    if (v && activeIndex !== Number(v.dataset.slide)) v.pause();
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

  // The optional video lives at /gallery/<name>.mp4 and is the carousel's last slide.
  const videoSrc = product.video ? `/gallery/${product.name}.mp4` : null;
  const slides = [
    ...photos.map((src) => ({ type: 'photo', src })),
    ...(videoSrc ? [{ type: 'video', src: videoSrc }] : []),
  ];

  const goTo = (i) => setActiveIndex((i + slides.length) % slides.length);

  function onCarouselKey(e) {
    if (e.target.tagName === 'VIDEO') return; // arrow keys scrub the video
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(activeIndex + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(activeIndex - 1); }
  }

  function onTouchStart(e) {
    // Dragging on the video is for its scrubber, not for swiping slides.
    touchStartX.current = e.target.closest('video') ? null : e.touches[0].clientX;
  }

  function onTouchEnd(e) {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 40) goTo(activeIndex + (dx < 0 ? 1 : -1));
  }

  const metaDescription = (product.descr || `${product.title} — handmade jewellery.`)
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
            {slides.map((slide, i) => (
              slide.type === 'video' ? (
                <div
                  key={slide.src}
                  className={`product-carousel-slide product-carousel-video-slide${i === activeIndex ? ' is-active' : ''}`}
                  aria-hidden={i !== activeIndex}
                >
                  <video
                    ref={videoRef}
                    data-slide={i}
                    className="product-carousel-video"
                    src={slide.src}
                    poster={photos[0]}
                    controls
                    playsInline
                    preload="metadata"
                    aria-label={`Video of ${product.title}`}
                  />
                </div>
              ) : (
                <button
                  key={slide.src}
                  type="button"
                  className="product-carousel-slide"
                  onClick={() => { setLightboxIndex(i); scrollToMainIfHeaderVisible(); }}
                  aria-label={`View photo ${i + 1} of ${product.title} full size`}
                  aria-hidden={i !== activeIndex}
                  tabIndex={i === activeIndex ? 0 : -1}
                >
                  <img
                    src={slide.src}
                    alt={`${product.title} — photo ${i + 1}`}
                    className="product-carousel-img"
                    loading={i === 0 ? 'eager' : 'lazy'}
                    draggable={false}
                  />
                </button>
              )
            ))}
          </div>

          {slides.length > 1 && (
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
                {activeIndex + 1} / {slides.length}
              </span>
            </>
          )}
        </div>

        {slides.length > 1 && (
          <div className="product-carousel-thumbs">
            {slides.map((slide, i) => (
              <button
                key={slide.src}
                type="button"
                className={`product-carousel-thumb${i === activeIndex ? ' is-active' : ''}${slide.type === 'video' ? ' is-video' : ''}`}
                onClick={() => setActiveIndex(i)}
                aria-label={slide.type === 'video' ? 'Show video' : `Show photo ${i + 1} of ${photos.length}`}
                aria-current={i === activeIndex}
              >
                <img src={slide.type === 'video' ? photos[0] : slide.src} alt="" loading="lazy" draggable={false} />
                {slide.type === 'video' && <span className="product-carousel-play" aria-hidden="true">&#9654;</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {product.descr && <p className="product-page-descr">{product.descr}</p>}

      {lightboxIndex !== null && (
        <Lightbox
          photos={photos}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onChange={(i) => { setLightboxIndex(i); setActiveIndex(i); }}
        />
      )}
    </section>
  );
}
