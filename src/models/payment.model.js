//

// const mongoose = require('mongoose');
// const { paginate, toJSON } = require('./plugins');

// const paymentSchema = new mongoose.Schema(
//   {
//     // User Information
//     userId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'User',
//     },

//     userEmail: {
//       type: String,
//       required: true,
//       trim: true,
//     },

//     // Subscription Information
//     subscriptionId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'SubscriptionPlan',
//       required: true,
//     },

//     // Snapshot of purchased plan
//     planName: {
//       type: String,
//       required: true,
//     },

//     planCode: {
//       type: String,
//       required: true,
//     },

//     validity: {
//       type: Number,
//       required: true,
//     },

//     validityType: {
//       type: String,
//       enum: ['minutes', 'days', 'months', 'years'],
//       required: true,
//     },

//     // Amount Details
//     amount: {
//       type: Number,
//       required: true,
//     },

//     discount: {
//       type: Number,
//       default: 0,
//     },

//     payableAmount: {
//       type: Number,
//       required: true,
//     },

//     currency: {
//       type: String,
//       default: 'INR',
//     },

//     // Razorpay
//     razorpayOrderId: {
//       type: String,
//       required: true,
//       unique: true,
//     },

//     razorpayPaymentId: {
//       type: String,
//       default: null,
//     },

//     razorpaySignature: {
//       type: String,
//       default: null,
//     },

//     receipt: {
//       type: String,
//       required: true,
//     },

//     // Payment Status
//     status: {
//       type: String,
//       enum: [
//         'created',
//         'paid',
//         'failed',
//         'partially_refunded',
//         'refunded',
//       ],
//       default: 'created',
//     },

//     paymentMethod: {
//       type: String,
//       default: null,
//     },

//     paymentGateway: {
//       type: String,
//       default: 'razorpay',
//     },

//     gatewayResponse: {
//       type: mongoose.Schema.Types.Mixed,
//       default: null,
//     },

//     verified: {
//       type: Boolean,
//       default: false,
//     },

//     verifiedAt: {
//       type: Date,
//     },

//     // Failure Information
//     failureReason: {
//       type: String,
//       default: null,
//     },

//     failureCode: {
//       type: String,
//       default: null,
//     },

//     retryCount: {
//       type: Number,
//       default: 0,
//     },

//     // Refund
//     refundId: {
//       type: String,
//       default: null,
//     },

//     refundAmount: {
//       type: Number,
//       default: 0,
//     },

//     refundStatus: {
//       type: String,
//       enum: ['not_requested', 'pending', 'processed'],
//       default: 'not_requested',
//     },

//     // Webhook
//     webhookVerified: {
//       type: Boolean,
//       default: false,
//     },

//     webhookPayload: {
//       type: mongoose.Schema.Types.Mixed,
//       default: null,
//     },

//     // Subscription Dates
//     subscriptionStartDate: {
//       type: Date,
//     },

//     subscriptionExpiryDate: {
//       type: Date,
//     },

//     invoiceNumber: {
//       type: String,
//       default: null,
//     },

//     remarks: {
//       type: String,
//       trim: true,
//       default: '',
//     },

//     // Salesman Discount Tracking
//     salesRegistrationId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'SalesRegistration',
//       default: null,
//       index: true,
//     },

//     salesmanId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'User',
//       default: null,
//       index: true,
//     },

//     discountType: {
//       type: String,
//       enum: ['percentage', 'fixed', null],
//       default: null,
//     },

//     discountValue: {
//       type: Number,
//       default: 0,
//     },

//     discountAmount: {
//       type: Number,
//       default: 0,
//     },

//     discountReservationStatus: {
//       type: String,
//       enum: ['none', 'reserved', 'consumed', 'released'],
//       default: 'none',
//     },

//     discountApplied: {
//       type: Boolean,
//       default: false,
//     },

//     isDeleted: {
//       type: Boolean,
//       default: false,
//     },

//     // Payment Type
//     paymentType: {
//       type: String,
//       enum: ['one_time', 'autopay'],
//       default: 'one_time',
//     },

//     // Razorpay AutoPay
//     razorpaySubscriptionId: {
//       type: String,
//       default: null,
//       index: true,
//     },

//     razorpayPlanId: {
//       type: String,
//       default: null,
//     },

//     autopayStatus: {
//       type: String,
//       enum: [
//         'created',
//         'authenticated',
//         'active',
//         'pending',
//         'halted',
//         'cancelled',
//         'completed',
//         'expired',
//       ],
//       default: null,
//     },

