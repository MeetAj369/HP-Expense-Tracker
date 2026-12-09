import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    type: {
      type: String,
      enum: ['info', 'success', 'warning', 'danger', 'fun', 'celebration', 'reminder', 'bill'],
      default: 'info',
    },
    category: {
      type: String,
      enum: ['roast', 'celebration', 'bill', 'budget', 'goal', 'insight', 'reminder', 'system'],
      default: 'insight',
    },
    emoji: {
      type: String,
      default: '🔔',
      maxlength: 16,
    },
    dedupeKey: {
      type: String,
      index: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    actionUrl: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, dedupeKey: 1 }, { sparse: true });

export default mongoose.model('Notification', notificationSchema);
