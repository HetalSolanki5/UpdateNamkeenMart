import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { getProductById, submitProductReview } from '../../api/catalogApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import Loader from '../../components/Loader.jsx';
import EmptyState from '../../components/EmptyState.jsx';

const ProductDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem } = useCart();

  const [product, setProduct] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionFeedback, setActionFeedback] = useState(null);
  const [addingToCart, setAddingToCart] = useState(false);

  // Customer Reviews State
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState(null);
  const [ratingFilter, setRatingFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('newest');

  // Load product detail
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const prodData = await getProductById(id);
        const fetchedProduct = prodData?.product || prodData;
        setProduct(fetchedProduct);

        // Set initial selected variant
        if (fetchedProduct?.variants && fetchedProduct.variants.length > 0) {
          // Prefer first in-stock variant, otherwise first variant
          const initialVariant =
            fetchedProduct.variants.find((v) => v.stockStatus !== 'out_of_stock') ||
            fetchedProduct.variants[0];
          setSelectedVariant(initialVariant);
        }

        // Set initial image
        if (fetchedProduct?.productImages && fetchedProduct.productImages.length > 0) {
          setSelectedImage(fetchedProduct.productImages[0]);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Product not found.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  // Temporary feedback toast
  const showFeedback = (msg, type = 'success') => {
    setActionFeedback({ message: msg, type });
    setTimeout(() => {
      setActionFeedback(null);
    }, 2500);
  };

  // Add to Cart handler
  const handleAddToCart = async () => {
    if (!selectedVariant || selectedVariant.stockStatus === 'out_of_stock') return;
    setAddingToCart(true);
    const result = await addItem(selectedVariant, quantity, {
      variant: selectedVariant,
      product,
      sellingPrice: selectedVariant.sellingPrice,
      productName: product?.productName,
      productImages: product?.productImages
    });
    setAddingToCart(false);

    if (result.success) {
      showFeedback(`Added ${quantity} item(s) to cart!`);
    } else {
      showFeedback(result.error || 'Failed to add item', 'error');
    }
  };

  // Buy Now handler
  const handleBuyNow = async () => {
    if (!selectedVariant || selectedVariant.stockStatus === 'out_of_stock') return;
    setAddingToCart(true);
    const result = await addItem(selectedVariant, quantity, {
      variant: selectedVariant,
      product,
      sellingPrice: selectedVariant.sellingPrice,
      productName: product?.productName,
      productImages: product?.productImages
    });
    setAddingToCart(false);

    if (result.success) {
      navigate('/customer/cart');
    } else {
      showFeedback(result.error || 'Failed to add item', 'error');
    }
  };

  // Review submit handler
  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate(`/login?role=customer&redirect=/customer/product/${id}`);
      return;
    }

    if (!reviewComment.trim()) {
      setReviewFeedback({ type: 'error', message: 'Please write a short review comment.' });
      return;
    }

    setSubmittingReview(true);
    setReviewFeedback(null);

    try {
      const res = await submitProductReview(id, {
        rating: reviewRating,
        comment: reviewComment.trim()
      });

      const created = res.review;
      if (created) {
        setProduct((prev) => {
          const updatedReviews = [created, ...(prev.reviews || [])];
          const count = updatedReviews.length;
          const avg = count > 0
            ? Number((updatedReviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(1))
            : 0;
          return {
            ...prev,
            reviews: updatedReviews,
            reviewCount: count,
            averageRating: avg
          };
        });
      }

      setReviewComment('');
      setReviewRating(5);
      setReviewFeedback({ type: 'success', message: 'Thank you! Your review has been posted.' });
      setTimeout(() => {
        setShowReviewForm(false);
        setReviewFeedback(null);
      }, 1200);
    } catch (err) {
      setReviewFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to submit review.'
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  const renderStars = (count) => {
    return (
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <svg
            key={star}
            className={`w-4 h-4 ${star <= count ? 'text-emerald-600 fill-emerald-600' : 'text-emerald-600/40 fill-none'}`}
            stroke="currentColor"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
            />
          </svg>
        ))}
      </div>
    );
  };

  const filteredReviews = (product?.reviews || [])
    .filter((rev) => (ratingFilter === 'all' ? true : rev.rating === Number(ratingFilter)))
    .sort((a, b) => {
      if (sortOrder === 'highest') return b.rating - a.rating;
      if (sortOrder === 'lowest') return a.rating - b.rating;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <Loader message="Loading product details..." />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <EmptyState
          message={error || 'Product not found.'}
          actionLabel="Back to Shop"
          onAction={() => navigate('/customer/shop')}
        />
      </div>
    );
  }

  const isOutOfStock = selectedVariant?.stockStatus === 'out_of_stock';
  const isLowStock = selectedVariant?.stockStatus === 'low_stock';

  return (
    <div className="max-w-5xl mx-auto py-8 space-y-6">
      {/* Breadcrumb */}
      <nav className="text-xs text-gray-500 flex items-center space-x-2">
        <Link to="/customer" className="hover:text-[#C62828]">My Account</Link>
        <span>/</span>
        <Link to="/customer/shop" className="hover:text-[#C62828]">Shop</Link>
        <span>/</span>
        {product.category && (
          <>
            <span className="text-gray-400">{product.category.categoryName}</span>
            <span>/</span>
          </>
        )}
        <span className="text-gray-800 font-medium truncate max-w-xs">{product.productName}</span>
      </nav>

      {/* Main Product Showcase */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 bg-white p-6 sm:p-8 rounded-2xl border border-gray-100 shadow-sm">
        {/* Left: Image Gallery */}
        <div className="flex flex-col space-y-4">
          {/* Main Selected Image */}
          <div className="relative w-full aspect-square bg-[#FFF9F9] rounded-xl overflow-hidden border border-gray-100 flex items-center justify-center">
            {selectedImage ? (
              <img
                src={selectedImage}
                alt={product.productName}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
                }}
              />
            ) : null}
            <div
              className={`w-full h-full items-center justify-center text-gray-400 text-sm font-medium ${
                selectedImage ? 'hidden' : 'flex'
              }`}
            >
              No Image Available
            </div>
          </div>

          {/* Thumbnail Row if Multiple Images */}
          {product.productImages && product.productImages.length > 1 && (
            <div className="flex space-x-3 overflow-x-auto pb-2">
              {product.productImages.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImage(img)}
                  className={`w-16 h-16 rounded-lg overflow-hidden border-2 transition shrink-0 ${
                    selectedImage === img ? 'border-[#C62828]' : 'border-gray-200 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt={`Thumb ${idx}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Product Info & Actions */}
        <div className="flex flex-col">
          {/* Category & Diet Badges */}
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            {product.category && (
              <span className="text-xs font-bold uppercase tracking-wider text-[#C62828]">
                {product.category.categoryName}
              </span>
            )}
            {product.productRange === 'diet' && (
              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase tracking-wider rounded-md inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                <span>Diet</span>
              </span>
            )}
          </div>

          {/* Title */}
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mb-2">
            {product.productName}
          </h1>

          {/* Rating & Review Count */}
          <div className="flex items-center space-x-2 text-sm text-gray-600 mb-4">
            <div className="flex items-center text-amber-500 font-bold">
              ★ {product.averageRating || 0}
            </div>
            <span>•</span>
            <span className="text-gray-500">
              {product.reviewCount || 0} customer review{product.reviewCount === 1 ? '' : 's'}
            </span>
          </div>

          {/* Price & Stock Status */}
          <div className="p-4 bg-[#FFF9F9] rounded-2xl border border-gray-100 mb-4 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-xs text-gray-500">
                  {selectedVariant?.discountAmount > 0 ? 'Offer Price' : 'Selling Price'}
                </span>
                {selectedVariant?.offerName && (
                  <span className="px-2 py-0.5 bg-[#C62828] text-white text-[10px] font-black uppercase tracking-wider rounded-md">
                    {selectedVariant.discountType === 'percentage'
                      ? `${selectedVariant.discountValue}% OFF • ${selectedVariant.offerName}`
                      : `₹${selectedVariant.discountValue} OFF • ${selectedVariant.offerName}`}
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black text-[#C62828]">
                  {selectedVariant
                    ? `₹${typeof selectedVariant.finalPrice === 'number' ? selectedVariant.finalPrice : selectedVariant.sellingPrice}`
                    : 'Select Variant'}
                </span>
                {selectedVariant?.discountAmount > 0 && (
                  <span className="text-sm font-semibold text-gray-400 line-through">
                    ₹{selectedVariant.sellingPrice}
                  </span>
                )}
              </div>
            </div>

            {/* Stock status badge */}
            <div>
              {isOutOfStock ? (
                <span className="px-3.5 py-1.5 bg-red-100 text-[#C62828] text-xs font-bold rounded-full">
                  Out of Stock
                </span>
              ) : isLowStock ? (
                <span className="px-3.5 py-1.5 bg-amber-100 text-[#BA7517] text-xs font-bold rounded-full">
                  Low Stock
                </span>
              ) : (
                <span className="px-3.5 py-1.5 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full">
                  In Stock
                </span>
              )}
            </div>
          </div>

          {/* Product Description below price box */}
          {product.description && (
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed mb-5 whitespace-pre-line">
              {product.description}
            </p>
          )}

          {/* Variant Selector */}
          <div className="mb-6">
            <label className="text-xs font-bold uppercase tracking-wider text-gray-700 block mb-2">
              Select Pack Size / Weight
            </label>
            <div className="flex flex-wrap gap-2.5">
              {product.variants?.map((v) => {
                const isSelected = selectedVariant?._id === v._id;
                const outStock = v.stockStatus === 'out_of_stock';
                const displayPrice = typeof v.finalPrice === 'number' ? v.finalPrice : v.sellingPrice;
                return (
                  <button
                    key={v._id}
                    type="button"
                    onClick={() => setSelectedVariant(v)}
                    className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#C62828] text-white shadow-sm'
                        : 'bg-white border border-[#FDECEC] text-[#8E1B1B] hover:bg-[#FDECEC]'
                    } ${outStock ? 'opacity-50' : ''}`}
                  >
                    <span>{v.displayName || `${v.weight}${v.unit}`}</span>
                    <span className="text-xs ml-1.5 opacity-90">
                      (₹{displayPrice}
                      {v.discountAmount > 0 && (
                        <span className="line-through ml-1 opacity-70">₹{v.sellingPrice}</span>
                      )}
                      )
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity Selector */}
          <div className="mb-6">
            <label className="text-xs font-bold uppercase tracking-wider text-gray-700 block mb-2">
              Quantity
            </label>
            <div className="flex items-center space-x-3">
              <div className="flex items-center border border-gray-200 rounded-full px-1 py-0.5 bg-white shadow-xs">
                <button
                  type="button"
                  disabled={quantity <= 1 || isOutOfStock}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-gray-600 hover:bg-gray-100 font-bold disabled:opacity-30 cursor-pointer"
                >
                  −
                </button>
                <span className="px-3 text-sm font-bold text-gray-800 min-w-[2.5rem] text-center">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={quantity >= 20 || isOutOfStock}
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-gray-600 hover:bg-gray-100 font-bold disabled:opacity-30 cursor-pointer"
                >
                  +
                </button>
              </div>
              <span className="text-xs text-gray-400">Max 20 packs per order</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col space-y-3 mt-auto pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Add to cart */}
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={isOutOfStock || addingToCart}
                className={`py-3.5 px-6 rounded-xl font-bold text-sm transition shadow-sm cursor-pointer ${
                  isOutOfStock
                    ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                    : 'bg-[#C62828] hover:bg-[#8E1B1B] text-white active:scale-98'
                }`}
              >
                {addingToCart ? 'Adding...' : 'Add to Cart'}
              </button>

              {/* Buy now */}
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={isOutOfStock || addingToCart}
                className={`py-3.5 px-6 rounded-xl font-bold text-sm text-white transition shadow-sm cursor-pointer ${
                  isOutOfStock
                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    : 'bg-[#8E1B1B] hover:bg-[#701515] active:scale-98'
                }`}
              >
                Buy Now
              </button>
            </div>
          </div>

          {/* Feedback Toast */}
          {actionFeedback && (
            <div
              className={`mt-3 p-2.5 rounded-lg text-xs font-semibold text-center transition ${
                actionFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {actionFeedback.message}
            </div>
          )}
        </div>
      </div>

      {/* Customer Reviews Section */}
      <div className="mt-10 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sm:p-8">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-gray-200">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-gray-900">Customer Reviews</h2>
            <div className="flex items-center gap-2.5 mt-1">
              <span className="text-base font-black text-gray-900">
                {product.averageRating ? Number(product.averageRating).toFixed(1) : '0.0'}
              </span>
              <span className="text-xs text-gray-500">
                {product.reviewCount || 0} {product.reviewCount === 1 ? 'review' : 'reviews'}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                Verified
              </span>
            </div>
          </div>

          {/* Write a review + Filter & Sort Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  navigate(`/login?role=customer&redirect=/customer/product/${id}`);
                  return;
                }
                setShowReviewForm((prev) => !prev);
                setReviewFeedback(null);
              }}
              className="px-6 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold rounded-lg transition shadow-2xs cursor-pointer"
            >
              {showReviewForm ? 'Close' : 'Write a review'}
            </button>

            {/* Filter by star rating */}
            <select
              aria-label="Filter reviews by rating"
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className="px-2.5 py-2 border border-gray-300 rounded-lg text-xs text-gray-700 bg-white focus:outline-none focus:border-emerald-700 cursor-pointer"
            >
              <option value="all">All Stars</option>
              <option value="5">5 ★</option>
              <option value="4">4 ★</option>
              <option value="3">3 ★</option>
              <option value="2">2 ★</option>
              <option value="1">1 ★</option>
            </select>

            {/* Sort order */}
            <select
              aria-label="Sort reviews"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="px-2.5 py-2 border border-gray-300 rounded-lg text-xs text-gray-700 bg-white focus:outline-none focus:border-emerald-700 cursor-pointer"
            >
              <option value="newest">Newest</option>
              <option value="highest">Highest</option>
              <option value="lowest">Lowest</option>
            </select>
          </div>
        </div>

        {/* Inline Write a Review Form */}
        {showReviewForm && (
          <form
            onSubmit={handleReviewSubmit}
            className="mt-6 p-5 bg-gray-50 rounded-xl border border-gray-200 space-y-4"
          >
            <h3 className="text-sm font-bold text-gray-900">Share your experience with {product.productName}</h3>

            {reviewFeedback && (
              <div
                className={`p-3 rounded-lg text-xs font-semibold border ${
                  reviewFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}
              >
                {reviewFeedback.message}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">Your Rating</label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="p-0.5 cursor-pointer focus:outline-none"
                    title={`${star} star${star > 1 ? 's' : ''}`}
                  >
                    <svg
                      className={`w-6 h-6 transition ${
                        star <= reviewRating
                          ? 'text-emerald-600 fill-emerald-600'
                          : 'text-gray-300 fill-none hover:text-emerald-500'
                      }`}
                      stroke="currentColor"
                      strokeWidth="1.8"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
                      />
                    </svg>
                  </button>
                ))}
                <span className="ml-2 text-xs font-semibold text-gray-600">
                  {reviewRating} / 5
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Review Comment *</label>
              <textarea
                rows="3"
                required
                placeholder="How was the taste, crunchiness, and packaging?"
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReviewForm(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-600 hover:text-gray-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReview}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition disabled:opacity-50 cursor-pointer"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </form>
        )}

        {/* Reviews List */}
        <div className="divide-y divide-gray-200">
          {filteredReviews.length > 0 ? (
            filteredReviews.map((rev) => {
              const reviewerName = rev.user?.name || 'Customer';
              const initial = reviewerName.charAt(0).toUpperCase();
              const formattedDate = rev.createdAt
                ? new Date(rev.createdAt).toLocaleDateString('en-US', {
                    month: '2-digit',
                    day: '2-digit',
                    year: 'numeric'
                  })
                : '';

              return (
                <div key={rev._id} className="py-6 space-y-3">
                  {/* Stars */}
                  {renderStars(rev.rating)}

                  {/* Reviewer Avatar, Name, Verified Pill, Date */}
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-gray-100 text-gray-800 font-bold text-sm flex items-center justify-center shrink-0">
                      {initial}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-gray-900">{reviewerName}</span>
                        <span className="px-2 py-0.5 text-[10px] font-semibold text-gray-600 border border-gray-300 rounded-full">
                          Verified
                        </span>
                      </div>
                      {formattedDate && (
                        <span className="text-xs text-gray-400 block">{formattedDate}</span>
                      )}
                    </div>
                  </div>

                  {/* Comment */}
                  <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line">
                    {rev.comment}
                  </p>
                </div>
              );
            })
          ) : (
            <div className="py-8 text-center text-sm text-gray-500">
              {product.reviews?.length > 0
                ? 'No reviews match the selected star rating.'
                : 'No reviews yet. Be the first to write a review!'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductDetailPage;