//     autopayMethod: {
//       type: String,
//       enum: ['upi', 'card', null],
//       default: null,
//     },

//     autopayEnabled: {
//       type: Boolean,
//       default: false,
//     },

//     autopayCancelledAt: {
//       type: Date,
//       default: null,
//     },

//     nextBillingDate: {
//       type: Date,
//       default: null,
//     },

//     totalBillingCycles: {
//       type: Number,
//       default: 0,
//     },

//     paidBillingCycles: {
//       type: Number,
//       default: 0,
//     },

//     // Payment History
//     history: [
//       {
//         event: String,
//         status: String,
//         message: String,
//         payload: mongoose.Schema.Types.Mixed,
//         createdAt: {
//           type: Date,
//           default: Date.now,
//         },
//       },
//     ],
//   },
//   {
//     timestamps: true,
//   }
// );

// /*
// |--------------------------------------------------------------------------
// | Plugins
// |--------------------------------------------------------------------------
// */

// paymentSchema.plugin(toJSON);
// paymentSchema.plugin(paginate);

// /*
// |--------------------------------------------------------------------------
// | Indexes
// |--------------------------------------------------------------------------
// */

// // Unique Razorpay order ID
// paymentSchema.index(
//   { razorpayOrderId: 1 },
//   { unique: true }
// );

// // Unique Razorpay payment ID.
// // Null and missing values are excluded.
// paymentSchema.index(
//   { razorpayPaymentId: 1 },
//   {
//     unique: true,
//     partialFilterExpression: {
//       razorpayPaymentId: { $type: 'string' },
//     },
//   }
// );

// paymentSchema.index({ userId: 1 });
// paymentSchema.index({ subscriptionId: 1 });
// paymentSchema.index({ status: 1 });
// paymentSchema.index({ createdAt: -1 });
// paymentSchema.index({ razorpaySubscriptionId: 1 });

// const Payment = mongoose.model('Payment', paymentSchema);

// module.exports = Payment;

// const mongoose = require('mongoose');
// const { paginate, toJSON } = require('./plugins');

// // ==========================================
// // REFUND HISTORY
// // ==========================================

// const refundHistorySchema = new mongoose.Schema(
//   {
//     razorpayRefundId: {
//       type: String,
//       default: null,
//     },

//     idempotencyKey: {
//       type: String,
//       default: null,
//     },

//     amount: {
//       type: Number,
//       required: true,
//       min: 0,
//     },

//     status: {
//       type: String,
//       enum: ['pending', 'processed', 'failed'],
//       default: 'pending',
//     },

//     reason: {
//       type: String,
//       default: null,
//       trim: true,
//     },

//     requestedAt: {
//       type: Date,
//       default: Date.now,
//     },

//     processedAt: {
//       type: Date,
//       default: null,
//     },

//     failureReason: {
//       type: String,
//       default: null,
//     },

//     gatewayResponse: {
//       type: mongoose.Schema.Types.Mixed,
//       default: null,
//     },
//   },
//   { _id: true }
// );

// // ==========================================
// // PAYMENT SCHEMA
// // ==========================================

// const paymentSchema = new mongoose.Schema(
//   {
//     userId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'User',
//     },

//     userEmail: {
//       type: String,
//       required: true,
//       trim: true,
//     },

//     subscriptionId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'SubscriptionPlan',
//       required: true,
//     },

//     planName: {
//       type: String,
//       required: true,
//     },

//     planCode: {
//       type: String,
//       required: true,
//     },

//     validity: {
//       type: Number,
//       required: true,
//     },

//     validityType: {
//       type: String,
//       enum: ['minutes', 'days', 'months', 'years'],
//       required: true,
//     },

//     amount: {
//       type: Number,
//       required: true,
//     },

//     discount: {
//       type: Number,
//       default: 0,
//     },

//     payableAmount: {
//       type: Number,
//       required: true,
//     },

//     currency: {
//       type: String,
//       default: 'INR',
//     },

//     razorpayOrderId: {
//       type: String,
//       required: true,
//       unique: true,
//     },

//     razorpayPaymentId: {
//       type: String,
//       default: null,
//     },

//     razorpaySignature: {
//       type: String,
//       default: null,
//     },

//     receipt: {
//       type: String,
//       required: true,
//     },

//     status: {
//       type: String,
//       enum: [
//         'created',
//         'paid',
//         'failed',
//         'partially_refunded',
//         'refunded',
//       ],
//       default: 'created',
//     },

//     paymentMethod: {
//       type: String,
//       default: null,
//     },

//     paymentGateway: {
//       type: String,
//       default: 'razorpay',
//     },

