
const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');
const razorpay = require('../config/razorpay');

const {
  User,
  SubscriptionPlan,
  AutoPaySubscription,
  AutoPayTransaction,
  Payment,
  SalesRegistration,
} = require('../models');

const { scheduleFullPriceAfterDiscount, confirmFreeTrialClaim, createAutoPayRefund } = require('./autoPay.service');
const autoPayService = require('./autoPay.service');

// ==========================================
// CONSTANTS
// ==========================================
const FREE_TRIAL_AMOUNT = 1;
const FREE_TRIAL_AMOUNT_PAISE = 100;


// ==========================================
// DATE HELPERS
// ==========================================

const addValidity = (date, validity, validityType) => {
  const result = new Date(date);
  const amount = Number(validity);

  if (Number.isNaN(result.getTime()) || !Number.isInteger(amount) || amount <= 0) {
    throw new Error('Invalid subscription validity');
  }

  switch (validityType) {
    case 'minutes':
      result.setMinutes(result.getMinutes() + amount);
      break;

    case 'days':
      result.setDate(result.getDate() + amount);
      break;

    case 'months': {
      const originalDay = result.getDate();

      result.setDate(1);
      result.setMonth(result.getMonth() + amount);

      const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();

      result.setDate(Math.min(originalDay, lastDay));
      break;
    }

    case 'years': {
      const originalMonth = result.getMonth();
      const originalDay = result.getDate();

      result.setDate(1);
      result.setFullYear(result.getFullYear() + amount);
      result.setMonth(originalMonth);

      const lastDay = new Date(result.getFullYear(), originalMonth + 1, 0).getDate();

      result.setDate(Math.min(originalDay, lastDay));
      break;
    }

    default:
      throw new Error(`Unsupported validity type: ${validityType}`);
  }

  return result;
};

const getRazorpayDate = (timestamp, fallback = new Date()) => {
  if (!timestamp) return fallback;

  const date = new Date(Number(timestamp) * 1000);

  return Number.isNaN(date.getTime()) ? fallback : date;
};

// ==========================================
// GENERAL HELPERS
// ==========================================

const getAutoPaySubscription = async (razorpaySubscriptionId) => {
  const subscription = await AutoPaySubscription.findOne({
    razorpaySubscriptionId,
    isDeleted: false,
  });

  if (!subscription) {
    throw new ApiError(httpStatus.NOT_FOUND, 'AutoPay subscription not found');
  }

  return subscription;
};

const updateWebhookInfo = (subscription, event, eventId, payload) => {
  subscription.lastWebhookEvent = event;
  subscription.lastWebhookEventId = eventId || null;
  subscription.lastWebhookAt = new Date();
  subscription.gatewayResponse = payload;
};

const addHistory = (subscription, event, status, message, payload = {}) => {
  if (!Array.isArray(subscription.history)) {
    subscription.history = [];
  }

  subscription.history.push({
    event,
    status,
    message,
    payload,
    createdAt: new Date(),
  });
};

const getPaymentMethod = (method) => {
  const allowedMethods = ['upi', 'card', 'netbanking', 'wallet'];

  return allowedMethods.includes(method) ? method : null;
};

const getTransactionPaymentMethod = (method) => {
  const allowedMethods = ['upi', 'card', 'netbanking', 'wallet'];

  return allowedMethods.includes(method) ? method : 'other';
};

const getExpectedPaymentAmount = (subscription, isDiscounted) => {
  const amount = isDiscounted ? Number(subscription.discountedAmount) : Number(subscription.regularAmount);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid expected subscription amount');
  }

  return amount;
};

const isDiscountCycleAvailable = (subscription) => {
  return Number(subscription.discountCyclesConsumed || 0) < Number(subscription.discountDurationCycles || 0);
};

// ==========================================
// PAYMENT VALIDATION
// ==========================================

const validateAutoPayPayment = (subscription, razorpaySubscription, razorpayPayment, expectedDiscounted) => {
  if (!razorpayPayment?.id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Razorpay payment ID missing');
  }

  if (razorpayPayment.subscription_id && razorpayPayment.subscription_id !== razorpaySubscription.id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Payment does not belong to this AutoPay subscription');
  }

  const amountInPaise = Number(razorpayPayment.amount);

  if (!Number.isFinite(amountInPaise) || amountInPaise <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid Razorpay payment amount');
  }

  const paymentCurrency = String(razorpayPayment.currency || '').toUpperCase();

  const subscriptionCurrency = String(subscription.currency || '').toUpperCase();

  if (!paymentCurrency || paymentCurrency !== subscriptionCurrency) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Razorpay payment currency mismatch');
  }

  const expectedAmount = getExpectedPaymentAmount(subscription, expectedDiscounted);

  const expectedAmountInPaise = Math.round(expectedAmount * 100);

  if (amountInPaise !== expectedAmountInPaise) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Payment amount mismatch. Expected ${expectedAmountInPaise} paise but received ${amountInPaise} paise`
    );
  }

  return amountInPaise / 100;
};

// ==========================================
// FREE TRIAL PAYMENT VALIDATION
// ==========================================

const validateFreeTrialPayment = (subscription, razorpaySubscription, razorpayPayment) => {
  if (!subscription.isFreeTrial) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'This is not a Free Trial subscription');
  }

  if (!razorpayPayment?.id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Free Trial payment ID missing');
  }

  if (razorpayPayment.subscription_id && razorpayPayment.subscription_id !== razorpaySubscription.id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Free Trial payment does not belong to this subscription');
  }

  if (Number(razorpayPayment.amount) !== FREE_TRIAL_AMOUNT_PAISE) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid Free Trial payment amount. Expected ₹1');
  }

  const paymentCurrency = String(razorpayPayment.currency || '').toUpperCase();

  const subscriptionCurrency = String(subscription.currency || '').toUpperCase();

  if (paymentCurrency !== 'INR' || subscriptionCurrency !== 'INR') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Free Trial payment must be in INR');
  }

  return FREE_TRIAL_AMOUNT;
};

// ==========================================
// PAYMENT RECOVERY HELPERS
// ==========================================


const updateExistingPayment = async (payment, paymentData) => {
  if (!payment?._id) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Existing payment record is required'
    );
  }

  // ==========================================
  // 1. VERIFY PAYMENT OWNERSHIP
  // ==========================================

  if (
    paymentData.razorpayPaymentId &&
    payment.razorpayPaymentId !== paymentData.razorpayPaymentId
  ) {
    throw new ApiError(
      httpStatus.CONFLICT,
      'Payment ID mismatch'
    );
  }

  if (
    payment.razorpaySubscriptionId &&
    paymentData.razorpaySubscriptionId &&
    String(payment.razorpaySubscriptionId) !==
      String(paymentData.razorpaySubscriptionId)
  ) {
    throw new ApiError(
      httpStatus.CONFLICT,
      'Payment belongs to another Razorpay subscription'
    );
  }

  // ==========================================
  // 2. NEVER DOWNGRADE PAID PAYMENT
  // ==========================================

  if (payment.status === 'paid') {
    return payment;
  }

  const { history, ...updateData } = paymentData;

  // ==========================================
  // 3. ATOMIC PAYMENT UPDATE
  // ==========================================

  const updatedPayment = await Payment.findOneAndUpdate(
    {
      _id: payment._id,
      status: {
        $ne: 'paid',
      },
      razorpayPaymentId: payment.razorpayPaymentId,
    },
    {
      $set: updateData,

      ...(history?.length
        ? {
            $push: {
              history: {
                $each: history,
              },
            },
          }
        : {}),
    },
    {
      new: true,
      runValidators: true,
    }
  );

  // ==========================================
  // 4. HANDLE CONCURRENT SUCCESSFUL PAYMENT
  // ==========================================

  if (!updatedPayment) {
    const latestPayment = await Payment.findById(
      payment._id
    );

    if (!latestPayment) {
      throw new ApiError(
        httpStatus.NOT_FOUND,
        'Payment record not found during update'
      );
    }

    if (
      latestPayment.razorpaySubscriptionId &&
      paymentData.razorpaySubscriptionId &&
      String(latestPayment.razorpaySubscriptionId) !==
        String(paymentData.razorpaySubscriptionId)
    ) {
      throw new ApiError(
        httpStatus.CONFLICT,
        'Payment belongs to another Razorpay subscription'
      );
    }

    if (latestPayment.status === 'paid') {
      return latestPayment;
    }

    throw new Error(
      `Could not safely update payment ${payment.razorpayPaymentId}`
    );
  }

  return updatedPayment;
};


const findAutoPayTransaction = async (paymentId) => {
  return AutoPayTransaction.findOne({
    razorpayPaymentId: paymentId,
  });
};

// ==========================================
// TRANSACTION CREATE / UPDATE
// ==========================================


const createOrUpdateAutoPayTransaction = async ({
  subscription,
  razorpaySubscription,
  razorpayPayment,
  billingCycleNumber,
  isDiscountedCycle,
  status,
  paymentDate,
  event,
  eventId,
  payload,
  failureReason,
}) => {
  // ==========================================
  // 1. VALIDATE INPUT
  // ==========================================

  const paymentId = razorpayPayment?.id;

  if (!paymentId) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Razorpay payment ID is required for AutoPay transaction'
    );
  }

  if (!['paid', 'failed', 'created'].includes(status)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Invalid AutoPay transaction status: ${status}`
    );
  }

  if (!Number.isInteger(Number(billingCycleNumber)) ||
      Number(billingCycleNumber) <= 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Valid billing cycle number is required'
    );
  }

  if (!razorpaySubscription?.id) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Razorpay subscription ID is required'
    );
  }

  // ==========================================
  // 2. PREPARE TRANSACTION DATA
  // ==========================================

  const amount =
    Number(razorpayPayment.amount || 0) / 100;

  const regularAmount =
    Number(subscription.regularAmount || 0);

  const discountAmount = isDiscountedCycle
    ? Math.max(0, regularAmount - amount)
    : 0;

  const transactionData = {
    autopaySubscriptionId: subscription._id,
    userId: subscription.userId,
    userEmail: subscription.userEmail,

    salesRegistrationId:
      subscription.salesRegistrationId || null,

    billingCycleNumber: Number(billingCycleNumber),

    phase: isDiscountedCycle
      ? 'discounted'
      : 'regular',

    isDiscountedCycle: Boolean(isDiscountedCycle),

    amount,
    regularAmount,
    discountAmount,

    currency: subscription.currency,

    razorpayPaymentId: paymentId,
    razorpaySubscriptionId: razorpaySubscription.id,
    razorpayInvoiceId:
      razorpayPayment.invoice_id || null,

    paymentMethod: getTransactionPaymentMethod(
      razorpayPayment.method
    ),

    status,

    gatewayResponse: razorpayPayment,

    webhookEvent: event,
    webhookEventId: eventId || null,
    webhookProcessedAt: new Date(),

    failureReason: failureReason || null,
  };

  if (status === 'paid') {
    transactionData.paidAt =
      paymentDate || new Date();

    transactionData.failedAt = null;
    transactionData.failureReason = null;
  }

  if (status === 'failed') {
    transactionData.failedAt =
      paymentDate || new Date();
  }

  // ==========================================
  // 3. VERIFY EXISTING TRANSACTION OWNERSHIP
  // ==========================================

  const verifyTransactionOwnership = (transaction) => {
    if (
      String(transaction.autopaySubscriptionId) !==
        String(subscription._id) ||
      String(transaction.razorpaySubscriptionId) !==
        String(razorpaySubscription.id)
    ) {
      throw new ApiError(
        httpStatus.CONFLICT,
        'Razorpay payment is already associated with another AutoPay transaction'
      );
    }
  };

  // ==========================================
  // 4. UPDATE EXISTING TRANSACTION ATOMICALLY
  // ==========================================

  const updateExistingTransaction = async (transaction) => {
    verifyTransactionOwnership(transaction);

    // A paid transaction must never be downgraded
    // or rewritten by a duplicate webhook.
    if (transaction.status === 'paid') {
      return {
        transaction,
        created: false,
        alreadyPaid: true,
      };
    }

    const updatedTransaction =
      await AutoPayTransaction.findOneAndUpdate(
        {
          _id: transaction._id,

          // Prevent a concurrent failed event from
          // overwriting a transaction already marked paid.
          status: {
            $ne: 'paid',
          },
        },
        {
          $set: transactionData,
        },
        {
          new: true,
          runValidators: true,
        }
      );

    if (updatedTransaction) {
      return {
        transaction: updatedTransaction,
        created: false,
        alreadyPaid:
          updatedTransaction.status === 'paid',
      };
    }

    // Another webhook may have updated the transaction.
    const latestTransaction =
      await findAutoPayTransaction(paymentId);

    if (!latestTransaction) {
      throw new Error(
        `AutoPay transaction disappeared during update: ${paymentId}`
      );
    }

    verifyTransactionOwnership(latestTransaction);

    if (latestTransaction.status === 'paid') {
      return {
        transaction: latestTransaction,
        created: false,
        alreadyPaid: true,
      };
    }

    throw new Error(
      `Could not safely update AutoPay transaction: ${paymentId}`
    );
  };

  // ==========================================
  // 5. FIND EXISTING TRANSACTION
  // ==========================================

  let transaction =
    await findAutoPayTransaction(paymentId);

  if (transaction) {
    return updateExistingTransaction(transaction);
  }

  // ==========================================
  // 6. CREATE NEW TRANSACTION
  // ==========================================

  try {
    transaction = await AutoPayTransaction.create(
      transactionData
    );

    return {
      transaction,
      created: true,
      alreadyPaid: false,
    };
  } catch (error) {
    // ==========================================
    // 7. HANDLE CONCURRENT DUPLICATE CREATION
    // ==========================================

    if (error.code !== 11000) {
      throw error;
    }

    transaction =
      await findAutoPayTransaction(paymentId);

    if (!transaction) {
      throw error;
    }

    return updateExistingTransaction(transaction);
  }
};

// ==========================================
// SALES OFFER REDEMPTION
// ==========================================

const redeemSalesOfferReservation = async (subscription) => {
  if (!subscription.salesRegistrationId || subscription.salesOfferReservationStatus !== 'reserved') {
    return false;
  }

  const claimed = await AutoPaySubscription.findOneAndUpdate(
    {
      _id: subscription._id,
      salesOfferReservationStatus: 'reserved',
    },
    {
      $set: {
        salesOfferReservationStatus: 'redeemed',
      },
    },
    { new: true }
  );

  if (!claimed) {
    const latest = await AutoPaySubscription.findById(subscription._id);

    if (latest) {
      subscription.salesOfferReservationStatus = latest.salesOfferReservationStatus;
    }

    return false;
  }

  const result = await SalesRegistration.updateOne(
    {
      _id: subscription.salesRegistrationId,
      discountReservedCount: { $gt: 0 },
    },
    {
      $inc: {
        discountReservedCount: -1,
        discountUsedCount: 1,
      },
    }
  );

  if (!result.modifiedCount) {
    await AutoPaySubscription.updateOne(
      {
        _id: subscription._id,
        salesOfferReservationStatus: 'redeemed',
      },
      {
        $set: {
          salesOfferReservationStatus: 'reserved',
        },
      }
    );

    throw new Error('Sales Registration reservation could not be redeemed. Reconciliation required.');
  }

  subscription.salesOfferReservationStatus = 'redeemed';

  return true;
};

