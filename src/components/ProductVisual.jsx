import ProductArt from './ProductArt.jsx';

/** Best photo for a colour: exact colour → photo without a colour → first photo. */
export function pickImage(p, color) {
  const imgs = p?.images || [];
  return imgs.find(i => i.color === color) || imgs.find(i => !i.color) || imgs[0] || null;
}

/** Real product photo when one was uploaded in the admin, otherwise the drawn illustration. */
export default function ProductVisual({ p, color, text, font, className = '', label = '', large = false }) {
  const img = pickImage(p, color);
  if (img) {
    return (
      <div className={`art-wrap photo-wrap ${className}`}>
        <img src={large ? img.url : img.thumb} alt={img.alt || label} loading="lazy" decoding="async" width={img.w || undefined} height={img.h || undefined} />
      </div>
    );
  }
  return <ProductArt className={className} type={p.art} color={color} text={text} font={font} label={label} />;
}
