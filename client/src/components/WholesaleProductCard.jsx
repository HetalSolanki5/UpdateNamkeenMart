import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * WholesaleProductCard
 * Clean card matching Customer Shop's ProductCard layout, showing wholesale pricing.
 */
const WholesaleProductCard = ({ product, onAddToCart }) => {
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const variants = product.variants || [];
  const defaultVariant =
    variants.find((v) => v.stockStatus !== 'out_of_stock') || variants[0] || null;
  const isAllOutOfStock =
    variants.length === 0 || variants.every((v) => v.stockStatus === 'out_of_stock');

  const prices = variants
    .map((v) => v.wholesalePrice ?? v.sellingPrice)
    .filter((p) => typeof p === 'number');
  const lowestPrice = prices.length > 0 ? Math.min(...prices) : null;

  const imageSrc =
    product.productImages?.[0] ||
    'https://placehold.co/400x400/FDECEC/C62828?text=No+Image';

  const handleCardClick = () => {
    navigate(`/wholesaler/products/${product._id}`);
  };

  const handleQuickAdd = (e) => {
    e.stopPropagation();
    if (isAllOutOfStock || !defaultVariant) return;

    setAdding(true);
    onAddToCart(defaultVariant, product.productName, defaultVariant.minOrderQty || 1);
    setAdding(false);

    setFeedback('Added!');
    setTimeout(() => setFeedback(null), 1500);
  };

  return (
    <div
      onClick={handleCardClick}
      className="group relative bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition cursor-pointer flex flex-col overflow-hidden"
    >
      {/* Square Product Image */}
      <div className="relative w-full aspect-square bg-[#FFF9F9] flex items-center justify-center overflow-hidden">
        <img
          src={imageSrc}
          alt={product.productName}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          onError={(e) => {
            e.target.src = 'https://placehold.co/400x400/FDECEC/C62828?text=No+Image';
          }}
        />

        {/* Diet Badge */}
        {product?.productRange === 'diet' && (
          <div className="absolute top-2.5 right-2.5 px-2.5 py-1 bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] sm:text-[11px] font-black uppercase tracking-wider rounded-lg shadow-xs z-10 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
            <span>Diet</span>
          </div>
        )}

        {/* Out of Stock Badge */}
        {isAllOutOfStock && (
          <div className="absolute bottom-2 left-2 px-2 py-0.5 bg-red-600/90 text-white text-[10px] sm:text-[11px] font-bold rounded-md">
            Out of Stock
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-3.5 sm:p-4 flex flex-col flex-1">
        {/* Product Name */}
        <h3 className="font-semibold text-gray-800 text-sm sm:text-base line-clamp-1 group-hover:text-[#C62828] transition-colors mb-1">
          {product.productName}
        </h3>

        {/* Price & Add Button Row */}
        <div className="mt-auto pt-2 flex items-center justify-between gap-2">
          <div>
            <span className="text-sm sm:text-base font-black text-[#C62828] block">
              {lowestPrice !== null ? `From ₹${lowestPrice}` : 'Unavailable'}
            </span>
            {defaultVariant && (
              <span className="text-[11px] text-gray-400 block -mt-0.5">
                {defaultVariant.weight}{defaultVariant.unit} • Wholesale
              </span>
            )}
          </div>

          <div className="relative">
            <button
              onClick={handleQuickAdd}
              disabled={isAllOutOfStock || adding}
              type="button"
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all shadow-xs flex items-center gap-1 ${
                isAllOutOfStock
                  ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  : 'bg-[#C62828] hover:bg-[#8E1B1B] text-white active:scale-95'
              }`}
            >
              {isAllOutOfStock ? (
                'Out'
              ) : (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
                  </svg>
                  <span>Add</span>
                </>
              )}
            </button>

            {feedback && (
              <div className="absolute -top-7 right-0 px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap shadow-md z-10 bg-emerald-600 text-white">
                {feedback}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default WholesaleProductCard;
