import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loads async data with loading/error state and a reload() for after
 * mutations. `deps` re-runs the loader when filters change.
 */
export function useResource(loader, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await loaderRef.current());
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps

  return { data, error, loading, reload, setData };
}
