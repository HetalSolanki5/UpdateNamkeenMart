/**
 * Date range helper for Admin Dashboard quick filters.
 * Returns { from, to } as ISO date strings matching what
 * GET /api/admin/orders?from=&to= expects (parsed via new Date(from) and new Date(to)).
 */

const DAYS_BY_KEY = {
  last2days: 2,
  last3days: 3,
  lastweek: 7
};

/**
 * Compute start-of-day (N days ago) and end-of-day (today) ISO strings.
 * @param {'last2days' | 'last3days' | 'lastweek'} key
 * @returns {{ from: string, to: string }}
 */
export const getQuickRange = (key = 'last2days') => {
  const days = DAYS_BY_KEY[key] ?? 2;

  // Start of day N days ago in local time
  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - days);
  fromDate.setHours(0, 0, 0, 0);

  // End of today in local time
  const toDate = new Date();
  toDate.setHours(23, 59, 59, 999);

  return {
    from: fromDate.toISOString(),
    to: toDate.toISOString()
  };
};
