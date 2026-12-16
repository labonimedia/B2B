
const mongoose = require('mongoose');
const httpStatus = require('http-status');

const ApiError = require('../utils/ApiError');
const razorpay = require('../config/razorpay');

const {
  User,
  SubscriptionPlan,
  SalesRegistration,
  AutoPaySubscription,
} = require('../models');

const MAX_BILLING_CYCLES = 100;

// ============================================================
// HELPERS
// ============================================================

const getRazorpayFrequency = (validity, validityType) => {
  const interval = Number(validity);

  if (!Number.isInteger(interval) || interval < 1) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid subscription validity'
    );
  }

  switch (validityType) {
    case 'days':
      if (interval > 7) {
        throw new ApiError(
          httpStatus.BAD_REQUEST,
          'Razorpay daily interval cannot exceed 7 days'
        );
      }

      return {
        period: 'daily',
        interval,
      };

    case 'months':
      if (interval > 12) {
        throw new ApiError(
          httpStatus.BAD_REQUEST,
          'Razorpay monthly interval cannot exceed 12 months'
        );
      }

      return {
        period: 'monthly',
        interval,
      };

    case 'years':
      if (interval > 1) {
        throw new ApiError(
          httpStatus.BAD_REQUEST,
          'Razorpay yearly interval cannot exceed 1 year'
        );
      }

      return {
        period: 'yearly',
        interval,
      };

    case 'minutes':
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'AutoPay does not support minute-based subscription plans'
      );

    default:
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'Unsupported subscription validity type'
      );
  }
};

const toSmallestCurrencyUnit = (amount) => {
  const value = Number(amount);

  if (!Number.isFinite(value) || value <= 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid payment amount'
    );
  }

  return Math.round(value * 100);
};

const calculateDiscountedAmount = (
  amount,
  discountType,
  discountValue
) => {
  const baseAmount = Number(amount);
  const value = Number(discountValue);

  if (
    !Number.isFinite(baseAmount) ||
    baseAmount <= 0 ||
    !Number.isFinite(value) ||
    value <= 0
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid sales discount configuration'
    );
  }

  let discountAmount = 0;

  if (discountType === 'percentage') {
    if (value > 100) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'Percentage discount cannot exceed 100%'
      );
    }

    discountAmount = (baseAmount * value) / 100;
  } else if (discountType === 'fixed') {
    discountAmount = value;
  } else {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Unsupported sales discount type'
    );
  }

  discountAmount = Number(discountAmount.toFixed(2));

  const discountedAmount = Number(
    (baseAmount - discountAmount).toFixed(2)
  );

  if (
    discountAmount <= 0 ||
    discountedAmount <= 0 ||
    discountedAmount > baseAmount
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Discounted subscription amount must be greater than zero'
    );
  }

  return {
    discountAmount,
    discountedAmount,
  };
};

const createRazorpayPlan = async ({
  planName,
  planCode,
  amount,
  currency,
  validity,
  validityType,
  phase,
}) => {
  const { period, interval } = getRazorpayFrequency(
    validity,
    validityType
  );

  const razorpayPlan = await razorpay.plans.create({
    period,
    interval,
    item: {
      name: `${planName} - ${phase} AutoPay`,
      amount: toSmallestCurrencyUnit(amount),
      currency: currency || 'INR',
      description: `${planCode || planName} ${phase} recurring subscription`,
    },
    notes: {
      planCode: String(planCode || planName),
      phase: String(phase),
      source: 'Fashion Traders Hub',
    },
  });

  return razorpayPlan;
};

const getUserId = (user) => {
  return user?._id || user?.id;
};

// ============================================================
// SALES OFFER RESERVATION
// ============================================================

const reserveSalesOffer = async ({
  salesRegistrationId,
  customerId,
  subscriptionPlanId,
  planAmount,
}) => {
  if (!salesRegistrationId) {
    return null;
  }

  if (!mongoose.Types.ObjectId.isValid(salesRegistrationId)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid Sales Registration ID'
    );
  }

  const now = new Date();

  const registration = await SalesRegistration.findOne({
    _id: salesRegistrationId,
    customerId,
    subscriptionId: subscriptionPlanId,
    status: 'active',
    isDeleted: false,
    discountStartDate: { $lte: now },
    $or: [
      { discountEndDate: null },
      { discountEndDate: { $gte: now } },
    ],
  });

  if (!registration) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Sales offer is invalid, expired or unavailable'
    );
  }

  // IMPORTANT:
  // originalAmount must match SubscriptionPlan.amount.
  // Do not compare it with SubscriptionPlan.finalAmount.
  if (
    Number(registration.originalAmount) !== Number(planAmount)
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Sales offer does not match the subscription plan amount'
    );
  }

  if (
    !Number.isFinite(Number(registration.discountMaxUses)) ||
    Number(registration.discountMaxUses) <= 0
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid sales offer usage limit'
    );
  }

  // Atomically reserve one available offer.
  // This prevents concurrent customers from taking the final use.
  const reserved = await SalesRegistration.findOneAndUpdate(
    {
      _id: registration._id,
      customerId,
      subscriptionId: subscriptionPlanId,
      status: 'active',
      isDeleted: false,
      originalAmount: registration.originalAmount,
      discountStartDate: { $lte: now },
      $or: [
        { discountEndDate: null },
        { discountEndDate: { $gte: now } },
      ],
      $expr: {
        $lt: [
          {
            $add: [
              { $ifNull: ['$discountUsedCount', 0] },
              { $ifNull: ['$discountReservedCount', 0] },
            ],
          },
          '$discountMaxUses',
        ],
      },
    },
    {
      $inc: {
        discountReservedCount: 1,
      },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!reserved) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Sales offer has already been used or is no longer available'
    );
  }

  return reserved;
};