// ==========================================
// SALES OFFER RELEASE
// ==========================================

const releaseSalesOfferReservation = async (subscription) => {
  if (!subscription.salesRegistrationId || subscription.salesOfferReservationStatus !== 'reserved') {
    return false;
  }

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
    { new: true }
  );

  if (!claimed) {
    const latest = await AutoPaySubscription.findById(subscription._id);

    if (latest) {
      subscription.salesOfferReservationStatus = latest.salesOfferReservationStatus;
    }

    return false;
  }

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

    throw new Error('Sales Registration reservation could not be released. Reconciliation required.');
  }

  subscription.salesOfferReservationStatus = 'released';

  return true;
};

// ==========================================
// FREE TRIAL PAYMENT RECORD
// ==========================================

// const createOrRecoverFreeTrialPayment = async ({
//   subscription,
//   razorpaySubscription,
//   razorpayPayment,
//   paymentDate,
//   trialStartDate,
//   trialEndDate,
//   payload,
// }) => {
//   const paymentId = razorpayPayment.id;

//   const trialValidity = Number(subscription.trialValidity);
//   const trialValidityType = subscription.trialValidityType;

//   const paymentData = {
//     userId: subscription.userId,
//     userEmail: subscription.userEmail,

//     subscriptionId:
//       subscription.nextPlanId || subscription.subscriptionPlanId,

//     planName: 'Free Trial',
//     planCode: 'FREE_TRIAL',

//     validity: trialValidity,
//     validityType: trialValidityType,

//     amount: FREE_TRIAL_AMOUNT,
//     discount: 0,
//     payableAmount: FREE_TRIAL_AMOUNT,
//     currency: subscription.currency,

//     razorpayOrderId: `autopay_${paymentId}`,
//     razorpayPaymentId: paymentId,
//     razorpaySubscriptionId: razorpaySubscription.id,
//     razorpayPlanId: razorpaySubscription.plan_id,

//     receipt: `autopay_${paymentId}`,

//     status: 'paid',
//     paymentType: 'autopay',
//     paymentGateway: 'razorpay',

//     paymentMethod: razorpayPayment.method || null,
//     autopayMethod: getPaymentMethod(razorpayPayment.method),

//     autopayStatus: 'active',
//     autopayEnabled: true,

//     verified: true,
//     verifiedAt: new Date(),

//     webhookVerified: true,
//     webhookPayload: payload,

//     subscriptionStartDate: trialStartDate,
//     subscriptionExpiryDate: trialEndDate,

//     salesRegistrationId: subscription.salesRegistrationId || null,
//     salesmanId: subscription.salesmanId || null,

//     discountType: null,
//     discountValue: 0,
//     discountAmount: 0,
//     discountApplied: false,
//     discountReservationStatus: 'none',

//     totalBillingCycles: subscription.totalBillingCycles,
//     paidBillingCycles: 0,

//     history: [
//       {
//         event: 'subscription.charged',
//         status: 'paid',
//         message: '₹1 Free Trial payment received. No paid billing cycle consumed.',
//         payload,
//       },
//     ],

//     gatewayResponse: razorpayPayment,
//   };

//   let payment = await Payment.findOne({
//     razorpayPaymentId: paymentId,
//   });

//   if (payment) {
//     if (payment.status === 'paid') {
//       if (payment.planCode !== 'FREE_TRIAL') {
//         throw new Error(
//           'Payment ID already belongs to a non-trial payment'
//         );
//       }

//       return payment;
//     }

//     const recovered = await updateExistingPayment(
//       payment,
//       paymentData
//     );

//     if (recovered) return recovered;

//     payment = await Payment.findOne({
//       razorpayPaymentId: paymentId,
//     });

//     if (payment?.status === 'paid') return payment;

//     throw new Error(
//       `Unable to recover Free Trial payment ${paymentId}`
//     );
//   }

//   try {
//     return await Payment.create(paymentData);
//   } catch (error) {
//     if (error.code !== 11000) throw error;

//     payment = await Payment.findOne({
//       razorpayPaymentId: paymentId,
//     });

//     if (!payment) throw error;

//     if (payment.status === 'paid') {
//       if (payment.planCode !== 'FREE_TRIAL') {
//         throw new Error(
//           'Payment ID already belongs to a non-trial payment'
//         );
//       }

//       return payment;
//     }

//     const recovered = await updateExistingPayment(
//       payment,
//       paymentData
//     );

//     if (recovered) return recovered;

//     payment = await Payment.findOne({
//       razorpayPaymentId: paymentId,
//     });

//     if (payment?.status === 'paid') return payment;

//     throw new Error(
//       `Unable to recover duplicate Free Trial payment ${paymentId}`
//     );
//   }
// };
const createOrRecoverFreeTrialPayment = async ({
  subscription,
  razorpaySubscription,
  razorpayPayment,
  paymentDate,
  trialStartDate,
  trialEndDate,
  payload,
}) => {
  const paymentId = razorpayPayment.id;

  const trialValidity = Number(subscription.trialValidity);
  const trialValidityType = subscription.trialValidityType;

  if (!paymentId) {
    throw new Error('Razorpay Free Trial payment ID is missing');
  }

  if (!subscription.trialPlanId && !subscription.subscriptionPlanId) {
    throw new Error('Free Trial plan reference is missing');
  }

  if (!Number.isFinite(trialValidity) || trialValidity <= 0) {
    throw new Error('Invalid Free Trial validity');
  }

  if (!trialValidityType) {
    throw new Error('Free Trial validity type is missing');
  }

  if (!trialStartDate || !trialEndDate) {
    throw new Error('Free Trial start or expiry date is missing');
  }

  const paymentData = {
    userId: subscription.userId,
    userEmail: subscription.userEmail,

    // Actual Free Trial plan, not the future paid plan.
    subscriptionId: subscription.trialPlanId || subscription.subscriptionPlanId,

    planName: 'Free Trial',
    planCode: 'FREE_TRIAL',

    validity: trialValidity,
    validityType: trialValidityType,

    amount: FREE_TRIAL_AMOUNT,
    discount: 0,
    payableAmount: FREE_TRIAL_AMOUNT,
    currency: subscription.currency || 'INR',

    razorpayOrderId: `autopay_${paymentId}`,
    razorpayPaymentId: paymentId,
    razorpaySubscriptionId: razorpaySubscription.id,
    razorpayPlanId: razorpaySubscription.plan_id,

    receipt: `autopay_${paymentId}`,

    status: 'paid',
    paymentType: 'autopay',
    paymentGateway: 'razorpay',

    paymentMethod: razorpayPayment.method || null,
    autopayMethod: getPaymentMethod(razorpayPayment.method),

    autopayStatus: 'active',
    autopayEnabled: true,

    verified: true,
    verifiedAt: paymentDate || new Date(),

    webhookVerified: true,
    webhookPayload: payload,

    subscriptionStartDate: trialStartDate,
    subscriptionExpiryDate: trialEndDate,

    salesRegistrationId: subscription.salesRegistrationId || null,
    salesmanId: subscription.salesmanId || null,

    discountType: null,
    discountValue: 0,
    discountAmount: 0,
    discountApplied: false,
    discountReservationStatus: 'none',

    totalBillingCycles: subscription.totalBillingCycles,
    paidBillingCycles: 0,

    history: [
      {
        event: 'subscription.charged',
        status: 'paid',
        message: '₹1 Free Trial payment received. No paid billing cycle consumed.',
        payload,
      },
    ],

    gatewayResponse: razorpayPayment,
  };

  // Check whether this Razorpay payment was already recorded.
  let payment = await Payment.findOne({
    razorpayPaymentId: paymentId,
  });

  if (payment) {
    if (payment.status === 'paid') {
      if (payment.planCode !== 'FREE_TRIAL') {
        throw new Error('Payment ID already belongs to a non-trial payment');
      }

      return payment;
    }

    const recovered = await updateExistingPayment(payment, paymentData);

    if (recovered) return recovered;

    payment = await Payment.findOne({
      razorpayPaymentId: paymentId,
    });

    if (payment?.status === 'paid') {
      if (payment.planCode !== 'FREE_TRIAL') {
        throw new Error('Payment ID already belongs to a non-trial payment');
      }

      return payment;
    }

    throw new Error(`Unable to recover Free Trial payment ${paymentId}`);
  }

  // Create new Free Trial payment.
  try {
    return await Payment.create(paymentData);
  } catch (error) {
    // Handle duplicate webhook/payment creation.
    if (error.code !== 11000) {
      throw error;
    }

    payment = await Payment.findOne({
      razorpayPaymentId: paymentId,
    });

    if (!payment) {
      throw error;
    }

    if (payment.status === 'paid') {
      if (payment.planCode !== 'FREE_TRIAL') {
        throw new Error('Payment ID already belongs to a non-trial payment');
      }

      return payment;
    }

    const recovered = await updateExistingPayment(payment, paymentData);

    if (recovered) return recovered;

    payment = await Payment.findOne({
      razorpayPaymentId: paymentId,
    });

    if (payment?.status === 'paid') {
      if (payment.planCode !== 'FREE_TRIAL') {
        throw new Error('Payment ID already belongs to a non-trial payment');
      }

      return payment;
    }

    throw new Error(`Unable to recover duplicate Free Trial payment ${paymentId}`);
  }
};
// ==========================================
// ACTIVATE FREE TRIAL
// ==========================================

const activateFreeTrial = async ({ subscription, razorpaySubscription, razorpayPayment, event, eventId, payload }) => {
  const paidAmount = validateFreeTrialPayment(subscription, razorpaySubscription, razorpayPayment);

  const paymentDate = getRazorpayDate(razorpayPayment.created_at);

  if (subscription.trialPaymentId && subscription.trialPaymentId !== razorpayPayment.id) {
    throw new ApiError(httpStatus.CONFLICT, 'A different payment has already activated this Free Trial');
  }

  const trialStartDate =
    subscription.trialStartDate && subscription.trialStatus === 'active' ? subscription.trialStartDate : paymentDate;

  const trialEndDate = addValidity(trialStartDate, subscription.trialValidity, subscription.trialValidityType);

  const payment = await createOrRecoverFreeTrialPayment({
    subscription,
    razorpaySubscription,
    razorpayPayment,
    paymentDate,
    trialStartDate,
    trialEndDate,
    payload,
  });

  // Consume the customer's lifetime Free Trial only after:
  // 1. Razorpay payment signature was verified by the controller.
  // 2. The payment amount/currency/subscription were validated above.
  // 3. The paid trial Payment record was created or recovered.
  //
  // This operation is idempotent for duplicate Razorpay webhooks.
  const trialClaimConfirmed = await confirmFreeTrialClaim(subscription.userId, subscription._id);

  if (!trialClaimConfirmed) {
    const trialOwner = await User.findById(subscription.userId).select('freeTrialUsed freeTrialSubscriptionId').lean();

    const sameTrialAlreadyConfirmed =
      trialOwner &&
      trialOwner.freeTrialUsed === true &&
      String(trialOwner.freeTrialSubscriptionId) === String(subscription._id);

    if (!sameTrialAlreadyConfirmed) {
      throw new ApiError(
        httpStatus.CONFLICT,
        'Free Trial reservation does not belong to this subscription. Manual reconciliation is required.'
      );
    }
  }

  const latest = await AutoPaySubscription.findById(subscription._id);

  if (!latest) {
    throw new Error('AutoPay subscription not found during trial activation');
  }

  if (latest.trialPaymentId && latest.trialPaymentId !== razorpayPayment.id) {
    throw new ApiError(httpStatus.CONFLICT, 'A different payment has already activated this Free Trial');
  }

  latest.trialPaymentId = razorpayPayment.id;
  latest.trialStatus = 'active';

  latest.status = 'active';
  latest.mandateStatus = 'authorized';

  latest.trialStartDate = trialStartDate;
  latest.trialEndDate = trialEndDate;

  latest.billingStartsAt = trialEndDate;
  latest.nextBillingDate = trialEndDate;

  latest.lastPaymentDate = paymentDate;
  latest.lastPaymentAmount = paidAmount;
  latest.lastPaymentStatus = 'paid';

  latest.razorpayPaymentId = razorpayPayment.id;

  latest.currentBillingCycle = Number(latest.currentBillingCycle || 0);

  latest.paidBillingCycles = Number(latest.paidBillingCycles || 0);

  latest.discountCyclesConsumed = Number(latest.discountCyclesConsumed || 0);

  updateWebhookInfo(latest, event, eventId, payload);

  addHistory(latest, event, 'success', 'Free Trial activated after successful ₹1 payment', {
    paymentId: razorpayPayment.id,
    amount: paidAmount,
    trialStartDate,
    trialEndDate,
    billingStartsAt: trialEndDate,
  });

  await latest.save();

  await User.findByIdAndUpdate(latest.userId, {
    $set: {
      subscriptionStatus: 'active',
      subscriptionExpiryDate: trialEndDate,
    },
  });

  return {
    success: true,
    isFreeTrial: true,
    payment,
    billingCycle: 0,
    newlyAllocated: false,
    trialStartDate,
    trialEndDate,
    billingStartsAt: trialEndDate,
  };
};

// ==========================================
// ATOMIC PAID BILLING CYCLE ALLOCATION
// ==========================================


