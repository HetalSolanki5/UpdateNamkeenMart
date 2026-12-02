import nodemailer from 'nodemailer';

const getTransporter = () => {
  const user = process.env.EMAIL_USER?.trim();
  const pass = process.env.EMAIL_PASS?.trim();
  if (!user || !pass) return null;

  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass }
  });
};

export const sendOrderConfirmationEmail = async (user, order) => {
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('⚠️ EMAIL_USER / EMAIL_PASS not set in server/.env. Skipping order email.');
    return { sent: false, reason: 'missing_email_credentials' };
  }

  if (!user?.email || !order) {
    return { sent: false, reason: 'missing_user_or_order' };
  }

  const orderNo = order.orderNumber || order._id?.toString().slice(-6).toUpperCase();
  const amount = order.totalAmount ?? order.total ?? 0;
  const paymentMethod = (order.paymentMethod || 'online').toUpperCase();
  const paymentStatus = (order.paymentStatus || 'pending').toUpperCase();

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #f0e0e0; border-radius: 12px; overflow: hidden;">
      <div style="background-color: #C62828; color: #ffffff; padding: 20px; text-align: center;">
        <h2 style="margin: 0;">AUM Rameshwar Namkeen</h2>
        <p style="margin: 4px 0 0; font-size: 13px; color: #FFE082;">Order Confirmation</p>
      </div>
      <div style="padding: 24px; color: #333333; line-height: 1.6;">
        <p>Namaste <strong>${user.name || 'Customer'}</strong>,</p>
        <p>Thank you for your order! Your delicious Gujarati namkeen order has been confirmed and is being prepared.</p>
        <div style="background: #FFF9F9; border: 1px solid #f5dada; border-radius: 8px; padding: 16px; margin: 16px 0;">
          <p style="margin: 4px 0;"><strong>Order Number:</strong> ${orderNo}</p>
          <p style="margin: 4px 0;"><strong>Total Amount:</strong> ₹${amount}</p>
          <p style="margin: 4px 0;"><strong>Payment:</strong> ${paymentMethod} (${paymentStatus})</p>
        </div>
        <p style="font-size: 13px; color: #666;">We will notify you once your order is packed and shipped.</p>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"Rameshwar Namkeen" <${process.env.EMAIL_USER.trim()}>`,
      to: user.email,
      subject: `Order Confirmed! #${orderNo} — Rameshwar Namkeen`,
      html
    });
    console.log(`✅ Order confirmation email sent to ${user.email}`);
    return { sent: true };
  } catch (err) {
    console.error('❌ Email send error:', err.message);
    return { sent: false, error: err.message };
  }
};
