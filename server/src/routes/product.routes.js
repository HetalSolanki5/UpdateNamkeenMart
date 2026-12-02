import express from 'express';
import { getProducts, getProductById, createProductReview } from '../controllers/product.controller.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// GET / - Public route to fetch products list with filters, sorting, and pagination
router.get('/', getProducts);

// GET /:id - Public route to fetch single product details
router.get('/:id', getProductById);

// POST /:id/reviews - Logged-in users can submit a product review
router.post('/:id/reviews', protect, createProductReview);

export default router;