//     gatewayResponse: {
//       type: mongoose.Schema.Types.Mixed,
//       default: null,
//     },

//     verified: {
//       type: Boolean,
//       default: false,
//     },

//     verifiedAt: {
//       type: Date,
//       default: null,
//     },

//     failureReason: {
//       type: String,
//       default: null,
//     },

//     failureCode: {
//       type: String,
//       default: null,
//     },

//     retryCount: {
//       type: Number,
//       default: 0,
//     },

//     // ======================================
//     // REFUND INFORMATION
//     // ======================================

//     refundId: {
//       type: String,
//       default: null,
//     },

//     // Cumulative confirmed refund amount.
//     refundAmount: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     refundStatus: {
//       type: String,
//       enum: [
//         'not_requested',
//         'pending',
//         'processed',
//         'partially_refunded',
//         'failed',
//         'not_eligible',
//       ],
//       default: 'not_requested',
//     },

//     refundReason: {
//       type: String,
//       default: null,
//       trim: true,
//     },

//     refundRequestedAt: {
//       type: Date,
//       default: null,
//     },

//     refundCompletedAt: {
//       type: Date,
//       default: null,
//     },

//     refundFailureReason: {
//       type: String,
//       default: null,
//     },

//     refunds: {
//       type: [refundHistorySchema],
//       default: [],
//     },

//     // ======================================
//     // WEBHOOK INFORMATION
//     // ======================================

//     webhookVerified: {
//       type: Boolean,
//       default: false,
//     },

//     webhookPayload: {
//       type: mongoose.Schema.Types.Mixed,
//       default: null,
//     },

//     // ======================================
//     // SUBSCRIPTION DATES
//     // ======================================

//     subscriptionStartDate: {
//       type: Date,
//       default: null,
//     },

//     subscriptionExpiryDate: {
//       type: Date,
//       default: null,
//     },

//     invoiceNumber: {
//       type: String,
//       default: null,
//     },

//     remarks: {
//       type: String,
//       trim: true,
//       default: '',
//     },

//     // ======================================
//     // SALESMAN DISCOUNT TRACKING
//     // ======================================

//     salesRegistrationId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'SalesRegistration',
//       default: null,
//       index: true,
//     },

//     salesmanId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'User',
//       default: null,
//       index: true,
//     },

//     discountType: {
//       type: String,
//       enum: ['percentage', 'fixed', null],
//       default: null,
//     },

//     discountValue: {
//       type: Number,
//       default: 0,
//     },

//     discountAmount: {
//       type: Number,
//       default: 0,
//     },

//     discountReservationStatus: {
//       type: String,
//       enum: ['none', 'reserved', 'consumed', 'released'],
//       default: 'none',
//     },

//     discountApplied: {
//       type: Boolean,
//       default: false,
//     },

//     // ======================================
//     // COMMON
//     // ======================================

//     isDeleted: {
//       type: Boolean,
//       default: false,
//     },

//     paymentType: {
//       type: String,
//       enum: ['one_time', 'autopay'],
//       default: 'one_time',
//     },

//     // ======================================
//     // RAZORPAY AUTOPAY
//     // ======================================

//     razorpaySubscriptionId: {
//       type: String,
//       default: null,
//       index: true,
//     },

//     razorpayPlanId: {
//       type: String,
//       default: null,
//     },

//     autopayStatus: {
//       type: String,
//       enum: [
//         'created',
//         'authenticated',
//         'active',
//         'pending',
//         'pending_cancel',
//         'reauthorization_required',
//         'paused',
//         'halted',
//         'cancelled',
//         'completed',
//         'expired',
//         'failed',
//       ],
//       default: null,
//     },

//     autopayMethod: {
//       type: String,
//       enum: [
//         'upi',
//         'card',
//         'netbanking',
//         'wallet',
//         'other',
//         null,
//       ],
//       default: null,
//     },

//     autopayEnabled: {
//       type: Boolean,
//       default: false,
//     },

//     autopayCancelledAt: {
//       type: Date,
//       default: null,
//     },

//     nextBillingDate: {
//       type: Date,
//       default: null,
//     },

//     totalBillingCycles: {
//       type: Number,
//       default: 0,
//     },

//     paidBillingCycles: {
//       type: Number,
//       default: 0,
//     },

//     // ======================================
//     // PAYMENT HISTORY
//     // ======================================

//     history: [
//       {
//         event: String,
//         status: String,
//         message: String,
//         payload: mongoose.Schema.Types.Mixed,
//         createdAt: {
//           type: Date,
//           default: Date.now,
//         },
//       },
//     ],
//   },
//   {
//     timestamps: true,
//   }
// );

