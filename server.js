const express = require('express');
const bodyParser = require('body-parser');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const Product = require('./Product');
const Cart = require('./Cart');
const CartItem = require('./CartItems');
const Order = require('./Order');
const OrderItem = require('./OrderItems');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const router = express.Router();

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.DB);
    console.log("Connected to MongoDB");
  } catch (error) {
    console.error("MongoDB connection error:", error);
    process.exit(1); // Exit the process if the connection fails (optional)
  }
};

connectDB();

router.get('/products', async (req, res) => {
  try {
    const products = await Product.find();
    res.json(products);
  } catch (err) {
    res.status(500).json({ message: 'Error fetching products' });
  }
});

router.post('/products', async (req, res) => {
  try {
    const product = new Product(req.body);
    await product.save();
    res.json(product);
  } catch (err) {
    res.status(500).json({ message: 'Error saving product' });
  }
});

router.put('/products/:id', async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json(product);
  } catch (err) {
    res.status(500).json({ message: 'Error updating product' });
  }
});

router.delete('/products/:id', async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Error deleting product' });
  }
});

router.get('/cart/:sessionId', async (req, res) => {
  try {
    const cart = await Cart.findOne({ user_session_id: req.params.sessionId });

    if (!cart) return res.json([]);

    const items = await CartItem.find({ cart_id: cart._id }).populate('product_id');

    const formatted = items.map(item => ({
      id: item._id,
      quantity: item.quantity,
      product: item.product_id
    }));

    res.json(formatted);

  } catch (err) {
    res.status(500).json({ message: 'Error fetching cart' });
  }
});

router.post('/cart/add', async (req, res) => {
  try {
    const { user_session_id, product_id, quantity } = req.body;

    let cart = await Cart.findOne({ user_session_id });

    if (!cart) {
      cart = new Cart({ user_session_id });
      await cart.save();
    }

    let item = await CartItem.findOne({ cart_id: cart._id, product_id });

    if (item) {
      item.quantity += quantity;
      await item.save();
    } else {
      const newItem = new CartItem({
        cart_id: cart._id,
        product_id,
        quantity,
        cart_item_id: new mongoose.Types.ObjectId().toString()
      });
      await newItem.save();
    }

    res.json({ message: 'Item added to cart' });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

router.put('/cart/:sessionId/:productId', async (req, res) => {
  try {
    const { quantity } = req.body;

    const cart = await Cart.findOne({ user_session_id: req.params.sessionId });
    if (!cart) return res.status(404).json({ message: 'Cart not found' });

    const item = await CartItem.findOne({ cart_id: cart._id, product_id: req.params.productId });
    if (!item) return res.status(404).json({ message: 'Item not found in cart' });

    if (quantity <= 0) {
      await item.deleteOne();
      return res.json({ message: 'Item removed from cart' });
    }

    item.quantity = quantity;
    await item.save();

    res.json({ message: 'Cart updated successfully', quantity: item.quantity });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete('/cart/:sessionId/:productId', async (req, res) => {
  try {
    const cart = await Cart.findOne({ user_session_id: req.params.sessionId });

    if (!cart) return res.status(404).json({ message: 'Cart not found' });

    const result = await CartItem.findOneAndDelete({
      cart_id: cart._id,
      product_id: req.params.productId
    });

    if (!result) {
      return res.status(404).json({ message: 'Item not found in cart' });
    }

    res.json({ message: 'Item removed' });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/checkout', async (req, res) => {
  try {
    const { user_session_id, user_name, user_email } = req.body;

    const cart = await Cart.findOne({ user_session_id });
    if (!cart) return res.status(400).json({ message: 'Cart not found' });

    const items = await CartItem.find({ cart_id: cart._id }).populate('product_id');

    if (items.length === 0) {
      return res.status(400).json({ message: 'Cart is empty' });
    }

    let total = 0;

    items.forEach(item => {
      total += item.product_id.price * item.quantity;
    });
    
    for (let item of items) {
      if (item.product_id.stock_quantity < item.quantity) {
        return res.status(400).json({ message: "Insufficient stock" });
      }
    }

    const order = new Order({
      order_id: `ORD-${Date.now()}`,
      user_name,
      user_email,
      total_amount: total
    });

    await order.save();

    for (let item of items) {
      const product = item.product_id;

      if (product.stock_quantity < item.quantity) {
        return res.status(400).json({ message: `Not enough stock for ${product.name}` });
      }

      product.stock_quantity -= item.quantity;
      await product.save();

      const orderItem = new OrderItem({
        order_id: order._id,
        product_id: product._id,
        quantity: item.quantity,
        price_at_purchase: product.price,
        order_item_id: new mongoose.Types.ObjectId().toString()
      });

      await orderItem.save();
    }

    // Clear cart
    await CartItem.deleteMany({ cart_id: cart._id });

    res.json({
      message: 'Order placed successfully',
      order_id: order.order_id,
      total
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

router.get('/orders', async (req, res) => {
  try {
    const orders = await Order.find().sort({ created_at: -1 });

    const formatted = await Promise.all(
      orders.map(async order => {
        const items = await OrderItem.find({ order_id: order._id }).populate('product_id');
        return {
          id: order.order_id,
          user_name: order.user_name,
          user_email: order.user_email,
          total_amount: order.total_amount,
          created_at: order.created_at,
          items: items.map(item => ({
            id: item._id,
            name: item.product_id?.name || '',
            price: item.price_at_purchase,
            quantity: item.quantity
          }))
        };
      })
    );

    res.json(formatted);
  } catch (err) {
    res.status(500).json({ message: 'Error fetching orders' });
  }
});

app.use('/', router);

const PORT = process.env.PORT || 8080; // Define PORT before using it
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});

module.exports = app; // for testing only