// ============================================================
// RELEASE SALES OFFER
// ============================================================

const releaseSalesOffer = async (subscription) => {
  if (
    !subscription?.salesRegistrationId ||
    subscription.salesOfferReservationStatus !== 'reserved'
  ) {
    return false;
  }

  // Claim the reservation first to prevent duplicate releases.
  const claimed = await AutoPaySubscription.findOneAndUpdate(
    {
      _id: subscription._id,
      salesOfferReservationStatus: 'reserved',
    },
    {
      $set: {
        salesOfferReservationStatus: 'released',
      },
    },
    {
      new: true,
    }
  );

  if (!claimed) {
    return false;
  }

  try {
    const result = await SalesRegistration.updateOne(
      {
        _id: subscription.salesRegistrationId,
        discountReservedCount: { $gt: 0 },
      },
      {
        $inc: {
          discountReservedCount: -1,
        },
      }
    );

    if (!result.modifiedCount) {
      throw new Error(
        'Sales Registration reservation counter could not be decremented'
      );
    }

    subscription.salesOfferReservationStatus = 'released';

    return true;
  } catch (error) {
    // Restore the reservation state if the counter update fails.
    await AutoPaySubscription.updateOne(
      {
        _id: subscription._id,
        salesOfferReservationStatus: 'released',
      },
      {
        $set: {
          salesOfferReservationStatus: 'reserved',
        },
      }
    );

    throw error;
  }
};

// ============================================================
// SUBSCRIPTION LOOKUP
// ============================================================

const getSubscriptionForUser = async (
  subscriptionId,
  userId
) => {
  let subscription;

  if (mongoose.Types.ObjectId.isValid(subscriptionId)) {
    subscription = await AutoPaySubscription.findOne({
      _id: subscriptionId,
      userId,
      isDeleted: false,
    });
  }

  if (!subscription) {
    subscription = await AutoPaySubscription.findOne({
      razorpaySubscriptionId: subscriptionId,
      userId,
      isDeleted: false,
    });
  }

  if (!subscription) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      'AutoPay subscription not found'
    );
  }

  return subscription;
};

// ============================================================
// CREATE AUTOPAY SUBSCRIPTION
// ============================================================

