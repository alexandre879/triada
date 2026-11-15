/**
 * Workshop photos live in /public/img as JPG (used for link previews) plus a lighter WebP copy for the page.
 * If a photo was added later without a WebP copy, the <img> falls back to the original file once.
 */
export const photoUrl = name => `/img/${name.replace(/\.jpe?g$/i, '.webp')}`;

export const photoProps = name => ({
  src: photoUrl(name),
  onError: e => {
    const img = e.currentTarget;
    if (img.dataset.fallback) return;
    img.dataset.fallback = '1';
    img.src = `/img/${name}`;
  }
});
