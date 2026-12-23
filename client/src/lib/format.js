export const formatMoney = (amount) =>
  `PKR ${Number(amount || 0).toLocaleString('en-PK')}`;

export const formatDate = (iso) => {
  if (!iso) return '—';
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const shortDay = (iso) => {
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('en-GB', { weekday: 'short' });
};

export const todayISO = () => new Date().toISOString().slice(0, 10);

export const titleCase = (value = '') =>
  value.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const initials = (name = '') =>
  name.replace(/\(Demo\)/g, '').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
