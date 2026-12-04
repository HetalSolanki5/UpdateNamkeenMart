import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import axiosClient from '../../api/axiosClient.js';
import { useWholesaleCart } from '../../context/WholesaleCartContext.jsx';
import Loader from '../../components/Loader.jsx';
import EmptyState from '../../components/EmptyState.jsx';

const WholesaleProductDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addItem } = useWholesaleCart();

  const [product, setProduct] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await axiosClient.get(`/wholesale/products/${id}`);
        const prod = res.data?.product;
        setProduct(prod);

        if (prod?.variants?.length > 0) {
          const initial =
            prod.variants.find((v) => v.stockStatus !== 'out_of_stock') || prod.variants[0];
          setSelectedVariant(initial);
        }
        if (prod?.productImages?.length > 0) {
          setSelectedImage(prod.productImages[0]);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Product not found.');
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [id]);

  const handleAddToWholesaleCart = () => {
    if (!selectedVariant || selectedVariant.stockStatus === 'out_of_stock') return;

    addItem({
      variantId: selectedVariant._id,
      productId: product._id,
      productName: product.productName,
      displayName: selectedVariant.displayName || `${selectedVariant.weight}${selectedVariant.unit}`,
      wholesalePrice: selectedVariant.wholesalePrice,
      sellingPrice: selectedVariant.sellingPrice,
      quantity: Number(quantity) || 1,
      minOrderQty: selectedVariant.minOrderQty || 1,
      productImage: product.productImages?.[0]
    });

    setFeedback(`Added ${quantity} unit(s) to wholesale cart!`);
    setTimeout(() => setFeedback(null), 2500);
  };

  if (loading) {
    return (
      <div className="py-12">
        <Loader message="Loading wholesale product details..." />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="py-12">
        <EmptyState
          message={error || 'Product not found.'}
          actionLabel="Back to Wholesale Products"
          onAction={() => navigate('/wholesaler/products')}
        />
      </div>
    );
  }

  const isOutOfStock = selectedVariant?.stockStatus === 'out_of_stock';
  const mainImg = selectedImage || product.productImages?.[0] || 'https://placehold.co/600x600/FDECEC/C62828?text=No+Image';

  return (
    <div className="max-w-6xl mx-auto py-6 space-y-6">
      {/* Breadcrumb */}
      <nav className="text-xs text-gray-500 flex items-center space-x-2">
        <Link to="/wholesaler" className="hover:text-[#C62828]">Dashboard</Link>
        <span>/</span>
        <Link to="/wholesaler/products" className="hover:text-[#C62828]">Wholesale Products</Link>
        <span>/</span>
        <span className="font-semibold text-gray-900 truncate">{product.productName}</span>
      </nav>

      {/* Main Card */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12">
        {/* Left: Image */}
        <div className="space-y-4">
          <div className="w-full aspect-square bg-[#FFF9F9] rounded-2xl border border-gray-100 flex items-center justify-center overflow-hidden">
            <img
              src={mainImg}
              alt={product.productName}
              className="w-full h-full object-contain p-4"
            />
          </div>
        </div>

        {/* Right: Wholesale Info & Actions */}
        <div className="flex flex-col">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            {product.category && (
              <span className="text-xs font-bold uppercase tracking-wider text-[#C62828]">
                {product.category.categoryName}
              </span>
            )}
            {product.productRange === 'diet' && (
              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase tracking-wider rounded-md">
                Diet
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mb-4">
            {product.productName}
          </h1>

          {/* Wholesale Price Box */}
          <div className="p-4 bg-[#FFF9F9] rounded-2xl border border-gray-100 mb-4 flex items-center justify-between">
            <div>
              <span className="text-xs text-gray-500 block mb-0.5">Wholesale Bulk Price</span>
              <div className="flex items-baseline gap-2.5">
                <span className="text-3xl font-black text-[#C62828]">
                  ₹{selectedVariant?.wholesalePrice ?? 'N/A'}
                </span>
                {selectedVariant?.sellingPrice && (
                  <span className="text-xs font-semibold text-gray-400">
                    Retail MRP: ₹{selectedVariant.sellingPrice}
                  </span>
                )}
              </div>
            </div>

            <div>
              {isOutOfStock ? (
                <span className="px-3.5 py-1.5 bg-red-100 text-[#C62828] text-xs font-bold rounded-full">
                  Out of Stock
                </span>
              ) : (
                <span className="px-3.5 py-1.5 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full">
                  In Stock
                </span>
              )}
            </div>
          </div>

          {/* Description */}
          {product.description && (
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed mb-5 whitespace-pre-line">
              {product.description}
            </p>
          )}

          {/* Pack Size Selector */}
          <div className="mb-6">
            <label className="text-xs font-bold uppercase tracking-wider text-gray-700 block mb-2">
              Select Pack Size / Weight
            </label>
            <div className="flex flex-wrap gap-2.5">
              {product.variants?.map((v) => {
                const isSelected = selectedVariant?._id === v._id;
                return (
                  <button
                    key={v._id}
                    type="button"
                    onClick={() => setSelectedVariant(v)}
                    className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#C62828] text-white shadow-sm'
                        : 'bg-white border border-[#FDECEC] text-[#8E1B1B] hover:bg-[#FDECEC]'
                    }`}
                  >
                    {v.displayName || `${v.weight}${v.unit}`} (₹{v.wholesalePrice})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bulk Quantity Input */}
          <div className="mb-6">
            <label className="text-xs font-bold uppercase tracking-wider text-gray-700 block mb-2">
              Order Quantity (Units)
            </label>
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-32 px-3 py-2 border border-gray-200 rounded-xl text-sm font-bold text-gray-900 focus:outline-none focus:border-[#C62828]"
            />
          </div>

          {/* Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-auto">
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleAddToWholesaleCart}
              className={`py-3.5 px-6 rounded-xl font-bold text-sm transition shadow-sm cursor-pointer ${
                isOutOfStock
                  ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                  : 'bg-[#C62828] hover:bg-[#8E1B1B] text-white'
              }`}
            >
              Add to Wholesale Cart
            </button>
            <button
              type="button"
              onClick={() => navigate('/wholesaler/cart')}
              className="py-3.5 px-6 rounded-xl font-bold text-sm border border-[#C62828] text-[#C62828] hover:bg-[#FDECEC] transition cursor-pointer"
            >
              Go to Wholesale Cart
            </button>
          </div>

          {feedback && (
            <div className="mt-3 p-2.5 rounded-lg text-xs font-semibold text-center bg-emerald-50 text-emerald-700 border border-emerald-200">
              {feedback}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WholesaleProductDetailPage;
