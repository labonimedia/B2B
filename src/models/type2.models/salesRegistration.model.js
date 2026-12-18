
const mongoose = require('mongoose');
const { paginate, toJSON } = require('../plugins');

const salesRegistrationSchema = new mongoose.Schema(
  {
    // ==========================================
    // SALESMAN DETAILS
    // ==========================================
    salesmanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    salesmanEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    // ==========================================
    // CUSTOMER DETAILS
    // ==========================================
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    customerName: {
      type: String,
      required: true,
      trim: true,
    },

    companyName: {
      type: String,
      default: '',
      trim: true,
    },

    customerEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    customerMobile: {
      type: String,
      required: true,
      trim: true,
    },

    promoCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },

    customerRole: {
      type: String,
      enum: [
        'manufacture',
        'wholesaler',
        'retailer',
        'channelPartner',
      ],
      required: true,
    },

    // ==========================================
    // SUBSCRIPTION PLAN DETAILS
    // ==========================================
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

    // Must match SubscriptionPlan.amount
    originalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
offerType: { type: String, enum: ['direct_paid', 'trial_then_paid'], default: 'direct_paid', index: true },
trialPlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionPlan', default: null },
trialPlanName: { type: String, default: null },
    // ==========================================
    // DISCOUNT DETAILS
    // ==========================================
   discountType: { type: String, enum: ['percentage', 'fixed', null], default: null },
discountValue: { type: Number, default: 0, min: 0 },
discountAmount: { type: Number, default: 0, min: 0 },

    discountedAmount: {
      type: Number,
      required: true,
      min: 1,
    },

    // ==========================================
    // OFFER CAPACITY
    // ==========================================
    // Maximum customers allowed to use this offer
discountMaxUses: { type: Number, default: 0, min: 0 },

    // Successfully redeemed offers
    discountUsedCount: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'discountUsedCount must be a whole number',
      },
    },

    // Offers reserved by pending AutoPay subscriptions
    discountReservedCount: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'discountReservedCount must be a whole number',
      },
    },

    // ==========================================
    // AUTOPAY DISCOUNT DURATION
    // ==========================================
    // Example: 3 = discount for first 3
    // successfully paid recurring billing cycles.
   discountDurationCycles: { type: Number, default: 0, min: 0, max: 120 },

    // Successfully paid discounted billing cycles
    discountCyclesConsumed: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'discountCyclesConsumed must be a whole number',
      },
    },

    // ==========================================
    // DISCOUNT VALIDITY
    // ==========================================
    discountStartDate: {
      type: Date,
      default: Date.now,
    },

    discountEndDate: {
      type: Date,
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

    // ==========================================
    // REGISTRATION STATUS
    // ==========================================
    status: {
      type: String,
      enum: [
        'active',
        'completed',
        'expired',
        'cancelled',
      ],
      default: 'active',
      index: true,
    },

    remarks: {
      type: String,
      default: '',
      trim: true,
    },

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

salesRegistrationSchema.pre('validate', function (next) {
  const withDiscount = ['percentage', 'fixed'].includes(this.discountType) && Number(this.discountValue) > 0;

  if (withDiscount) {
    if (!(this.discountMaxUses >= 1)) return next(new Error('discountMaxUses is required when a discount is given'));
    if (!(this.discountDurationCycles >= 1)) return next(new Error('discountDurationCycles is required when a discount is given'));
  }
  if (this.offerType === 'trial_then_paid' && !this.trialPlanId) {
    return next(new Error('trialPlanId is required for trial_then_paid'));
  }
  if (this.offerType === 'direct_paid' && this.trialPlanId) {
    return next(new Error('trialPlanId is not allowed for direct_paid'));
  }
  return next();
});

// ==========================================
// INDEXES
// ==========================================

// Salesman-wise lookup
salesRegistrationSchema.index({
  salesmanId: 1,
  createdAt: -1,
});

// Customer-wise lookup
salesRegistrationSchema.index({
  customerId: 1,
  createdAt: -1,
});

// Plan-wise lookup
salesRegistrationSchema.index({
  subscriptionId: 1,
});

// Customer + plan lookup
salesRegistrationSchema.index({
  customerId: 1,
  subscriptionId: 1,
  status: 1,
  isDeleted: 1,
});

// Promo code lookup
salesRegistrationSchema.index({
  promoCode: 1,
  status: 1,
  isDeleted: 1,
});

// Search support
salesRegistrationSchema.index({
  customerName: 'text',
  customerEmail: 'text',
  companyName: 'text',
});

// ==========================================
// VALIDATION
// ==========================================

salesRegistrationSchema.pre('validate', function (next) {
  if (
    this.discountType === 'percentage' &&
    this.discountValue > 100
  ) {
    this.invalidate(
      'discountValue',
      'Percentage discount cannot exceed 100'
    );
  }

  if (this.discountAmount > this.originalAmount) {
    this.invalidate(
      'discountAmount',
      'Discount amount cannot exceed original amount'
    );
  }

  if (this.discountedAmount > this.originalAmount) {
    this.invalidate(
      'discountedAmount',
      'Discounted amount cannot exceed original amount'
    );
  }

  if (
    this.discountCyclesConsumed >
    this.discountDurationCycles
  ) {
    this.invalidate(
      'discountCyclesConsumed',
      'Consumed discount cycles cannot exceed discount duration'
    );
  }

  if (this.discountUsedCount > this.discountMaxUses) {
    this.invalidate(
      'discountUsedCount',
      'Used offers cannot exceed maximum uses'
    );
  }

  if (
    this.discountUsedCount + this.discountReservedCount >
    this.discountMaxUses
  ) {
    this.invalidate(
      'discountReservedCount',
      'Used and reserved offers cannot exceed maximum uses'
    );
  }

  if (
    this.discountEndDate &&
    this.discountStartDate &&
    this.discountEndDate < this.discountStartDate
  ) {
    this.invalidate(
      'discountEndDate',
      'Discount end date cannot be before start date'
    );
  }

  next();
});

// ==========================================
// PLUGINS
// ==========================================

salesRegistrationSchema.plugin(toJSON);
salesRegistrationSchema.plugin(paginate);

// ==========================================
// MODEL
// ==========================================

const SalesRegistration =
  mongoose.models.SalesRegistration ||
  mongoose.model('SalesRegistration', salesRegistrationSchema);

module.exports = SalesRegistration;
