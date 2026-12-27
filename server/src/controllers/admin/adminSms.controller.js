import mongoose from 'mongoose';
import User from '../../models/User.js';
import SmsLog from '../../models/SmsLog.js';
import { sendPromotionalEmailBatch } from '../../utils/emailService.js';

// Simple in-memory lock to protect against accidental double-clicking / double-sending
const recentSendLocks = new Map();
const DOUBLE_SEND_WINDOW_MS = 10 * 1000;

/**
 * @desc    List customers with name, phone, and smsConsent for Admin Promotional SMS
 * @route   GET /api/admin/sms/customers?search=
 * @access  Private (Admin only)
 */
export const getSmsCustomers = async (req, res, next) => {
  try {
    const { search } = req.query;
    const filter = { role: 'customer', isActive: true };

    if (search && search.trim() !== '') {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: regex }, { phone: regex }, { email: regex }];
    }

    const customers = await User.find(filter)
      .select('_id name email phone smsConsent smsConsentUpdatedAt')
      .sort({ name: 1 })
      .lean();

    return res.status(200).json({
      customers: customers.map((c) => ({
        _id: c._id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        smsConsent: Boolean(c.smsConsent)
      }))
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Send promotional SMS to selected consenting customer IDs
 * @route   POST /api/admin/sms/send
 * @access  Private (Admin only)
 */
export const sendPromotionalSms = async (req, res, next) => {
  try {
    const { recipientIds, message } = req.body;

    if (!Array.isArray(recipientIds) || recipientIds.length === 0) {
      return res.status(400).json({ message: 'Please select at least one customer.' });
    }

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ message: 'Message text is required.' });
    }

    const trimmedMessage = message.trim();
    if (trimmedMessage.length > 500) {
      return res.status(400).json({ message: 'Message cannot exceed 500 characters.' });
    }

    // Validate ObjectIds
    const validIds = recipientIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) {
      return res.status(400).json({ message: 'No valid customer IDs provided.' });
    }

    // Double-send protection per admin + message
    const lockKey = `${req.user._id}:${trimmedMessage}`;
    const lastSentAt = recentSendLocks.get(lockKey);
    if (lastSentAt && Date.now() - lastSentAt < DOUBLE_SEND_WINDOW_MS) {
      return res.status(429).json({
        message: 'Duplicate send detected. Please wait a few seconds before sending the same message again.'
      });
    }
    recentSendLocks.set(lockKey, Date.now());

    // Fetch customers on the server and strictly enforce smsConsent === true
    const consentingUsers = await User.find({
      _id: { $in: validIds },
      role: 'customer',
      isActive: true,
      smsConsent: true
    })
      .select('email')
      .lean();

    const emails = consentingUsers.map((u) => u.email).filter(Boolean);

    if (emails.length === 0) {
      return res.status(400).json({
        message: 'None of the selected customers have valid email addresses with promotional consent.'
      });
    }

    const result = await sendPromotionalEmailBatch({
      emails,
      subject: req.body.subject?.trim() || 'Special Offer from Rameshwar Namkeen!',
      message: trimmedMessage
    });

    const log = await SmsLog.create({
      sentBy: req.user._id,
      message: trimmedMessage,
      recipientCount: result.recipientCount,
      mode: result.mode,
      status: result.status,
      providerResponse: result.providerResponse
    });

    return res.status(200).json({
      message:
        result.mode === 'test'
          ? `Simulated Promotional Email for ${result.recipientCount} consenting customer(s) (configure EMAIL_USER/EMAIL_PASS for live Gmail).`
          : `Promotional Email ${result.status} for ${result.recipientCount} customer(s).`,
      log
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get promotional SMS send history
 * @route   GET /api/admin/sms/history
 * @access  Private (Admin only)
 */
export const getSmsHistory = async (req, res, next) => {
  try {
    const logs = await SmsLog.find({})
      .populate('sentBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({ logs });
  } catch (error) {
    next(error);
  }
};
