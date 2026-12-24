export const input =
  'w-full rounded-lg border border-steel-750 bg-steel-900 px-3 py-2 text-white focus-visible:outline-2 focus-visible:outline-orange-500 aria-invalid:border-red-500 disabled:opacity-50';
export const card = 'rounded-xl border border-steel-750 bg-steel-850 p-5';

/** API message for people; validation errors come as a list. */
export const errText = err => {
  const m = err?.response?.data?.message;
  return (Array.isArray(m) ? m.join('. ') : m) || err?.message || 'Request failed';
};