const allocateBillingCycle = async (
  subscription,
  paymentId,
  paidAmount,
  paymentDate,
  event,
  eventId,
  payload
) => {
  if (!paymentId) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Razorpay payment ID is required'
    );
  }

  const amount = Number(paidAmount);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid AutoPay payment amount'
    );
  }

  if (!paymentDate || Number.isNaN(new Date(paymentDate).getTime())) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Valid payment date is required'
    );
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await AutoPaySubscription.findById(
      subscription._id
    );

    if (!current) {
      throw new ApiError(
        httpStatus.NOT_FOUND,
        'AutoPay subscription not found'
      );
    }

    // ==========================================
    // 1. DUPLICATE PAYMENT CHECK
    // ==========================================

    const existingAllocation = (
      current.processedRazorpayPayments || []
    ).find((item) => item.paymentId === paymentId);

    if (existingAllocation) {
      return {
        allocation: existingAllocation,
        subscription: current,
        newlyAllocated: false,
      };
    }

    // Payment ID exists without its ledger entry.
    // Do not allocate another billing cycle.
    if (
      (current.processedRazorpayPaymentIds || []).includes(
        paymentId
      )
    ) {
      throw new Error(
        `Payment ${paymentId} is already marked processed but has no billing ledger. Manual reconciliation required.`
      );
    }

    // ==========================================
    // 2. VALIDATE BILLING CYCLE
    // ==========================================

    const currentCycle = Number(
      current.currentBillingCycle || 0
    );

    const currentDiscountConsumed = Number(
      current.discountCyclesConsumed || 0
    );

    const totalCycles = Number(
      current.totalBillingCycles || 0
    );

    if (
      !Number.isInteger(currentCycle) ||
      currentCycle < 0
    ) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'Invalid current billing cycle'
      );
    }

    if (
      !Number.isInteger(totalCycles) ||
      totalCycles <= 0
    ) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'Invalid total billing cycle limit'
      );
    }

    if (currentCycle >= totalCycles) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'AutoPay subscription has reached its billing cycle limit'
      );
    }

    // ==========================================
    // 3. DETERMINE DISCOUNT PHASE
    // ==========================================

    const isDiscounted = isDiscountCycleAvailable(current);

    const expectedAmount = Number(
      getExpectedPaymentAmount(current, isDiscounted)
    );

    if (!Number.isFinite(expectedAmount)) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'Unable to determine expected AutoPay amount'
      );
    }

    // Compare in paise to avoid floating-point differences.
    if (
      Math.round(amount * 100) !==
      Math.round(expectedAmount * 100)
    ) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'Payment amount does not match the current billing cycle phase'
      );
    }

    // ==========================================
    // 4. PREPARE NEXT BILLING CYCLE
    // ==========================================

    const nextCycle = currentCycle + 1;

    const nextDiscountConsumed =
      currentDiscountConsumed + (isDiscounted ? 1 : 0);

    const processedAt = new Date();

    // ==========================================
    // 5. ATOMIC BILLING CYCLE ALLOCATION
    // ==========================================

    const updated = await AutoPaySubscription.findOneAndUpdate(
      {
        _id: current._id,

        processedRazorpayPaymentIds: {
          $ne: paymentId,
        },

        'processedRazorpayPayments.paymentId': {
          $ne: paymentId,
        },

        // Compare counters atomically.
        // $ifNull also handles older records with missing fields.
        $expr: {
          $and: [
            {
              $eq: [
                { $ifNull: ['$currentBillingCycle', 0] },
                currentCycle,
              ],
            },
            {
              $eq: [
                { $ifNull: ['$discountCyclesConsumed', 0] },
                currentDiscountConsumed,
              ],
            },
            {
              $eq: [
                { $ifNull: ['$totalBillingCycles', 0] },
                totalCycles,
              ],
            },
            {
              $lt: [
                { $ifNull: ['$currentBillingCycle', 0] },
                { $ifNull: ['$totalBillingCycles', 0] },
              ],
            },
          ],
        },
      },
      [
        {
          $set: {
            currentBillingCycle: nextCycle,

            paidBillingCycles: {
              $add: [
                { $ifNull: ['$paidBillingCycles', 0] },
                1,
              ],
            },

            totalPaid: {
              $add: [
                { $ifNull: ['$totalPaid', 0] },
                amount,
              ],
            },

            totalSuccessfulPayments: {
              $add: [
                { $ifNull: ['$totalSuccessfulPayments', 0] },
                1,
              ],
            },

            discountCyclesConsumed: nextDiscountConsumed,

            processedRazorpayPaymentIds: {
              $concatArrays: [
                {
                  $ifNull: [
                    '$processedRazorpayPaymentIds',
                    [],
                  ],
                },
                [
                  { $literal: paymentId },
                ],
              ],
            },

            processedRazorpayPayments: {
              $concatArrays: [
                {
                  $ifNull: [
                    '$processedRazorpayPayments',
                    [],
                  ],
                },
                [
                  {
                    paymentId: {
                      $literal: paymentId,
                    },
                    billingCycle: {
                      $literal: nextCycle,
                    },
                    discountApplied: {
                      $literal: isDiscounted,
                    },
                    amount: {
                      $literal: amount,
                    },
                    processedAt: {
                      $literal: processedAt,
                    },
                  },
                ],
              ],
            },

            status: 'active',
            mandateStatus: 'authorized',

            razorpayPaymentId: {
              $literal: paymentId,
            },

            lastPaymentDate: {
              $literal: paymentDate,
            },

            lastPaymentAmount: {
              $literal: amount,
            },

            lastPaymentStatus: 'paid',

            lastWebhookEvent: {
              $literal: event,
            },

            lastWebhookEventId: {
              $literal: eventId || null,
            },

            lastWebhookAt: {
              $literal: processedAt,
            },

            gatewayResponse: {
              $literal: payload,
            },
          },
        },
      ],
      {
        new: true,
      }
    );

    // ==========================================
    // 6. HANDLE CONCURRENT WEBHOOK DELIVERY
    // ==========================================

    if (!updated) {
      // Another webhook may have allocated this payment.
      // The next iteration checks the ledger again.
      continue;
    }

    // ==========================================
    // 7. GET SAVED ALLOCATION
    // ==========================================

    const allocation = (
      updated.processedRazorpayPayments || []
    ).find((item) => item.paymentId === paymentId);

    if (!allocation) {
      throw new Error(
        `Billing-cycle allocation missing for payment ${paymentId}`
      );
    }

    return {
      allocation,
      subscription: updated,
      newlyAllocated: true,
    };
  }

  // ==========================================
  // 8. FINAL DUPLICATE RECONCILIATION
  // ==========================================

  const latest = await AutoPaySubscription.findById(
    subscription._id
  );

  const existingAllocation = (
    latest?.processedRazorpayPayments || []
  ).find((item) => item.paymentId === paymentId);

  if (existingAllocation) {
    return {
      allocation: existingAllocation,
      subscription: latest,
      newlyAllocated: false,
    };
  }

  if (
    (latest?.processedRazorpayPaymentIds || []).includes(
      paymentId
    )
  ) {
    throw new Error(
      `Payment ${paymentId} is marked processed but its billing ledger is missing. Manual reconciliation required.`
    );
  }

  throw new Error(
    `Could not allocate billing cycle for payment ${paymentId} after multiple attempts`
  );
};


// ==========================================
// CREATE / RECOVER NORMAL PAYMENT
// ==========================================

const createOrRecoverPayment = async ({
  subscription,
  razorpaySubscription,
  razorpayPayment,
  paymentDate,
  payload,
  allocation,
}) => {
  const paymentId = razorpayPayment?.id;

  if (!paymentId) {
    throw new Error('Razorpay payment ID is missing');
  }

  if (!razorpaySubscription?.id) {
    throw new Error('Razorpay subscription ID is missing');
  }

  if (!allocation || !allocation.billingCycle) {
    throw new Error('AutoPay billing cycle allocation is missing');
  }

  const paidAmount = Number(razorpayPayment.amount) / 100;

  if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
    throw new Error('Invalid AutoPay payment amount');
  }

  const validPaymentDate = paymentDate ? new Date(paymentDate) : new Date();

  if (Number.isNaN(validPaymentDate.getTime())) {
    throw new Error('Invalid AutoPay payment date');
  }

  const isDiscountedCycle = Boolean(allocation.discountApplied);

  const regularAmount = Number(subscription.regularAmount);

  if (!Number.isFinite(regularAmount) || regularAmount <= 0) {
    throw new Error('Invalid regular subscription amount');
  }

  const discountAmount = isDiscountedCycle ? Math.max(0, regularAmount - paidAmount) : 0;

  if (paidAmount > regularAmount) {
    throw new Error('Paid amount cannot exceed regular subscription amount');
  }

  const paidPlanId = subscription.nextPlanId || subscription.subscriptionPlanId;

  if (!paidPlanId) {
    throw new Error('Paid subscription plan reference is missing');
  }

  const paidPlanName = subscription.nextPlanName || subscription.planName;

  const paidPlanCode = subscription.nextPlanCode || subscription.planCode || paidPlanName;

  const paidValidity = subscription.nextPlanValidity || subscription.validity;

  const paidValidityType = subscription.nextPlanValidityType || subscription.validityType;

  if (!Number.isFinite(Number(paidValidity)) || Number(paidValidity) <= 0 || !paidValidityType) {
    throw new Error('Paid subscription validity is missing or invalid');
  }

  const expiryDate = addValidity(validPaymentDate, paidValidity, paidValidityType);

  if (!expiryDate || Number.isNaN(new Date(expiryDate).getTime())) {
    throw new Error('Unable to calculate subscription expiry date');
  }

  const paymentData = {
    userId: subscription.userId,
    userEmail: subscription.userEmail,

    subscriptionId: paidPlanId,

    planName: paidPlanName,
    planCode: paidPlanCode,

    validity: paidValidity,
    validityType: paidValidityType,

    amount: regularAmount,
    discount: discountAmount,
    payableAmount: paidAmount,
    currency: subscription.currency || 'INR',

    razorpayOrderId: `autopay_${paymentId}`,
    razorpayPaymentId: paymentId,
    razorpaySubscriptionId: razorpaySubscription.id,
    razorpayPlanId: razorpaySubscription.plan_id,

    receipt: `autopay_${paymentId}`,

    status: 'paid',
    paymentType: 'autopay',
    paymentGateway: 'razorpay',

    paymentMethod: razorpayPayment.method || null,
    autopayMethod: getPaymentMethod(razorpayPayment.method),

    autopayStatus: 'active',
    autopayEnabled: true,

    verified: true,
    verifiedAt: validPaymentDate,

    webhookVerified: true,
    webhookPayload: payload,

    subscriptionStartDate: validPaymentDate,
    subscriptionExpiryDate: expiryDate,

    salesRegistrationId: subscription.salesRegistrationId || null,
    salesmanId: subscription.salesmanId || null,

    discountType: isDiscountedCycle ? subscription.discountType : null,

    discountValue: isDiscountedCycle ? subscription.discountValue : 0,

    discountAmount,

    discountReservationStatus: isDiscountedCycle ? 'consumed' : 'none',

    discountApplied: isDiscountedCycle,

    totalBillingCycles: subscription.totalBillingCycles,
    paidBillingCycles: allocation.billingCycle,

    history: [
      {
        event: 'subscription.charged',
        status: 'paid',
        message: `AutoPay payment received for billing cycle ${allocation.billingCycle}`,
        payload,
      },
    ],

    gatewayResponse: razorpayPayment,
  };

  // Verify ownership before recovering an existing payment.
  const validateExistingPaymentOwnership = (existingPayment) => {
    if (!existingPayment) return;

    if (
      existingPayment.paymentType !== 'autopay' ||
      String(existingPayment.razorpaySubscriptionId || '') !== String(razorpaySubscription.id) ||
      String(existingPayment.userId) !== String(subscription.userId)
    ) {
      throw new Error('Razorpay payment ID already belongs to another payment or user');
    }
  };

  // ==========================================
  // 1. CHECK EXISTING PAYMENT
  // ==========================================

  let payment = await Payment.findOne({
    razorpayPaymentId: paymentId,
  });

  if (payment) {
    validateExistingPaymentOwnership(payment);

    if (payment.status === 'paid') {
      return payment;
    }

    const recovered = await updateExistingPayment(payment, paymentData);

    if (recovered) {
      validateExistingPaymentOwnership(recovered);
      return recovered;
    }

    payment = await Payment.findOne({
      razorpayPaymentId: paymentId,
    });

    if (payment) {
      validateExistingPaymentOwnership(payment);

      if (payment.status === 'paid') {
        return payment;
      }
    }

    throw new Error(`Unable to recover payment ${paymentId}`);
  }

  // ==========================================
  // 2. CREATE NEW PAYMENT
  // ==========================================

  try {
    return await Payment.create(paymentData);
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    // ==========================================
    // 3. HANDLE DUPLICATE PAYMENT CREATION
    // ==========================================

    payment = await Payment.findOne({
      razorpayPaymentId: paymentId,
    });

    if (!payment) {
      throw error;
    }

    validateExistingPaymentOwnership(payment);

    if (payment.status === 'paid') {
      return payment;
    }

    const recovered = await updateExistingPayment(payment, paymentData);

    if (recovered) {
      validateExistingPaymentOwnership(recovered);
      return recovered;
    }

    payment = await Payment.findOne({
      razorpayPaymentId: paymentId,
    });

    if (payment) {
      validateExistingPaymentOwnership(payment);

      if (payment.status === 'paid') {
        return payment;
      }
    }

    throw new Error(`Unable to recover duplicate payment ${paymentId}`);
  }
};

// ==========================================
// 1. SUBSCRIPTION AUTHENTICATED
// ==========================================

const handleSubscriptionAuthenticated = async (razorpaySubscription, event, eventId, payload) => {
  // ==========================================
  // 1. FIND AUTOPAY SUBSCRIPTION
  // ==========================================

  const subscription = await getAutoPaySubscription(razorpaySubscription.id);

  if (!subscription) {
    return {
      ignored: true,
      message: 'AutoPay subscription not found',
    };
  }

  // ==========================================
  // 2. PREVENT INVALID STATUS TRANSITION
  // ==========================================

  if (['cancelled', 'completed', 'expired'].includes(subscription.status)) {
    return {
      success: true,
      alreadyFinalized: true,
      status: subscription.status,
    };
  }

  // ==========================================
  // 3. UPDATE MANDATE STATUS
  // ==========================================

  subscription.status = 'authenticated';
  subscription.mandateStatus = 'authorized';

  subscription.razorpayShortUrl = razorpaySubscription.short_url || subscription.razorpayShortUrl;

  // ==========================================
  // 4. UPDATE WEBHOOK INFORMATION
  // ==========================================

  updateWebhookInfo(subscription, event, eventId, payload);

  addHistory(subscription, event, 'success', 'AutoPay mandate authenticated', {
    razorpaySubscriptionId: razorpaySubscription.id,
    shortUrl: razorpaySubscription.short_url || null,
  });

  await subscription.save();

  // ==========================================
  // 5. DO NOT ACTIVATE USER ACCESS
  // ==========================================

  /*
   * Authentication only confirms the mandate.
   * User access is activated after successful payment.
   */

  return {
    success: true,
    message: 'AutoPay mandate authenticated successfully',
    subscriptionId: subscription._id,
    status: subscription.status,
    mandateStatus: subscription.mandateStatus,
  };
};

// ==========================================
// 2. SUBSCRIPTION ACTIVATED
// ==========================================

