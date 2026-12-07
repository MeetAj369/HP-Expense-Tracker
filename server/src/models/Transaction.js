import mongoose from 'mongoose';

const splitItemSchema = new mongoose.Schema(
  {
    personName: { type: String, required: true, trim: true, maxlength: 80 },
    amount: { type: Number, required: true, min: 0 },
    isPaid: { type: Boolean, default: false },
  },
  { _id: true }
);

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['expense', 'income', 'transfer'],
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    transactionDate: {
      type: Date,
      required: true,
      index: true,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      default: null,
      index: true,
    },
    toAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      default: null,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
      index: true,
    },
    paymentMethodId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentMethod',
      default: null,
    },
    merchant: {
      type: String,
      trim: true,
      default: '',
      maxlength: 160,
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    tags: {
      type: [String],
      default: [],
    },
    recurringId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecurringTransaction',
      default: null,
    },
    receiptDataUrl: {
      type: String,
      default: '',
    },
    splits: {
      type: [splitItemSchema],
      default: [],
    },
    clientOfflineId: {
      type: String,
    },
  },
  { timestamps: true }
);

transactionSchema.index({ userId: 1, transactionDate: -1 });
transactionSchema.index(
  { userId: 1, clientOfflineId: 1 },
  { unique: true, partialFilterExpression: { clientOfflineId: { $type: 'string' } } }
);

export default mongoose.model('Transaction', transactionSchema);
