import React, { useState, useEffect, useCallback } from 'react';
import axiosClient from '../../api/axiosClient.js';
import Loader from '../../components/Loader.jsx';
import useDocumentTitle from '../../hooks/useDocumentTitle.js';

const MAX_MESSAGE_LENGTH = 500;

const AdminPromotionalSmsPage = () => {
  useDocumentTitle('Promotional Email');

  const [customers, setCustomers] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [subject, setSubject] = useState('Special Offer from Rameshwar Namkeen!');
  const [message, setMessage] = useState('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [custRes, histRes] = await Promise.all([
        axiosClient.get(`/admin/sms/customers${search ? `?search=${encodeURIComponent(search)}` : ''}`),
        axiosClient.get('/admin/sms/history')
      ]);
      setCustomers(custRes.data?.customers || []);
      setHistory(histRes.data?.logs || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load promotional email data.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const eligibleCustomers = customers.filter((c) => c.smsConsent);
  const allEligibleSelected =
    eligibleCustomers.length > 0 &&
    eligibleCustomers.every((c) => selectedIds.includes(c._id));

  const toggleCustomer = (cust) => {
    if (!cust.smsConsent) return;
    setSelectedIds((prev) =>
      prev.includes(cust._id) ? prev.filter((id) => id !== cust._id) : [...prev, cust._id]
    );
  };

  const handleSelectAllEligible = () => {
    if (allEligibleSelected) {
      const eligibleIdSet = new Set(eligibleCustomers.map((c) => c._id));
      setSelectedIds((prev) => prev.filter((id) => !eligibleIdSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...eligibleCustomers.map((c) => c._id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleOpenConfirm = (e) => {
    e.preventDefault();
    setSendFeedback(null);
    if (selectedIds.length === 0) {
      setSendFeedback({ type: 'error', message: 'Please select at least one consenting customer.' });
      return;
    }
    if (!message.trim()) {
      setSendFeedback({ type: 'error', message: 'Please enter a promotional email message.' });
      return;
    }
    setShowConfirmModal(true);
  };

  const handleConfirmSend = async () => {
    setSending(true);
    setSendFeedback(null);
    try {
      const res = await axiosClient.post('/admin/sms/send', {
        recipientIds: selectedIds,
        subject: subject.trim() || 'Special Offer from Rameshwar Namkeen!',
        message: message.trim()
      });
      setSendFeedback({
        type: 'success',
        message: res.data?.message || 'Promotional Email processed.'
      });
      setMessage('');
      setSelectedIds([]);
      setShowConfirmModal(false);
      await fetchData();
    } catch (err) {
      setSendFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to send promotional email.'
      });
      setShowConfirmModal(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-gray-200">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#C62828] block">
            Customer Engagement
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            Promotional Email
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Send offers only to customers who have explicitly opted in to promotional email consent.
          </p>
        </div>
        <div className="text-xs font-bold bg-white border border-gray-200 px-3.5 py-2 rounded-xl self-start sm:self-auto">
          Selected: <span className="text-[#C62828]">{selectedIds.length}</span> consenting customer(s)
        </div>
      </div>

      {sendFeedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-bold border ${
            sendFeedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          {sendFeedback.message}
        </div>
      )}

      {/* Main Grid: Customer Selection + Compose Box */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Customer List */}
        <div className="lg:col-span-7 bg-white border border-gray-200/80 rounded-2xl shadow-xs overflow-hidden flex flex-col">
          <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              placeholder="Search by name, email, or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-64 px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-[#C62828]"
            />
            <button
              type="button"
              onClick={handleSelectAllEligible}
              disabled={eligibleCustomers.length === 0}
              className="px-3.5 py-2 text-xs font-bold rounded-xl border border-[#C62828] text-[#C62828] hover:bg-[#FDECEC] disabled:opacity-40 transition cursor-pointer shrink-0"
            >
              {allEligibleSelected ? 'Deselect All Eligible' : `Select All Eligible (${eligibleCustomers.length})`}
            </button>
          </div>

          {loading ? (
            <div className="py-12">
              <Loader message="Loading customers..." />
            </div>
          ) : error ? (
            <div className="p-6 text-center text-xs text-red-600 font-semibold">{error}</div>
          ) : customers.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500">No customers found.</div>
          ) : (
            <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-gray-50 border-b border-gray-100 text-[11px] font-bold uppercase text-gray-500">
                  <tr>
                    <th className="py-2.5 px-3 sm:px-4 w-10">Select</th>
                    <th className="py-2.5 px-3 sm:px-4">Customer Name</th>
                    <th className="py-2.5 px-3 sm:px-4">Email</th>
                    <th className="py-2.5 px-3 sm:px-4">Email Consent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {customers.map((c) => {
                    const checked = selectedIds.includes(c._id);
                    return (
                      <tr
                        key={c._id}
                        onClick={() => toggleCustomer(c)}
                        className={`transition ${
                          c.smsConsent ? 'hover:bg-gray-50 cursor-pointer' : 'opacity-60 bg-gray-50/40'
                        }`}
                      >
                        <td className="py-2.5 px-3 sm:px-4">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!c.smsConsent}
                            onChange={() => {}}
                            className="accent-[#C62828] cursor-pointer disabled:cursor-not-allowed"
                          />
                        </td>
                        <td className="py-2.5 px-3 sm:px-4 font-semibold text-gray-900 whitespace-nowrap">{c.name}</td>
                        <td className="py-2.5 px-3 sm:px-4 text-gray-700 break-all">{c.email}</td>
                        <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap">
                          {c.smsConsent ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              Opted In
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-200 text-gray-600">
                              No Consent
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Compose & Preview */}
        <form
          onSubmit={handleOpenConfirm}
          className="lg:col-span-5 bg-white border border-gray-200/80 rounded-2xl shadow-xs p-5 space-y-4 flex flex-col"
        >
          <div>
            <h2 className="text-sm font-bold text-gray-900">Compose Promotional Email</h2>
            <p className="text-[11px] text-gray-500">
              Only consenting customers will receive this Email.
            </p>
          </div>

          <div>
            <label className="text-xs font-bold text-gray-700 block mb-1">Email Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Special Offer from Rameshwar Namkeen!"
              className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#C62828]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-gray-700">Message *</label>
              <span
                className={`text-[11px] font-semibold ${
                  message.length > MAX_MESSAGE_LENGTH ? 'text-red-600' : 'text-gray-400'
                }`}
              >
                {message.length} / {MAX_MESSAGE_LENGTH}
              </span>
            </div>
            <textarea
              rows="5"
              maxLength={MAX_MESSAGE_LENGTH}
              placeholder="e.g. Festive Offer at Rameshwar Namkeen! Get 15% OFF on all Diet & Regular Namkeen this weekend. Order now!"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3 py-2.5 text-xs sm:text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#C62828]"
            />
          </div>

          {/* Live Email Preview */}
          <div className="bg-[#FFF9F9] border border-gray-200 rounded-xl p-3.5 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
              Email Preview
            </span>
            <p className="text-xs font-bold text-gray-900">{subject || 'Special Offer from Rameshwar Namkeen!'}</p>
            <p className="text-xs text-gray-700 whitespace-pre-line">
              {message.trim() || 'Your promotional email preview will appear here...'}
            </p>
          </div>

          <button
            type="submit"
            disabled={sending || selectedIds.length === 0 || !message.trim()}
            className="mt-auto w-full py-3 bg-[#C62828] hover:bg-[#8E1B1B] text-white text-xs sm:text-sm font-bold rounded-xl transition shadow-xs disabled:opacity-50 cursor-pointer"
          >
            Review &amp; Send Email ({selectedIds.length})
          </button>
        </form>
      </div>

      {/* Send History Table */}
      <div className="bg-white border border-gray-200/80 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="text-sm font-bold text-gray-900">Promotional Email History</h2>
          <p className="text-[11px] text-gray-500">Recent promotional email campaigns</p>
        </div>
        {history.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-500">No promotional emails sent yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-gray-50 border-b border-gray-100 text-[11px] font-bold uppercase text-gray-500">
                <tr>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Message</th>
                  <th className="py-3 px-4">Recipients</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {history.map((log) => (
                  <tr key={log._id} className="hover:bg-gray-50/70">
                    <td className="py-3 px-4 text-gray-600 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true
                      })}
                    </td>
                    <td className="py-3 px-4 text-gray-800 max-w-md truncate">{log.message}</td>
                    <td className="py-3 px-4 font-bold text-gray-900">{log.recipientCount}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${
                          log.status === 'accepted by gateway'
                            ? 'bg-emerald-100 text-emerald-800'
                            : log.status === 'simulated (test mode)'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border-t-4 border-[#C62828] space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Confirm Promotional Email</h3>
            <p className="text-xs text-gray-600">
              You are about to send this Email to <strong>{selectedIds.length}</strong> consenting customer(s):
            </p>
            <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 whitespace-pre-line space-y-1">
              <p className="font-bold">{subject}</p>
              <p>{message.trim()}</p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-600 hover:text-black cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={handleConfirmSend}
                className="px-5 py-2 bg-[#C62828] hover:bg-[#8E1B1B] text-white text-xs font-bold rounded-xl transition disabled:opacity-50 cursor-pointer"
              >
                {sending ? 'Sending...' : 'Confirm & Send'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPromotionalSmsPage;
