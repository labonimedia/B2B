const mongoose = require('mongoose');
const { paginate, toJSON } = require('./plugins');

// ==========================================
// RAZORPAY SUBSCRIPTION HISTORY SCHEMA
// ==========================================

const razorpaySubscriptionHistorySchema = new mongoose.Schema(
  {
    razorpayPlanId: {
      type: String,
      trim: true,
      default: null,
    },

    razorpaySubscriptionId: {
      type: String,
      trim: true,
      default: null,
    },

    phase: {
      type: String,
      enum: ['discounted', 'regular'],
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: ['created', 'authenticated', 'active', 'pending', 'halted', 'paused', 'cancelled', 'completed', 'failed'],
      default: 'created',
    },

    shortUrl: {
      type: String,
      trim: true,
      default: null,
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },

    activatedAt: {
      type: Date,
      default: null,
    },

    endedAt: {
      type: Date,
      default: null,
    },
  },
  {
    _id: true,
  }
);

// ==========================================
// AUTOPAY SUBSCRIPTION SCHEMA
// ==========================================

const autopaySubscriptionSchema = new mongoose.Schema(
  {
    // ==========================================
    // CUSTOMER DETAILS
    // ==========================================

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    userEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    // ==========================================
    // SUBSCRIPTION PLAN DETAILS
    // ==========================================

    subscriptionPlanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubscriptionPlan',
      required: true,
      index: true,
    },

    planName: {
      type: String,
      trim: true,
      required: true,
    },

    planCode: {
      type: String,
      trim: true,
      default: null,
    },

    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true,
    },

    // ==========================================
    // BILLING AMOUNTS
    // ==========================================

    regularAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    discountedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ==========================================
    // FREE TRIAL
    // ==========================================

    isFreeTrial: {
      type: Boolean,
      default: false,
      index: true,
    },

    trialPlanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubscriptionPlan',
      default: null,
    },

    trialStatus: {
      type: String,
      enum: ['none', 'scheduled', 'active', 'completed', 'cancelled'],
      default: 'none',
      index: true,
    },

    trialDurationDays: {
      type: Number,
      default: 0,
      min: 0,
    },

    trialValidity: {
      type: Number,
      default: null,
      min: 1,
    },

    trialValidityType: {
      type: String,
      enum: ['minutes', 'days', 'months', 'years', null],
      default: null,
    },

    trialStartDate: {
      type: Date,
      default: null,
    },

    trialEndDate: {
      type: Date,
      default: null,
      index: true,
    },

    trialClaimedAt: {
      type: Date,
      default: null,
    },

    trialCompletedAt: {
      type: Date,
      default: null,
    },

    trialPaymentId: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },

    // // Razorpay ₹1 trial order details
    // trialOrderId: {
    //   type: String,
    //   trim: true,
    //   default: null,
    // },
    trialOrderId: {
      type: String,
      trim: true,
      default: undefined,
    },
    trialOrderReceipt: {
      type: String,
      trim: true,
      default: null,
    },

    trialOrderStatus: {
      type: String,
      enum: ['created', 'paid', 'failed', 'cancelled', null],
      default: null,
    },

    // Prevent duplicate paid subscription creation
    // when Razorpay retries the order.paid webhook.
    trialTransitionStatus: {
      type: String,
      enum: ['pending', 'creating', 'created', 'failed'],
      default: 'pending',
      index: true,
    },

    trialTransitionLockAt: {
      type: Date,
      default: null,
    },

    // ==========================================
    // NEXT PAID PLAN AFTER FREE TRIAL
    // ==========================================

    nextPlanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubscriptionPlan',
      default: null,
    },

    nextPlanName: {
      type: String,
      trim: true,
      default: null,
    },

    nextPlanCode: {
      type: String,
      trim: true,
      default: null,
    },

    nextPlanAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    nextPlanValidity: {
      type: Number,
      default: null,
      min: 1,
    },

    nextPlanValidityType: {
      type: String,
      enum: ['minutes', 'days', 'months', 'years', null],
      default: null,
    },

    billingStartsAt: {
      type: Date,
      default: null,
      index: true,
    },

    trialTransitionCompleted: {
      type: Boolean,
      default: false,
    },

    // ==========================================
    // SALES REGISTRATION / SALESMAN
    // ==========================================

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

    // ==========================================
    // DISCOUNT DETAILS
    // ==========================================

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

    discountDurationCycles: {
      type: Number,
      default: 0,
      min: 0,
    },

    discountCyclesConsumed: {
      type: Number,
      default: 0,
      min: 0,
    },

    salesOfferReservationStatus: {
      type: String,
      enum: ['none', 'reserved', 'redeemed', 'released'],
      default: 'none',
    },

    // ==========================================
    // BILLING CYCLE TRACKING
    // ==========================================

    currentBillingCycle: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalBillingCycles: {
      type: Number,
      default: 100,
      min: 1,
      max: 100,
    },

    paidBillingCycles: {
      type: Number,
      default: 0,
      min: 0,
    },

    billingPhase: {
      type: String,
      enum: ['discounted', 'regular'],
      default: 'regular',
    },

    // ==========================================
    // SUBSCRIPTION VALIDITY
    // ==========================================

    validity: {
      type: Number,
      required: true,
      min: 1,
    },

    validityType: {
      type: String,
      enum: ['minutes', 'days', 'months', 'years'],
      required: true,
    },

    renewalRule: {
      type: String,
      enum: ['until_cancelled'],
      default: 'until_cancelled',
    },

    // ==========================================
    // RAZORPAY PLAN DETAILS
    // ==========================================

    razorpayPlanId: {
      type: String,
      trim: true,
      default: null,
    },

    razorpayFullPlanId: {
      type: String,
      trim: true,
      default: null,
    },

    razorpayDiscountPlanId: {
      type: String,
      trim: true,
      default: null,
    },

    discountTransitionScheduled: {
      type: Boolean,
      default: false,
    },

    // ==========================================
    // RAZORPAY SUBSCRIPTION DETAILS
    // ==========================================

    razorpaySubscriptionId: {
      type: String,
      trim: true,
      default: null,
    },

    // razorpayPaymentId: {
    //   type: String,
    //   trim: true,
    //   default: null,
    // },
    razorpayPaymentId: {
      type: String,
      trim: true,
      default: undefined,
    },
    razorpayShortUrl: {
      type: String,
      trim: true,
      default: null,
    },

    paymentMethod: {
      type: String,
      enum: ['upi', 'card', 'upi_card'],
      default: 'upi_card',
    },

    // ==========================================
    // PROCESSED PAYMENT IDS
    // ==========================================

    processedRazorpayPaymentIds: {
      type: [String],
      default: [],
    },
    processedFailedRazorpayPaymentIds: {
      type: [String],
      default: [],
    },
    // ==========================================
    // MANDATE STATUS
    // ==========================================

    mandateStatus: {
      type: String,
      enum: ['created', 'pending', 'authorized', 'cancelled', 'failed'],
      default: 'created',
    },

    // ==========================================
    // SUBSCRIPTION LIFECYCLE
    // ==========================================

    status: {
      type: String,
      enum: [
        'created',
        'authenticated',
        'active',
        'pending',
        'pending_cancel',
        'halted',
        'paused',
        'reauthorization_required',
        'cancelled',
        'completed',
        'expired',
        'failed',
      ],
      default: 'created',
      index: true,
    },

    // ==========================================
    // SUBSCRIPTION DATES
    // ==========================================

    startDate: {
      type: Date,
      default: null,
    },

    nextBillingDate: {
      type: Date,
      default: null,
    },

    lastPaymentDate: {
      type: Date,
      default: null,
    },

    expiryDate: {
      type: Date,
      default: null,
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    // ==========================================
    // CANCELLATION DETAILS
    // ==========================================

    cancellationReason: {
      type: String,
      trim: true,
      default: null,
    },

    // ==========================================
    // REFUND TRACKING
    // ==========================================

    refundStatus: {
      type: String,
      enum: ['not_requested', 'pending', 'processed', 'partially_refunded', 'failed', 'not_eligible'],
      default: 'not_requested',
      index: true,
    },

    refundAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    refundIds: {
      type: [String],
      default: [],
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
      trim: true,
      default: null,
    },

    // ==========================================
    // PAYMENT SUMMARY
    // ==========================================

    totalPaid: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalSuccessfulPayments: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalFailedPayments: {
      type: Number,
      default: 0,
      min: 0,
    },

    lastPaymentAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    lastPaymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', null],
      default: null,
    },

    // ==========================================
    // RAZORPAY SUBSCRIPTION PHASE HISTORY
    // ==========================================

    razorpaySubscriptionHistory: {
      type: [razorpaySubscriptionHistorySchema],
      default: [],
    },

    // ==========================================
    // PROCESSED PAYMENT LEDGER
    // ==========================================

    processedRazorpayPayments: [
      {
        paymentId: {
          type: String,
          required: true,
        },

        billingCycle: {
          type: Number,
          required: true,
        },

        discountApplied: {
          type: Boolean,
          default: false,
        },

        amount: {
          type: Number,
          default: 0,
        },

        processedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    // ==========================================
    // GENERAL HISTORY
    // ==========================================

    history: [
      {
        event: {
          type: String,
        },

        status: {
          type: String,
        },

        message: {
          type: String,
        },

        payload: {
          type: mongoose.Schema.Types.Mixed,
        },

        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    // ==========================================
    // ADDITIONAL NOTES
    // ==========================================

    notes: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    // ==========================================
    // WEBHOOK INFORMATION
    // ==========================================

    lastWebhookEvent: {
      type: String,
      default: null,
    },

    lastWebhookEventId: {
      type: String,
      default: null,
    },

    lastWebhookAt: {
      type: Date,
      default: null,
    },

    gatewayResponse: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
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

autopaySubscriptionSchema.index({
  userId: 1,
  createdAt: -1,
});

autopaySubscriptionSchema.index({
  salesRegistrationId: 1,
});

autopaySubscriptionSchema.index({
  trialStatus: 1,
  trialEndDate: 1,
});

autopaySubscriptionSchema.index({
  userId: 1,
  isFreeTrial: 1,
});

autopaySubscriptionSchema.index(
  {
    trialOrderId: 1,
  },
  {
    unique: true,
    sparse: true,
  }
);

autopaySubscriptionSchema.index(
  {
    razorpaySubscriptionId: 1,
  },
  {
    unique: true,
    sparse: true,
  }
);

autopaySubscriptionSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      razorpayPaymentId: { $type: 'string' },
    },
  }
);

autopaySubscriptionSchema.index({
  status: 1,
  nextBillingDate: 1,
});

autopaySubscriptionSchema.index({
  userId: 1,
  subscriptionPlanId: 1,
  status: 1,
});

autopaySubscriptionSchema.index({
  refundStatus: 1,
  updatedAt: -1,
});

autopaySubscriptionSchema.index(
  { trialOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      trialOrderId: { $type: 'string' },
    },
  }
);
// ==========================================
// PLUGINS
// ==========================================

autopaySubscriptionSchema.plugin(toJSON);
autopaySubscriptionSchema.plugin(paginate);

// ==========================================
// MODEL EXPORT
// ==========================================

const AutoPaySubscription =
  mongoose.models.AutoPaySubscription || mongoose.model('AutoPaySubscription', autopaySubscriptionSchema);

module.exports = AutoPaySubscription;