const handleSubscriptionActivated = async (razorpaySubscription, event, eventId, payload) => {
  // ==========================================
  // 1. FIND AUTOPAY SUBSCRIPTION
  // ==========================================

  const subscription = await getAutoPaySubscription(razorpaySubscription.id);

  if (!subscription) {
    return {
      ignored: true,
      message: 'AutoPay subscription not found',
    };
  }

  // ==========================================
  // 2. PREVENT INVALID STATUS TRANSITION
  // ==========================================

  if (['cancelled', 'completed', 'expired'].includes(subscription.status)) {
    return {
      success: true,
      alreadyFinalized: true,
      status: subscription.status,
    };
  }

  // ==========================================
  // 3. UPDATE AUTOPAY STATUS
  // ==========================================

  subscription.status = 'active';
  subscription.mandateStatus = 'authorized';

  subscription.startDate = razorpaySubscription.start_at
    ? getRazorpayDate(razorpaySubscription.start_at)
    : subscription.startDate || new Date();

  // ==========================================
  // 4. HANDLE FREE TRIAL SCHEDULING
  // ==========================================

  if (subscription.isFreeTrial) {
    if (['none', null, undefined].includes(subscription.trialStatus)) {
      subscription.trialStatus = 'scheduled';
    }
  }

  // ==========================================
  // 5. UPDATE NEXT BILLING DATE
  // ==========================================

  if (!subscription.isFreeTrial) {
    subscription.nextBillingDate = razorpaySubscription.current_end
      ? getRazorpayDate(razorpaySubscription.current_end)
      : subscription.nextBillingDate;
  }

  // ==========================================
  // 6. UPDATE RAZORPAY SUBSCRIPTION HISTORY
  // ==========================================

  subscription.razorpaySubscriptionHistory = subscription.razorpaySubscriptionHistory || [];

  const historyExists = subscription.razorpaySubscriptionHistory.some(
    (item) => item.razorpaySubscriptionId === razorpaySubscription.id && item.status === 'active'
  );

  if (!historyExists) {
    const discounted = isDiscountCycleAvailable(subscription);

    subscription.razorpaySubscriptionHistory.push({
      razorpayPlanId: razorpaySubscription.plan_id,
      razorpaySubscriptionId: razorpaySubscription.id,
      phase: discounted ? 'discounted' : 'regular',
      amount: discounted ? subscription.discountedAmount : subscription.regularAmount,
      status: 'active',
      shortUrl: razorpaySubscription.short_url,
      activatedAt: new Date(),
    });
  }

  // ==========================================
  // 7. UPDATE WEBHOOK INFORMATION
  // ==========================================

  updateWebhookInfo(subscription, event, eventId, payload);

  addHistory(
    subscription,
    event,
    'success',
    subscription.isFreeTrial
      ? 'Free Trial mandate activated. Waiting for successful ₹1 payment to activate trial access.'
      : 'AutoPay mandate activated. Waiting for successful payment to activate subscription access.',
    {
      razorpaySubscriptionId: razorpaySubscription.id,
      razorpayPlanId: razorpaySubscription.plan_id,
    }
  );

  await subscription.save();

  // ==========================================
  // 8. DO NOT ACTIVATE USER ACCESS HERE
  // ==========================================

  /*
   * User.subscriptionStatus is intentionally not changed here.
   * Actual access is activated by:
   * - activateFreeTrial() after successful ₹1 payment
   * - handleSubscriptionCharged() after successful paid payment
   */

  return {
    success: true,
    message: 'AutoPay subscription activated successfully',
    subscriptionId: subscription._id,
    status: subscription.status,
    mandateStatus: subscription.mandateStatus,
    isFreeTrial: subscription.isFreeTrial,
  };
};

// ==========================================
// 3. SUBSCRIPTION RESUMED
// ==========================================

const handleSubscriptionResumed = async (razorpaySubscription, event, eventId, payload) => {
  // ==========================================
  // 1. FIND AUTOPAY SUBSCRIPTION
  // ==========================================

  const subscription = await getAutoPaySubscription(razorpaySubscription.id);

  if (!subscription) {
    return {
      ignored: true,
      message: 'AutoPay subscription not found',
    };
  }

  // ==========================================
  // 2. PREVENT INVALID STATUS TRANSITION
  // ==========================================

  if (['cancelled', 'completed', 'expired'].includes(subscription.status)) {
    return {
      success: true,
      alreadyFinalized: true,
      status: subscription.status,
    };
  }

  // ==========================================
  // 3. UPDATE AUTOPAY STATUS
  // ==========================================

  subscription.status = 'active';
  subscription.mandateStatus = 'authorized';

  // ==========================================
  // 4. UPDATE WEBHOOK INFORMATION
  // ==========================================

  updateWebhookInfo(subscription, event, eventId, payload);

  addHistory(
    subscription,
    event,
    'success',
    'AutoPay mandate resumed. Waiting for the next successful payment if access has expired.',
    {
      razorpaySubscriptionId: razorpaySubscription.id,
    }
  );

  await subscription.save();

  // ==========================================
  // 5. DO NOT AUTOMATICALLY RESTORE USER ACCESS
  // ==========================================

  /*
   * User access is controlled by successful payment events.
   * handleSubscriptionCharged() activates access after payment.
   */

  return {
    success: true,
    message: 'AutoPay subscription resumed successfully',
    subscriptionId: subscription._id,
    status: subscription.status,
    mandateStatus: subscription.mandateStatus,
  };
};

// ==========================================
// 4. SUBSCRIPTION CHARGED
// ==========================================


const handleSubscriptionCharged = async (
  razorpaySubscription,
  razorpayPayment,
  event,
  eventId,
  payload
) => {
  if (!razorpayPayment?.id) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Razorpay payment details missing'
    );
  }

  // ==========================================
  // 1. FIND AUTOPAY SUBSCRIPTION
  // ==========================================

  const subscription = await getAutoPaySubscription(
    razorpaySubscription.id
  );

  if (!subscription) {
    return {
      ignored: true,
      message: 'AutoPay subscription not found',
    };
  }

  const paymentId = razorpayPayment.id;

  // ==========================================
  // 2. CHECK EXISTING PAYMENT
  // ==========================================

  const existingPayment = await Payment.findOne({
    razorpayPaymentId: paymentId,
  });

  if (
    existingPayment &&
    String(existingPayment.razorpaySubscriptionId) !==
      String(razorpaySubscription.id)
  ) {
    throw new ApiError(
      httpStatus.CONFLICT,
      'Razorpay payment is already associated with another subscription'
    );
  }

  const paymentDate = getRazorpayDate(
    razorpayPayment.created_at
  );

  // ==========================================
  // 3. DETECT FREE TRIAL PAYMENT
  // ==========================================

  const isAlreadyRecordedTrial =
    existingPayment &&
    existingPayment.status === 'paid' &&
    existingPayment.planCode === 'FREE_TRIAL';

  const isFirstTrialPayment =
    subscription.isFreeTrial === true &&
    !subscription.trialPaymentId &&
    ['scheduled', 'active'].includes(subscription.trialStatus) &&
    Number(razorpayPayment.amount) === FREE_TRIAL_AMOUNT_PAISE;

  if (isAlreadyRecordedTrial || isFirstTrialPayment) {
    return activateFreeTrial({
      subscription,
      razorpaySubscription,
      razorpayPayment,
      event,
      eventId,
      payload,
    });
  }

  // ==========================================
  // 4. CHECK EXISTING BILLING-CYCLE ALLOCATION
  // ==========================================

  const existingAllocation = (
    subscription.processedRazorpayPayments || []
  ).find((item) => item.paymentId === paymentId);

  let paidAmount;

  if (existingAllocation) {
    // Reuse previous allocation during webhook retry.
    paidAmount = Number(existingAllocation.amount);
  } else {
    const expectedDiscounted =
      isDiscountCycleAvailable(subscription);

    paidAmount = validateAutoPayPayment(
      subscription,
      razorpaySubscription,
      razorpayPayment,
      expectedDiscounted
    );
  }

  // ==========================================
  // 5. ALLOCATE BILLING CYCLE
  // ==========================================

  const {
    allocation,
    subscription: updatedSubscription,
    newlyAllocated,
  } = await allocateBillingCycle(
    subscription,
    paymentId,
    paidAmount,
    paymentDate,
    event,
    eventId,
    payload
  );

  // ==========================================
  // 6. CREATE / UPDATE AUTOPAY TRANSACTION
  // ==========================================

  const transactionResult =
    await createOrUpdateAutoPayTransaction({
      subscription: updatedSubscription,
      razorpaySubscription,
      razorpayPayment,
      billingCycleNumber: allocation.billingCycle,
      isDiscountedCycle: allocation.discountApplied,
      status: 'paid',
      paymentDate,
      event,
      eventId,
      payload,
    });

  // ==========================================
  // 7. CREATE / RECOVER PAYMENT RECORD
  // ==========================================

  const payment = await createOrRecoverPayment({
    subscription: updatedSubscription,
    razorpaySubscription,
    razorpayPayment,
    paymentDate,
    payload,
    allocation,
  });

  // ==========================================
  // 8. COMPLETE FREE TRIAL TRANSITION
  // ==========================================

  if (updatedSubscription.isFreeTrial) {
    updatedSubscription.trialStatus = 'completed';

    updatedSubscription.trialCompletedAt =
      updatedSubscription.trialCompletedAt ||
      updatedSubscription.billingStartsAt ||
      paymentDate;

    updatedSubscription.trialTransitionCompleted = true;
  }

  // ==========================================
  // 9. UPDATE BILLING PHASE
  // ==========================================

  updatedSubscription.billingPhase =
    Number(updatedSubscription.discountCyclesConsumed || 0) <
    Number(updatedSubscription.discountDurationCycles || 0)
      ? 'discounted'
      : 'regular';

  // ==========================================
  // 10. UPDATE EXPIRY AND NEXT BILLING DATE
  // ==========================================

  const expiryDate = payment.subscriptionExpiryDate;

  if (expiryDate) {
    updatedSubscription.expiryDate = expiryDate;
  }

  updatedSubscription.nextBillingDate =
    razorpaySubscription.current_end
      ? getRazorpayDate(razorpaySubscription.current_end)
      : expiryDate || updatedSubscription.nextBillingDate;

  updateWebhookInfo(
    updatedSubscription,
    event,
    eventId,
    payload
  );

  await updatedSubscription.save();

  // ==========================================
  // 11. REDEEM SALES REGISTRATION OFFER
  // ==========================================

  // Use allocation.discountApplied because it represents
  // the actual billing cycle paid, even if billingPhase
  // has already changed to regular.

  if (
    updatedSubscription.salesRegistrationId &&
    updatedSubscription.salesOfferReservationStatus === 'reserved' &&
    allocation.discountApplied === true
  ) {
    // await autoPayService.redeemSalesOfferReservation(
    //   updatedSubscription._id
    // );
    await redeemSalesOfferReservation(updatedSubscription);
  }

  // ==========================================
  // 12. UPDATE USER SUBSCRIPTION
  // ==========================================

  const userUpdate = {
    subscriptionStatus: 'active',
  };

  if (expiryDate) {
    userUpdate.subscriptionExpiryDate = expiryDate;
  }

  await User.findByIdAndUpdate(
    updatedSubscription.userId,
    {
      $set: userUpdate,
    }
  );

  // ==========================================
  // 13. SCHEDULE REGULAR PRICE AFTER DISCOUNT
  // ==========================================

  if (
    Number(updatedSubscription.discountDurationCycles || 0) > 0 &&
    Number(updatedSubscription.discountCyclesConsumed || 0) >=
      Number(updatedSubscription.discountDurationCycles || 0) &&
    updatedSubscription.discountTransitionScheduled !== true
  ) {
    await scheduleFullPriceAfterDiscount(
      razorpaySubscription.id,
      updatedSubscription.discountCyclesConsumed
    );
  }

  // ==========================================
  // 14. RESPONSE
  // ==========================================

  return {
    success: true,
    isFreeTrial: false,
    payment,
    transaction: transactionResult.transaction,
    billingCycle: allocation.billingCycle,
    newlyAllocated,
  };
};


// ==========================================
// 5. PAYMENT FAILED
// ==========================================

// const handlePaymentFailed = async (razorpaySubscription, razorpayPayment, event, eventId, payload) => {
//   if (!razorpayPayment?.id) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Failed payment details missing');
//   }

//   // ==========================================
//   // 1. FIND AUTOPAY SUBSCRIPTION
//   // ==========================================

//   const subscription = await getAutoPaySubscription(razorpaySubscription.id);

//   if (!subscription) {
//     return {
//       ignored: true,
//       message: 'AutoPay subscription not found',
//     };
//   }

//   const paymentId = razorpayPayment.id;

//   // ==========================================
//   // 2. CHECK EXISTING TRANSACTION
//   // ==========================================

//   const existingTransaction = await findAutoPayTransaction(paymentId);

//   if (existingTransaction && existingTransaction.razorpaySubscriptionId !== razorpaySubscription.id) {
//     throw new ApiError(httpStatus.CONFLICT, 'Payment belongs to another AutoPay subscription');
//   }

//   if (existingTransaction?.status === 'paid') {
//     return {
//       success: true,
//       alreadyPaid: true,
//       transaction: existingTransaction,
//     };
//   }

//   // ==========================================
//   // 3. CHECK EXISTING PAYMENT
//   // ==========================================

//   const existingPayment = await Payment.findOne({
//     razorpayPaymentId: paymentId,
//   });

//   if (existingPayment && String(existingPayment.razorpaySubscriptionId) !== String(razorpaySubscription.id)) {
//     throw new ApiError(httpStatus.CONFLICT, 'Payment is already associated with another subscription');
//   }

//   if (existingPayment?.status === 'paid') {
//     return {
//       success: true,
//       alreadyPaid: true,
//       payment: existingPayment,
//     };
//   }

//   // ==========================================
//   // 4. PAYMENT DETAILS
//   // ==========================================

//   const paymentDate = getRazorpayDate(razorpayPayment.created_at);

//   const failureReason = razorpayPayment.error_description || razorpayPayment.error_reason || 'AutoPay payment failed';

//   // ==========================================
//   // 5. HANDLE FAILED FREE TRIAL PAYMENT
//   // ==========================================

//   const isFailedTrialCharge =
//     subscription.isFreeTrial === true &&
//     !subscription.trialPaymentId &&
//     ['scheduled', 'active'].includes(subscription.trialStatus) &&
//     Number(razorpayPayment.amount) === FREE_TRIAL_AMOUNT_PAISE;

//   if (isFailedTrialCharge) {
//     subscription.lastPaymentDate = paymentDate;

//     subscription.lastPaymentAmount = Number(razorpayPayment.amount) / 100;

//     subscription.lastPaymentStatus = 'failed';

//     updateWebhookInfo(subscription, event, eventId, payload);

//     addHistory(subscription, event, 'failed', '₹1 Free Trial payment failed. No paid billing cycle was consumed.', {
//       paymentId,
//       failureReason,
//     });

//     await subscription.save();

//     return {
//       success: true,
//       isFreeTrial: true,
//       failed: true,
//       billingCycle: 0,
//       message: 'Free Trial payment failed',
//     };
//   }

//   // ==========================================
//   // 6. DETERMINE NEXT BILLING CYCLE
//   // ==========================================

//   /*
//    * Failed payments do not increment currentBillingCycle.
//    * The next successful payment will consume this cycle.
//    */

//   const currentCycle = Number(subscription.currentBillingCycle || 0) + 1;

//   const isDiscounted = isDiscountCycleAvailable(subscription);

//   const failedAmount = Number(razorpayPayment.amount || 0) / 100;

//   // ==========================================
//   // 7. CREATE / UPDATE AUTOPAY TRANSACTION
//   // ==========================================

