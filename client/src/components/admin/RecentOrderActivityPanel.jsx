import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getAdminOrders } from '../../api/adminOrderApi.js';
import { getQuickRange } from '../../utils/dateRange.js';
import StatusBadge from '../StatusBadge.jsx';
import Loader from '../Loader.jsx';

const RANGE_TABS = [
  { key: 'last2days', label: 'Last 2 Days', phrase: 'last 2 days' },
  { key: 'last3days', label: 'Last 3 Days', phrase: 'last 3 days' },
  { key: 'lastweek', label: 'Last Week', phrase: 'last week' }
];

const formatDateTime = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
};

const RecentOrderActivityPanel = () => {
  const [selectedTab, setSelectedTab] = useState('last2days');
  const [orders, setOrders] = useState([]);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const activeTabMeta = RANGE_TABS.find((t) => t.key === selectedTab) || RANGE_TABS[0];
  const overallTotal = orders.reduce((sum, ord) => sum + (Number(ord.totalAmount) || 0), 0);

  useEffect(() => {
    let cancelled = false;

    const fetchRangeOrders = async () => {
      setLoading(true);
      setError(null);
      try {
        const { from, to } = getQuickRange(selectedTab);
        const data = await getAdminOrders({ from, to, page: 1, limit: 50 });
        if (!cancelled) {
          setOrders(data?.orders || []);
          setTotalResults(data?.totalResults ?? (data?.orders?.length || 0));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Failed to load recent order activity.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchRangeOrders();
    return () => {
      cancelled = true;
    };
  }, [selectedTab]);

  return (
    <div className="bg-white border border-gray-200/80 rounded-2xl shadow-xs overflow-hidden">
      {/* Header + Quick Date-Range Pill Tabs */}
      <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900">Recent Order Activity</h2>
          <p className="text-[11px] text-gray-500">
            Per-order rundown for the selected time window
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {RANGE_TABS.map((tab) => {
            const isSelected = selectedTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedTab(tab.key)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#C62828] text-white shadow-xs'
                    : 'bg-white text-gray-700 border border-gray-200 hover:border-[#C62828] hover:text-[#C62828]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Prominent Count Banner */}
      {!loading && !error && (
        <div className="px-5 py-3 bg-[#FFF9F9] border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p className="text-sm font-black text-gray-900">
            <span className="text-[#C62828]">{totalResults}</span>{' '}
            {totalResults === 1 ? 'order' : 'orders'} in the {activeTabMeta.phrase}
          </p>
          {totalResults > 50 && (
            <p className="text-[11px] text-gray-600">
              Showing the latest 50 of {totalResults} orders —{' '}
              <Link to="/admin/orders" className="font-bold text-[#C62828] hover:underline">
                view all in Customer Orders
              </Link>
            </p>
          )}
        </div>
      )}

      {/* Body: Loading / Error / Empty / Orders Rundown */}
      {loading ? (
        <div className="py-10">
          <Loader message={`Loading orders for ${activeTabMeta.label.toLowerCase()}...`} />
        </div>
      ) : error ? (
        <div className="p-5">
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl text-center">
            {error}
          </div>
        </div>
      ) : orders.length === 0 ? (
        <div className="p-8 text-center text-xs text-gray-500">
          No orders in this period.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="py-3 px-4">Order ID</th>
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Payment Status</th>
                  <th className="py-3 px-4">Order Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {orders.map((ord) => (
                  <tr key={ord._id} className="hover:bg-gray-50/70 transition">
                    <td className="py-3 px-4 font-mono font-bold text-gray-900">
                      {ord.orderNumber || `#${ord._id?.slice(-6).toUpperCase()}`}
                    </td>
                    <td className="py-3 px-4 text-gray-600 whitespace-nowrap">
                      {formatDateTime(ord.createdAt)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-gray-800">
                      {ord.customerSnapshot?.name || 'Customer'}
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900">
                      ₹{ord.totalAmount ?? 0}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={ord.paymentStatus} type="payment" />
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={ord.orderStatus} type="order" />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/admin/orders/${ord._id}`}
                        className="font-bold text-[#C62828] hover:text-[#8E1B1B] hover:underline"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#FFF9F9] border-t-2 border-gray-200 text-xs font-black text-gray-900">
                  <td colSpan={3} className="py-3.5 px-4 uppercase tracking-wide text-gray-700">
                    Overall Total ({orders.length} {orders.length === 1 ? 'order' : 'orders'})
                  </td>
                  <td className="py-3.5 px-4 text-sm text-[#C62828]">
                    ₹{overallTotal.toLocaleString('en-IN')}
                  </td>
                  <td colSpan={3} className="py-3.5 px-4" />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden divide-y divide-gray-100">
            {orders.map((ord) => (
              <div key={ord._id} className="p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-gray-900">
                    {ord.orderNumber || `#${ord._id?.slice(-6).toUpperCase()}`}
                  </span>
                  <span className="font-bold text-gray-900">₹{ord.totalAmount ?? 0}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-gray-500">
                  <span>{ord.customerSnapshot?.name || 'Customer'}</span>
                  <span>{formatDateTime(ord.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={ord.paymentStatus} type="payment" />
                    <StatusBadge status={ord.orderStatus} type="order" />
                  </div>
                  <Link
                    to={`/admin/orders/${ord._id}`}
                    className="font-bold text-[#C62828] hover:underline"
                  >
                    View
                  </Link>
                </div>
              </div>
            ))}
            <div className="p-4 bg-[#FFF9F9] border-t-2 border-gray-200 flex items-center justify-between text-xs font-black">
              <span className="uppercase tracking-wide text-gray-700">
                Overall Total ({orders.length} {orders.length === 1 ? 'order' : 'orders'})
              </span>
              <span className="text-sm text-[#C62828]">
                ₹{overallTotal.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default RecentOrderActivityPanel;