const createAutoPaySubscription = async ({
  userId,
  subscriptionPlanId,
  salesRegistrationId = null,
  paymentMethod = 'upi_card',
}) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid user ID'
    );
  }

  if (!mongoose.Types.ObjectId.isValid(subscriptionPlanId)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid subscription plan ID'
    );
  }

  if (!['upi', 'card', 'upi_card'].includes(paymentMethod)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid AutoPay payment method'
    );
  }

  const user = await User.findById(userId);

  if (!user) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      'User not found'
    );
  }

  const plan = await SubscriptionPlan.findOne({
    _id: subscriptionPlanId,
    status: 'active',
    isDeleted: false,
  });

  if (!plan) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      'Active subscription plan not found'
    );
  }

  // Regular AutoPay amount follows the plan's final payable amount.
  const regularAmount = Number(plan.finalAmount);

  if (
    !Number.isFinite(regularAmount) ||
    regularAmount <= 0
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Subscription plan amount must be greater than zero'
    );
  }

  // Validate frequency before reserving a sales offer.
  getRazorpayFrequency(
    plan.validity,
    plan.validityType
  );

  let salesRegistration = null;

  let discountedAmount = 0;
  let discountAmount = 0;
  let discountDurationCycles = 0;

  let regularRazorpayPlan = null;
  let discountedRazorpayPlan = null;

  // Keep this variable outside try.
  // The catch block needs access to it for orphan cleanup.
  let razorpaySubscription = null;

  let savedSubscription = null;

  try {
    // ------------------------------------------
    // RESERVE SALES OFFER
    // ------------------------------------------

    if (salesRegistrationId) {
      salesRegistration = await reserveSalesOffer({
        salesRegistrationId,
        customerId: userId,
        subscriptionPlanId,
        planAmount: plan.amount,
      });

      discountDurationCycles = Number(
        salesRegistration.discountDurationCycles
      );

      if (
        !Number.isInteger(discountDurationCycles) ||
        discountDurationCycles < 1
      ) {
        throw new ApiError(
          httpStatus.BAD_REQUEST,
          'Invalid sales discount duration'
        );
      }

      // Discount configuration comes from SalesRegistration.
      // Client cannot submit discount amount or discount percentage.
      const discount = calculateDiscountedAmount(
        regularAmount,
        salesRegistration.discountType,
        salesRegistration.discountValue
      );

      discountedAmount = discount.discountedAmount;
      discountAmount = discount.discountAmount;
    }

    // ------------------------------------------
    // CREATE REGULAR RAZORPAY PLAN
    // ------------------------------------------

    regularRazorpayPlan = await createRazorpayPlan({
      planName: plan.planName,
      planCode: plan.planCode,
      amount: regularAmount,
      currency: plan.currency,
      validity: plan.validity,
      validityType: plan.validityType,
      phase: 'regular',
    });

    // ------------------------------------------
    // CREATE DISCOUNTED RAZORPAY PLAN
    // ------------------------------------------

    if (salesRegistration) {
      discountedRazorpayPlan = await createRazorpayPlan({
        planName: plan.planName,
        planCode: plan.planCode,
        amount: discountedAmount,
        currency: plan.currency,
        validity: plan.validity,
        validityType: plan.validityType,
        phase: 'discounted',
      });
    }

    const initialRazorpayPlan =
      discountedRazorpayPlan || regularRazorpayPlan;

    const initialPhase = salesRegistration
      ? 'discounted'
      : 'regular';

    // ------------------------------------------
    // CREATE RAZORPAY SUBSCRIPTION
    // ------------------------------------------

    razorpaySubscription = await razorpay.subscriptions.create({
      plan_id: initialRazorpayPlan.id,
      total_count: MAX_BILLING_CYCLES,
      quantity: 1,
      customer_notify: 1,
      notes: {
        userId: String(userId),
        userEmail: String(user.email || ''),
        subscriptionPlanId: String(plan._id),
        salesRegistrationId: salesRegistration
          ? String(salesRegistration._id)
          : '',
        billingPhase: initialPhase,
        source: 'Fashion Traders Hub',
      },
    });

    // ------------------------------------------
    // SAVE LOCAL AUTOPAY SUBSCRIPTION
    // ------------------------------------------

    savedSubscription = await AutoPaySubscription.create({
      userId,
      userEmail: user.email,

      subscriptionPlanId: plan._id,
      planName: plan.planName,
      planCode: plan.planCode,
      currency: plan.currency || 'INR',

      regularAmount,
      discountedAmount,

      salesRegistrationId: salesRegistration
        ? salesRegistration._id
        : null,

      salesmanId: salesRegistration
        ? salesRegistration.salesmanId
        : null,

      discountType: salesRegistration
        ? salesRegistration.discountType
        : null,

      discountValue: salesRegistration
        ? salesRegistration.discountValue
        : 0,

      discountAmount,

      discountDurationCycles,
      discountCyclesConsumed: 0,

      salesOfferReservationStatus: salesRegistration
        ? 'reserved'
        : 'none',

      currentBillingCycle: 0,
      totalBillingCycles: MAX_BILLING_CYCLES,
      paidBillingCycles: 0,

      billingPhase: initialPhase,

      validity: plan.validity,
      validityType: plan.validityType,
      renewalRule: 'until_cancelled',

      razorpayPlanId: initialRazorpayPlan.id,

      razorpayFullPlanId: regularRazorpayPlan.id,

      razorpayDiscountPlanId: discountedRazorpayPlan
        ? discountedRazorpayPlan.id
        : null,

      discountTransitionScheduled: false,

      razorpaySubscriptionId: razorpaySubscription.id,
      razorpayShortUrl: razorpaySubscription.short_url,

      paymentMethod,
      mandateStatus: 'pending',
      status: 'created',

      totalPaid: 0,
      totalSuccessfulPayments: 0,
      totalFailedPayments: 0,
      lastPaymentStatus: 'pending',

      razorpaySubscriptionHistory: [
        {
          razorpayPlanId: initialRazorpayPlan.id,
          razorpaySubscriptionId: razorpaySubscription.id,
          phase: initialPhase,
          amount: salesRegistration
            ? discountedAmount
            : regularAmount,
          status: 'created',
          shortUrl: razorpaySubscription.short_url,
          createdAt: new Date(),
        },
        ...(salesRegistration
          ? [
              {
                razorpayPlanId: regularRazorpayPlan.id,
                phase: 'regular',
                amount: regularAmount,
                status: 'created',
                createdAt: new Date(),
              },
            ]
          : []),
      ],

      gatewayResponse: razorpaySubscription,
    });

    return {
      subscription: savedSubscription,

      razorpay: {
        subscriptionId: razorpaySubscription.id,
        shortUrl: razorpaySubscription.short_url,
        razorpayPlanId: initialRazorpayPlan.id,
        keyId: process.env.RAZORPAY_KEY_ID,
      },
    };
  } catch (error) {
    // ------------------------------------------
    // CLEAN UP ORPHAN RAZORPAY SUBSCRIPTION
    // ------------------------------------------

    if (razorpaySubscription?.id && !savedSubscription) {
      try {
        await razorpay.subscriptions.cancel(
          razorpaySubscription.id,
          false
        );
      } catch (cancelError) {
        console.error(
          'AutoPay orphan subscription cancellation failed:',
          cancelError.message
        );
      }
    }

    // ------------------------------------------
    // RELEASE SALES OFFER RESERVATION
    // ------------------------------------------

    if (salesRegistration && !savedSubscription) {
      try {
        const releaseResult = await SalesRegistration.updateOne(
          {
            _id: salesRegistration._id,
            discountReservedCount: { $gt: 0 },
          },
          {
            $inc: {
              discountReservedCount: -1,
            },
          }
        );

        if (!releaseResult.modifiedCount) {
          console.error(
            'Sales offer reservation cleanup requires reconciliation:',
            salesRegistration._id
          );
        }
      } catch (releaseError) {
        console.error(
          'Sales offer reservation cleanup failed:',
          releaseError.message
        );
      }
    }

    throw error;
  }
};

