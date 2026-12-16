const httpStatus = require('http-status');
const razorpay = require('../../../config/razorpay');
const ApiError = require('../../../utils/ApiError');

const {
  Payment,
  SubscriptionPlan,
  User,
  SalesRegistration,
} = require('../../../models');

const { addPaymentHistory } = require('./payment.audit.helper');

const roundMoney = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const createRazorpayOrder = async (body, loggedInUser) => {
  const { subscriptionId, salesRegistrationId } = body;

  const subscription = await SubscriptionPlan.findOne({
    _id: subscriptionId,
    isDeleted: false,
    status: 'active',
  });

  if (!subscription) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      'Active subscription plan not found'
    );
  }

  const user = await User.findById(loggedInUser._id);

  if (!user) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      'User not found'
    );
  }

  // Sales Registration stores SubscriptionPlan.amount.
  const planOriginalAmount = roundMoney(
    subscription.amount
  );

  // Actual payable plan price before salesperson discount.
  const pricingAmount = roundMoney(
    subscription.finalAmount
  );

  if (
    !Number.isFinite(planOriginalAmount) ||
    planOriginalAmount <= 0 ||
    !Number.isFinite(pricingAmount) ||
    pricingAmount <= 0
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid subscription plan amount'
    );
  }

  let payableAmount = pricingAmount;
  let discountAmount = 0;
  let discountValue = 0;
  let discountType = null;
  let salesRegistration = null;

  if (salesRegistrationId) {
    salesRegistration = await SalesRegistration.findOne({
      _id: salesRegistrationId,
      customerId: user._id,
      subscriptionId: subscription._id,
      isDeleted: false,
      status: 'active',
      $expr: {
        $lt: [
          {
            $add: [
              '$discountUsedCount',
              '$discountReservedCount',
            ],
          },
          '$discountMaxUses',
        ],
      },
    });

    if (!salesRegistration) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'Sales discount is invalid or already exhausted'
      );
    }

    // Correct comparison: SalesRegistration.originalAmount
    // stores SubscriptionPlan.amount, not finalAmount.
    if (
      roundMoney(salesRegistration.originalAmount) !==
      planOriginalAmount
    ) {
      throw new ApiError(
        httpStatus.CONFLICT,
        'Subscription price has changed. Please refresh the registration.'
      );
    }

    discountType = salesRegistration.discountType;
    discountValue = Number(salesRegistration.discountValue);

    // Recalculate from current plan pricing rather than blindly
    // trusting the stored discountedAmount.
    if (discountType === 'percentage') {
      discountAmount = roundMoney(
        (pricingAmount * discountValue) / 100
      );
    } else if (discountType === 'fixed') {
      discountAmount = roundMoney(discountValue);
    } else {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'Invalid salesperson discount type'
      );
    }

    discountAmount = Math.min(
      Math.max(discountAmount, 0),
      pricingAmount
    );

    payableAmount = roundMoney(
      pricingAmount - discountAmount
    );
  }

  if (payableAmount < 1) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Minimum payable amount should be ₹1'
    );
  }

  const receipt = `SUB_${Date.now()}`;

  const razorpayOrder = await razorpay.orders.create({
    amount: Math.round(payableAmount * 100),
    currency: subscription.currency,
    receipt,
  });

  const payment = new Payment({
    userId: user._id,
    userEmail: user.email,

    subscriptionId: subscription._id,

    planName: subscription.planName,
    planCode: subscription.planCode,

    validity: subscription.validity,
    validityType: subscription.validityType,

    // The Payment amount is the plan's payable price before
    // salesperson discount, not SubscriptionPlan.amount.
    amount: pricingAmount,

    discount: discountAmount,
    payableAmount,

    currency: subscription.currency,

    razorpayOrderId: razorpayOrder.id,
    receipt,
    status: 'created',

    salesRegistrationId: salesRegistration?._id || null,
    salesmanId: salesRegistration?.salesmanId || null,

    discountType,
    discountValue,
    discountAmount,
    discountApplied: false,
  });

  addPaymentHistory(
    payment,
    'order.created',
    'created',
    'Razorpay order created successfully',
    {
      orderId: razorpayOrder.id,
      receipt,
      amount: payableAmount,
      originalAmount: pricingAmount,
      planOriginalAmount,
      discountAmount,
      salesRegistrationId: salesRegistration?._id || null,
    }
  );

  await payment.save();

  return {
    paymentId: payment._id,
    subscriptionId: subscription._id,
    planName: subscription.planName,

    originalAmount: pricingAmount,
    planOriginalAmount,

    discountType,
    discountValue,
    discountAmount,
    payableAmount,

    currency: subscription.currency,
    razorpayOrderId: razorpayOrder.id,
    receipt,

    discountRemainingUses: salesRegistration
      ? Math.max(
          salesRegistration.discountMaxUses -
            salesRegistration.discountUsedCount -
            salesRegistration.discountReservedCount,
          0
        )
      : 0,
  };
};

module.exports = {
  createRazorpayOrder,
};