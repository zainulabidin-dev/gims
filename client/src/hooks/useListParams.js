import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Search / filter / sort / pagination state kept in the URL so list views
 * are shareable and survive refresh and the back button.
 */
export function useListParams({ defaultSort = 'name', defaultOrder = 'asc', pageSize = 12 } = {}) {
  const [params, setParams] = useSearchParams();

  const update = useCallback(
    (patch, resetPage = true) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          Object.entries(patch).forEach(([key, value]) => {
            if (value === '' || value === null || value === undefined) next.delete(key);
            else next.set(key, String(value));
          });
          if (resetPage && !('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const q = params.get('q') || '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const sort = params.get('sort') || defaultSort;
  const order = params.get('order') || defaultOrder;
  const filter = (name) => params.get(name) || '';

  return {
    q,
    page,
    sort,
    order,
    pageSize,
    filter,
    setQ: (value) => update({ q: value }),
    setPage: (value) => update({ page: value > 1 ? value : '' }, false),
    setSort: ({ sort: nextSort, order: nextOrder }) => update({ sort: nextSort, order: nextOrder }),
    setFilter: (name, value) => update({ [name]: value }),
    apiParams: (extra = {}) => ({ q, sort, order, page, pageSize, ...extra }),
  };
}
