import { useEffect, useState } from 'react';

/** True while the element is on screen — e.g. to show a sticky button only when the real one is out of view. */
export function useVisible(ref, threshold = 0.1) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, threshold]);
  return visible;
}