// // ==========================================
// // PLUGINS
// // ==========================================

// paymentSchema.plugin(toJSON);
// paymentSchema.plugin(paginate);

// // ==========================================
// // INDEXES
// // ==========================================

// paymentSchema.index(
//   { razorpayPaymentId: 1 },
//   {
//     unique: true,
//     partialFilterExpression: {
//       razorpayPaymentId: { $type: 'string' },
//     },
//   }
// );

// paymentSchema.index({ userId: 1 });
// paymentSchema.index({ subscriptionId: 1 });
// paymentSchema.index({ status: 1 });
// paymentSchema.index({ createdAt: -1 });

// paymentSchema.index({ refundStatus: 1 });
// paymentSchema.index({ 'refunds.razorpayRefundId': 1 });

// // Local refund idempotency keys must be unique.
// paymentSchema.index(
//   { 'refunds.idempotencyKey': 1 },
//   {
//     unique: true,
//     partialFilterExpression: {
//       'refunds.idempotencyKey': { $type: 'string' },
//     },
//   }
// );

// // ==========================================
// // MODEL
// // ==========================================

// const Payment =
//   mongoose.models.Payment ||
//   mongoose.model('Payment', paymentSchema);

// module.exports = Payment;



const mongoose = require('mongoose');
const { paginate, toJSON } = require('./plugins');

// ==========================================
// REFUND HISTORY
// ==========================================

const refundHistorySchema = new mongoose.Schema(
  {
    razorpayRefundId: {
      type: String,
      default: null,
      trim: true,
    },

    idempotencyKey: {
      type: String,
      default: null,
      trim: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: ['pending', 'processed', 'failed'],
      default: 'pending',
    },

    reason: {
      type: String,
      default: null,
      trim: true,
    },

    requestedAt: {
      type: Date,
      default: Date.now,
    },

    processedAt: {
      type: Date,
      default: null,
    },

    failureReason: {
      type: String,
      default: null,
      trim: true,
    },

    gatewayResponse: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    _id: true,
  }
);

// ==========================================
// PAYMENT SCHEMA
// ==========================================