//   const transactionResult = await createOrUpdateAutoPayTransaction({
//     subscription,
//     razorpaySubscription,
//     razorpayPayment,
//     billingCycleNumber: currentCycle,
//     isDiscountedCycle: isDiscounted,
//     status: 'failed',
//     paymentDate,
//     event,
//     eventId,
//     payload,
//     failureReason,
//   });

//   if (transactionResult.alreadyPaid) {
//     return {
//       success: true,
//       alreadyPaid: true,
//       transaction: transactionResult.transaction,
//     };
//   }

//   // ==========================================
//   // 8. PREPARE FAILED PAYMENT RECORD
//   // ==========================================

//   const paymentData = {
//     userId: subscription.userId,
//     userEmail: subscription.userEmail,

//     subscriptionId: subscription.nextPlanId || subscription.subscriptionPlanId,

//     planName: subscription.nextPlanName || subscription.planName,

//     planCode: subscription.nextPlanCode || subscription.planCode || subscription.nextPlanName || subscription.planName,

//     validity: subscription.nextPlanValidity || subscription.validity,

//     validityType: subscription.nextPlanValidityType || subscription.validityType,

//     amount: subscription.regularAmount,
//     discount: 0,
//     payableAmount: failedAmount,
//     currency: subscription.currency,

//     razorpayOrderId: `autopay_${paymentId}`,
//     razorpayPaymentId: paymentId,
//     razorpaySubscriptionId: razorpaySubscription.id,
//     razorpayPlanId: razorpaySubscription.plan_id,

//     receipt: `autopay_${paymentId}`,

//     status: 'failed',
//     paymentType: 'autopay',
//     paymentGateway: 'razorpay',

//     paymentMethod: razorpayPayment.method || null,

//     autopayStatus: 'pending',
//     autopayEnabled: true,

//     verified: false,
//     webhookVerified: true,
//     webhookPayload: payload,

//     failureReason,
//     failureCode: razorpayPayment.error_code || null,

//     salesRegistrationId: subscription.salesRegistrationId,
//     salesmanId: subscription.salesmanId,

//     history: [
//       {
//         event: 'payment.failed',
//         status: 'failed',
//         message: 'AutoPay payment attempt failed',
//         payload,
//       },
//     ],

//     gatewayResponse: razorpayPayment,
//   };

//   // ==========================================
//   // 9. CREATE / RECOVER PAYMENT
//   // ==========================================

//   let payment = await Payment.findOne({
//     razorpayPaymentId: paymentId,
//   });

//   if (payment) {
//     payment = await updateExistingPayment(payment, paymentData);

//     if (!payment) {
//       payment = await Payment.findOne({
//         razorpayPaymentId: paymentId,
//       });

//       if (payment?.status === 'paid') {
//         return {
//           success: true,
//           alreadyPaid: true,
//           payment,
//         };
//       }
//     }
//   } else {
//     try {
//       payment = await Payment.create(paymentData);
//     } catch (error) {
//       if (error.code !== 11000) {
//         throw error;
//       }

//       payment = await Payment.findOne({
//         razorpayPaymentId: paymentId,
//       });

//       if (!payment || payment.status === 'paid') {
//         return {
//           success: true,
//           alreadyPaid: Boolean(payment),
//           payment,
//         };
//       }

//       payment = await updateExistingPayment(payment, paymentData);
//     }
//   }

//   // ==========================================
//   // 10. UPDATE FAILED PAYMENT COUNTERS
//   // ==========================================

//   /*
//    * Increment only when a new failed transaction
//    * was created. Duplicate webhook events must not
//    * increment the counter again.
//    */

//   if (transactionResult.created) {
//     await AutoPaySubscription.updateOne(
//       {
//         _id: subscription._id,
//       },
//       {
//         $inc: {
//           totalFailedPayments: 1,
//         },
//         $set: {
//           lastPaymentStatus: 'failed',
//           lastWebhookEvent: event,
//           lastWebhookEventId: eventId || null,
//           lastWebhookAt: new Date(),
//           gatewayResponse: payload,
//         },
//         $push: {
//           history: {
//             event,
//             status: 'failed',
//             message: 'AutoPay payment failed',
//             payload: {
//               paymentId,
//               failureReason,
//             },
//             createdAt: new Date(),
//           },
//         },
//       }
//     );
//   }

//   // ==========================================
//   // 11. RESPONSE
//   // ==========================================

//   return {
//     success: true,
//     failed: true,
//     payment,
//     transaction: transactionResult.transaction,
//     billingCycle: currentCycle,
//     newlyRecorded: transactionResult.created,
//   };
// };

const handlePaymentFailed = async (
  razorpaySubscription,
  razorpayPayment,
  event,
  eventId,
  payload
) => {
  if (!razorpayPayment?.id) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Failed payment details missing'
    );
  }

  // ==========================================
  // 1. FIND AUTOPAY SUBSCRIPTION
  // ==========================================

  const subscription = await getAutoPaySubscription(
    razorpaySubscription.id
  );

  if (!subscription) {
    return {
      ignored: true,
      message: 'AutoPay subscription not found',
    };
  }

  const paymentId = razorpayPayment.id;

  // ==========================================
  // 2. CHECK EXISTING TRANSACTION
  // ==========================================

  const existingTransaction =
    await findAutoPayTransaction(paymentId);

  if (
    existingTransaction &&
    String(existingTransaction.razorpaySubscriptionId) !==
      String(razorpaySubscription.id)
  ) {
    throw new ApiError(
      httpStatus.CONFLICT,
      'Payment belongs to another AutoPay subscription'
    );
  }

  if (existingTransaction?.status === 'paid') {
    return {
      success: true,
      alreadyPaid: true,
      transaction: existingTransaction,
    };
  }

  // ==========================================
  // 3. CHECK EXISTING PAYMENT
  // ==========================================

  const existingPayment = await Payment.findOne({
    razorpayPaymentId: paymentId,
  });

  if (
    existingPayment &&
    String(existingPayment.razorpaySubscriptionId) !==
      String(razorpaySubscription.id)
  ) {
    throw new ApiError(
      httpStatus.CONFLICT,
      'Payment is already associated with another subscription'
    );
  }

  if (existingPayment?.status === 'paid') {
    return {
      success: true,
      alreadyPaid: true,
      payment: existingPayment,
    };
  }

  // ==========================================
  // 4. PAYMENT DETAILS
  // ==========================================

  const paymentDate = getRazorpayDate(
    razorpayPayment.created_at
  );

  const failureReason =
    razorpayPayment.error_description ||
    razorpayPayment.error_reason ||
    'AutoPay payment failed';

  const failedAmount =
    Number(razorpayPayment.amount || 0) / 100;

  // ==========================================
  // 5. IDEMPOTENT FAILED PAYMENT COUNTER
  // ==========================================

  const recordFailedPaymentCounter = async () => {
    const result = await AutoPaySubscription.updateOne(
      {
        _id: subscription._id,
        processedFailedRazorpayPaymentIds: {
          $ne: paymentId,
        },
      },
      {
        $inc: {
          totalFailedPayments: 1,
        },
        $addToSet: {
          processedFailedRazorpayPaymentIds: paymentId,
        },
        $set: {
          lastPaymentStatus: 'failed',
          lastWebhookEvent: event,
          lastWebhookEventId: eventId || null,
          lastWebhookAt: new Date(),
          gatewayResponse: payload,
        },
        $push: {
          history: {
            event,
            status: 'failed',
            message: 'AutoPay payment failed',
            payload: {
              paymentId,
              failureReason,
            },
            createdAt: new Date(),
          },
        },
      }
    );

    return result.modifiedCount > 0;
  };

  // ==========================================
  // 6. HANDLE FAILED FREE TRIAL PAYMENT
  // ==========================================

  const isFailedTrialCharge =
    subscription.isFreeTrial === true &&
    !subscription.trialPaymentId &&
    ['scheduled', 'active'].includes(
      subscription.trialStatus
    ) &&
    Number(razorpayPayment.amount) ===
      FREE_TRIAL_AMOUNT_PAISE;

  if (isFailedTrialCharge) {
    subscription.lastPaymentDate = paymentDate;

    subscription.lastPaymentAmount = failedAmount;

    subscription.lastPaymentStatus = 'failed';

    updateWebhookInfo(
      subscription,
      event,
      eventId,
      payload
    );

    addHistory(
      subscription,
      event,
      'failed',
      '₹1 Free Trial payment failed. No paid billing cycle was consumed.',
      {
        paymentId,
        failureReason,
      }
    );

    await subscription.save();

    const newlyRecorded =
      await recordFailedPaymentCounter();

    return {
      success: true,
      isFreeTrial: true,
      failed: true,
      billingCycle: 0,
      newlyRecorded,
      message: 'Free Trial payment failed',
    };
  }

  // ==========================================
  // 7. DETERMINE NEXT BILLING CYCLE
  // ==========================================

  // Failed payments never increment currentBillingCycle.
  const currentCycle =
    Number(subscription.currentBillingCycle || 0) + 1;

  const isDiscounted =
    isDiscountCycleAvailable(subscription);

  // ==========================================
  // 8. CREATE / UPDATE AUTOPAY TRANSACTION
  // ==========================================

  const transactionResult =
    await createOrUpdateAutoPayTransaction({
      subscription,
      razorpaySubscription,
      razorpayPayment,
      billingCycleNumber: currentCycle,
      isDiscountedCycle: isDiscounted,
      status: 'failed',
      paymentDate,
      event,
      eventId,
      payload,
      failureReason,
    });

  if (transactionResult.alreadyPaid) {
    return {
      success: true,
      alreadyPaid: true,
      transaction: transactionResult.transaction,
    };
  }

  // ==========================================
  // 9. PREPARE FAILED PAYMENT RECORD
  // ==========================================

  const regularAmount =
    Number(subscription.regularAmount || 0);

  const discountAmount = isDiscounted
    ? Math.max(0, regularAmount - failedAmount)
    : 0;

  const paymentData = {
    userId: subscription.userId,
    userEmail: subscription.userEmail,

    subscriptionId:
      subscription.nextPlanId ||
      subscription.subscriptionPlanId,

    planName:
      subscription.nextPlanName ||
      subscription.planName,

    planCode:
      subscription.nextPlanCode ||
      subscription.planCode ||
      subscription.nextPlanName ||
      subscription.planName,

    validity:
      subscription.nextPlanValidity ||
      subscription.validity,

    validityType:
      subscription.nextPlanValidityType ||
      subscription.validityType,

    amount: regularAmount,
    discount: discountAmount,
    payableAmount: failedAmount,
    currency: subscription.currency,

    razorpayOrderId: `autopay_${paymentId}`,
    razorpayPaymentId: paymentId,
    razorpaySubscriptionId: razorpaySubscription.id,
    razorpayPlanId: razorpaySubscription.plan_id,

    receipt: `autopay_${paymentId}`,

    status: 'failed',
    paymentType: 'autopay',
    paymentGateway: 'razorpay',

    paymentMethod: razorpayPayment.method || null,

    autopayStatus: 'pending',
    autopayEnabled: true,

    verified: false,
    webhookVerified: true,
    webhookPayload: payload,

    failureReason,
    failureCode: razorpayPayment.error_code || null,

    salesRegistrationId:
      subscription.salesRegistrationId || null,

    salesmanId: subscription.salesmanId || null,

    history: [
      {
        event: 'payment.failed',
        status: 'failed',
        message: 'AutoPay payment attempt failed',
        payload,
      },
    ],

    gatewayResponse: razorpayPayment,
  };

  // ==========================================
  // 10. CREATE / RECOVER PAYMENT
  // ==========================================

  let payment = await Payment.findOne({
    razorpayPaymentId: paymentId,
  });

  if (payment) {
    payment = await updateExistingPayment(
      payment,
      paymentData
    );

    if (!payment) {
      payment = await Payment.findOne({
        razorpayPaymentId: paymentId,
      });

      if (payment?.status === 'paid') {
        return {
          success: true,
          alreadyPaid: true,
          payment,
        };
      }

      if (!payment) {
        throw new Error(
          `Could not recover failed AutoPay payment ${paymentId}`
        );
      }
    }
  } else {
    try {
      payment = await Payment.create(paymentData);
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }

      payment = await Payment.findOne({
        razorpayPaymentId: paymentId,
      });

      if (!payment) {
        throw error;
      }

      if (payment.status === 'paid') {
        return {
          success: true,
          alreadyPaid: true,
          payment,
        };
      }

      payment = await updateExistingPayment(
        payment,
        paymentData
      );

      if (!payment) {
        throw new Error(
          `Could not update duplicate failed AutoPay payment ${paymentId}`
        );
      }
    }
  }

  // ==========================================
  // 11. UPDATE FAILED PAYMENT COUNTERS
  // ==========================================

  // Atomic payment-ID guard prevents duplicate
  // counter increments, even after a server restart.

  const newlyRecorded =
    await recordFailedPaymentCounter();

  // ==========================================
  // 12. RESPONSE
  // ==========================================

  return {
    success: true,
    failed: true,
    payment,
    transaction: transactionResult.transaction,
    billingCycle: currentCycle,
    newlyRecorded,
  };
};

// ==========================================
// 6. SUBSCRIPTION PENDING
// ==========================================

const handleSubscriptionPending = async (razorpaySubscription, event, eventId, payload) => {
  // ==========================================
  // 1. FIND AUTOPAY SUBSCRIPTION
  // ==========================================

  const subscription = await getAutoPaySubscription(razorpaySubscription.id);

  if (!subscription) {
    return {
      ignored: true,
      message: 'AutoPay subscription not found',
    };
  }

  // ==========================================
  // 2. PREVENT INVALID STATUS TRANSITION
  // ==========================================

  if (['cancelled', 'completed', 'expired'].includes(subscription.status)) {
    return {
      success: true,
      alreadyFinalized: true,
      status: subscription.status,
    };
  }

  // ==========================================
  // 3. UPDATE AUTOPAY STATUS
  // ==========================================

  subscription.status = 'pending';

  // ==========================================
  // 4. UPDATE WEBHOOK INFORMATION
  // ==========================================

  updateWebhookInfo(subscription, event, eventId, payload);

  addHistory(
    subscription,
    event,
    'pending',
    'AutoPay subscription is pending. Existing subscription access remains unchanged until its expiry or a successful payment.',
    {
      razorpaySubscriptionId: razorpaySubscription.id,
    }
  );

  await subscription.save();

  // ==========================================
  // 5. DO NOT CHANGE USER ACCESS
  // ==========================================

  /*
   * A pending event does not confirm payment failure.
   * Keep existing User.subscriptionStatus and
   * subscriptionExpiryDate unchanged.
   */

  return {
    success: true,
    message: 'AutoPay subscription marked as pending',
    subscriptionId: subscription._id,
    status: subscription.status,
  };
};

// ==========================================
// 7. SUBSCRIPTION HALTED
// ==========================================


