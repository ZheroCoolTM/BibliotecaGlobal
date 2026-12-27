import { useEffect, useRef, useState } from 'react';

export function useVisible<T extends HTMLElement>(margin = '300px') {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (!ref.current || visible) return;
    const observer = new IntersectionObserver(records => {
      if (records.some(entry => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: margin });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [margin, visible]);
  return { ref, visible };
}