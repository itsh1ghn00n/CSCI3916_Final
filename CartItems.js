const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const CartItemsSchema = new Schema({
  cart_id: { type: Schema.Types.ObjectId, ref: 'Cart', required: true },
  cart_item_id: String,
  product_id: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true, default: 1 }
});

module.exports = mongoose.model('CartItems', CartItemsSchema);