const handleSubscriptionHalted = async (
  razorpaySubscription,
  event,
  eventId,
  payload
) => {
  // ==========================================
  // 1. FIND AUTOPAY SUBSCRIPTION
  // ==========================================

  const subscription = await getAutoPaySubscription(razorpaySubscription.id);

  if (!subscription) {
    return {
      ignored: true,
      message: 'AutoPay subscription not found',
    };
  }

  // ==========================================
  // 2. PREVENT INVALID STATUS TRANSITION
  // ==========================================

  if (['cancelled', 'completed', 'expired'].includes(subscription.status)) {
    return {
      success: true,
      alreadyFinalized: true,
      status: subscription.status,
    };
  }

  const alreadyHalted = subscription.status === 'halted';

  // ==========================================
  // 3. UPDATE AUTOPAY STATUS
  // ==========================================

  subscription.status = 'halted';
  subscription.mandateStatus = 'failed';

  // ==========================================
  // 4. UPDATE WEBHOOK INFORMATION
  // ==========================================

  updateWebhookInfo(subscription, event, eventId, payload);

  if (!alreadyHalted) {
    addHistory(
      subscription,
      event,
      'success',
      'AutoPay mandate halted. Any existing paid access remains valid until its expiry.',
      {
        razorpaySubscriptionId: razorpaySubscription.id,
      }
    );
  }

  // Save before releasing reservation.
  await subscription.save();

  // ==========================================
  // 5. RELEASE SALES OFFER RESERVATION
  // ==========================================

  let reservationReleased = false;

  if (
    subscription.salesRegistrationId &&
    subscription.salesOfferReservationStatus === 'reserved'
  ) {
    // Helper expects the AutoPay subscription MongoDB ID.
    // Do not pass the document or a reason string.
    await releaseSalesOfferReservation(subscription._id);

    reservationReleased = true;
  }

  // ==========================================
  // 6. PRESERVE EXISTING USER ACCESS
  // ==========================================

  const user = await User.findById(subscription.userId);

  let userAccessStatus = null;

  if (user) {
    const currentExpiry = user.subscriptionExpiryDate
      ? new Date(user.subscriptionExpiryDate)
      : null;

    const hasRemainingAccess =
      currentExpiry &&
      !Number.isNaN(currentExpiry.getTime()) &&
      currentExpiry > new Date();

    const subscriptionPlanId =
      subscription.nextPlanId || subscription.subscriptionPlanId;

    // Do not overwrite access belonging to a different plan.
    if (
      subscriptionPlanId &&
      String(user.subscriptionId || '') === String(subscriptionPlanId)
    ) {
      user.subscriptionStatus = hasRemainingAccess ? 'active' : 'expired';

      await user.save();
    }

    userAccessStatus = user.subscriptionStatus;
  }

  return {
    success: true,
    message: 'AutoPay subscription halted successfully',
    subscriptionId: subscription._id,
    status: subscription.status,
    reservationReleased,
    userAccessStatus,
  };
};


// ==========================================
// 8. SUBSCRIPTION PAUSED
// ==========================================

const handleSubscriptionPaused = async (razorpaySubscription, event, eventId, payload) => {
  // ==========================================
  // 1. FIND AUTOPAY SUBSCRIPTION
  // ==========================================

  const subscription = await getAutoPaySubscription(razorpaySubscription.id);

  if (!subscription) {
    return {
      ignored: true,
      message: 'AutoPay subscription not found',
    };
  }

  // ==========================================
  // 2. PREVENT INVALID STATUS TRANSITION
  // ==========================================

  if (['cancelled', 'completed', 'expired'].includes(subscription.status)) {
    return {
      success: true,
      alreadyFinalized: true,
      status: subscription.status,
    };
  }

  // ==========================================
  // 3. UPDATE AUTOPAY STATUS
  // ==========================================

  subscription.status = 'paused';

  // Do not mark mandate as failed.
  // A paused mandate is not necessarily a failed mandate.

  // ==========================================
  // 4. UPDATE WEBHOOK INFORMATION
  // ==========================================

  updateWebhookInfo(subscription, event, eventId, payload);

  addHistory(
    subscription,
    event,
    'success',
    'AutoPay subscription paused. Existing paid subscription access remains unchanged.',
    {
      razorpaySubscriptionId: razorpaySubscription.id,
    }
  );

  await subscription.save();

  // ==========================================
  // 5. PRESERVE USER ACCESS
  // ==========================================

  /*
   * Do not modify User.subscriptionStatus or
   * User.subscriptionExpiryDate here.
   *
   * Access remains valid until its existing expiry.
   * A successful future payment can update access.
   */

  return {
    success: true,
    message: 'AutoPay subscription paused successfully',
    subscriptionId: subscription._id,
    status: subscription.status,
    mandateStatus: subscription.mandateStatus,
  };
};

// ==========================================
// 9. SUBSCRIPTION CANCELLED
// ==========================================


const handleSubscriptionCancelled = async (
  razorpaySubscription,
  event,
  eventId,
  payload
) => {
  const subscription = await getAutoPaySubscription(
    razorpaySubscription.id
  );

  if (!subscription) {
    return {
      ignored: true,
      message: 'AutoPay subscription not found',
    };
  }

  const cancellationDate =
    subscription.cancelledAt ||
    (razorpaySubscription.cancelled_at
      ? getRazorpayDate(razorpaySubscription.cancelled_at)
      : new Date());

  let refundResult = null;

  // ==========================================
  // 1. FIND LATEST SUCCESSFUL PAYMENT
  // ==========================================

  const payment = await Payment.findOne({
    userId: subscription.userId,
    razorpaySubscriptionId: razorpaySubscription.id,
    paymentType: 'autopay',
    status: {
      $in: ['paid', 'partially_refunded'],
    },
    isDeleted: false,
  }).sort({
    subscriptionStartDate: -1,
    createdAt: -1,
  });

  // ==========================================
  // 2. CALCULATE UNUSED PERIOD REFUND
  // ==========================================

  if (payment) {
    const isTrialPayment =
      payment.planCode === 'FREE_TRIAL' ||
      (
        subscription.isFreeTrial === true &&
        String(subscription.trialPaymentId || '') ===
          String(payment.razorpayPaymentId || '')
      );

    const periodStart = isTrialPayment
      ? subscription.trialStartDate
      : payment.subscriptionStartDate || payment.createdAt;

    const periodEnd = isTrialPayment
      ? subscription.trialEndDate
      : payment.subscriptionExpiryDate;

    const startTime = periodStart
      ? new Date(periodStart).getTime()
      : NaN;

    const endTime = periodEnd
      ? new Date(periodEnd).getTime()
      : NaN;

    const nowTime = cancellationDate.getTime();

    const totalDuration = endTime - startTime;
    const remainingDuration = endTime - nowTime;

    if (
      Number.isFinite(startTime) &&
      Number.isFinite(endTime) &&
      totalDuration > 0 &&
      remainingDuration > 0
    ) {
      const paidAmount = roundAmount(
        Number(payment.payableAmount || payment.amount || 0)
      );

      const alreadyRefunded = roundAmount(
        Number(payment.refundAmount || 0)
      );

      const unusedAmount =
        paidAmount * (remainingDuration / totalDuration);

      const calculatedRefund = roundAmount(
        Math.min(
          unusedAmount,
          Math.max(0, paidAmount - alreadyRefunded)
        )
      );

      if (calculatedRefund > 0) {
        const cancellationRefundKey =
          `autopay_cancel_${subscription._id}_${payment._id}`;

        refundResult = await createAutoPayRefund({
          payment,
          refundAmount: calculatedRefund,
          reason: isTrialPayment
            ? 'Free trial cancellation - unused trial period refund'
            : 'AutoPay cancellation - unused billing period refund',
          autoPaySubscriptionId: subscription._id,
          idempotencyKey: cancellationRefundKey,
        });
      }
    }
  }

  // ==========================================
  // 3. CHECK EXISTING CANCELLATION
  // ==========================================

  const wasAlreadyCancelled =
    subscription.status === 'cancelled' &&
    Boolean(subscription.cancelledAt);

  // ==========================================
  // 4. UPDATE TRIAL STATUS
  // ==========================================

  if (
    subscription.isFreeTrial &&
    ['scheduled', 'active'].includes(subscription.trialStatus)
  ) {
    subscription.trialStatus = 'cancelled';
    subscription.trialCancelledAt = cancellationDate;
  }

  // ==========================================
  // 5. UPDATE AUTOPAY SUBSCRIPTION
  // ==========================================

  subscription.status = 'cancelled';
  subscription.mandateStatus = 'cancelled';

  subscription.cancelledAt =
    subscription.cancelledAt || cancellationDate;

  subscription.razorpaySubscriptionHistory =
    subscription.razorpaySubscriptionHistory || [];

  const cancellationHistoryExists =
    subscription.razorpaySubscriptionHistory.some(
      (item) =>
        item.razorpaySubscriptionId === razorpaySubscription.id &&
        item.status === 'cancelled'
    );

  if (!cancellationHistoryExists) {
    subscription.razorpaySubscriptionHistory.push({
      status: 'cancelled',
      date: cancellationDate,
      razorpaySubscriptionId: razorpaySubscription.id,
      phase: subscription.billingPhase || 'regular',
    });
  }

  updateWebhookInfo(
    subscription,
    event,
    eventId,
    payload
  );

  if (!wasAlreadyCancelled) {
    addHistory(
      subscription,
      event,
      'success',
      'AutoPay subscription cancelled',
      {
        refundRequested: Boolean(refundResult),
        refundResult,
      }
    );
  }

  await subscription.save();

  // ==========================================
  // 6. RELEASE SALES OFFER RESERVATION
  // ==========================================

  // Important: save the subscription first.
  // The helper updates salesOfferReservationStatus
  // directly in MongoDB, so do not save this stale
  // subscription document after calling the helper.

  if (
    subscription.salesRegistrationId &&
    subscription.salesOfferReservationStatus === 'reserved'
  ) {
    await releaseSalesOfferReservation(subscription._id);
  }

  // ==========================================
  // 7. UPDATE USER ACCESS
  // ==========================================

  const currentPlanId =
    subscription.nextPlanId ||
    subscription.subscriptionPlanId;

  let userAccessUpdated = false;

  if (currentPlanId) {
    const user = await User.findById(subscription.userId);

    // Only update the user if this AutoPay plan
    // is still their current subscription.
    if (
      user &&
      String(user.subscriptionId) === String(currentPlanId)
    ) {
      await User.updateOne(
        {
          _id: subscription.userId,
          subscriptionId: currentPlanId,
        },
        {
          $set: {
            subscriptionStatus: 'cancelled',
            subscriptionExpiryDate: cancellationDate,
          },
        }
      );

      userAccessUpdated = true;
    }
  }

  // ==========================================
  // 8. RESPONSE
  // ==========================================

  return {
    success: true,
    message: 'AutoPay subscription cancelled successfully',
    subscriptionId: subscription._id,
    alreadyCancelled: wasAlreadyCancelled,
    userAccessUpdated,
    refund: refundResult,
  };
};



// ==========================================
// 10. SUBSCRIPTION COMPLETED
// ==========================================


const handleSubscriptionCompleted = async (
  razorpaySubscription,
  event,
  eventId,
  payload
) => {
  // ==========================================
  // 1. FIND AUTOPAY SUBSCRIPTION
  // ==========================================

  const subscription = await getAutoPaySubscription(razorpaySubscription.id);

  if (!subscription) {
    return {
      ignored: true,
      message: 'AutoPay subscription not found',
    };
  }

  // ==========================================
  // 2. CHECK CURRENT STATUS
  // ==========================================

  if (subscription.status === 'completed') {
    return {
      success: true,
      alreadyCompleted: true,
      subscriptionId: subscription._id,
    };
  }

  if (subscription.status === 'cancelled') {
    return {
      success: true,
      alreadyFinalized: true,
      status: subscription.status,
      subscriptionId: subscription._id,
    };
  }

  const completedAt = new Date();

  // ==========================================
  // 3. UPDATE AUTOPAY STATUS
  // ==========================================

  subscription.status = 'completed';
  subscription.mandateStatus = 'cancelled';

  // ==========================================
  // 4. UPDATE FREE TRIAL STATUS
  // ==========================================

  let trialMarkedCompleted = false;

  if (
    subscription.isFreeTrial &&
    subscription.trialStatus === 'active' &&
    subscription.trialEndDate
  ) {
    const trialEndDate = new Date(subscription.trialEndDate);

    if (
      !Number.isNaN(trialEndDate.getTime()) &&
      trialEndDate <= completedAt
    ) {
      subscription.trialStatus = 'completed';
      subscription.trialCompletedAt =
        subscription.trialCompletedAt || completedAt;

      trialMarkedCompleted = true;
    }
  }

  // ==========================================
  // 5. UPDATE RAZORPAY SUBSCRIPTION HISTORY
  // ==========================================

  subscription.razorpaySubscriptionHistory =
    subscription.razorpaySubscriptionHistory || [];

  subscription.razorpaySubscriptionHistory.forEach((history) => {
    if (
      String(history.razorpaySubscriptionId || '') ===
      String(razorpaySubscription.id)
    ) {
      history.status = 'completed';
      history.endedAt = history.endedAt || completedAt;
    }
  });

  // ==========================================
  // 6. UPDATE WEBHOOK INFORMATION
  // ==========================================

  updateWebhookInfo(subscription, event, eventId, payload);

  addHistory(
    subscription,
    event,
    'success',
    'AutoPay subscription completed',
    {
      razorpaySubscriptionId: razorpaySubscription.id,
      completedAt,
      trialMarkedCompleted,
    }
  );

  // Save before releasing reservation.
  await subscription.save();

  // ==========================================
  // 7. RELEASE UNUSED SALES OFFER RESERVATION
  // ==========================================

  let reservationReleased = false;

  if (
    subscription.salesRegistrationId &&
    subscription.salesOfferReservationStatus === 'reserved'
  ) {
    // Helper expects the AutoPay subscription MongoDB ID.
    await releaseSalesOfferReservation(subscription._id);

    reservationReleased = true;
  }

  // ==========================================
  // 8. UPDATE USER ACCESS ONLY IF THIS
  //    IS STILL ONE OF THE USER'S PLANS
  // ==========================================

  const currentPlanIds = [
    subscription.nextPlanId,
    subscription.subscriptionPlanId,
  ].filter(Boolean);

  let userAccessStatus = null;

  if (currentPlanIds.length) {
    const user = await User.findOne({
      _id: subscription.userId,
      subscriptionId: {
        $in: currentPlanIds,
      },
    });

    if (user) {
      const currentExpiry = user.subscriptionExpiryDate
        ? new Date(user.subscriptionExpiryDate)
        : null;

      const hasRemainingAccess =
        currentExpiry &&
        !Number.isNaN(currentExpiry.getTime()) &&
        currentExpiry > completedAt;

      user.subscriptionStatus = hasRemainingAccess ? 'active' : 'expired';

      await user.save();

      userAccessStatus = user.subscriptionStatus;
    }
  }

  // ==========================================
  // 9. RETURN RESULT
  // ==========================================

  return {
    success: true,
    message: 'AutoPay subscription completed successfully',
    subscriptionId: subscription._id,
    status: subscription.status,
    trialMarkedCompleted,
    reservationReleased,
    userAccessStatus,
  };
};