const paymentSchema = new mongoose.Schema(
  {
    // ======================================
    // USER DETAILS
    // ======================================

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },

    userEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    // ======================================
    // SUBSCRIPTION PLAN DETAILS
    // ======================================

    subscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubscriptionPlan',
      required: true,
      index: true,
    },

    planName: {
      type: String,
      required: true,
      trim: true,
    },

    planCode: {
      type: String,
      required: true,
      trim: true,
    },

    validity: {
      type: Number,
      required: true,
      min: 0,
    },

    validityType: {
      type: String,
      enum: ['minutes', 'days', 'months', 'years'],
      required: true,
    },

    // ======================================
    // PAYMENT AMOUNT
    // ======================================

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    discount: {
      type: Number,
      default: 0,
      min: 0,
    },

    payableAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true,
    },

    // ======================================
    // RAZORPAY ORDER DETAILS
    // ======================================

    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    razorpayPaymentId: {
      type: String,
      default: null,
      trim: true,
    },

    razorpaySignature: {
      type: String,
      default: null,
      trim: true,
    },

    receipt: {
      type: String,
      required: true,
      trim: true,
    },

    // ======================================
    // PAYMENT STATUS
    // ======================================

    status: {
      type: String,
      enum: [
        'created',
        'paid',
        'failed',
        'partially_refunded',
        'refunded',
      ],
      default: 'created',
      index: true,
    },

    paymentMethod: {
      type: String,
      default: null,
      trim: true,
    },

    paymentGateway: {
      type: String,
      default: 'razorpay',
      trim: true,
    },

    gatewayResponse: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    verified: {
      type: Boolean,
      default: false,
    },

    verifiedAt: {
      type: Date,
      default: null,
    },

    failureReason: {
      type: String,
      default: null,
      trim: true,
    },

    failureCode: {
      type: String,
      default: null,
      trim: true,
    },

    retryCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ======================================
    // REFUND INFORMATION
    // ======================================

    refundId: {
      type: String,
      default: null,
      trim: true,
    },

    // Cumulative successfully processed refund amount.
    refundAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    refundStatus: {
      type: String,
      enum: [
        'not_requested',
        'pending',
        'processed',
        'partially_refunded',
        'failed',
        'not_eligible',
      ],
      default: 'not_requested',
      index: true,
    },

    refundReason: {
      type: String,
      default: null,
      trim: true,
    },

    refundRequestedAt: {
      type: Date,
      default: null,
    },

    refundCompletedAt: {
      type: Date,
      default: null,
    },

    refundFailureReason: {
      type: String,
      default: null,
      trim: true,
    },

    refunds: {
      type: [refundHistorySchema],
      default: [],
    },

    // ======================================
    // WEBHOOK INFORMATION
    // ======================================

    webhookVerified: {
      type: Boolean,
      default: false,
    },

    webhookPayload: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    // ======================================
    // SUBSCRIPTION DATES
    // ======================================

    subscriptionStartDate: {
      type: Date,
      default: null,
    },

    subscriptionExpiryDate: {
      type: Date,
      default: null,
    },

    nextBillingDate: {
      type: Date,
      default: null,
    },

    invoiceNumber: {
      type: String,
      default: null,
      trim: true,
    },

    remarks: {
      type: String,
      trim: true,
      default: '',
    },

    // ======================================
    // SALESMAN DISCOUNT TRACKING
    // ======================================

    salesRegistrationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesRegistration',
      default: null,
      index: true,
    },

    salesmanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },

    discountType: {
      type: String,
      enum: ['percentage', 'fixed', null],
      default: null,
    },

    discountValue: {
      type: Number,
      default: 0,
      min: 0,
    },

    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    discountReservationStatus: {
      type: String,
      enum: ['none', 'reserved', 'consumed', 'released'],
      default: 'none',
    },

    discountApplied: {
      type: Boolean,
      default: false,
    },

    // ======================================
    // COMMON
    // ======================================

    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },

    paymentType: {
      type: String,
      enum: ['one_time', 'autopay'],
      default: 'one_time',
      index: true,
    },

    // ======================================
    // RAZORPAY AUTOPAY
    // ======================================

    razorpaySubscriptionId: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },

    razorpayPlanId: {
      type: String,
      default: null,
      trim: true,
    },

    autopayStatus: {
      type: String,
      enum: [
        'created',
        'authenticated',
        'active',
        'pending',
        'pending_cancel',
        'reauthorization_required',
        'paused',
        'halted',
        'cancelled',
        'completed',
        'expired',
        'failed',
        null,
      ],
      default: null,
    },

    autopayMethod: {
      type: String,
      enum: [
        'upi',
        'card',
        'netbanking',
        'wallet',
        'other',
        null,
      ],
      default: null,
    },

    autopayEnabled: {
      type: Boolean,
      default: false,
    },

    autopayCancelledAt: {
      type: Date,
      default: null,
    },

    totalBillingCycles: {
      type: Number,
      default: 0,
      min: 0,
    },

    paidBillingCycles: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ======================================
    // PAYMENT HISTORY
    // ======================================

    history: [
      {
        event: {
          type: String,
          default: null,
        },

        status: {
          type: String,
          default: null,
        },

        message: {
          type: String,
          default: null,
        },

        payload: {
          type: mongoose.Schema.Types.Mixed,
          default: null,
        },

        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

// ==========================================
// INDEXES
// ==========================================

// One Razorpay payment ID must belong to one Payment.
paymentSchema.index(
  {
    razorpayPaymentId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      razorpayPaymentId: {
        $type: 'string',
      },
    },
  }
);

// User payment history.
paymentSchema.index({
  userId: 1,
  createdAt: -1,
});

// Subscription payment history.
paymentSchema.index({
  subscriptionId: 1,
  status: 1,
});

// Payment status lookup.
paymentSchema.index({
  status: 1,
  createdAt: -1,
});

// Refund lookup.
paymentSchema.index({
  refundStatus: 1,
});

// Refund ID lookup.
paymentSchema.index({
  'refunds.razorpayRefundId': 1,
});

// Refund idempotency key lookup.
paymentSchema.index(
  {
    'refunds.idempotencyKey': 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      'refunds.idempotencyKey': {
        $type: 'string',
      },
    },
  }
);

// AutoPay subscription payment history.
paymentSchema.index({
  razorpaySubscriptionId: 1,
  paymentType: 1,
  createdAt: -1,
});

// Sales registration payment history.
paymentSchema.index({
  salesRegistrationId: 1,
  createdAt: -1,
});

// ==========================================
// PLUGINS
// ==========================================

paymentSchema.plugin(toJSON);
paymentSchema.plugin(paginate);

// ==========================================
// MODEL EXPORT
// ==========================================

const Payment =
  mongoose.models.Payment ||
  mongoose.model('Payment', paymentSchema);

module.exports = Payment;
