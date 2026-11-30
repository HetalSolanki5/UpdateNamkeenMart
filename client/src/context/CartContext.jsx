import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext.jsx';
import {
  getCart,
  addToCart,
  updateCartItem,
  removeCartItem,
  clearCart
} from '../api/cartApi.js';

const CartContext = createContext();

const GUEST_CART_KEY = 'rn_guest_cart';

const initialCartState = {
  items: [],
  subtotal: 0,
  deliveryCharge: 0,
  total: 0
};

// Calculate guest cart totals
const computeGuestCartTotals = (items) => {
  const subtotal = items.reduce((sum, item) => sum + (item.subtotal || item.variant?.sellingPrice * item.quantity || 0), 0);
  const deliveryCharge = 0;
  return {
    items,
    subtotal,
    deliveryCharge,
    total: subtotal + deliveryCharge
  };
};

export const CartProvider = ({ children }) => {
  const { user, token } = useAuth();
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem(GUEST_CART_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return initialCartState;
  });
  const [loading, setLoading] = useState(false);
  const syncingRef = useRef(false);

  // Helper to check if current logged-in user is a customer
  const isCustomer = user && user.role === 'customer' && Boolean(token);

  // Fetch cart data from the server
  const refreshCart = useCallback(async () => {
    if (!isCustomer) {
      // Guest: load from localStorage
      try {
        const saved = localStorage.getItem(GUEST_CART_KEY);
        if (saved) {
          setCart(JSON.parse(saved));
        } else {
          setCart(initialCartState);
        }
      } catch {
        setCart(initialCartState);
      }
      return;
    }

    try {
      setLoading(true);
      const data = await getCart();
      setCart(data || initialCartState);
    } catch (error) {
      console.error('Failed to fetch cart:', error);
    } finally {
      setLoading(false);
    }
  }, [isCustomer]);

  // Synchronize cart whenever user or auth status changes (Merge guest cart to server on login)
  useEffect(() => {
    const syncOnLogin = async () => {
      if (isCustomer && !syncingRef.current) {
        syncingRef.current = true;
        try {
          const guestCartRaw = localStorage.getItem(GUEST_CART_KEY);
          if (guestCartRaw) {
            const guestCart = JSON.parse(guestCartRaw);
            if (Array.isArray(guestCart.items) && guestCart.items.length > 0) {
              // Push guest items to server cart
              for (const item of guestCart.items) {
                const variantId = item.variant?._id || item.variantId;
                if (variantId) {
                  try {
                    await addToCart(variantId, item.quantity || 1);
                  } catch (e) {
                    console.error('Failed to sync guest item:', e);
                  }
                }
              }
              // Clear guest cart once transferred
              localStorage.removeItem(GUEST_CART_KEY);
            }
          }
        } catch (e) {
          console.error('Error syncing guest cart:', e);
        } finally {
          await refreshCart();
          syncingRef.current = false;
        }
      } else if (!isCustomer) {
        refreshCart();
      }
    };

    syncOnLogin();
  }, [isCustomer, refreshCart]);

  // Save guest cart changes to localStorage
  const saveGuestCart = (newCart) => {
    setCart(newCart);
    try {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(newCart));
    } catch (e) {
      console.error(e);
    }
  };

  // Add an item to cart (supports both guest with full variant/product info & customer via server)
  const addItem = async (variantOrId, quantity = 1, extraData = {}) => {
    const variantId = typeof variantOrId === 'object' ? variantOrId._id : variantOrId;
    const variantObj = typeof variantOrId === 'object' ? variantOrId : extraData.variant || {};
    const productObj = extraData.product || {};

    if (!isCustomer) {
      // Guest cart addition
      const currentItems = [...(cart.items || [])];
      const existingIndex = currentItems.findIndex(
        (it) => (it.variant?._id === variantId) || (it.variantId === variantId)
      );

      const price = variantObj.sellingPrice || extraData.sellingPrice || 0;

      if (existingIndex > -1) {
        currentItems[existingIndex].quantity += quantity;
        currentItems[existingIndex].subtotal = currentItems[existingIndex].quantity * (currentItems[existingIndex].variant?.sellingPrice || price);
      } else {
        currentItems.push({
          _id: `guest_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          quantity,
          subtotal: price * quantity,
          variantId,
          variant: {
            _id: variantId,
            displayName: variantObj.displayName || `${variantObj.weight || ''}${variantObj.unit || ''}`,
            weight: variantObj.weight,
            unit: variantObj.unit,
            sellingPrice: price,
            stockStatus: 'in_stock'
          },
          product: {
            _id: productObj._id || '',
            productName: productObj.productName || extraData.productName || 'Namkeen Special',
            productImages: productObj.productImages || extraData.productImages || []
          }
        });
      }

      const updatedGuestCart = computeGuestCartTotals(currentItems);
      saveGuestCart(updatedGuestCart);
      return { success: true };
    }

    // Logged in customer: add to backend
    try {
      const updated = await addToCart(variantId, quantity);
      if (updated) {
        setCart(updated);
      } else {
        await refreshCart();
      }
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to add item to cart.';
      return { success: false, error: message };
    }
  };

  // Update item quantity
  const updateItem = async (itemId, quantity) => {
    if (!isCustomer) {
      const currentItems = (cart.items || []).map((it) => {
        if (it._id === itemId) {
          const newQty = quantity;
          const price = it.variant?.sellingPrice || 0;
          return { ...it, quantity: newQty, subtotal: newQty * price };
        }
        return it;
      });
      const updated = computeGuestCartTotals(currentItems);
      saveGuestCart(updated);
      return { success: true };
    }

    try {
      const updated = await updateCartItem(itemId, quantity);
      if (updated) {
        setCart(updated);
      } else {
        await refreshCart();
      }
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to update cart item.';
      return { success: false, error: message };
    }
  };

  // Remove a specific cart item
  const removeItem = async (itemId) => {
    if (!isCustomer) {
      const currentItems = (cart.items || []).filter((it) => it._id !== itemId);
      const updated = computeGuestCartTotals(currentItems);
      saveGuestCart(updated);
      return { success: true };
    }

    try {
      const updated = await removeCartItem(itemId);
      if (updated) {
        setCart(updated);
      } else {
        await refreshCart();
      }
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to remove cart item.';
      return { success: false, error: message };
    }
  };

  // Clear entire cart
  const clearCartItems = async () => {
    if (!isCustomer) {
      saveGuestCart(initialCartState);
      return { success: true };
    }

    try {
      const updated = await clearCart();
      if (updated) {
        setCart(updated);
      } else {
        setCart(initialCartState);
      }
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to clear cart.';
      return { success: false, error: message };
    }
  };

  // Total count of all items in cart for navbar badge
  const cartCount = cart?.items
    ? cart.items.reduce((sum, item) => sum + (item.quantity || 0), 0)
    : 0;

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        cartCount,
        refreshCart,
        addItem,
        updateItem,
        removeItem,
        clearCartItems
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
