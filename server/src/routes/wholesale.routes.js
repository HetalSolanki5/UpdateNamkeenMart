import express from 'express';
import mongoose from 'mongoose';
import crypto from 'crypto';
import razorpayInstance from '../config/razorpay.js';
import { getWholesaleProducts, computeStockStatus } from '../controllers/product.controller.js';
import { protect } from '../middleware/auth.js';
import { authorize } from '../middleware/role.js';
import { Product, Variant, Stock, WholesaleOrder, WholesaleOrderItem, Payment } from '../models/index.js';
import { invoiceHtml } from '../templates/invoice.template.js';
import { htmlToPdfBuffer } from '../utils/pdfGenerator.js';

const router = express.Router();

router.use(protect, authorize('wholesaler'));

// GET /api/wholesale/products
router.get('/products', getWholesaleProducts);

// GET /api/wholesale/products/:id
router.get('/products/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid product ID' });
    }

    const product = await Product.findById(id)
      .populate('categoryId', '_id categoryName')
      .lean();

    if (!product || !product.isActive) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const variants = await Variant.find({ productId: product._id, isActive: true }).lean();
    const variantIds = variants.map((v) => v._id);
    const stocks = await Stock.find({ variantId: { $in: variantIds } }).lean();
    const stockMap = new Map(stocks.map((s) => [s.variantId.toString(), s]));

    const formattedVariants = variants.map((v) => ({
      _id: v._id,
      weight: v.weight,
      unit: v.unit,
      displayName: v.displayName,
      sellingPrice: v.sellingPrice,
      wholesalePrice: v.wholesalePrice,
      sku: v.sku,
      stockStatus: computeStockStatus(stockMap.get(v._id.toString()))
    }));

    return res.status(200).json({
      product: {
        _id: product._id,
        productName: product.productName,
        productRange: product.productRange || 'regular',
        description: product.description,
        productImages: product.productImages,
        category: product.categoryId
          ? { _id: product.categoryId._id, categoryName: product.categoryId.categoryName }
          : null,
        variants: formattedVariants
      }
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/wholesale/orders
router.get('/orders', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, parseInt(req.query.limit, 10) || 10);
    const skip = (page - 1) * limit;

    const [orders, totalResults] = await Promise.all([
      WholesaleOrder.find({ wholesalerId: req.user._id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      WholesaleOrder.countDocuments({ wholesalerId: req.user._id })
    ]);

    return res.status(200).json({
      orders,
      page,
      totalPages: Math.ceil(totalResults / limit) || 1,
      totalResults
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/wholesale/orders
router.post('/orders', async (req, res, next) => {
  try {
    const { items, paymentMethod = 'upi' } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one item is required to place a wholesale order.' });
    }

    let totalAmount = 0;
    const orderItemsToCreate = [];

    for (const item of items) {
      const variant = await Variant.findById(item.variantId).populate('productId', 'productName').lean();
      if (!variant) {
        return res.status(404).json({ message: `Variant not found: ${item.variantId}` });
      }
      const qty = Math.max(1, Number(item.quantity) || 1);
      const unitPrice = variant.wholesalePrice ?? variant.sellingPrice;
      const subtotal = unitPrice * qty;
      totalAmount += subtotal;

      orderItemsToCreate.push({
        variantId: variant._id,
        productNameSnapshot: `${variant.productId?.productName || 'Product'} - ${variant.displayName || `${variant.weight}${variant.unit}`}`,
        quantity: qty,
        wholesaleUnitPrice: unitPrice,
        subtotal
      });
    }

    const orderNumber = `RN-WS-${Date.now().toString(36).toUpperCase()}`;
    const order = await WholesaleOrder.create({
      orderNumber,
      wholesalerId: req.user._id,
      totalAmount,
      deliveryCharge: 0,
      orderStatus: 'confirmed',
      paymentStatus: paymentMethod === 'cod' ? 'pending' : 'paid'
    });

    await WholesaleOrderItem.insertMany(
      orderItemsToCreate.map((oi) => ({ ...oi, wholesaleOrderId: order._id }))
    );

    return res.status(201).json({
      message: 'Wholesale order placed successfully!',
      order
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/wholesale/orders/initiate — create Razorpay order for online wholesale checkout
router.post('/orders/initiate', async (req, res, next) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one item is required.' });
    }

    let totalAmount = 0;
    for (const item of items) {
      const variant = await Variant.findById(item.variantId).lean();
      if (!variant) {
        return res.status(404).json({ message: `Variant not found: ${item.variantId}` });
      }
      const qty = Math.max(1, Number(item.quantity) || 1);
      const unitPrice = variant.wholesalePrice ?? variant.sellingPrice;
      totalAmount += unitPrice * qty;
    }

    const rzpOrder = await razorpayInstance.orders.create({
      amount: Math.round(totalAmount * 100),
      currency: 'INR',
      receipt: `ws_${Date.now()}`
    });

    return res.status(200).json({
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: process.env.RAZORPAY_KEY_ID
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/wholesale/orders/verify — verify Razorpay signature & create wholesale order
router.post('/orders/verify', async (req, res, next) => {
  try {
    const { items, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: 'Razorpay payment verification fields are required.' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ message: 'Payment signature verification failed.' });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Order items are required.' });
    }

    let totalAmount = 0;
    const orderItemsToCreate = [];

    for (const item of items) {
      const variant = await Variant.findById(item.variantId).populate('productId', 'productName').lean();
      if (!variant) continue;
      const qty = Math.max(1, Number(item.quantity) || 1);
      const unitPrice = variant.wholesalePrice ?? variant.sellingPrice;
      const subtotal = unitPrice * qty;
      totalAmount += subtotal;

      orderItemsToCreate.push({
        variantId: variant._id,
        productNameSnapshot: `${variant.productId?.productName || 'Product'} - ${variant.displayName || `${variant.weight}${variant.unit}`}`,
        quantity: qty,
        wholesaleUnitPrice: unitPrice,
        subtotal
      });
    }

    const orderNumber = `RN-WS-${Date.now().toString(36).toUpperCase()}`;
    const order = await WholesaleOrder.create({
      orderNumber,
      wholesalerId: req.user._id,
      totalAmount,
      deliveryCharge: 0,
      orderStatus: 'confirmed',
      paymentStatus: 'paid'
    });

    await WholesaleOrderItem.insertMany(
      orderItemsToCreate.map((oi) => ({ ...oi, wholesaleOrderId: order._id }))
    );

    return res.status(201).json({
      message: 'Wholesale order paid and placed successfully!',
      order
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/wholesale/orders/:id
router.get('/orders/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid order ID' });
    }
    const order = await WholesaleOrder.findOne({ _id: id, wholesalerId: req.user._id }).lean();
    if (!order) {
      return res.status(404).json({ message: 'Wholesale order not found' });
    }
    const items = await WholesaleOrderItem.find({ wholesaleOrderId: order._id }).lean();
    return res.status(200).json({ order, items });
  } catch (error) {
    next(error);
  }
});

// GET /api/wholesale/payments
router.get('/payments', async (req, res, next) => {
  try {
    const orders = await WholesaleOrder.find({ wholesalerId: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    const payments = orders.map((o) => ({
      _id: o._id,
      orderId: o._id,
      wholesaleOrderId: { _id: o._id, orderNumber: o.orderNumber },
      orderRef: o.orderNumber,
      orderNumber: o.orderNumber,
      amount: o.totalAmount,
      status: o.paymentStatus === 'paid' ? 'success' : o.paymentStatus,
      paymentStatus: o.paymentStatus,
      method: o.paymentStatus === 'paid' ? 'online' : 'cod',
      paymentMethod: o.paymentStatus === 'paid' ? 'online' : 'cod',
      createdAt: o.createdAt
    }));
    return res.status(200).json({ payments });
  } catch (error) {
    next(error);
  }
});

// GET /api/wholesale/invoices
router.get('/invoices', async (req, res, next) => {
  try {
    const orders = await WholesaleOrder.find({ wholesalerId: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    const invoices = orders.map((o) => ({
      _id: o._id,
      orderId: o._id,
      invoiceNumber: `INV-${o.orderNumber}`,
      orderNumber: o.orderNumber,
      totalAmount: o.totalAmount,
      paymentStatus: o.paymentStatus,
      orderStatus: o.orderStatus,
      createdAt: o.createdAt
    }));
    return res.status(200).json({ invoices });
  } catch (error) {
    next(error);
  }
});

// GET /api/wholesale/invoices/:orderId
router.get('/invoices/:orderId', async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ message: 'Invalid order ID' });
    }
    const order = await WholesaleOrder.findOne({ _id: orderId, wholesalerId: req.user._id }).lean();
    if (!order) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    const items = await WholesaleOrderItem.find({ wholesaleOrderId: order._id }).lean();
    return res.status(200).json({
      invoice: {
        invoiceNumber: `INV-${order.orderNumber}`,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        totalAmount: order.totalAmount,
        deliveryCharge: order.deliveryCharge || 0,
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
        billedTo: {
          name: req.user.businessName || req.user.name,
          email: req.user.email,
          phone: req.user.phone,
          gstNumber: req.user.gstNumber
        },
        items
      }
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/wholesale/invoices/:orderId/pdf
router.get('/invoices/:orderId/pdf', async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ message: 'Invalid order ID' });
    }
    const order = await WholesaleOrder.findOne({ _id: orderId, wholesalerId: req.user._id }).lean();
    if (!order) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    const items = await WholesaleOrderItem.find({ wholesaleOrderId: order._id }).lean();
    const invoiceNumber = `INV-${order.orderNumber}`;
    const addr = order.deliveryAddressSnapshot || {};
    const formattedAddress = [
      addr.houseBuilding,
      addr.subAddressArea,
      addr.landmark,
      addr.city,
      addr.state,
      addr.pincode
    ].filter(Boolean).join(', ');

    const invoiceData = {
      invoiceNumber,
      orderNumber: order.orderNumber,
      invoiceDate: order.createdAt,
      billedBy: {
        name: 'Rameshwar Namkeen',
        tagline: 'Authentic Taste of Gujarat',
        address: 'Plot No. 12, GIDC Industrial Estate, Rajkot, Gujarat - 360003',
        phone: '+91 98765 43210',
        email: 'sales@ramshewarnamkeen.com',
        gstin: '24AAACR1234M1Z5'
      },
      shippedTo: {
        receiverName: req.user.businessName || req.user.name || 'Wholesaler',
        phone: req.user.phone || 'N/A',
        address: formattedAddress || 'Address on file'
      },
      customerName: req.user.businessName || req.user.name,
      phone: req.user.phone,
      address: formattedAddress || 'Address on file',
      items: items.map((it) => ({
        productName: it.productNameSnapshot || 'Namkeen Item',
        variant: it.variantSnapshot || 'Bulk Pack',
        quantity: it.quantity || 1,
        unitPrice: it.unitPrice || 0,
        subtotal: it.subtotal || 0
      })),
      deliveryCharge: order.deliveryCharge || 0,
      cartDiscountAmount: 0,
      totalAmount: order.totalAmount || 0,
      paymentMethod: order.paymentMethod || 'online',
      paymentStatus: order.paymentStatus || 'pending'
    };

    const html = invoiceHtml(invoiceData);
    const pdfBuffer = await htmlToPdfBuffer(html);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoiceNumber}.pdf"`);
    return res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
});

// GET /api/wholesale/reports
router.get('/reports', async (req, res, next) => {
  try {
    const orders = await WholesaleOrder.find({ wholesalerId: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    const totalOrders = orders.length;
    const totalSpent = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const paidOrders = orders.filter((o) => o.paymentStatus === 'paid').length;

    return res.status(200).json({
      'Total Orders': totalOrders,
      'Paid Orders': paidOrders,
      'Total Spent': `₹${totalSpent}`,
      'Latest Order': orders[0]?.orderNumber || 'N/A'
    });
  } catch (error) {
    next(error);
  }
});

export default router;
