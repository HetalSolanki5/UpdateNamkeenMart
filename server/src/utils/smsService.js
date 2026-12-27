import User from '../models/User.js';
import { sendPromotionalSmsBatch } from '../services/smsProvider.service.js';

/**
 * Fast2SMS Service Helper
 * Sends transactional SMS notifications (e.g. Order Confirmation) via Fast2SMS API.
 */

const normalizeIndianPhone = (phone) => {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return null;
};

export const sendFast2SMS = async ({ phone, message }) => {
  const apiKey = process.env.FAST2SMS_API_KEY?.trim();
  if (!apiKey) {
    console.warn('⚠️ FAST2SMS_API_KEY is not configured in server/.env. Skipping SMS.');
    return { sent: false, reason: 'missing_api_key' };
  }

  const number = normalizeIndianPhone(phone);
  if (!number) {
    console.warn('⚠️ Invalid phone number for SMS:', phone);
    return { sent: false, reason: 'invalid_phone' };
  }

  try {
    const response = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        route: 'q',
        message,
        language: 'english',
        flash: 0,
        numbers: number
      })
    });

    const data = await response.json();
    if (data?.return === true) {
      console.log(`✅ Fast2SMS sent successfully to ${number}:`, data.message);
      return { sent: true, data };
    }

    console.warn(`⚠️ Fast2SMS did not send to ${number}:`, data?.message || data);
    return { sent: false, data };
  } catch (err) {
    console.error('❌ Fast2SMS request error:', err.message);
    return { sent: false, error: err.message };
  }
};

export const sendOrderConfirmationSMS = async (user, order) => {
  if (!order) return;

  const orderNo = order.orderNumber || order._id?.toString().slice(-6).toUpperCase();
  const amount = order.totalAmount ?? order.total ?? 0;
  const customerName = user?.name || 'Customer';

  // 1. Customer confirmation SMS
  if (user?.phone) {
    const customerMsg = `Namaste ${customerName}! Your Rameshwar Namkeen order #${orderNo} of Rs.${amount} is confirmed. Thank you for shopping with us!`;
    await sendPromotionalSmsBatch({
      recipients: [user.phone],
      message: customerMsg
    });
  }

  // 2. Admin notification SMS (to all active admins with a phone number, or ADMIN_ALERT_PHONE)
  const admins = await User.find({ role: 'admin', isActive: true }).select('phone').lean();
  const adminPhones = admins.map((a) => a.phone).filter(Boolean);
  if (process.env.ADMIN_ALERT_PHONE) {
    adminPhones.push(process.env.ADMIN_ALERT_PHONE);
  }

  if (adminPhones.length > 0) {
    const adminMsg = `New Order Alert! Order #${orderNo} of Rs.${amount} placed by ${customerName} (${user?.phone || 'N/A'}).`;
    await sendPromotionalSmsBatch({
      recipients: adminPhones,
      message: adminMsg
    });
  }
};
