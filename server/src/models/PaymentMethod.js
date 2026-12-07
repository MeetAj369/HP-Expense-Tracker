import mongoose from 'mongoose';

const paymentMethodSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    icon: {
      type: String,
      default: 'credit-card',
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    aliases: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

export default mongoose.model('PaymentMethod', paymentMethodSchema);
