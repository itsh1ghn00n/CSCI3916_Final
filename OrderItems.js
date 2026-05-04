const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const OrderItemsSchema = new Schema({
  order_item_id: String,
  order_id: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
  product_id: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true },
  price_at_purchase: { type: Number, required: true }
});

module.exports = mongoose.model('OrderItems', OrderItemsSchema);