import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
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
    type: {
      type: String,
      enum: ['expense', 'income', 'both'],
      default: 'expense',
    },
    icon: {
      type: String,
      default: 'tag',
    },
    color: {
      type: String,
      default: '#059669',
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    keywords: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

export default mongoose.model('Category', categorySchema);
