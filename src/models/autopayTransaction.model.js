
const mongoose = require('mongoose');
const { paginate, toJSON } = require('./plugins');

const autopayTransactionSchema = new mongoose.Schema(
  {
    // ==========================================
    // SUBSCRIPTION DETAILS
    // ==========================================

    autopaySubscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AutoPaySubscription',
      required: true,
      index: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    userEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },

    // ==========================================
    // SALES REGISTRATION
    // ==========================================

    salesRegistrationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesRegistration',
      default: null,
      index: true,
    },

    // ==========================================
    // BILLING CYCLE DETAILS
    // ==========================================

    billingCycleNumber: {
      type: Number,
      required: true,
      min: 1,
    },

    phase: {
      type: String,
      enum: ['discounted', 'regular'],
      required: true,
    },

    isDiscountedCycle: {
      type: Boolean,
      default: false,
    },

    isFreeTrialPayment: {
      type: Boolean,
      default: false,
      index: true,
    },

    // ==========================================
    // AMOUNT DETAILS
    // ==========================================

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    regularAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true,
    },

    // ==========================================
    // RAZORPAY PAYMENT DETAILS
    // ==========================================

    razorpayPaymentId: {
      type: String,
      trim: true,
      required: true,
    },

    razorpaySubscriptionId: {
      type: String,
      trim: true,
      required: true,
    },

    razorpayInvoiceId: {
      type: String,
      trim: true,
      default: null,
    },

    // ==========================================
    // PAYMENT METHOD
    // ==========================================

    paymentMethod: {
      type: String,
      enum: ['upi', 'card', 'netbanking', 'wallet', 'other'],
      default: 'other',
    },

    // ==========================================
    // TRANSACTION STATUS
    // ==========================================

    status: {
      type: String,
      enum: [
        'created',
        'authorized',
        'paid',
        'failed',
        'refunded',
        'partially_refunded',
      ],
      default: 'created',
      index: true,
    },

    // ==========================================
    // PAYMENT DATES
    // ==========================================

    paidAt: {
      type: Date,
      default: null,
    },

    failedAt: {
      type: Date,
      default: null,
    },

    // ==========================================
    // FAILURE DETAILS
    // ==========================================

    failureReason: {
      type: String,
      trim: true,
      default: null,
    },

    failureCode: {
      type: String,
      trim: true,
      default: null,
    },

    // ==========================================
    // RAZORPAY RESPONSE
    // ==========================================

    gatewayResponse: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    // ==========================================
    // WEBHOOK DETAILS
    // ==========================================

    webhookEvent: {
      type: String,
      default: null,
    },

    webhookEventId: {
      type: String,
      default: null,
    },

    webhookProcessedAt: {
      type: Date,
      default: null,
    },

    // ==========================================
    // REFUND DETAILS
    // ==========================================

    refundedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    refundedAt: {
      type: Date,
      default: null,
    },

    processedRefundIds: {
      type: [String],
      default: [],
    },

    // ==========================================
    // GENERAL
    // ==========================================

    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// INDEXES
// ==========================================

autopayTransactionSchema.index(
  { razorpayPaymentId: 1 },
  { unique: true }
);

autopayTransactionSchema.index({
  autopaySubscriptionId: 1,
  billingCycleNumber: 1,
});

autopayTransactionSchema.index({
  userId: 1,
  createdAt: -1,
});

autopayTransactionSchema.index({
  autopaySubscriptionId: 1,
  status: 1,
});

autopayTransactionSchema.index({
  salesRegistrationId: 1,
});

// ==========================================
// PLUGINS
// ==========================================

autopayTransactionSchema.plugin(toJSON);
autopayTransactionSchema.plugin(paginate);

// ==========================================
// MODEL EXPORT
// ==========================================

const AutoPayTransaction =
  mongoose.models.AutoPayTransaction ||
  mongoose.model('AutoPayTransaction', autopayTransactionSchema);

module.exports = AutoPayTransaction;