// ============================================================
// GET LOGGED-IN USER'S AUTOPAY SUBSCRIPTIONS
// ============================================================

const getMyAutoPaySubscriptions = async (userId) => {
  return AutoPaySubscription.find({
    userId,
    isDeleted: false,
  }).sort({
    createdAt: -1,
  });
};

// ============================================================
// GET ONE AUTOPAY SUBSCRIPTION
// ============================================================

const getAutoPaySubscription = async (
  subscriptionId,
  userId
) => {
  return getSubscriptionForUser(
    subscriptionId,
    userId
  );
};

// ============================================================
// CANCEL AUTOPAY SUBSCRIPTION
// ============================================================

const cancelAutoPaySubscription = async (
  subscriptionId,
  userId,
  cancelAtCycleEnd = true
) => {
  const subscription = await getSubscriptionForUser(
    subscriptionId,
    userId
  );

  if (
    [
      'cancelled',
      'completed',
      'expired',
    ].includes(subscription.status)
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Subscription is already cancelled or completed'
    );
  }

  if (!subscription.razorpaySubscriptionId) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Razorpay subscription ID is missing'
    );
  }

  const razorpayResult = await razorpay.subscriptions.cancel(
    subscription.razorpaySubscriptionId,
    Boolean(cancelAtCycleEnd)
  );

  subscription.gatewayResponse = razorpayResult;

  if (cancelAtCycleEnd) {
    // Webhook will confirm the final cancellation.
    subscription.status = 'pending_cancel';
  } else {
    subscription.status = 'cancelled';
    subscription.mandateStatus = 'cancelled';
    subscription.cancelledAt = new Date();

    await releaseSalesOffer(subscription);
  }

  await subscription.save();

  return subscription;
};

// ============================================================
// ADMIN: GET ALL AUTOPAY SUBSCRIPTIONS
// ============================================================

const getAutoPaySubscriptions = async (query = {}) => {
  const filter = {
    isDeleted: false,
  };

  if (query.status) {
    filter.status = query.status;
  }

  if (
    query.userId &&
    mongoose.Types.ObjectId.isValid(query.userId)
  ) {
    filter.userId = query.userId;
  }

  if (
    query.salesRegistrationId &&
    mongoose.Types.ObjectId.isValid(query.salesRegistrationId)
  ) {
    filter.salesRegistrationId = query.salesRegistrationId;
  }

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number(query.limit) || 10)
  );

  return AutoPaySubscription.paginate(filter, {
    page,
    limit,
    sortBy: query.sortBy || 'createdAt:desc',
  });
};

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  createAutoPaySubscription,
  getMyAutoPaySubscriptions,
  getAutoPaySubscription,
  cancelAutoPaySubscription,
  getAutoPaySubscriptions,
  reserveSalesOffer,
  releaseSalesOffer,
};