// // ==========================================
// // 11. REFUND WEBHOOK HANDLERS
// // ==========================================

// const getRefundDetails = (payload) => {
//   return payload?.payload?.refund?.entity || null;
// };

// const findPaymentForRefund = async (refund) => {
//   if (!refund?.payment_id) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Razorpay refund payment ID is missing'
//     );
//   }

//   return Payment.findOne({
//     razorpayPaymentId: refund.payment_id,
//     paymentType: 'autopay',
//   });
// };

// const findMatchingRefundEntry = (payment, refund) => {
//   const notes = refund.notes || {};

//   const idempotencyKey =
//     notes.idempotencyKey ||
//     notes.idempotency_key ||
//     null;

//   return (payment.refunds || []).find((item) => {
//     if (
//       refund.id &&
//       item.razorpayRefundId === refund.id
//     ) {
//       return true;
//     }

//     if (
//       idempotencyKey &&
//       item.idempotencyKey === idempotencyKey
//     ) {
//       return true;
//     }

//     return false;
//   });
// };

// const handleRefundProcessed = async (refund, event, eventId, payload) => {
//   if (!refund?.id || !refund.payment_id) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Invalid Razorpay refund payload'
//     );
//   }

//   const payment = await findPaymentForRefund(refund);

//   if (!payment) {
//     return {
//       ignored: true,
//       message: 'Matching AutoPay payment not found for refund',
//     };
//   }

//   const refundAmount = Number(refund.amount) / 100;

//   if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Invalid Razorpay refund amount'
//     );
//   }

//   const matchingEntry = findMatchingRefundEntry(payment, refund);

//   if (!matchingEntry) {
//     return {
//       ignored: true,
//       message:
//         'Local refund record not found. Manual reconciliation required.',
//     };
//   }

//   // A processed refund must never be counted twice.
//   if (matchingEntry.status === 'processed') {
//     return {
//       success: true,
//       alreadyProcessed: true,
//       payment,
//     };
//   }

//   if (matchingEntry.status !== 'pending') {
//     return {
//       ignored: true,
//       message: 'Refund is not in pending state',
//     };
//   }

//   const updatedPayment = await Payment.findOneAndUpdate(
//     {
//       _id: payment._id,
//       refunds: {
//         $elemMatch: {
//           _id: matchingEntry._id,
//           status: 'pending',
//         },
//       },
//     },
//     {
//       $set: {
//         'refunds.$.razorpayRefundId': refund.id,
//         'refunds.$.status': 'processed',
//         'refunds.$.processedAt': new Date(),
//         'refunds.$.gatewayResponse': refund,
//         refundFailureReason: null,
//       },
//       $inc: {
//         refundAmount: refundAmount,
//       },
//     },
//     {
//       new: true,
//       runValidators: true,
//     }
//   );

//   if (!updatedPayment) {
//     const latest = await Payment.findById(payment._id);

//     const latestEntry = latest
//       ? findMatchingRefundEntry(latest, refund)
//       : null;

//     if (latestEntry?.status === 'processed') {
//       return {
//         success: true,
//         alreadyProcessed: true,
//         payment: latest,
//       };
//     }

//     return {
//       ignored: true,
//       message: 'Refund was already updated or is no longer pending',
//     };
//   }

//   const totalRefunded = Number(updatedPayment.refundAmount || 0);
//   const payableAmount = Number(updatedPayment.payableAmount || 0);

//   const fullyRefunded =
//     totalRefunded >= payableAmount - 0.01;

//   updatedPayment.status = fullyRefunded
//     ? 'refunded'
//     : 'partially_refunded';

//   updatedPayment.refundStatus = fullyRefunded
//     ? 'processed'
//     : 'partially_refunded';

//   updatedPayment.refundCompletedAt = new Date();

//   await updatedPayment.save();

//   // Synchronize the AutoPay transaction ledger.
//   const transaction = await AutoPayTransaction.findOne({
//     razorpayPaymentId: refund.payment_id,
//   });

//   if (transaction) {
//     const transactionRefunded = Math.min(
//       Number(transaction.amount || 0),
//       Number(transaction.refundedAmount || 0) + refundAmount
//     );

//     transaction.refundedAmount = transactionRefunded;

//     transaction.status =
//       transactionRefunded >= Number(transaction.amount || 0) - 0.01
//         ? 'refunded'
//         : 'partially_refunded';

//     transaction.gatewayResponse = {
//       ...(transaction.gatewayResponse || {}),
//       refund,
//     };

//     await transaction.save();
//   }

//   // Add history to the related AutoPay subscription.
//   if (updatedPayment.razorpaySubscriptionId) {
//     const subscription = await AutoPaySubscription.findOne({
//       razorpaySubscriptionId:
//         updatedPayment.razorpaySubscriptionId,
//       isDeleted: false,
//     });

//     if (subscription) {
//       updateWebhookInfo(subscription, event, eventId, payload);

//       addHistory(
//         subscription,
//         event,
//         'success',
//         'Razorpay refund processed successfully',
//         {
//           refundId: refund.id,
//           paymentId: refund.payment_id,
//           amount: refundAmount,
//         }
//       );

//       await subscription.save();
//     }
//   }

//   return {
//     success: true,
//     payment: updatedPayment,
//     refundId: refund.id,
//     refundAmount,
//   };
// };

// const handleRefundFailed = async (refund, event, eventId, payload) => {
//   if (!refund?.id || !refund.payment_id) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Invalid Razorpay refund failure payload'
//     );
//   }

//   const payment = await findPaymentForRefund(refund);

//   if (!payment) {
//     return {
//       ignored: true,
//       message: 'Matching AutoPay payment not found for refund',
//     };
//   }

//   const matchingEntry = findMatchingRefundEntry(payment, refund);

//   if (!matchingEntry) {
//     return {
//       ignored: true,
//       message:
//         'Local refund record not found. Manual reconciliation required.',
//     };
//   }

//   if (matchingEntry.status === 'processed') {
//     return {
//       success: true,
//       alreadyProcessed: true,
//       payment,
//     };
//   }

//   if (matchingEntry.status === 'failed') {
//     return {
//       success: true,
//       alreadyFailed: true,
//       payment,
//     };
//   }

//   const updatedPayment = await Payment.findOneAndUpdate(
//     {
//       _id: payment._id,
//       refunds: {
//         $elemMatch: {
//           _id: matchingEntry._id,
//           status: 'pending',
//         },
//       },
//     },
//     {
//       $set: {
//       'refunds.$.razorpayRefundId': refund.id,
//         'refunds.$.status': 'failed',
//         'refunds.$.failureReason':
//           refund.error_description ||
//           refund.error_reason ||
//           'Razorpay refund failed',
//         'refunds.$.gatewayResponse': refund,
//         refundFailureReason:
//           refund.error_description ||
//           refund.error_reason ||
//           'Razorpay refund failed',
//       },
//     },
//     {
//       new: true,
//       runValidators: true,
//     }
//   );

//   if (!updatedPayment) {
//     return {
//       ignored: true,
//       message: 'Refund was already updated or is no longer pending',
//     };
//   }

//   const hasPendingRefund = updatedPayment.refunds.some(
//     (item) => item.status === 'pending'
//   );

//   const hasProcessedRefund = updatedPayment.refunds.some(
//     (item) => item.status === 'processed'
//   );

//   updatedPayment.refundStatus = hasPendingRefund
//     ? 'pending'
//     : hasProcessedRefund
//       ? 'partially_refunded'
//       : 'failed';

//   await updatedPayment.save();

//   if (updatedPayment.razorpaySubscriptionId) {
//     const subscription = await AutoPaySubscription.findOne({
//       razorpaySubscriptionId:
//         updatedPayment.razorpaySubscriptionId,
//       isDeleted: false,
//     });

//     if (subscription) {
//       updateWebhookInfo(subscription, event, eventId, payload);

//       addHistory(
//         subscription,
//         event,
//         'failed',
//         'Razorpay refund failed',
//         {
//           refundId: refund.id,
//           paymentId: refund.payment_id,
//           reason: refund.error_description || refund.error_reason,
//         }
//       );

//       await subscription.save();
//     }
//   }

//   return {
//     success: true,
//     refundFailed: true,
//     payment: updatedPayment,
//     refundId: refund.id,
//   };
//};

const getRefundDetails = (payload) => {
  return payload?.payload?.refund?.entity || null;
};

const toPaise = (amount) => {
  return Math.round(Number(amount) * 100);
};

const findPaymentForRefund = async (refund) => {
  if (!refund?.payment_id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Razorpay refund payment ID is missing');
  }

  return Payment.findOne({
    razorpayPaymentId: refund.payment_id,
    paymentType: 'autopay',
  });
};

const findMatchingRefundEntry = (payment, refund) => {
  const notes = refund.notes || {};

  const idempotencyKey = notes.idempotencyKey || notes.idempotency_key || null;

  return (payment.refunds || []).find((item) => {
    if (refund.id && item.razorpayRefundId === refund.id) {
      return true;
    }

    if (idempotencyKey && item.idempotencyKey === idempotencyKey) {
      return true;
    }

    return false;
  });
};

/**
 * Verify Razorpay's refund amount against the locally reserved amount.
 *
 * Razorpay amount is in paise.
 * Local Payment.refunds[].amount is in rupees.
 */
