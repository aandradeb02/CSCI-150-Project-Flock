import { useEffect, useState } from 'react';
import { hasLotSkeleton, loadLotSkeleton } from '../services/lotSkeleton';

// The parsed skeleton for a lot code, or null while it loads or if the lot has none.
export default function useLotSkeleton(code) {
  const [loaded, setLoaded] = useState({ code: null, skeleton: null });

  useEffect(() => {
    if (!hasLotSkeleton(code)) return undefined;
    let active = true;
    loadLotSkeleton(code).then((skeleton) => {
      if (active) setLoaded({ code, skeleton });
    });
    return () => {
      active = false;
    };
  }, [code]);

  return loaded.code === code ? loaded.skeleton : null;
}
