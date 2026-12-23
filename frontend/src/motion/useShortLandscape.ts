import { useEffect, useState } from 'react';

const query = '(max-width: 1279px) and (max-height: 500px) and (orientation: landscape), (horizontal-viewport-segments: 2)';

export function useShortLandscape() {
  const [short, setShort] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setShort(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return short;
}
