(() => {
  'use strict';
  // Fotos ficam na VPS (/midia/imagens/). O endereco antigo segue aceito para paginas em cache e rollback.
  const publicStorage = 'https://xlwiwxaghbkdwbtwagwo.supabase.co';
  const ownImage = source => source.origin === 'https://sorefrigeracao.com' && source.pathname.startsWith('/midia/imagens/')
    || source.origin === publicStorage && source.pathname.startsWith('/storage/v1/object/public/imagens/');
  const publishedHost = /^(?:(?:www\.)?sorefrigeracao\.com|(?:[a-z0-9-]+--)?sorefrigeracao\.netlify\.app)$/;

  // Originals remain in the feed for a one-time fallback if the image CDN fails.
  // Keep thumbnail URLs stable for CDN reuse; version the source URL when replacing a photo.
  window.catalogueImageUrl = (original, width = 400) => {
    if (!window.REFRI_CATALOGUE?.imageOptimization || !publishedHost.test(window.location?.hostname || '')) return original;
    // VPS serves the same portable contract so already cached thumbnail URLs and
    // Netlify rollback both work. Unknown providers keep the original fallback.
    if (!['netlify', 'vps'].includes(window.REFRI_CATALOGUE.imageProvider || 'netlify')) return original;
    try {
      const source = new URL(original);
      const allowed = ownImage(source)
        || source.origin === 'https://http2.mlstatic.com';
      if (!allowed || source.username || source.password) return original;
      const requested = Number(width);
      const size = Number.isFinite(requested) ? Math.max(160, Math.min(1200, Math.round(requested))) : 400;
      const query = new URLSearchParams({ url: source.href, w: String(size), q: '75', fm: 'webp', fit: 'contain' });
      return `/.netlify/images?${query}`;
    } catch {
      return original;
    }
  };

  // SSR images already have responsive URLs before JavaScript runs. A capture
  // listener covers later failures; the initial scan covers an early failure.
  // The marker leaves homepage/carousel image handlers in control of their nodes.
  if (typeof document !== 'undefined') {
    const fallback = image => {
      if (image?.tagName !== 'IMG' || image.dataset.catalogueFallback !== 'true' || image.dataset.originalRetried === 'true') return;
      try {
        const original = new URL(image.dataset.original);
        const allowed = ownImage(original)
          || original.origin === 'https://http2.mlstatic.com';
        if (!allowed || original.username || original.password) return;
        image.dataset.originalRetried = 'true';
        image.removeAttribute('srcset');
        image.src = original.href;
      } catch { /* Invalid fallback data never becomes a network destination. */ }
    };
    document.addEventListener('error', event => fallback(event.target), true);
    document.querySelectorAll('img[data-catalogue-fallback][data-original]').forEach(image => {
      if (image.complete && image.naturalWidth === 0) fallback(image);
    });
  }
})();
