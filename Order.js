const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const OrderSchema = new Schema({
  order_id: { type: String, required: true, unique: true },
  user_name: { type: String, required: true },
  user_email: { type: String, required: true },
  total_amount: { type: Number, required: true },
  created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Order', OrderSchema);