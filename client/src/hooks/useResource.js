import { useCallback, useEffect, useRef, useState } from 'react';

/** Loads async data with loading/error state and reload() after mutations. */
export function useResource(loader, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [errorStatus, setErrorStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    setError('');
    setErrorStatus(null);
    try {
      const result = await loaderRef.current();
      if (seq.current === mine) setData(result);
      return result;
    } catch (err) {
      if (seq.current === mine) {
        setError(err.message || 'Something went wrong.');
        setErrorStatus(err.status || null);
      }
      return null;
    } finally {
      if (seq.current === mine) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data-fetch effect
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller-supplied deps
  }, [reload, ...deps]);

  return { data, error, errorStatus, loading, reload, setData };
}

/** Debounced value for search inputs. */
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}
