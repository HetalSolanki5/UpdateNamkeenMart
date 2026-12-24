import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { getAdminOrders } from '../../api/adminOrderApi.js';
import { getQuickRange } from '../../utils/dateRange.js';
import Loader from '../../components/Loader.jsx';
import useDocumentTitle from '../../hooks/useDocumentTitle.js';

const formatDayLabel = (dateObj) => {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  const weekday = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
  return `${dd}-${mm}-${yyyy} (${weekday})`;
};

const groupOrdersByDate = (orders) => {
  const map = new Map();
  orders.forEach((ord) => {
    if (!ord.createdAt) return;
    const d = new Date(ord.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    if (!map.has(key)) {
      map.set(key, {
        key,
        label: formatDayLabel(d),
        totalOrders: 0,
        totalPayments: 0
      });
    }
    const entry = map.get(key);
    entry.totalOrders += 1;
    entry.totalPayments += Number(ord.totalAmount) || 0;
  });

  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
};

const ReportSectionTable = ({ title, totalLabel, rows }) => {
  const sumOrders = rows.reduce((s, r) => s + r.totalOrders, 0);
  const sumPayments = rows.reduce((s, r) => s + r.totalPayments, 0);

  return (
    <div className="space-y-0">
      {/* Red Tab Header */}
      <div className="inline-flex items-center gap-2 bg-[#C62828] text-white px-4 py-1.5 rounded-t-xl text-xs sm:text-sm font-bold shadow-2xs">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
        <span>{title}</span>
      </div>

      {/* Table */}
      <div className="border border-gray-300 rounded-b-xl rounded-tr-xl overflow-hidden bg-white">
        <table className="w-full text-center border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-[#FCE4EC] text-gray-900 font-bold border-b border-gray-300">
              <th className="py-2.5 px-4 border-r border-gray-300">Date</th>
              <th className="py-2.5 px-4 border-r border-gray-300">Total Orders</th>
              <th className="py-2.5 px-4">Total Payments (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-4 text-gray-400 text-xs">
                  No orders in this period.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.key} className="hover:bg-gray-50">
                  <td className="py-2 px-4 border-r border-gray-200 font-medium text-gray-800">
                    {r.label}
                  </td>
                  <td className="py-2 px-4 border-r border-gray-200 text-gray-800">
                    {r.totalOrders}
                  </td>
                  <td className="py-2 px-4 text-gray-800">
                    ₹ {r.totalPayments.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-[#E5E7EB] font-black text-gray-900 border-t border-gray-300">
              <td className="py-2.5 px-4 border-r border-gray-300">{totalLabel}</td>
              <td className="py-2.5 px-4 border-r border-gray-300">{sumOrders}</td>
              <td className="py-2.5 px-4">
                ₹ {sumPayments.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

const AdminDailyReportPage = () => {
  useDocumentTitle('Daily Sales Report');
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [last2DaysRows, setLast2DaysRows] = useState([]);
  const [last3DaysRows, setLast3DaysRows] = useState([]);
  const [lastWeekRows, setLastWeekRows] = useState([]);
  const [summaryTotals, setSummaryTotals] = useState({ orders: 0, payments: 0 });

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      setError(null);
      try {
        const [r2, r3, r7] = await Promise.all([
          getAdminOrders({ ...getQuickRange('last2days'), page: 1, limit: 200 }),
          getAdminOrders({ ...getQuickRange('last3days'), page: 1, limit: 200 }),
          getAdminOrders({ ...getQuickRange('lastweek'), page: 1, limit: 200 })
        ]);

        const orders2 = r2?.orders || [];
        const orders3 = r3?.orders || [];
        const orders7 = r7?.orders || [];

        setLast2DaysRows(groupOrdersByDate(orders2));
        setLast3DaysRows(groupOrdersByDate(orders3));
        setLastWeekRows(groupOrdersByDate(orders7));

        setSummaryTotals({
          orders: orders7.length,
          payments: orders7.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0)
        });
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to generate daily sales report.');
      } finally {
        setLoading(false);
      }
    };

    fetchAll();
  }, []);

  const generatedOn = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  if (loading) {
    return (
      <div className="py-12">
        <Loader message="Generating daily sales report..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 text-red-700 text-sm rounded-2xl text-center">
        {error}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Print Action Bar */}
      <div className="flex items-center justify-end print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="px-4 py-2 bg-[#C62828] hover:bg-[#8E1B1B] text-white text-xs font-bold rounded-xl transition shadow-xs cursor-pointer"
        >
          Print / Save PDF
        </button>
      </div>

      {/* Report Card */}
      <div className="bg-white border-2 border-[#C62828] rounded-3xl p-5 sm:p-8 shadow-sm space-y-6">
        {/* Top Brand Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src="/images/rameshwar-logo.jpg"
              alt="AUM Rameshwar"
              style={{ clipPath: 'ellipse(49% 49% at 50% 50%)' }}
              className="h-14 w-auto object-contain shrink-0"
            />
            <div className="border-l-2 border-gray-300 pl-4">
              <h1 className="text-2xl sm:text-3xl font-black text-[#C62828] leading-tight">
                Namkeen Mart
              </h1>
              <p className="text-xs font-semibold text-gray-600">
                Premium Online Shopping &amp; Wholesale
              </p>
            </div>
          </div>

          <div className="bg-[#C62828] text-white px-6 py-2.5 rounded-xl font-black text-lg sm:text-xl text-center shadow-xs">
            Sales Report
          </div>
        </div>

        {/* Meta Info Strip */}
        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-center">
          <div>
            <span className="text-gray-500 block">Report Generated On:</span>
            <span className="font-bold text-gray-900">{generatedOn}</span>
          </div>
          <div className="sm:border-l sm:border-gray-300 sm:pl-4">
            <span className="text-gray-500 block">Generated By:</span>
            <span className="font-bold text-gray-900">{user?.name || 'Admin User'}</span>
          </div>
          <div className="sm:border-l sm:border-gray-300 sm:pl-4 flex items-center justify-between sm:justify-end gap-4">
            <span>
              Total Orders: <strong className="text-gray-900">{summaryTotals.orders}</strong>
            </span>
            <span>
              Total Payments:{' '}
              <strong className="text-[#C62828] text-sm">
                ₹{summaryTotals.payments.toLocaleString('en-IN')}
              </strong>
            </span>
          </div>
        </div>

        {/* 3 Daily Report Tables */}
        <div className="space-y-6">
          <ReportSectionTable
            title="Last 2 Days Report"
            totalLabel="Total (Last 2 Days)"
            rows={last2DaysRows}
          />
          <ReportSectionTable
            title="Last 3 Days Report"
            totalLabel="Total (Last 3 Days)"
            rows={last3DaysRows}
          />
          <ReportSectionTable
            title="Last Week Report"
            totalLabel="Total (Last Week)"
            rows={lastWeekRows}
          />
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-gray-200 text-center">
          <p className="text-sm font-bold italic text-[#C62828]">
            Thank you for shopping with Namkeen Mart!
          </p>
        </div>
      </div>
    </div>
  );
};

export default AdminDailyReportPage;
