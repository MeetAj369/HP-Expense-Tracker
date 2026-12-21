import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 150,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    currency: {
      type: String,
      enum: ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY'],
      default: 'INR',
    },
    monthlyBudget: {
      type: Number,
      default: 25000,
      min: 0,
    },
    themePreference: {
      type: String,
      enum: ['system', 'light', 'dark'],
      default: 'system',
    },
    profilePhoto: {
      type: String,
      default: '',
      maxlength: 1_200_000,
    },
    avatarPreset: {
      type: String,
      enum: ['emerald', 'sky', 'indigo', 'amber', 'rose', 'slate'],
      default: 'emerald',
    },
    upiId: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    dailyReminder: {
      enabled: { type: Boolean, default: false },
      time: { type: String, default: '21:00' },
      timezone: { type: String, default: 'Asia/Kolkata' },
    },
    notificationPrefs: {
      funAlerts: { type: Boolean, default: true },
      soundEnabled: { type: Boolean, default: true },
    },
    brandSettings: {
      appName: { type: String, default: 'HP' },
      subtitle: { type: String, default: 'Personal Expense Tracker' },
      logoMode: {
        type: String,
        enum: ['system', 'light', 'dark', 'single-auto'],
        default: 'system',
      },
      singleLogoUrl: { type: String, default: '' },
      lightLogoUrl: { type: String, default: '' },
      darkLogoUrl: { type: String, default: '' },
      autoInvertDark: { type: Boolean, default: false },
      autoInvertLight: { type: Boolean, default: false },
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    currency: this.currency,
    monthlyBudget: this.monthlyBudget,
    themePreference: this.themePreference,
    profilePhoto: this.profilePhoto || '',
    avatarPreset: this.avatarPreset || 'emerald',
    upiId: this.upiId || '',
    dailyReminder: this.dailyReminder,
    notificationPrefs: this.notificationPrefs || { funAlerts: true, soundEnabled: true },
    brandSettings: this.brandSettings,
    isDemo: this.isDemo,
    createdAt: this.createdAt,
  };
};

export default mongoose.model('User', userSchema);