const validateRefundAmount = (refund, matchingEntry) => {
  const razorpayAmount = Number(refund.amount);
  const localAmount = Number(matchingEntry.amount);

  if (!Number.isFinite(razorpayAmount) || razorpayAmount <= 0 || !Number.isFinite(localAmount) || localAmount <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid refund amount');
  }

  const expectedPaise = toPaise(localAmount);
  const receivedPaise = Math.round(razorpayAmount);

  if (!Number.isSafeInteger(receivedPaise) || receivedPaise !== expectedPaise) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Refund amount mismatch. Expected ${expectedPaise} paise but received ${receivedPaise} paise`
    );
  }

  return receivedPaise / 100;
};

/**
 * Recalculate Payment refund status using current database values.
 * This avoids saving stale Mongoose document values when multiple
 * different partial refunds are processed close together.
 */
const refreshPaymentRefundStatus = async (paymentId) => {
  await Payment.updateOne({ _id: paymentId }, [
    {
      $set: {
        status: {
          $cond: [
            {
              $gte: [
                { $ifNull: ['$refundAmount', 0] },
                {
                  $subtract: [{ $ifNull: ['$payableAmount', 0] }, 0.01],
                },
              ],
            },
            'refunded',
            {
              $cond: [
                {
                  $gt: [{ $ifNull: ['$refundAmount', 0] }, 0],
                },
                'partially_refunded',
                '$status',
              ],
            },
          ],
        },

        refundStatus: {
          $cond: [
            {
              $gte: [
                { $ifNull: ['$refundAmount', 0] },
                {
                  $subtract: [{ $ifNull: ['$payableAmount', 0] }, 0.01],
                },
              ],
            },
            'processed',
            {
              $cond: [
                {
                  $gt: [{ $ifNull: ['$refundAmount', 0] }, 0],
                },
                'partially_refunded',
                '$refundStatus',
              ],
            },
          ],
        },

        refundCompletedAt: {
          $cond: [
            {
              $gte: [
                { $ifNull: ['$refundAmount', 0] },
                {
                  $subtract: [{ $ifNull: ['$payableAmount', 0] }, 0.01],
                },
              ],
            },
            '$$NOW',
            '$refundCompletedAt',
          ],
        },
      },
    },
  ]);

  return Payment.findById(paymentId);
};

// ==========================================
// REFUND PROCESSED
// ==========================================

const handleRefundProcessed = async (refund, event, eventId, payload) => {
  if (!refund?.id || !refund.payment_id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid Razorpay refund payload');
  }

  const payment = await findPaymentForRefund(refund);

  if (!payment) {
    return {
      ignored: true,
      message: 'Matching AutoPay payment not found for refund',
    };
  }

  const matchingEntry = findMatchingRefundEntry(payment, refund);

  if (!matchingEntry) {
    return {
      ignored: true,
      message: 'Local refund record not found. Manual reconciliation required.',
    };
  }

  // Always validate, including duplicate webhook events.
  const refundAmount = validateRefundAmount(refund, matchingEntry);

  let finalPayment = payment;
  let newlyProcessed = false;

  // ==========================================
  // 1. UPDATE PAYMENT REFUND
  // ==========================================

  if (matchingEntry.status === 'pending') {
    const updatedPayment = await Payment.findOneAndUpdate(
      {
        _id: payment._id,
        refunds: {
          $elemMatch: {
            _id: matchingEntry._id,
            status: 'pending',
            amount: matchingEntry.amount,
          },
        },
      },
      {
        $set: {
          'refunds.$.razorpayRefundId': refund.id,
          'refunds.$.status': 'processed',
          'refunds.$.processedAt': new Date(),
          'refunds.$.gatewayResponse': refund,
          refundFailureReason: null,
        },
        $inc: {
          refundAmount,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (updatedPayment) {
      newlyProcessed = true;

      finalPayment = await refreshPaymentRefundStatus(updatedPayment._id);
    } else {
      // Another webhook may have processed it first.
      finalPayment = await Payment.findById(payment._id);

      if (!finalPayment) {
        return {
          ignored: true,
          message: 'Payment not found after refund update',
        };
      }

      const latestEntry = findMatchingRefundEntry(finalPayment, refund);

      if (latestEntry?.status !== 'processed') {
        return {
          ignored: true,
          message: 'Refund was already updated or is no longer pending',
        };
      }
    }
  } else if (matchingEntry.status === 'processed') {
    // Do not return: transaction synchronization may be needed.
    finalPayment = await Payment.findById(payment._id);

    if (!finalPayment) {
      return {
        ignored: true,
        message: 'Payment not found during refund reconciliation',
      };
    }
  } else {
    return {
      ignored: true,
      message: 'Refund is not in pending or processed state',
    };
  }

  // ==========================================
  // 2. SYNCHRONIZE AUTOPAY TRANSACTION
  // ==========================================

  const transaction = await AutoPayTransaction.findOne({
    razorpayPaymentId: refund.payment_id,
  });

  if (transaction) {
    /*
     * Atomic idempotency:
     * A refund ID can increase refundedAmount only once.
     *
     * This also repairs the case where Payment was updated
     * but the server crashed before updating the transaction.
     */
    await AutoPayTransaction.updateOne(
      {
        _id: transaction._id,
        processedRefundIds: {
          $ne: refund.id,
        },
      },
      {
        $inc: {
          refundedAmount: refundAmount,
        },
        $addToSet: {
          processedRefundIds: refund.id,
        },
      }
    );

    // Recalculate status using the latest database values.
    await AutoPayTransaction.updateOne(
      {
        _id: transaction._id,
      },
      [
        {
          $set: {
            status: {
              $cond: [
                {
                  $gte: [
                    { $ifNull: ['$refundedAmount', 0] },
                    {
                      $subtract: [{ $ifNull: ['$amount', 0] }, 0.01],
                    },
                  ],
                },
                'refunded',
                {
                  $cond: [
                    {
                      $gt: [{ $ifNull: ['$refundedAmount', 0] }, 0],
                    },
                    'partially_refunded',
                    '$status',
                  ],
                },
              ],
            },
          },
        },
      ]
    );
  }

  // ==========================================
  // 3. UPDATE AUTOPAY SUBSCRIPTION HISTORY
  // ==========================================

  if (newlyProcessed && finalPayment?.razorpaySubscriptionId) {
    const subscription = await AutoPaySubscription.findOne({
      razorpaySubscriptionId: finalPayment.razorpaySubscriptionId,
      isDeleted: false,
    });

    if (subscription) {
      updateWebhookInfo(subscription, event, eventId, payload);

      addHistory(subscription, event, 'success', 'Razorpay refund processed successfully', {
        refundId: refund.id,
        paymentId: refund.payment_id,
        amount: refundAmount,
      });

      await subscription.save();
    }
  }

  return {
    success: true,
    alreadyProcessed: !newlyProcessed,
    payment: finalPayment,
    refundId: refund.id,
    refundAmount,
    transactionSynchronized: Boolean(transaction),
  };
};

// ==========================================
// REFUND FAILED
// ==========================================

const handleRefundFailed = async (refund, event, eventId, payload) => {
  // ==========================================
  // 1. VALIDATE REFUND PAYLOAD
  // ==========================================

  if (!refund?.id || !refund.payment_id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid Razorpay refund failure payload');
  }

  // ==========================================
  // 2. FIND PAYMENT
  // ==========================================

  const payment = await findPaymentForRefund(refund);

  if (!payment) {
    return {
      ignored: true,
      message: 'Matching AutoPay payment not found for refund',
    };
  }

  const matchingEntry = findMatchingRefundEntry(payment, refund);

  if (!matchingEntry) {
    return {
      ignored: true,
      message: 'Local refund record not found. Manual reconciliation required.',
    };
  }

  // ==========================================
  // 3. VALIDATE REFUND AMOUNT
  // ==========================================

  if (refund.amount !== undefined && refund.amount !== null) {
    validateRefundAmount(refund, matchingEntry);
  }

  // ==========================================
  // 4. IDEMPOTENCY CHECK
  // ==========================================

  if (matchingEntry.status === 'processed') {
    return {
      success: true,
      alreadyProcessed: true,
      payment,
    };
  }

  if (matchingEntry.status === 'failed') {
    return {
      success: true,
      alreadyFailed: true,
      payment,
    };
  }

  if (matchingEntry.status !== 'pending') {
    return {
      ignored: true,
      message: 'Refund is not in pending state',
    };
  }

  const failureReason = refund.error_description || refund.error_reason || 'Razorpay refund failed';

  // ==========================================
  // 5. ATOMICALLY MARK REFUND FAILED
  // ==========================================

  const updatedPayment = await Payment.findOneAndUpdate(
    {
      _id: payment._id,
      refunds: {
        $elemMatch: {
          _id: matchingEntry._id,
          status: 'pending',
        },
      },
    },
    {
      $set: {
        'refunds.$.razorpayRefundId:': refund.id,
        'refunds.$.status': 'failed',
        'refunds.$.failureReason': failureReason,
        'refunds.$.gatewayResponse': refund,
        refundFailureReason: failureReason,
      },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!updatedPayment) {
    const latest = await Payment.findById(payment._id);

    const latestEntry = latest ? findMatchingRefundEntry(latest, refund) : null;

    if (latestEntry?.status === 'processed') {
      return {
        success: true,
        alreadyProcessed: true,
        payment: latest,
      };
    }

    if (latestEntry?.status === 'failed') {
      return {
        success: true,
        alreadyFailed: true,
        payment: latest,
      };
    }

    return {
      ignored: true,
      message: 'Refund was already updated or is no longer pending',
    };
  }

  // ==========================================
  // 6. REFRESH AGGREGATE REFUND STATUS
  // ==========================================

  const hasPendingRefund = updatedPayment.refunds.some((item) => item.status === 'pending');

  const hasProcessedRefund = updatedPayment.refunds.some((item) => item.status === 'processed');

  const hasAnyRefundAmount = Number(updatedPayment.refundAmount || 0) > 0;

  const aggregateRefundStatus = hasPendingRefund
    ? 'pending'
    : hasProcessedRefund || hasAnyRefundAmount
    ? 'partially_refunded'
    : 'failed';

  // Update only the aggregate field, not the entire document.
  await Payment.updateOne(
    {
      _id: updatedPayment._id,
    },
    {
      $set: {
        refundStatus: aggregateRefundStatus,
      },
    }
  );

  // ==========================================
  // 7. UPDATE AUTOPAY SUBSCRIPTION HISTORY
  // ==========================================

  if (updatedPayment.razorpaySubscriptionId) {
    const subscription = await AutoPaySubscription.findOne({
      razorpaySubscriptionId: updatedPayment.razorpaySubscriptionId,
      isDeleted: false,
    });

    if (subscription) {
      updateWebhookInfo(subscription, event, eventId, payload);

      addHistory(subscription, event, 'failed', 'Razorpay refund failed', {
        refundId: refund.id,
        paymentId: refund.payment_id,
        reason: failureReason,
      });

      await subscription.save();
    }
  }

  // ==========================================
  // 8. RETURN RESULT
  // ==========================================

  return {
    success: true,
    refundFailed: true,
    payment: updatedPayment,
    refundId: refund.id,
    reason: failureReason,
  };
};

// ============================================================
// FREE TRIAL ORDER PAID HANDLER
// ============================================================

const handleTrialOrderPaid = async (payload) => {
  const order = payload?.payload?.order?.entity;
  let razorpayPayment = payload?.payload?.payment?.entity;

  if (!order?.id) {
    throw new Error('Razorpay order information missing');
  }

  const autoPaySubscription = await AutoPaySubscription.findOne({
    trialOrderId: order.id,
    isFreeTrial: true,
    isDeleted: false,
  });

  if (!autoPaySubscription) {
    return {
      ignored: true,
      message: 'Free trial subscription not found',
    };
  }

  // Verify the ₹1 order amount.
  if (Number(order.amount) !== 100 || order.currency !== 'INR') {
    throw new Error('Invalid free trial order amount or currency');
  }

  // Fetch payment if it is missing from the webhook payload.
  if (!razorpayPayment?.id) {
    if (!order.id) {
      throw new Error('Razorpay order ID missing');
    }

    const payments = await razorpay.orders.fetchPayments(order.id);

    razorpayPayment = payments?.items?.find((item) => item.status === 'captured' && item.order_id === order.id);
  }

  if (!razorpayPayment?.id) {
    throw new Error('Captured trial payment not found');
  }

  if (
    razorpayPayment.order_id !== order.id ||
    Number(razorpayPayment.amount) !== 100 ||
    razorpayPayment.currency !== 'INR' ||
    razorpayPayment.status !== 'captured'
  ) {
    throw new Error('Free trial payment verification failed');
  }

  const user = await User.findById(autoPaySubscription.userId);

  if (!user) {
    throw new Error('Trial user not found');
  }

  const trialPlan = await SubscriptionPlan.findById(autoPaySubscription.trialPlanId);

  if (!trialPlan) {
    throw new Error('Free trial plan not found');
  }

  // Use the existing Payment record on webhook retries.
  let trialPayment = await Payment.findOne({
    razorpayOrderId: order.id,
  });

  const trialStartDate = new Date();
  const trialEndDate = new Date(trialStartDate);

  // trialEndDate.setDate(trialEndDate.getDate() + Number(trialPlan.validity || 7));
trialEndDate.setDate(trialEndDate.getDate() + Number(trialPlan.validity));
  if (!trialPayment) {
    trialPayment = await Payment.create({
      razorpayOrderId: order.id,
      razorpayPaymentId: razorpayPayment.id,
      receipt: order.receipt || autoPaySubscription.trialOrderReceipt,
      userEmail: user.email,
      userId: user._id,
      subscriptionId: trialPlan._id,
      planName: trialPlan.planName,
      // planCode: trialPlan.code,
      // validity: trialPlan.validity || 7,
         planCode: trialPlan.planCode,
      validity: trialPlan.validity,
      validityType: trialPlan.validityType || 'days',
      amount: 1,
      payableAmount: 1,
      paymentType: 'autopay',
      status: 'paid',
      verified: true,
      verifiedAt: trialStartDate,
      paymentId: razorpayPayment.id,
      paymentMethod: razorpayPayment.method || 'other',
      subscriptionStartDate: trialStartDate,
      subscriptionExpiryDate: trialEndDate,
      gatewayResponse: razorpayPayment,
    });
  } else if (trialPayment.status !== 'paid') {
    trialPayment.status = 'paid';
    trialPayment.verified = true;
    trialPayment.verifiedAt = trialStartDate;
    trialPayment.razorpayPaymentId = razorpayPayment.id;
    trialPayment.paymentId = razorpayPayment.id;
    trialPayment.paymentMethod = razorpayPayment.method || 'other';
    trialPayment.subscriptionStartDate = trialStartDate;
    trialPayment.subscriptionExpiryDate = trialEndDate;
    trialPayment.gatewayResponse = razorpayPayment;

    await trialPayment.save();
  }

  // Activate the free trial on the user.
  user.subscriptionId = trialPlan._id;
  user.subscriptionStatus = 'active';
  user.subscriptionStartDate = trialPayment.subscriptionStartDate || trialStartDate;
  user.subscriptionExpiryDate = trialPayment.subscriptionExpiryDate || trialEndDate;
  user.lastPaymentId = trialPayment._id;
  user.freeTrialUsed = true;
  user.freeTrialUsedAt = trialPayment.subscriptionStartDate || trialStartDate;
  user.freeTrialSubscriptionId = autoPaySubscription._id;

  await user.save();

  // Update the AutoPay subscription.
  autoPaySubscription.trialOrderStatus = 'paid';
  autoPaySubscription.trialStatus = 'active';
  autoPaySubscription.trialPaymentId = trialPayment._id;
  autoPaySubscription.trialStartDate = trialPayment.subscriptionStartDate || trialStartDate;
  autoPaySubscription.trialEndDate = trialPayment.subscriptionExpiryDate || trialEndDate;
  autoPaySubscription.trialClaimedAt = trialPayment.subscriptionStartDate || trialStartDate;

  await autoPaySubscription.save();

  // Confirm the lifetime trial claim only after payment verification.
  await autoPayService.confirmFreeTrialClaim(user._id, autoPaySubscription._id);

  // Create the selected paid subscription, scheduled after the trial.
  await autoPayService.createPaidSubscriptionAfterTrial(autoPaySubscription._id, razorpayPayment);

  return {
    success: true,
    message: 'Free trial payment processed successfully',
    autoPaySubscriptionId: autoPaySubscription._id,
    trialPaymentId: trialPayment._id,
  };
};

// ==========================================
// MAIN WEBHOOK EVENT HANDLER
// ==========================================


const processAutoPayWebhook = async (event, payload, eventId) => {
  if (!event || typeof event !== 'string') {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid Razorpay webhook event'
    );
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid Razorpay webhook payload'
    );
  }

  // ==========================================
  // 1. REFUND EVENTS
  // ==========================================

  if (event === 'refund.processed') {
    return handleRefundProcessed(
      getRefundDetails(payload),
      event,
      eventId,
      payload
    );
  }

  if (event === 'refund.failed') {
    return handleRefundFailed(
      getRefundDetails(payload),
      event,
      eventId,
      payload
    );
  }

  // ==========================================
  // 2. FREE TRIAL ORDER PAYMENT
  // IMPORTANT: Must run before subscription ID check.
  // ==========================================

  if (event === 'order.paid') {
    return handleTrialOrderPaid(payload);
  }

  // ==========================================
  // 3. EXTRACT RAZORPAY ENTITIES
  // ==========================================

  const subscriptionEntity =
    payload?.payload?.subscription?.entity;

  const paymentEntity =
    payload?.payload?.payment?.entity;

  const razorpaySubscriptionId =
    subscriptionEntity?.id ||
    paymentEntity?.subscription_id;

  if (!razorpaySubscriptionId) {
    return {
      ignored: true,
      message: 'No Razorpay subscription ID found in webhook',
      event,
    };
  }

  const resolvedSubscription = subscriptionEntity || {
    id: razorpaySubscriptionId,
  };

  // ==========================================
  // 4. SUBSCRIPTION EVENT DISPATCH
  // ==========================================

  switch (event) {
    case 'subscription.authenticated':
      return handleSubscriptionAuthenticated(
        resolvedSubscription,
        event,
        eventId,
        payload
      );

    case 'subscription.activated':
      return handleSubscriptionActivated(
        resolvedSubscription,
        event,
        eventId,
        payload
      );

    case 'subscription.resumed':
      return handleSubscriptionResumed(
        resolvedSubscription,
        event,
        eventId,
        payload
      );

    case 'subscription.charged':
      if (!paymentEntity?.id) {
        throw new ApiError(
          httpStatus.BAD_REQUEST,
          'Payment entity missing in subscription.charged event'
        );
      }

      return handleSubscriptionCharged(
        resolvedSubscription,
        paymentEntity,
        event,
        eventId,
        payload
      );

    case 'payment.failed':
      if (!paymentEntity?.id) {
        throw new ApiError(
          httpStatus.BAD_REQUEST,
          'Payment entity missing in payment.failed event'
        );
      }

      return handlePaymentFailed(
        resolvedSubscription,
        paymentEntity,
        event,
        eventId,
        payload
      );

    case 'subscription.pending':
      return handleSubscriptionPending(
        resolvedSubscription,
        event,
        eventId,
        payload
      );

    case 'subscription.halted':
      return handleSubscriptionHalted(
        resolvedSubscription,
        event,
        eventId,
        payload
      );

    case 'subscription.paused':
      return handleSubscriptionPaused(
        resolvedSubscription,
        event,
        eventId,
        payload
      );

    case 'subscription.cancelled':
      return handleSubscriptionCancelled(
        resolvedSubscription,
        event,
        eventId,
        payload
      );

    case 'subscription.completed':
      return handleSubscriptionCompleted(
        resolvedSubscription,
        event,
        eventId,
        payload
      );

    default:
      return {
        ignored: true,
        message: `Unhandled Razorpay event: ${event}`,
      };
  }
};


// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  processAutoPayWebhook,
  handleTrialOrderPaid,
  handleSubscriptionAuthenticated,
  handleSubscriptionActivated,
  handleSubscriptionResumed,
  handleSubscriptionCharged,
  handlePaymentFailed,
  handleSubscriptionPending,
  handleSubscriptionHalted,
  handleSubscriptionPaused,
  handleSubscriptionCancelled,
  handleSubscriptionCompleted,
  handleRefundProcessed,
  handleRefundFailed,
  redeemSalesOfferReservation,
  releaseSalesOfferReservation,
  allocateBillingCycle,
};
