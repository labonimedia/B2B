// const httpStatus = require('http-status');
// const mongoose = require('mongoose');

// const razorpay = require('../config/razorpay');
// const ApiError = require('../utils/ApiError');

// const { User, SubscriptionPlan, SalesRegistration, AutoPaySubscription, Payment } = require('../models');

// // ==========================================
// // CONSTANTS
// // ==========================================

// const FREE_TRIAL_AMOUNT = 1;
// // const FREE_TRIAL_VALIDITY = 7;
// const MAX_BILLING_CYCLES = 100;

// // ==========================================
// // GENERAL HELPERS
// // ==========================================

// const roundAmount = (amount) => Number(Number(amount).toFixed(2));

// const toPaise = (amount) => Math.round(Number(amount) * 100);

// const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

// const getUserId = (user) => user?._id || user?.id || null;

// const addHistory = (subscription, event, status, message, payload = {}) => {
//   if (!Array.isArray(subscription.history)) {
//     subscription.history = [];
//   }

//   subscription.history.push({
//     event,
//     status,
//     message,
//     payload,
//     createdAt: new Date(),
//   });
// };

// const addValidity = (date, validity, validityType) => {
//   const result = new Date(date);
//   const value = Number(validity);

//   if (Number.isNaN(result.getTime()) || !Number.isInteger(value) || value <= 0) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid subscription validity');
//   }

//   switch (validityType) {
//     case 'minutes':
//       result.setMinutes(result.getMinutes() + value);
//       break;

//     case 'days':
//       result.setDate(result.getDate() + value);
//       break;

//     case 'months': {
//       const originalDay = result.getDate();

//       result.setDate(1);
//       result.setMonth(result.getMonth() + value);

//       const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();

//       result.setDate(Math.min(originalDay, lastDay));
//       break;
//     }

//     case 'years': {
//       const originalMonth = result.getMonth();
//       const originalDay = result.getDate();

//       result.setDate(1);
//       result.setFullYear(result.getFullYear() + value);
//       result.setMonth(originalMonth);

//       const lastDay = new Date(result.getFullYear(), originalMonth + 1, 0).getDate();

//       result.setDate(Math.min(originalDay, lastDay));
//       break;
//     }

//     default:
//       throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid validity type');
//   }

//   return result;
// };

// // ==========================================
// // REFUND HELPERS
// // ==========================================

// const calculateUnusedPeriodRefund = ({ payment, periodStart, periodEnd }) => {
//   const start = new Date(periodStart);
//   const end = new Date(periodEnd);
//   const now = new Date();

//   if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Valid subscription billing dates are required to calculate refund');
//   }

//   const paidAmount = Number(payment.payableAmount || 0);
//   const alreadyRefunded = Number(payment.refundAmount || 0);

//   if (
//     !Number.isFinite(paidAmount) ||
//     paidAmount <= 0 ||
//     !Number.isFinite(alreadyRefunded) ||
//     alreadyRefunded < 0 ||
//     alreadyRefunded > paidAmount
//   ) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid payment amount or refund amount');
//   }

//   if (now >= end) return 0;

//   const totalDuration = end.getTime() - start.getTime();

//   const unusedDuration = now <= start ? totalDuration : end.getTime() - now.getTime();

//   const unusedRatio = Math.max(0, Math.min(1, unusedDuration / totalDuration));

//   const grossUnusedAmount = roundAmount(paidAmount * unusedRatio);

//   return Math.max(0, roundAmount(grossUnusedAmount - alreadyRefunded));
// };

// const getLatestAutoPayPayment = async (subscription) => {
//   return Payment.findOne({
//     userId: subscription.userId,
//     razorpaySubscriptionId: subscription.razorpaySubscriptionId,
//     paymentType: 'autopay',
//     status: {
//       $in: ['paid', 'partially_refunded'],
//     },
//     isDeleted: false,
//     razorpayPaymentId: {
//       $type: 'string',
//     },
//   }).sort({
//     subscriptionStartDate: -1,
//     createdAt: -1,
//   });
// };

// /**
//  * Creates a local pending refund reservation before calling Razorpay.
//  *
//  * The refund.processed webhook is responsible for updating refundAmount.
//  * A pending refund must not be blindly submitted again.
//  */
// const createAutoPayRefund = async ({
//   payment,
//   refundAmount,
//   reason,
//   autoPaySubscriptionId,
//   idempotencyKey: suppliedIdempotencyKey,
// }) => {
//   const amount = roundAmount(refundAmount);

//   if (!payment || !payment.razorpayPaymentId) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Paid Razorpay payment not found for refund');
//   }

//   if (!Number.isFinite(amount) || amount <= 0) {
//     return {
//       success: true,
//       refunded: false,
//       amount: 0,
//       message: 'No unused amount is eligible for refund',
//     };
//   }

//   // Use a stable key for cancellation requests.
//   const idempotencyKey =
//     suppliedIdempotencyKey || ['autopay-cancel', String(autoPaySubscriptionId), String(payment._id)].join('_');

//   const existingPayment = await Payment.findById(payment._id);

//   const existingRefund = existingPayment?.refunds?.find((refund) => refund.idempotencyKey === idempotencyKey);

//   if (existingRefund) {
//     return {
//       success: ['pending', 'processed'].includes(existingRefund.status),
//       alreadyRequested: true,
//       pending: existingRefund.status === 'pending',
//       amount: existingRefund.amount,
//       refundId: existingRefund.razorpayRefundId || null,
//       status: existingRefund.status,
//       message: 'Refund request already exists',
//     };
//   }

//   const alreadyPending = (existingPayment?.refunds || []).some((refund) => refund.status === 'pending');

//   if (alreadyPending) {
//     throw new ApiError(httpStatus.CONFLICT, 'Another refund is pending. Reconcile it before requesting another refund.');
//   }

//   const paidAmount = roundAmount(Number(existingPayment?.payableAmount || 0));

//   const alreadyRefunded = roundAmount(Number(existingPayment?.refundAmount || 0));

//   const remainingAmount = roundAmount(paidAmount - alreadyRefunded);

//   if (!Number.isFinite(paidAmount) || paidAmount <= 0 || amount > remainingAmount) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Refund amount exceeds the remaining refundable amount');
//   }

//   const requestedAt = new Date();

//   const refundEntry = {
//     amount,
//     status: 'pending',
//     reason,
//     idempotencyKey,
//     requestedAt,
//   };

//   const reservation = await Payment.updateOne(
//     {
//       _id: payment._id,
//       status: {
//         $in: ['paid', 'partially_refunded'],
//       },
//       refundAmount: alreadyRefunded,
//       'refunds.idempotencyKey': {
//         $ne: idempotencyKey,
//       },
//       refunds: {
//         $not: {
//           $elemMatch: {
//             status: 'pending',
//           },
//         },
//       },
//     },
//     {
//       $push: {
//         refunds: refundEntry,
//       },
//       $set: {
//         refundStatus: 'pending',
//         refundReason: reason,
//         refundRequestedAt: requestedAt,
//         refundFailureReason: null,
//       },
//     }
//   );

//   if (reservation.modifiedCount !== 1) {
//     throw new ApiError(httpStatus.CONFLICT, 'Unable to reserve refund. Payment or refund state has changed.');
//   }

//   const reservedPayment = await Payment.findById(payment._id);

//   const reservedRefund = reservedPayment?.refunds?.find((item) => item.idempotencyKey === idempotencyKey);

//   if (!reservedRefund) {
//     throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Refund reservation could not be verified');
//   }

//   try {
//     const razorpayRefund = await razorpay.payments.refund(payment.razorpayPaymentId, {
//       amount: toPaise(amount),
//       notes: {
//         reason,
//         autoPaySubscriptionId: String(autoPaySubscriptionId),
//         localRefundId: String(reservedRefund._id),
//         idempotencyKey,
//       },
//     });

//     if (!razorpayRefund?.id) {
//       return {
//         success: false,
//         pending: true,
//         amount,
//         message: 'Refund outcome is uncertain. Reconciliation is required.',
//       };
//     }

//     await Payment.updateOne(
//       {
//         _id: payment._id,
//         'refunds._id': reservedRefund._id,
//       },
//       {
//         $set: {
//           'refunds.$.razorpayRefundId': razorpayRefund.id,
//           'refunds.$.gatewayResponse': razorpayRefund,
//         },
//       }
//     );

//     return {
//       success: razorpayRefund.status !== 'failed',
//       pending: true,
//       amount,
//       refundId: razorpayRefund.id,
//       status: razorpayRefund.status,
//       message: 'Refund submitted. Waiting for Razorpay webhook confirmation.',
//     };
//   } catch (error) {
//     // Keep the pending reservation: the gateway outcome may be uncertain.
//     await Payment.updateOne(
//       {
//         _id: payment._id,
//         'refunds._id': reservedRefund._id,
//         'refunds.status': 'pending',
//       },
//       {
//         $set: {
//           refundFailureReason: error.message || 'Refund outcome is uncertain. Reconciliation is required.',
//         },
//       }
//     );

//     return {
//       success: false,
//       pending: true,
//       amount,
//       message: 'Refund outcome is uncertain. Check Razorpay before retrying.',
//     };
//   }
// };

// // ==========================================
// // BILLING FREQUENCY
// // ==========================================

// // const getBillingFrequency = (validity, validityType) => {
// //   const value = Number(validity);

// //   if (!Number.isInteger(value) || value <= 0) {
// //     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid subscription plan validity');
// //   }

// //   const units = {
// //     days: 'daily',
// //     months: 'monthly',
// //     years: 'yearly',
// //   };

// //   const period = units[validityType];

// //   if (!period) {
// //     throw new ApiError(httpStatus.BAD_REQUEST, 'AutoPay supports days, months and years billing only');
// //   }

// //   if (validityType === 'days' && value > 7) {
// //     throw new ApiError(httpStatus.BAD_REQUEST, 'Daily billing interval cannot exceed 7 days');
// //   }

// //   if (validityType === 'months' && value > 12) {
// //     throw new ApiError(httpStatus.BAD_REQUEST, 'Monthly billing interval cannot exceed 12 months');
// //   }

// //   if (validityType === 'years' && value > 1) {
// //     throw new ApiError(httpStatus.BAD_REQUEST, 'Yearly billing interval cannot exceed 1 year');
// //   }

// //   return {
// //     period,
// //     interval: value,
// //   };
// // };
// const getBillingFrequency = (validity, validityType) => {
//   const value = Number(validity);

//   if (!Number.isInteger(value) || value <= 0) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid subscription plan validity');
//   }

//   switch (validityType) {
//     case 'days':
//       if (value < 7) {
//         throw new ApiError(
//           httpStatus.BAD_REQUEST,
//           'AutoPay needs a billing period of at least 7 days. Use one-time payment for shorter plans.'
//         );
//       }
//       if (value % 7 === 0) return { period: 'weekly', interval: value / 7 };
//       return { period: 'daily', interval: value };

//     case 'months':
//       if (value > 12) {
//         throw new ApiError(httpStatus.BAD_REQUEST, 'Monthly billing interval cannot exceed 12 months');
//       }
//       return { period: 'monthly', interval: value };

//     case 'years':
//       if (value > 1) {
//         throw new ApiError(httpStatus.BAD_REQUEST, 'Yearly billing interval cannot exceed 1 year');
//       }
//       return { period: 'yearly', interval: value };

//     case 'minutes':
//       throw new ApiError(
//         httpStatus.BAD_REQUEST,
//         'Razorpay AutoPay does not support minute-based billing. Use one-time payment for this plan.'
//       );

//     default:
//       throw new ApiError(httpStatus.BAD_REQUEST, 'Unsupported subscription validity type');
//   }
// };



// // ==========================================
// // CREATE RAZORPAY PLAN
// // ==========================================
// const throwRazorpayError = (error, fallbackMessage) => {
//   const description = error?.error?.description || error?.message || 'Unknown Razorpay error';
//   console.error(fallbackMessage, JSON.stringify(error?.error || { message: error?.message }));

//   const status = error?.statusCode >= 400 && error?.statusCode < 500
//     ? httpStatus.BAD_REQUEST
//     : httpStatus.BAD_GATEWAY;

//   throw new ApiError(status, `${fallbackMessage}: ${description}`);
// };

// const createRazorpayPlan = async ({ name, amount, currency, period, interval, description }) => {
//   try {
//     return await razorpay.plans.create({
//       period,
//       interval,
//       item: {
//         name,
//         amount: toPaise(amount),
//         currency,
//         description: description || name,
//       },
//     });
//   } catch (error) {
//     return throwRazorpayError(error, 'Razorpay plan creation failed');
//   }
// };
// // const createRazorpayPlan = async ({ name, amount, currency, period, interval, description }) => {
// //   return razorpay.plans.create({
// //     period,
// //     interval,
// //     item: {
// //       name,
// //       amount: toPaise(amount),
// //       currency,
// //       description: description || name,
// //     },
// //   });
// // };
// // ==========================================
// // FREE TRIAL LIFETIME RESERVATION
// // ==========================================

// const claimFreeTrial = async (userId, autoPaySubscriptionId) => {
//   const user = await User.findOneAndUpdate(
//     {
//       _id: userId,
//       freeTrialUsed: { $ne: true },
//       $or: [{ freeTrialSubscriptionId: null }, { freeTrialSubscriptionId: { $exists: false } }],
//     },
//     {
//       $set: {
//         freeTrialSubscriptionId: autoPaySubscriptionId,
//       },
//     },
//     { new: true }
//   );

//   if (!user) {
//     throw new ApiError(httpStatus.CONFLICT, 'Free trial has already been used or is currently reserved');
//   }

//   return user;
// };

// const confirmFreeTrialClaim = async (userId, autoPaySubscriptionId) => {
//   const result = await User.updateOne(
//     {
//       _id: userId,
//       freeTrialSubscriptionId: autoPaySubscriptionId,
//       freeTrialUsed: { $ne: true },
//     },
//     {
//       $set: {
//         freeTrialUsed: true,
//         freeTrialUsedAt: new Date(),
//       },
//     }
//   );

//   return result.modifiedCount === 1;
// };

// const releaseFreeTrialClaim = async (userId, autoPaySubscriptionId) => {
//   await User.updateOne(
//     {
//       _id: userId,
//       freeTrialSubscriptionId: autoPaySubscriptionId,
//       freeTrialUsed: { $ne: true },
//     },
//     {
//       $set: {
//         freeTrialSubscriptionId: null,
//       },
//     }
//   );
// };

// // ==========================================
// // SALES OFFER RESERVATION
// // ==========================================

// const reserveSalesOffer = async ({ salesRegistrationId, userId, subscriptionPlanId }) => {
//   if (!salesRegistrationId) return null;

//   if (!isValidObjectId(salesRegistrationId)) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid sales registration ID');
//   }

//   const now = new Date();

//   const registration = await SalesRegistration.findOneAndUpdate(
//     {
//       _id: salesRegistrationId,
//       customerId: userId,
//       subscriptionId: subscriptionPlanId,
//       status: 'active',
//       isDeleted: false,

//       $expr: {
//         $lt: [
//           {
//             $add: [{ $ifNull: ['$discountUsedCount', 0] }, { $ifNull: ['$discountReservedCount', 0] }],
//           },
//           '$discountMaxUses',
//         ],
//       },

//       $and: [
//         {
//           $or: [{ discountStartDate: null }, { discountStartDate: { $lte: now } }],
//         },
//         {
//           $or: [{ discountEndDate: null }, { discountEndDate: { $gte: now } }],
//         },
//       ],
//     },
//     {
//       $inc: { discountReservedCount: 1 },
//     },
//     { new: true }
//   );

//   if (!registration) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Sales offer is invalid, expired, fully reserved or not assigned to this customer'
//     );
//   }

//   return registration;
// };

// const releaseSalesOffer = async (salesRegistrationId) => {
//   if (!salesRegistrationId) return;

//   await SalesRegistration.updateOne(
//     {
//       _id: salesRegistrationId,
//       discountReservedCount: { $gt: 0 },
//     },
//     {
//       $inc: { discountReservedCount: -1 },
//     }
//   );
// };

// // ==========================================
// // DISCOUNT CALCULATION
// // ==========================================

// const calculateDiscount = (amount, discountType, discountValue) => {
//   let discount = 0;

//   if (discountType === 'percentage') {
//     discount = (amount * discountValue) / 100;
//   } else if (discountType === 'fixed') {
//     discount = discountValue;
//   } else {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid discount type');
//   }

//   discount = Math.min(discount, amount);

//   const discountAmount = roundAmount(discount);

//   return {
//     discountAmount,
//     discountedAmount: roundAmount(amount - discountAmount),
//   };
// };

// const validateSalesOffer = async ({ registration, paidPlan, totalCount }) => {
//   if (roundAmount(registration.originalAmount) !== roundAmount(Number(paidPlan.amount))) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Sales registration original amount does not match subscription plan amount');
//   }

//   const discountType = registration.discountType;
//   const discountValue = Number(registration.discountValue);
//   let discountCycles = Number(registration.discountDurationCycles);

//   if (!Number.isFinite(discountValue) || discountValue <= 0) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid sales discount value');
//   }

//   if (discountType === 'percentage' && discountValue > 100) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Percentage discount cannot exceed 100');
//   }

//   if (!['percentage', 'fixed'].includes(discountType)) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid sales discount type');
//   }

//   if (!Number.isInteger(discountCycles) || discountCycles <= 0) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid sales discount duration cycles');
//   }

//   const regularAmount = Number(paidPlan.finalAmount);

//   const discount = calculateDiscount(regularAmount, discountType, discountValue);

//   if (discount.discountedAmount <= 0) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Zero-value AutoPay subscriptions are not supported');
//   }

//   discountCycles = Math.min(discountCycles, totalCount);

//   return {
//     discountType,
//     discountValue,
//     discountAmount: discount.discountAmount,
//     discountedAmount: discount.discountedAmount,
//     discountCycles,
//     salesmanId: registration.salesmanId,
//   };
// };

// // ==========================================
// // VALIDATE TRIAL AND PAID PLANS
// // ==========================================

// const validateFreeTrialPlan = (trialPlan) => {
//   if (trialPlan.isFreeTrialPlan !== true) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Selected plan is not configured as a Free Trial plan');
//   }

//   if (roundAmount(trialPlan.amount) !== FREE_TRIAL_AMOUNT || roundAmount(trialPlan.finalAmount) !== FREE_TRIAL_AMOUNT) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Free Trial plan amount and final amount must both be ₹1');
//   }

//   const trialDays = Number(trialPlan.validity);
//   if (!Number.isInteger(trialDays) || trialDays < 1 || trialPlan.validityType !== 'days') {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Free Trial must be configured in whole days');
//   }

//   if (String(trialPlan.currency || 'INR').toUpperCase() !== 'INR') {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Free Trial currency must be INR');
//   }
// };

// const validatePaidPlan = (paidPlan) => {
//   if (paidPlan.isFreeTrialPlan === true) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'The next plan must be a paid plan');
//   }

//   if (
//     !Number.isFinite(Number(paidPlan.amount)) ||
//     Number(paidPlan.amount) <= 0 ||
//     !Number.isFinite(Number(paidPlan.finalAmount)) ||
//     Number(paidPlan.finalAmount) <= 0
//   ) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Selected paid plan has an invalid amount');
//   }

//   getBillingFrequency(paidPlan.validity, paidPlan.validityType);
// };

// // ==========================================
// // CREATE RAZORPAY ₹1 TRIAL ORDER
// // ==========================================

// const createFreeTrialOrder = async ({ subscription, user, trialPlan }) => {
//   const receipt = `trial_${subscription._id.toString().slice(-20)}`;

//   const order = await razorpay.orders.create({
//     amount: toPaise(FREE_TRIAL_AMOUNT),
//     currency: 'INR',
//     receipt,
//     notes: {
//       type: 'free_trial',
//       autoPaySubscriptionId: subscription._id.toString(),
//       userId: user._id.toString(),
//       trialPlanId: trialPlan._id.toString(),
//       nextPlanId: subscription.nextPlanId.toString(),
//     },
//   });

//   if (!order?.id) {
//     throw new Error('Razorpay did not return a Free Trial order ID');
//   }

//   // trialOrderId must be added to AutoPaySubscription schema.
//   subscription.trialOrderId = order.id;
//   subscription.trialOrderReceipt = receipt;

//   addHistory(
//     subscription,
//     'trial.order_created',
//     'success',
//     '₹1 Free Trial order created. Trial begins after successful payment.',
//     {
//       trialOrderId: order.id,
//       amount: FREE_TRIAL_AMOUNT,
//       currency: 'INR',
//     }
//   );

//   await subscription.save();

//   return order;
// };
// // ==========================================
// // CREATE AUTOPAY SUBSCRIPTION
// // ==========================================

// // ==========================================
// // SALES OFFER ASSIGNMENT HELPERS
// // (place above createAutoPaySubscription)
// // ==========================================

// const hasSalesDiscount = (registration) =>
//   ['percentage', 'fixed'].includes(registration?.discountType) && Number(registration?.discountValue) > 0;

// const assertSalesAssignment = async ({ salesRegistrationId, userId, paidPlan, selectedPlan, isFreeTrial }) => {
//   if (!isValidObjectId(salesRegistrationId)) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid sales registration ID');
//   }

//   const assignment = await SalesRegistration.findOne({
//     _id: salesRegistrationId,
//     customerId: userId,
//     status: 'active',
//     isDeleted: false,
//   }).lean();

//   if (!assignment) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Sales offer is not valid for this customer');
//   }

//   if (String(assignment.subscriptionId) !== String(paidPlan._id)) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Sales offer is assigned to a different subscription plan');
//   }

//   if (isFreeTrial) {
//     const offeredTrialId = assignment.offerType === 'trial_then_paid' ? assignment.trialPlanId : null;

//     if (!offeredTrialId || String(offeredTrialId) !== String(selectedPlan._id)) {
//       throw new ApiError(httpStatus.BAD_REQUEST, 'This Free Trial is not part of the sales offer');
//     }
//   }

//   return assignment;
// };

// // ==========================================
// // CREATE AUTOPAY SUBSCRIPTION
// // ==========================================

// const createAutoPaySubscription = async (body, loggedInUser) => {
//   const userId = getUserId(loggedInUser);

//   if (!userId || !isValidObjectId(userId)) {
//     throw new ApiError(httpStatus.UNAUTHORIZED, 'Valid logged-in user is required');
//   }

//   const { subscriptionPlanId, nextPlanId, salesRegistrationId, totalBillingCycles } = body;

//   if (!isValidObjectId(subscriptionPlanId)) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid subscription plan ID');
//   }

//   const user = await User.findById(userId);

//   if (!user) {
//     throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
//   }

//   const selectedPlan = await SubscriptionPlan.findOne({
//     _id: subscriptionPlanId,
//     status: 'active',
//     isDeleted: false,
//   });

//   if (!selectedPlan) {
//     throw new ApiError(httpStatus.NOT_FOUND, 'Subscription plan not found or inactive');
//   }

//   const isFreeTrial = selectedPlan.isFreeTrialPlan === true;

//   let paidPlan = selectedPlan;

//   if (isFreeTrial) {
//     validateFreeTrialPlan(selectedPlan);

//     if (!isValidObjectId(nextPlanId)) {
//       throw new ApiError(httpStatus.BAD_REQUEST, 'Please select the paid plan that starts after the Free Trial');
//     }

//     paidPlan = await SubscriptionPlan.findOne({
//       _id: nextPlanId,
//       status: 'active',
//       isDeleted: false,
//       isFreeTrialPlan: { $ne: true },
//     });

//     if (!paidPlan) {
//       throw new ApiError(httpStatus.BAD_REQUEST, 'Selected next paid plan was not found or is inactive');
//     }

//     validatePaidPlan(paidPlan);

//     if (user.freeTrialUsed === true || user.freeTrialSubscriptionId) {
//       throw new ApiError(httpStatus.CONFLICT, 'Free Trial has already been used or is currently reserved');
//     }
//   } else if (nextPlanId) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'nextPlanId is only allowed for Free Trial subscriptions');
//   }

//   validatePaidPlan(paidPlan);

//   const regularAmount = roundAmount(Number(paidPlan.finalAmount));

//   const currency = String(paidPlan.currency || 'INR').toUpperCase();

//   const billingFrequency = getBillingFrequency(paidPlan.validity, paidPlan.validityType);

//   const totalCount = Number(totalBillingCycles || MAX_BILLING_CYCLES);

//   if (!Number.isInteger(totalCount) || totalCount <= 0 || totalCount > MAX_BILLING_CYCLES) {
//     throw new ApiError(httpStatus.BAD_REQUEST, `Total billing cycles must be between 1 and ${MAX_BILLING_CYCLES}`);
//   }

//   let registration = null; // set only when a discount is actually reserved
//   let salesRegistrationRef = null; // set whenever a sales registration is linked
//   let discountAmount = 0;
//   let discountedAmount = regularAmount;
//   let discountType = null;
//   let discountValue = 0;
//   let discountCycles = 0;
//   let salesmanId = null;

//   if (salesRegistrationId) {
//     const assignment = await assertSalesAssignment({
//       salesRegistrationId,
//       userId: user._id,
//       paidPlan,
//       selectedPlan,
//       isFreeTrial,
//     });

//     salesRegistrationRef = assignment._id;
//     salesmanId = assignment.salesmanId;

//     // A registration without a discount is only linked to the sales person.
//     // Nothing is reserved, so nothing needs to be redeemed or released later.
//     if (hasSalesDiscount(assignment)) {
//       registration = await reserveSalesOffer({
//         salesRegistrationId: assignment._id,
//         userId: user._id,
//         subscriptionPlanId: paidPlan._id,
//       });

//       try {
//         const salesDiscount = await validateSalesOffer({
//           registration,
//           paidPlan,
//           totalCount,
//         });

//         discountType = salesDiscount.discountType;
//         discountValue = salesDiscount.discountValue;
//         discountAmount = salesDiscount.discountAmount;
//         discountedAmount = salesDiscount.discountedAmount;
//         discountCycles = salesDiscount.discountCycles;
//         salesmanId = salesDiscount.salesmanId;
//       } catch (error) {
//         await releaseSalesOffer(registration._id);
//         throw error;
//       }
//     }
//   }

//   let autoPayRecord = null;
//   let trialClaimed = false;

//   try {
//     const regularRazorpayPlan = await createRazorpayPlan({
//       name: `${paidPlan.planName} Regular`,
//       amount: regularAmount,
//       currency,
//       ...billingFrequency,
//       description: `Regular AutoPay plan: ${paidPlan.planName}`,
//     });

//     let discountedRazorpayPlan = null;

//     if (discountCycles > 0 && discountAmount > 0) {
//       discountedRazorpayPlan = await createRazorpayPlan({
//         name: `${paidPlan.planName} Discounted`,
//         amount: discountedAmount,
//         currency,
//         ...billingFrequency,
//         description: `Discounted AutoPay plan: ${paidPlan.planName}`,
//       });
//     }

//     const selectedRazorpayPlanId = discountedRazorpayPlan ? discountedRazorpayPlan.id : regularRazorpayPlan.id;

//     autoPayRecord = await AutoPaySubscription.create({
//       userId: user._id,
//       userEmail: user.email,

//       subscriptionPlanId: paidPlan._id,
//       planName: paidPlan.planName,
//       planCode: paidPlan.planCode,

//       currency,

//       regularAmount,
//       discountedAmount,

//       salesRegistrationId: salesRegistrationRef,

//       salesmanId,

//       discountType,
//       discountValue,
//       discountAmount,
//       discountDurationCycles: discountCycles,
//       discountCyclesConsumed: 0,

//       salesOfferReservationStatus: registration ? 'reserved' : 'none',

//       validity: paidPlan.validity,
//       validityType: paidPlan.validityType,

//       currentBillingCycle: 0,
//       billingPhase: discountedRazorpayPlan ? 'discounted' : 'regular',

//       razorpayPlanId: selectedRazorpayPlanId,
//       razorpayDiscountPlanId: discountedRazorpayPlan?.id || null,
//       razorpayFullPlanId: regularRazorpayPlan.id,

//       totalBillingCycles: totalCount,
//       paidBillingCycles: 0,

//       discountTransitionScheduled: false,

//       isFreeTrial,
//       trialStatus: isFreeTrial ? 'scheduled' : 'none',

//       trialPlanId: isFreeTrial ? selectedPlan._id : null,

//       trialValidity: isFreeTrial ? selectedPlan.validity : null,

//       trialValidityType: isFreeTrial ? selectedPlan.validityType : null,

//       // Dynamic: taken from the trial plan configured by admin (3, 7, 10 days...)
//       trialDurationDays: isFreeTrial ? Number(selectedPlan.validity) : 0,

//       trialStartDate: null,
//       trialEndDate: null,
//       trialClaimedAt: isFreeTrial ? new Date() : null,
//       trialCompletedAt: null,
//       trialPaymentId: null,
//       trialOrderId: null,
//       trialOrderReceipt: null,

//       nextPlanId: isFreeTrial ? paidPlan._id : null,

//       nextPlanName: isFreeTrial ? paidPlan.planName : null,

//       nextPlanCode: isFreeTrial ? paidPlan.planCode : null,

//       nextPlanAmount: isFreeTrial ? regularAmount : null,

//       nextPlanValidity: isFreeTrial ? paidPlan.validity : null,

//       nextPlanValidityType: isFreeTrial ? paidPlan.validityType : null,

//       billingStartsAt: null,
//       trialTransitionCompleted: false,

//       status: 'created',
//       mandateStatus: 'created',

//       notes: {
//         discountCycles,
//         isFreeTrial,
//         trialPlanId: isFreeTrial ? selectedPlan._id.toString() : null,
//         nextPlanId: isFreeTrial ? paidPlan._id.toString() : null,
//       },

//       history: [],
//     });

//     if (isFreeTrial) {
//       await claimFreeTrial(user._id, autoPayRecord._id);

//       trialClaimed = true;

//       addHistory(
//         autoPayRecord,
//         'trial.reserved',
//         'success',
//         'Free Trial reserved. Lifetime usage will be confirmed after successful ₹1 payment.',
//         {
//           trialPlanId: selectedPlan._id,
//           nextPlanId: paidPlan._id,
//         }
//       );

//       await autoPayRecord.save();

//       // Create a separate ₹1 order.
//       const order = await createFreeTrialOrder({
//         subscription: autoPayRecord,
//         user,
//         trialPlan: selectedPlan,
//       });

//       return {
//         message: 'Free Trial order created successfully',
//         data: autoPayRecord,
//         razorpay: {
//           orderId: order.id,
//           amount: order.amount,
//           currency: order.currency,
//           receipt: order.receipt,
//           keyId: process.env.RAZORPAY_KEY_ID,
//         },
//       };
//     }

//     // Normal paid AutoPay subscription.
//     const razorpaySubscription = await razorpay.subscriptions.create({
//       plan_id: selectedRazorpayPlanId,
//       total_count: totalCount,
//       quantity: 1,
//       customer_notify: true,
//       notes: {
//         autoPaySubscriptionId: autoPayRecord._id.toString(),
//         userId: user._id.toString(),
//         subscriptionPlanId: paidPlan._id.toString(),
//         salesRegistrationId: salesRegistrationRef ? salesRegistrationRef.toString() : '',
//         isFreeTrial: 'false',
//       },
//     });

//     if (!razorpaySubscription?.id) {
//       throw new Error('Razorpay did not return a subscription ID');
//     }

//     autoPayRecord.razorpaySubscriptionId = razorpaySubscription.id;

//     autoPayRecord.razorpayShortUrl = razorpaySubscription.short_url || null;

//     addHistory(autoPayRecord, 'subscription.created', 'success', 'Razorpay AutoPay subscription created', {
//       razorpaySubscriptionId: razorpaySubscription.id,
//       razorpayPlanId: selectedRazorpayPlanId,
//     });

//     await autoPayRecord.save();

//     return {
//       message: 'AutoPay subscription created successfully',
//       data: autoPayRecord,
//       razorpay: {
//         subscriptionId: razorpaySubscription.id,
//         shortUrl: razorpaySubscription.short_url,
//         status: razorpaySubscription.status,
//         startAt: razorpaySubscription.start_at || null,
//       },
//     };
//   } catch (error) {
//     if (autoPayRecord) {
//       // Keep the reservation if a trial order was created.
//       // Otherwise, safely release the trial claim and offer.
//       const latestRecord = await AutoPaySubscription.findById(autoPayRecord._id);

//       const hasTrialOrder = Boolean(latestRecord?.trialOrderId);

//       if (!hasTrialOrder) {
//         if (trialClaimed) {
//           await releaseFreeTrialClaim(user._id, autoPayRecord._id);
//         }

//         if (registration) {
//           await releaseSalesOffer(registration._id);
//         }

//         await AutoPaySubscription.deleteOne({
//           _id: autoPayRecord._id,
//         });
//       } else {
//         addHistory(
//           autoPayRecord,
//           'trial.order_creation_error',
//           'failed',
//           'Trial order flow encountered an error. Reservation retained for reconciliation.',
//           { error: error.message }
//         );

//         await autoPayRecord.save().catch(() => null);
//       }
//     } else if (registration) {
//       await releaseSalesOffer(registration._id);
//     }

//     throw error;
//   }
// };


// // ==========================================
// // CREATE PAID RAZORPAY SUBSCRIPTION
// // AFTER SUCCESSFUL ₹1 TRIAL PAYMENT
// // ==========================================

// const createPaidSubscriptionAfterTrial = async (autoPaySubscriptionId, trialPayment) => {
//   const subscriptionId = autoPaySubscriptionId;

//   if (!subscriptionId || !trialPayment?.id) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'AutoPay subscription ID and verified trial payment are required');
//   }

//   const now = new Date();
//   const staleLockTime = new Date(now.getTime() - 10 * 60 * 1000);

//   // ----------------------------------------------------------
//   // 1. ATOMIC LOCK
//   // ----------------------------------------------------------

//   let subscription = await AutoPaySubscription.findOneAndUpdate(
//     {
//       _id: subscriptionId,
//       isDeleted: false,
//       isFreeTrial: true,
//       trialStatus: 'active',
//       trialOrderStatus: 'paid',
//       $or: [
//         {
//           trialTransitionStatus: {
//             $in: ['pending', 'failed'],
//           },
//         },
//         {
//           trialTransitionStatus: 'creating',
//           trialTransitionLockAt: {
//             $lt: staleLockTime,
//           },
//         },
//       ],
//     },
//     {
//       $set: {
//         trialTransitionStatus: 'creating',
//         trialTransitionLockAt: now,
//       },
//     },
//     {
//       new: true,
//     }
//   );

//   // ----------------------------------------------------------
//   // 2. CHECK WHETHER ANOTHER WEBHOOK ALREADY CREATED IT
//   // ----------------------------------------------------------

//   if (!subscription) {
//     subscription = await AutoPaySubscription.findById(subscriptionId);

//     if (!subscription) {
//       throw new ApiError(httpStatus.NOT_FOUND, 'AutoPay subscription not found');
//     }

//     if (subscription.razorpaySubscriptionId) {
//       return subscription;
//     }

//     if (subscription.trialTransitionStatus === 'creating') {
//       return {
//         success: true,
//         pending: true,
//         message: 'Paid subscription creation is already in progress',
//       };
//     }

//     throw new ApiError(httpStatus.CONFLICT, 'Paid subscription transition cannot be started');
//   }

//   try {
//     // --------------------------------------------------------
//     // 3. VALIDATE FUTURE PAID PLAN
//     // --------------------------------------------------------

//     if (!subscription.nextPlanId) {
//       throw new ApiError(httpStatus.BAD_REQUEST, 'Future paid subscription plan is missing');
//     }

//     const nextPlan = await SubscriptionPlan.findOne({
//       _id: subscription.nextPlanId,
//       status: 'active',
//       isDeleted: false,
//       isFreeTrialPlan: {
//         $ne: true,
//       },
//     });

//     if (!nextPlan) {
//       throw new ApiError(httpStatus.NOT_FOUND, 'Selected future paid plan not found');
//     }

//     // --------------------------------------------------------
//     // 4. DETERMINE THE FIRST PAID PLAN
//     // --------------------------------------------------------

//     const discountCycles = Number(subscription.discountDurationCycles || 0);

//     const hasDiscount =
//       Boolean(subscription.salesRegistrationId) && discountCycles > 0 && Boolean(subscription.razorpayDiscountPlanId);

//     const razorpayPlanId = hasDiscount ? subscription.razorpayDiscountPlanId : subscription.razorpayFullPlanId;

//     if (!razorpayPlanId) {
//       throw new ApiError(httpStatus.BAD_REQUEST, 'Razorpay paid plan ID is missing');
//     }

//     // --------------------------------------------------------
//     // 5. VALIDATE TRIAL END DATE
//     // --------------------------------------------------------

//     const startAtDate = subscription.trialEndDate;

//     if (!startAtDate || new Date(startAtDate).getTime() <= Date.now()) {
//       throw new ApiError(httpStatus.BAD_REQUEST, 'Trial end date must be in the future');
//     }

//     const startAt = Math.floor(new Date(startAtDate).getTime() / 1000);

//     // --------------------------------------------------------
//     // 6. CREATE RAZORPAY SUBSCRIPTION
//     // --------------------------------------------------------

//     const razorpaySubscription = await razorpay.subscriptions.create({
//       plan_id: razorpayPlanId,

//       total_count: Math.min(Number(subscription.totalBillingCycles || 100), MAX_BILLING_CYCLES),

//       quantity: 1,

//       customer_notify: 1,

//       start_at: startAt,

//       notes: {
//         autoPaySubscriptionId: String(subscription._id),
//         userId: String(subscription.userId),
//         nextPlanId: String(nextPlan._id),
//         trialPaymentId: String(trialPayment.id),
//         salesRegistrationId: subscription.salesRegistrationId ? String(subscription.salesRegistrationId) : '',
//         isFreeTrialTransition: 'true',
//       },
//     });

//     // --------------------------------------------------------
//     // 7. SAVE PAID SUBSCRIPTION
//     // --------------------------------------------------------

//     subscription.razorpaySubscriptionId = razorpaySubscription.id;

//     subscription.razorpayPlanId = razorpayPlanId;

//     subscription.status = 'created';

//     subscription.nextBillingDate = startAtDate;

//     subscription.trialTransitionStatus = 'created';

//     subscription.trialTransitionCompleted = true;

//     subscription.trialTransitionLockAt = null;

//     subscription.razorpaySubscriptionHistory.push({
//       razorpayPlanId,
//       phase: hasDiscount ? 'discounted' : 'regular',
//       startAt: startAtDate,
//       createdAt: new Date(),
//     });

//     subscription.history.push({
//       event: 'trial.paid_subscription.created',
//       status: 'created',
//       message: 'Future paid Razorpay subscription created successfully',
//       payload: {
//         razorpaySubscriptionId: razorpaySubscription.id,
//         razorpayPlanId,
//         startAt: startAtDate,
//         nextPlanId: nextPlan._id,
//         trialPaymentId: trialPayment.id,
//       },
//     });

//     await subscription.save();

//     return subscription;
//   } catch (error) {
//     await AutoPaySubscription.updateOne(
//       {
//         _id: subscriptionId,
//         trialTransitionStatus: 'creating',
//       },
//       {
//         $set: {
//           trialTransitionStatus: 'failed',
//           trialTransitionLockAt: null,
//         },
//         $push: {
//           history: {
//             event: 'trial.paid_subscription.creation_failed',
//             status: 'failed',
//             message: error.message,
//             createdAt: new Date(),
//           },
//         },
//       }
//     );

//     throw error;
//   }
// };
// // ==========================================
// // GET AUTOPAY SUBSCRIPTION
// // ==========================================

// const getAutoPaySubscription = async (subscriptionId, loggedInUser) => {
//   const userId = getUserId(loggedInUser);

//   if (!isValidObjectId(subscriptionId) || !userId || !isValidObjectId(userId)) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid AutoPay subscription ID or user ID');
//   }

//   const subscription = await AutoPaySubscription.findOne({
//     _id: subscriptionId,
//     userId,
//     isDeleted: false,
//   });

//   if (!subscription) {
//     throw new ApiError(httpStatus.NOT_FOUND, 'AutoPay subscription not found');
//   }

//   return subscription;
// };

// // ==========================================
// // FETCH RAZORPAY SUBSCRIPTION
// // ==========================================

// const fetchRazorpaySubscription = async (subscriptionId, loggedInUser) => {
//   const subscription = await getAutoPaySubscription(subscriptionId, loggedInUser);

//   if (!subscription.razorpaySubscriptionId) {
//     return {
//       data: subscription,
//       razorpay: null,
//       message: subscription.isFreeTrial
//         ? 'Paid Razorpay subscription will be created after successful ₹1 trial payment'
//         : 'Razorpay subscription ID is not available',
//     };
//   }

//   const razorpayData = await razorpay.subscriptions.fetch(subscription.razorpaySubscriptionId);

//   return {
//     data: subscription,
//     razorpay: razorpayData,
//   };
// };

// // ==========================================
// // CANCEL AUTOPAY + PRORATED REFUND
// // ==========================================

// const cancelAutoPaySubscription = async (subscriptionId, loggedInUser, cancelAtCycleEnd = true) => {
//   const subscription = await getAutoPaySubscription(subscriptionId, loggedInUser);

//   if (['cancelled', 'completed', 'expired'].includes(subscription.status)) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'AutoPay subscription is already ended');
//   }

//   // Before trial payment: cancel locally and release the trial claim.
//   if (subscription.isFreeTrial === true && !subscription.trialPaymentId) {
//     if (subscription.razorpaySubscriptionId) {
//       await razorpay.subscriptions.cancel(subscription.razorpaySubscriptionId, false);
//     }

//     subscription.status = 'cancelled';
//     subscription.trialStatus = 'cancelled';
//     subscription.cancelledAt = new Date();

//     await releaseFreeTrialClaim(subscription.userId, subscription._id);

//     // if (subscription.salesRegistrationId && subscription.salesOfferReservationStatus === 'reserved') {
//     //   const released = await SalesRegistration.updateOne(
//     //     {
//     //       _id: subscription.salesRegistrationId,
//     //       discountReservedCount: { $gt: 0 },
//     //     },
//     //     {
//     //       $inc: { discountReservedCount: -1 },
//     //     }
//     //   );

//     //   if (released.modifiedCount === 1) {
//     //     subscription.salesOfferReservationStatus = 'released';
//     //   }
//     // }
// if (
//   subscription.salesRegistrationId &&
//   subscription.salesOfferReservationStatus === 'reserved'
// ) {
//   const releaseResult = await releaseSalesOfferReservation(subscription._id);

//   if (releaseResult.released) {
//     subscription.salesOfferReservationStatus = 'released';
//   }
// }
//     addHistory(
//       subscription,
//       'trial.cancelled_before_payment',
//       'success',
//       'Free Trial cancelled before successful ₹1 payment. Trial reservation released.'
//     );

//     await subscription.save();

//     return {
//       message: 'Free Trial cancelled successfully',
//       data: subscription,
//       refund: null,
//     };
//   }

//   if (!subscription.razorpaySubscriptionId) {
//     throw new ApiError(httpStatus.BAD_REQUEST, 'Razorpay subscription ID not found');
//   }

//   const razorpayResponse = await razorpay.subscriptions.cancel(subscription.razorpaySubscriptionId, cancelAtCycleEnd);

//   subscription.status = cancelAtCycleEnd ? 'pending_cancel' : 'cancelled';

//   let refundResult = null;

//   if (!cancelAtCycleEnd) {
//     subscription.cancelledAt = new Date();

//     const payment = await Payment.findOne({
//       userId: subscription.userId,
//       razorpaySubscriptionId: subscription.razorpaySubscriptionId,
//       paymentType: 'autopay',
//       status: {
//         $in: ['paid', 'partially_refunded'],
//       },
//       isDeleted: false,
//       razorpayPaymentId: { $type: 'string' },
//     }).sort({
//       subscriptionStartDate: -1,
//       createdAt: -1,
//     });

//     if (payment) {
//       const isTrialPayment = payment.planCode === 'FREE_TRIAL';

//       const periodStart = isTrialPayment ? subscription.trialStartDate : payment.subscriptionStartDate;

//       const periodEnd = isTrialPayment ? subscription.trialEndDate : payment.subscriptionExpiryDate;

//       if (periodStart && periodEnd) {
//         const eligibleRefund = calculateUnusedPeriodRefund({
//           payment,
//           periodStart,
//           periodEnd,
//         });

//         if (eligibleRefund > 0) {
//           refundResult = await createAutoPayRefund({
//             payment,
//             refundAmount: eligibleRefund,
//             reason: isTrialPayment
//               ? 'Free Trial cancelled before trial period ended'
//               : 'AutoPay cancelled before current billing period ended',
//             autoPaySubscriptionId: subscription._id,
//             idempotencyKey: ['autopay-cancel', String(subscription._id), String(payment._id)].join('_'),
//           });
//         } else {
//           refundResult = {
//             success: true,
//             refunded: false,
//             amount: 0,
//             message: 'No unused billing period is eligible for refund',
//           };
//         }
//       } else {
//         refundResult = {
//           success: false,
//           pending: false,
//           amount: 0,
//           message: 'Payment billing dates are missing. Manual review is required.',
//         };
//       }
//     }
//   }

//   // A successful trial is lifetime-consumed even after cancellation.
//   addHistory(
//     subscription,
//     'subscription.cancelled',
//     'success',
//     cancelAtCycleEnd
//       ? 'AutoPay cancellation scheduled at the end of the billing cycle'
//       : 'Immediate AutoPay cancellation submitted',
//     {
//       cancelAtCycleEnd,
//       razorpayResponse,
//       refundResult,
//     }
//   );

//   await subscription.save();

//   return {
//     message: cancelAtCycleEnd
//       ? 'AutoPay cancellation scheduled successfully'
//       : 'AutoPay cancellation submitted successfully',
//     data: subscription,
//     razorpay: razorpayResponse,
//     refund: refundResult,
//   };
// };

// // ==========================================
// // RECONCILE FULL PRICE TRANSITION
// // ==========================================

// const markFullPriceTransitionScheduled = async (subscription, pendingUpdate, source) => {
//   if (!pendingUpdate || pendingUpdate.plan_id !== subscription.razorpayFullPlanId) {
//     throw new ApiError(
//       httpStatus.CONFLICT,
//       'A different Razorpay subscription change is already scheduled. Manual reconciliation is required.'
//     );
//   }

//   subscription.discountTransitionScheduled = true;

//   addHistory(
//     subscription,
//     'subscription.plan_change_reconciled',
//     'success',
//     'Existing Razorpay full-price plan change verified',
//     {
//       razorpaySubscriptionId: subscription.razorpaySubscriptionId,
//       expectedPlanId: subscription.razorpayFullPlanId,
//       pendingPlanId: pendingUpdate.plan_id,
//       source,
//       pendingUpdate,
//     }
//   );

//   await subscription.save();

//   return {
//     success: true,
//     alreadyScheduled: true,
//     message: 'Full price transition already scheduled',
//     data: subscription,
//     razorpay: pendingUpdate,
//   };
// };

// // ==========================================
// // SCHEDULE FULL PRICE AFTER DISCOUNT
// // ==========================================

// const scheduleFullPriceAfterDiscount = async (razorpaySubscriptionId, paidCount) => {
//   const subscription = await AutoPaySubscription.findOne({
//     razorpaySubscriptionId,
//     isDeleted: false,
//   });

//   if (!subscription) {
//     throw new ApiError(httpStatus.NOT_FOUND, 'AutoPay subscription not found');
//   }

//   const discountCycles = Number(subscription.discountDurationCycles || 0);

//   if (discountCycles <= 0 || !subscription.razorpayFullPlanId || !subscription.razorpayDiscountPlanId) {
//     return {
//       success: false,
//       message: 'Discount plan transition is not applicable',
//     };
//   }

//   if (subscription.discountTransitionScheduled === true) {
//     return {
//       success: true,
//       alreadyScheduled: true,
//       message: 'Full price transition already scheduled',
//     };
//   }

//   const successfulDiscountCycles = Number(paidCount);

//   if (!Number.isInteger(successfulDiscountCycles) || successfulDiscountCycles < discountCycles) {
//     return {
//       success: false,
//       message: 'Discount cycles are not completed',
//     };
//   }

//   if (!['active', 'authenticated'].includes(subscription.status)) {
//     return {
//       success: false,
//       message: 'Subscription is not eligible for plan transition',
//     };
//   }

//   const gatewaySubscription = await razorpay.subscriptions.fetch(razorpaySubscriptionId);

//   if (!gatewaySubscription) {
//     throw new Error('Unable to fetch Razorpay subscription before plan transition');
//   }

//   if (['cancelled', 'completed', 'expired', 'halted'].includes(gatewaySubscription.status)) {
//     return {
//       success: false,
//       message: `Razorpay subscription is ${gatewaySubscription.status}`,
//     };
//   }

//   if (gatewaySubscription.has_scheduled_changes === true) {
//     const pendingUpdate = await razorpay.subscriptions.pendingUpdate(razorpaySubscriptionId);

//     return markFullPriceTransitionScheduled(subscription, pendingUpdate, 'existing_gateway_scheduled_change');
//   }

//   if (gatewaySubscription.plan_id !== subscription.razorpayDiscountPlanId) {
//     throw new ApiError(httpStatus.CONFLICT, 'Razorpay subscription is not using the expected discounted plan');
//   }

//   const gatewayRemainingCount = Number(gatewaySubscription.remaining_count);

//   const localRemainingCount = Number(subscription.totalBillingCycles) - successfulDiscountCycles;

//   const remainingCount =
//     Number.isInteger(gatewayRemainingCount) && gatewayRemainingCount >= 0 ? gatewayRemainingCount : localRemainingCount;

//   if (!Number.isInteger(remainingCount) || remainingCount < 0) {
//     throw new Error('Invalid remaining billing-cycle count');
//   }

//   if (remainingCount === 0) {
//     return {
//       success: true,
//       message: 'All billing cycles are completed',
//     };
//   }

//   let razorpayResponse;

//   try {
//     razorpayResponse = await razorpay.subscriptions.update(razorpaySubscriptionId, {
//       plan_id: subscription.razorpayFullPlanId,
//       remaining_count: remainingCount,
//       schedule_change_at: 'cycle_end',
//       customer_notify: true,
//     });
//   } catch (error) {
//     try {
//       const latestGatewaySubscription = await razorpay.subscriptions.fetch(razorpaySubscriptionId);

//       if (latestGatewaySubscription?.has_scheduled_changes === true) {
//         const pendingUpdate = await razorpay.subscriptions.pendingUpdate(razorpaySubscriptionId);

//         return markFullPriceTransitionScheduled(subscription, pendingUpdate, 'gateway_update_error_reconciliation');
//       }
//     } catch (reconciliationError) {
//       // Preserve the original Razorpay update error.
//     }

//     throw error;
//   }

//   subscription.discountTransitionScheduled = true;

//   addHistory(
//     subscription,
//     'subscription.plan_change_scheduled',
//     'success',
//     'Regular price transition scheduled after discounted billing cycles',
//     {
//       razorpaySubscriptionId,
//       oldPlanId: subscription.razorpayDiscountPlanId,
//       newPlanId: subscription.razorpayFullPlanId,
//       paidCount: successfulDiscountCycles,
//       remainingCount,
//       razorpayResponse,
//     }
//   );

//   await subscription.save();

//   return {
//     success: true,
//     message: 'Regular price transition scheduled successfully',
//     data: subscription,
//     razorpay: razorpayResponse,
//   };
// };

// // ============================================================
// // SALES OFFER RESERVATION RELEASE
// // ============================================================

// const releaseSalesOfferReservation = async (autoPaySubscriptionId) => {
//   const subscription = await AutoPaySubscription.findOne({
//     _id: autoPaySubscriptionId,
//     isDeleted: false,
//     salesOfferReservationStatus: 'reserved',
//   });

//   if (!subscription || !subscription.salesRegistrationId) {
//     return {
//       released: false,
//       message: 'No active sales offer reservation found',
//     };
//   }

//   // Atomically claim the release so webhook retries cannot
//   // decrement the reservation more than once.
//   const claimed = await AutoPaySubscription.findOneAndUpdate(
//     {
//       _id: subscription._id,
//       salesOfferReservationStatus: 'reserved',
//     },
//     {
//       $set: {
//         salesOfferReservationStatus: 'released',
//       },
//     },
//     { new: true }
//   );

//   if (!claimed) {
//     return {
//       released: false,
//       message: 'Sales offer reservation already processed',
//     };
//   }

//   const registration = await SalesRegistration.findOneAndUpdate(
//     {
//       _id: claimed.salesRegistrationId,
//       discountReservedCount: { $gt: 0 },
//     },
//     {
//       $inc: {
//         discountReservedCount: -1,
//       },
//     },
//     { new: true }
//   );

//   if (!registration) {
//     // Do not silently lose track of an inconsistent reservation.
//     throw new Error(`Unable to release SalesRegistration reservation: ${claimed.salesRegistrationId}`);
//   }

//   return {
//     released: true,
//     salesRegistrationId: registration._id,
//   };
// };

// // ============================================================
// // SALES OFFER REDEMPTION
// // ============================================================

// const redeemSalesOfferReservation = async (autoPaySubscriptionId) => {
//   const subscription = await AutoPaySubscription.findOne({
//     _id: autoPaySubscriptionId,
//     isDeleted: false,
//     salesOfferReservationStatus: 'reserved',
//   });

//   if (!subscription || !subscription.salesRegistrationId) {
//     return {
//       redeemed: false,
//       message: 'No active sales offer reservation found',
//     };
//   }

//   // Atomically claim redemption. Duplicate webhooks cannot
//   // redeem the same reservation twice.
//   const claimed = await AutoPaySubscription.findOneAndUpdate(
//     {
//       _id: subscription._id,
//       salesOfferReservationStatus: 'reserved',
//     },
//     {
//       $set: {
//         salesOfferReservationStatus: 'redeemed',
//       },
//     },
//     { new: true }
//   );

//   if (!claimed) {
//     return {
//       redeemed: false,
//       message: 'Sales offer reservation already processed',
//     };
//   }

//   const registration = await SalesRegistration.findOneAndUpdate(
//     {
//       _id: claimed.salesRegistrationId,
//       discountReservedCount: { $gt: 0 },
//       $expr: {
//         $lt: ['$discountUsedCount', '$discountMaxUses'],
//       },
//     },
//     {
//       $inc: {
//         discountReservedCount: -1,
//         discountUsedCount: 1,
//       },
//     },
//     { new: true }
//   );

//   if (!registration) {
//     throw new Error(`Unable to redeem SalesRegistration reservation: ${claimed.salesRegistrationId}`);
//   }

//   return {
//     redeemed: true,
//     salesRegistrationId: registration._id,
//     discountUsedCount: registration.discountUsedCount,
//   };
// };

// // TRIAL ELIGIBILITY (normal users, no sales offer needed)
// const getTrialEligibility = async (loggedInUser) => {
//   const userId = getUserId(loggedInUser);
//   if (!userId || !isValidObjectId(userId)) {
//     throw new ApiError(httpStatus.UNAUTHORIZED, 'Valid logged-in user is required');
//   }

//   const user = await User.findById(userId)
//     .select('freeTrialUsed freeTrialSubscriptionId')
//     .lean();
//   if (!user) throw new ApiError(httpStatus.NOT_FOUND, 'User not found');

//   const trialUsed = user.freeTrialUsed === true || Boolean(user.freeTrialSubscriptionId);

//   const trialPlan = await SubscriptionPlan.findOne({
//     status: 'active',
//     isDeleted: false,
//     isFreeTrialPlan: true,
//   })
//     .sort({ createdAt: -1 })
//     .lean();

//   return {
//     trialAvailable: Boolean(trialPlan) && !trialUsed,
//     trialUsed,
//     trialPlan: trialPlan
//       ? {
//           id: String(trialPlan._id),
//           planName: trialPlan.planName,
//           validity: trialPlan.validity,
//           validityType: trialPlan.validityType,
//           amount: trialPlan.amount,
//         }
//       : null,
//   };
// };

// // ==========================================
// // EXPORTS
// // ==========================================

// module.exports = {
//   createAutoPaySubscription,
//   createFreeTrialOrder,
//   createPaidSubscriptionAfterTrial,
//   createAutoPayRefund,
//   getAutoPaySubscription,
//   fetchRazorpaySubscription,
//   cancelAutoPaySubscription,
//   scheduleFullPriceAfterDiscount,
//   confirmFreeTrialClaim,
//   releaseFreeTrialClaim,
//   releaseSalesOfferReservation,
//   redeemSalesOfferReservation,
//   getTrialEligibility,
// };

const httpStatus = require('http-status');
const mongoose = require('mongoose');

const razorpay = require('../config/razorpay');
const ApiError = require('../utils/ApiError');

const { User, SubscriptionPlan, SalesRegistration, AutoPaySubscription, Payment } = require('../models');

// ==========================================
// CONSTANTS
// ==========================================

const FREE_TRIAL_AMOUNT = 1;
// const FREE_TRIAL_VALIDITY = 7;
const MAX_BILLING_CYCLES = 100;

// ==========================================
// GENERAL HELPERS
// ==========================================

const roundAmount = (amount) => Number(Number(amount).toFixed(2));

const toPaise = (amount) => Math.round(Number(amount) * 100);

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const getUserId = (user) => user?._id || user?.id || null;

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

const addValidity = (date, validity, validityType) => {
  const result = new Date(date);
  const value = Number(validity);

  if (Number.isNaN(result.getTime()) || !Number.isInteger(value) || value <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid subscription validity');
  }

  switch (validityType) {
    case 'minutes':
      result.setMinutes(result.getMinutes() + value);
      break;

    case 'days':
      result.setDate(result.getDate() + value);
      break;

    case 'months': {
      const originalDay = result.getDate();

      result.setDate(1);
      result.setMonth(result.getMonth() + value);

      const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();

      result.setDate(Math.min(originalDay, lastDay));
      break;
    }

    case 'years': {
      const originalMonth = result.getMonth();
      const originalDay = result.getDate();

      result.setDate(1);
      result.setFullYear(result.getFullYear() + value);
      result.setMonth(originalMonth);

      const lastDay = new Date(result.getFullYear(), originalMonth + 1, 0).getDate();

      result.setDate(Math.min(originalDay, lastDay));
      break;
    }

    default:
      throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid validity type');
  }

  return result;
};

// ==========================================
// REFUND HELPERS
// ==========================================

const calculateUnusedPeriodRefund = ({ payment, periodStart, periodEnd }) => {
  const start = new Date(periodStart);
  const end = new Date(periodEnd);
  const now = new Date();

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Valid subscription billing dates are required to calculate refund');
  }

  const paidAmount = Number(payment.payableAmount || 0);
  const alreadyRefunded = Number(payment.refundAmount || 0);

  if (
    !Number.isFinite(paidAmount) ||
    paidAmount <= 0 ||
    !Number.isFinite(alreadyRefunded) ||
    alreadyRefunded < 0 ||
    alreadyRefunded > paidAmount
  ) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid payment amount or refund amount');
  }

  if (now >= end) return 0;

  const totalDuration = end.getTime() - start.getTime();

  const unusedDuration = now <= start ? totalDuration : end.getTime() - now.getTime();

  const unusedRatio = Math.max(0, Math.min(1, unusedDuration / totalDuration));

  const grossUnusedAmount = roundAmount(paidAmount * unusedRatio);

  return Math.max(0, roundAmount(grossUnusedAmount - alreadyRefunded));
};

const getLatestAutoPayPayment = async (subscription) => {
  return Payment.findOne({
    userId: subscription.userId,
    razorpaySubscriptionId: subscription.razorpaySubscriptionId,
    paymentType: 'autopay',
    status: {
      $in: ['paid', 'partially_refunded'],
    },
    isDeleted: false,
    razorpayPaymentId: {
      $type: 'string',
    },
  }).sort({
    subscriptionStartDate: -1,
    createdAt: -1,
  });
};

/**
 * Creates a local pending refund reservation before calling Razorpay.
 *
 * The refund.processed webhook is responsible for updating refundAmount.
 * A pending refund must not be blindly submitted again.
 */
const createAutoPayRefund = async ({
  payment,
  refundAmount,
  reason,
  autoPaySubscriptionId,
  idempotencyKey: suppliedIdempotencyKey,
}) => {
  const amount = roundAmount(refundAmount);

  if (!payment || !payment.razorpayPaymentId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Paid Razorpay payment not found for refund');
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      success: true,
      refunded: false,
      amount: 0,
      message: 'No unused amount is eligible for refund',
    };
  }

  // Use a stable key for cancellation requests.
  const idempotencyKey =
    suppliedIdempotencyKey || ['autopay-cancel', String(autoPaySubscriptionId), String(payment._id)].join('_');

  const existingPayment = await Payment.findById(payment._id);

  const existingRefund = existingPayment?.refunds?.find((refund) => refund.idempotencyKey === idempotencyKey);

  if (existingRefund) {
    return {
      success: ['pending', 'processed'].includes(existingRefund.status),
      alreadyRequested: true,
      pending: existingRefund.status === 'pending',
      amount: existingRefund.amount,
      refundId: existingRefund.razorpayRefundId || null,
      status: existingRefund.status,
      message: 'Refund request already exists',
    };
  }

  const alreadyPending = (existingPayment?.refunds || []).some((refund) => refund.status === 'pending');

  if (alreadyPending) {
    throw new ApiError(httpStatus.CONFLICT, 'Another refund is pending. Reconcile it before requesting another refund.');
  }

  const paidAmount = roundAmount(Number(existingPayment?.payableAmount || 0));

  const alreadyRefunded = roundAmount(Number(existingPayment?.refundAmount || 0));

  const remainingAmount = roundAmount(paidAmount - alreadyRefunded);

  if (!Number.isFinite(paidAmount) || paidAmount <= 0 || amount > remainingAmount) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Refund amount exceeds the remaining refundable amount');
  }

  const requestedAt = new Date();

  const refundEntry = {
    amount,
    status: 'pending',
    reason,
    idempotencyKey,
    requestedAt,
  };

  const reservation = await Payment.updateOne(
    {
      _id: payment._id,
      status: {
        $in: ['paid', 'partially_refunded'],
      },
      refundAmount: alreadyRefunded,
      'refunds.idempotencyKey': {
        $ne: idempotencyKey,
      },
      refunds: {
        $not: {
          $elemMatch: {
            status: 'pending',
          },
        },
      },
    },
    {
      $push: {
        refunds: refundEntry,
      },
      $set: {
        refundStatus: 'pending',
        refundReason: reason,
        refundRequestedAt: requestedAt,
        refundFailureReason: null,
      },
    }
  );

  if (reservation.modifiedCount !== 1) {
    throw new ApiError(httpStatus.CONFLICT, 'Unable to reserve refund. Payment or refund state has changed.');
  }

  const reservedPayment = await Payment.findById(payment._id);

  const reservedRefund = reservedPayment?.refunds?.find((item) => item.idempotencyKey === idempotencyKey);

  if (!reservedRefund) {
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Refund reservation could not be verified');
  }

  try {
    const razorpayRefund = await razorpay.payments.refund(payment.razorpayPaymentId, {
      amount: toPaise(amount),
      notes: {
        reason,
        autoPaySubscriptionId: String(autoPaySubscriptionId),
        localRefundId: String(reservedRefund._id),
        idempotencyKey,
      },
    });

    if (!razorpayRefund?.id) {
      return {
        success: false,
        pending: true,
        amount,
        message: 'Refund outcome is uncertain. Reconciliation is required.',
      };
    }

    await Payment.updateOne(
      {
        _id: payment._id,
        'refunds._id': reservedRefund._id,
      },
      {
        $set: {
          'refunds.$.razorpayRefundId': razorpayRefund.id,
          'refunds.$.gatewayResponse': razorpayRefund,
        },
      }
    );

    return {
      success: razorpayRefund.status !== 'failed',
      pending: true,
      amount,
      refundId: razorpayRefund.id,
      status: razorpayRefund.status,
      message: 'Refund submitted. Waiting for Razorpay webhook confirmation.',
    };
  } catch (error) {
    // Keep the pending reservation: the gateway outcome may be uncertain.
    await Payment.updateOne(
      {
        _id: payment._id,
        'refunds._id': reservedRefund._id,
        'refunds.status': 'pending',
      },
      {
        $set: {
          refundFailureReason: error.message || 'Refund outcome is uncertain. Reconciliation is required.',
        },
      }
    );

    return {
      success: false,
      pending: true,
      amount,
      message: 'Refund outcome is uncertain. Check Razorpay before retrying.',
    };
  }
};

// ==========================================
// BILLING FREQUENCY
// ==========================================

const getBillingFrequency = (validity, validityType) => {
  const value = Number(validity);

  if (!Number.isInteger(value) || value <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid subscription plan validity');
  }

  switch (validityType) {
    case 'days':
      // Razorpay daily plans need interval >= 7. Whole weeks use weekly billing.
      if (value < 7) {
        throw new ApiError(
          httpStatus.BAD_REQUEST,
          'AutoPay needs a billing period of at least 7 days. Use one-time payment for shorter plans.'
        );
      }
      if (value % 7 === 0) return { period: 'weekly', interval: value / 7 };
      return { period: 'daily', interval: value };

    case 'months':
      if (value > 12) {
        throw new ApiError(httpStatus.BAD_REQUEST, 'Monthly billing interval cannot exceed 12 months');
      }
      return { period: 'monthly', interval: value };

    case 'years':
      if (value > 1) {
        throw new ApiError(httpStatus.BAD_REQUEST, 'Yearly billing interval cannot exceed 1 year');
      }
      return { period: 'yearly', interval: value };

    case 'minutes':
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        'Razorpay AutoPay does not support minute-based billing. Use one-time payment for this plan.'
      );

    default:
      throw new ApiError(httpStatus.BAD_REQUEST, 'Unsupported subscription validity type');
  }
};

// ==========================================
// CREATE RAZORPAY PLAN
// ==========================================

const throwRazorpayError = (error, fallbackMessage) => {
  const description = error?.error?.description || error?.message || 'Unknown Razorpay error';

  console.error(fallbackMessage, JSON.stringify(error?.error || { message: error?.message }));

  const status = error?.statusCode >= 400 && error?.statusCode < 500 ? httpStatus.BAD_REQUEST : httpStatus.BAD_GATEWAY;

  throw new ApiError(status, `${fallbackMessage}: ${description}`);
};

const createRazorpayPlan = async ({ name, amount, currency, period, interval, description }) => {
  try {
    return await razorpay.plans.create({
      period,
      interval,
      item: {
        name,
        amount: toPaise(amount),
        currency,
        description: description || name,
      },
    });
  } catch (error) {
    return throwRazorpayError(error, 'Razorpay plan creation failed');
  }
};

// ==========================================
// FREE TRIAL LIFETIME RESERVATION
// ==========================================

const claimFreeTrial = async (userId, autoPaySubscriptionId) => {
  const user = await User.findOneAndUpdate(
    {
      _id: userId,
      freeTrialUsed: { $ne: true },
      $or: [{ freeTrialSubscriptionId: null }, { freeTrialSubscriptionId: { $exists: false } }],
    },
    {
      $set: {
        freeTrialSubscriptionId: autoPaySubscriptionId,
      },
    },
    { new: true }
  );

  if (!user) {
    throw new ApiError(httpStatus.CONFLICT, 'Free trial has already been used or is currently reserved');
  }

  return user;
};

const confirmFreeTrialClaim = async (userId, autoPaySubscriptionId) => {
  const result = await User.updateOne(
    {
      _id: userId,
      freeTrialSubscriptionId: autoPaySubscriptionId,
      freeTrialUsed: { $ne: true },
    },
    {
      $set: {
        freeTrialUsed: true,
        freeTrialUsedAt: new Date(),
      },
    }
  );

  return result.modifiedCount === 1;
};

const releaseFreeTrialClaim = async (userId, autoPaySubscriptionId) => {
  await User.updateOne(
    {
      _id: userId,
      freeTrialSubscriptionId: autoPaySubscriptionId,
      freeTrialUsed: { $ne: true },
    },
    {
      $set: {
        freeTrialSubscriptionId: null,
      },
    }
  );
};

// ==========================================
// SALES OFFER RESERVATION
// ==========================================

const reserveSalesOffer = async ({ salesRegistrationId, userId, subscriptionPlanId }) => {
  if (!salesRegistrationId) return null;

  if (!isValidObjectId(salesRegistrationId)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid sales registration ID');
  }

  const now = new Date();

  const registration = await SalesRegistration.findOneAndUpdate(
    {
      _id: salesRegistrationId,
      customerId: userId,
      subscriptionId: subscriptionPlanId,
      status: 'active',
      isDeleted: false,

      $expr: {
        $lt: [
          {
            $add: [{ $ifNull: ['$discountUsedCount', 0] }, { $ifNull: ['$discountReservedCount', 0] }],
          },
          '$discountMaxUses',
        ],
      },

      $and: [
        {
          $or: [{ discountStartDate: null }, { discountStartDate: { $lte: now } }],
        },
        {
          $or: [{ discountEndDate: null }, { discountEndDate: { $gte: now } }],
        },
      ],
    },
    {
      $inc: { discountReservedCount: 1 },
    },
    { new: true }
  );

  if (!registration) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Sales offer is invalid, expired, fully reserved or not assigned to this customer'
    );
  }

  return registration;
};

const releaseSalesOffer = async (salesRegistrationId) => {
  if (!salesRegistrationId) return;

  await SalesRegistration.updateOne(
    {
      _id: salesRegistrationId,
      discountReservedCount: { $gt: 0 },
    },
    {
      $inc: { discountReservedCount: -1 },
    }
  );
};

// ==========================================
// DISCOUNT CALCULATION
// ==========================================

const calculateDiscount = (amount, discountType, discountValue) => {
  let discount = 0;

  if (discountType === 'percentage') {
    discount = (amount * discountValue) / 100;
  } else if (discountType === 'fixed') {
    discount = discountValue;
  } else {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid discount type');
  }

  discount = Math.min(discount, amount);

  const discountAmount = roundAmount(discount);

  return {
    discountAmount,
    discountedAmount: roundAmount(amount - discountAmount),
  };
};

const validateSalesOffer = async ({ registration, paidPlan, totalCount }) => {
  if (roundAmount(registration.originalAmount) !== roundAmount(Number(paidPlan.amount))) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Sales registration original amount does not match subscription plan amount');
  }

  const discountType = registration.discountType;
  const discountValue = Number(registration.discountValue);
  let discountCycles = Number(registration.discountDurationCycles);

  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid sales discount value');
  }

  if (discountType === 'percentage' && discountValue > 100) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Percentage discount cannot exceed 100');
  }

  if (!['percentage', 'fixed'].includes(discountType)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid sales discount type');
  }

  if (!Number.isInteger(discountCycles) || discountCycles <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid sales discount duration cycles');
  }

  const regularAmount = Number(paidPlan.finalAmount);

  const discount = calculateDiscount(regularAmount, discountType, discountValue);

  if (discount.discountedAmount <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Zero-value AutoPay subscriptions are not supported');
  }

  discountCycles = Math.min(discountCycles, totalCount);

  return {
    discountType,
    discountValue,
    discountAmount: discount.discountAmount,
    discountedAmount: discount.discountedAmount,
    discountCycles,
    salesmanId: registration.salesmanId,
  };
};

// ==========================================
// VALIDATE TRIAL AND PAID PLANS
// ==========================================

const validateFreeTrialPlan = (trialPlan) => {
  if (trialPlan.isFreeTrialPlan !== true) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Selected plan is not configured as a Free Trial plan');
  }

  if (roundAmount(trialPlan.amount) !== FREE_TRIAL_AMOUNT || roundAmount(trialPlan.finalAmount) !== FREE_TRIAL_AMOUNT) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Free Trial plan amount and final amount must both be ₹1');
  }

  const trialValue = Number(trialPlan.validity);
  if (!Number.isInteger(trialValue) || trialValue < 1 || !['minutes', 'days'].includes(trialPlan.validityType)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Free Trial must be configured in whole minutes or days');
  }

  if (String(trialPlan.currency || 'INR').toUpperCase() !== 'INR') {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Free Trial currency must be INR');
  }
};

const validatePaidPlan = (paidPlan) => {
  if (paidPlan.isFreeTrialPlan === true) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'The next plan must be a paid plan');
  }

  if (
    !Number.isFinite(Number(paidPlan.amount)) ||
    Number(paidPlan.amount) <= 0 ||
    !Number.isFinite(Number(paidPlan.finalAmount)) ||
    Number(paidPlan.finalAmount) <= 0
  ) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Selected paid plan has an invalid amount');
  }

  getBillingFrequency(paidPlan.validity, paidPlan.validityType);
};

// ==========================================
// CREATE RAZORPAY ₹1 TRIAL ORDER
// ==========================================

const createFreeTrialOrder = async ({ subscription, user, trialPlan }) => {
  const receipt = `trial_${subscription._id.toString().slice(-20)}`;

  const order = await razorpay.orders.create({
    amount: toPaise(FREE_TRIAL_AMOUNT),
    currency: 'INR',
    receipt,
    notes: {
      type: 'free_trial',
      autoPaySubscriptionId: subscription._id.toString(),
      userId: user._id.toString(),
      trialPlanId: trialPlan._id.toString(),
      nextPlanId: subscription.nextPlanId.toString(),
    },
  });

  if (!order?.id) {
    throw new Error('Razorpay did not return a Free Trial order ID');
  }

  // trialOrderId must be added to AutoPaySubscription schema.
  subscription.trialOrderId = order.id;
  subscription.trialOrderReceipt = receipt;

  addHistory(
    subscription,
    'trial.order_created',
    'success',
    '₹1 Free Trial order created. Trial begins after successful payment.',
    {
      trialOrderId: order.id,
      amount: FREE_TRIAL_AMOUNT,
      currency: 'INR',
    }
  );

  await subscription.save();

  return order;
};
// ==========================================
// CREATE AUTOPAY SUBSCRIPTION
// ==========================================

// ==========================================
// SALES OFFER ASSIGNMENT HELPERS
// (place above createAutoPaySubscription)
// ==========================================

const hasSalesDiscount = (registration) =>
  ['percentage', 'fixed'].includes(registration?.discountType) && Number(registration?.discountValue) > 0;

const assertSalesAssignment = async ({ salesRegistrationId, userId, paidPlan, selectedPlan, isFreeTrial }) => {
  if (!isValidObjectId(salesRegistrationId)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid sales registration ID');
  }

  const assignment = await SalesRegistration.findOne({
    _id: salesRegistrationId,
    customerId: userId,
    status: 'active',
    isDeleted: false,
  }).lean();

  if (!assignment) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Sales offer is not valid for this customer');
  }

  if (String(assignment.subscriptionId) !== String(paidPlan._id)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Sales offer is assigned to a different subscription plan');
  }

  if (isFreeTrial) {
    const offeredTrialId = assignment.offerType === 'trial_then_paid' ? assignment.trialPlanId : null;

    if (!offeredTrialId || String(offeredTrialId) !== String(selectedPlan._id)) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'This Free Trial is not part of the sales offer');
    }
  }

  return assignment;
};

// ==========================================
// CREATE AUTOPAY SUBSCRIPTION
// ==========================================

const createAutoPaySubscription = async (body, loggedInUser) => {
  const userId = getUserId(loggedInUser);

  if (!userId || !isValidObjectId(userId)) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Valid logged-in user is required');
  }

  const { subscriptionPlanId, nextPlanId, salesRegistrationId, totalBillingCycles } = body;

  if (!isValidObjectId(subscriptionPlanId)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid subscription plan ID');
  }

  const user = await User.findById(userId);

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  const selectedPlan = await SubscriptionPlan.findOne({
    _id: subscriptionPlanId,
    status: 'active',
    isDeleted: false,
  });

  if (!selectedPlan) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Subscription plan not found or inactive');
  }

  const isFreeTrial = selectedPlan.isFreeTrialPlan === true;

  let paidPlan = selectedPlan;

  if (isFreeTrial) {
    validateFreeTrialPlan(selectedPlan);

    if (!isValidObjectId(nextPlanId)) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Please select the paid plan that starts after the Free Trial');
    }

    paidPlan = await SubscriptionPlan.findOne({
      _id: nextPlanId,
      status: 'active',
      isDeleted: false,
      isFreeTrialPlan: { $ne: true },
    });

    if (!paidPlan) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Selected next paid plan was not found or is inactive');
    }

    validatePaidPlan(paidPlan);

    if (user.freeTrialUsed === true || user.freeTrialSubscriptionId) {
      throw new ApiError(httpStatus.CONFLICT, 'Free Trial has already been used or is currently reserved');
    }
  } else if (nextPlanId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'nextPlanId is only allowed for Free Trial subscriptions');
  }

  validatePaidPlan(paidPlan);

  const regularAmount = roundAmount(Number(paidPlan.finalAmount));

  const currency = String(paidPlan.currency || 'INR').toUpperCase();

  const billingFrequency = getBillingFrequency(paidPlan.validity, paidPlan.validityType);

  const totalCount = Number(totalBillingCycles || MAX_BILLING_CYCLES);

  if (!Number.isInteger(totalCount) || totalCount <= 0 || totalCount > MAX_BILLING_CYCLES) {
    throw new ApiError(httpStatus.BAD_REQUEST, `Total billing cycles must be between 1 and ${MAX_BILLING_CYCLES}`);
  }

  let registration = null; // set only when a discount is actually reserved
  let salesRegistrationRef = null; // set whenever a sales registration is linked
  let discountAmount = 0;
  let discountedAmount = regularAmount;
  let discountType = null;
  let discountValue = 0;
  let discountCycles = 0;
  let salesmanId = null;

  if (salesRegistrationId) {
    const assignment = await assertSalesAssignment({
      salesRegistrationId,
      userId: user._id,
      paidPlan,
      selectedPlan,
      isFreeTrial,
    });

    salesRegistrationRef = assignment._id;
    salesmanId = assignment.salesmanId;

    // A registration without a discount is only linked to the sales person.
    // Nothing is reserved, so nothing needs to be redeemed or released later.
    if (hasSalesDiscount(assignment)) {
      registration = await reserveSalesOffer({
        salesRegistrationId: assignment._id,
        userId: user._id,
        subscriptionPlanId: paidPlan._id,
      });

      try {
        const salesDiscount = await validateSalesOffer({
          registration,
          paidPlan,
          totalCount,
        });

        discountType = salesDiscount.discountType;
        discountValue = salesDiscount.discountValue;
        discountAmount = salesDiscount.discountAmount;
        discountedAmount = salesDiscount.discountedAmount;
        discountCycles = salesDiscount.discountCycles;
        salesmanId = salesDiscount.salesmanId;
      } catch (error) {
        await releaseSalesOffer(registration._id);
        throw error;
      }
    }
  }

  let autoPayRecord = null;
  let trialClaimed = false;

  try {
    const regularRazorpayPlan = await createRazorpayPlan({
      name: `${paidPlan.planName} Regular`,
      amount: regularAmount,
      currency,
      ...billingFrequency,
      description: `Regular AutoPay plan: ${paidPlan.planName}`,
    });

    let discountedRazorpayPlan = null;

    if (discountCycles > 0 && discountAmount > 0) {
      discountedRazorpayPlan = await createRazorpayPlan({
        name: `${paidPlan.planName} Discounted`,
        amount: discountedAmount,
        currency,
        ...billingFrequency,
        description: `Discounted AutoPay plan: ${paidPlan.planName}`,
      });
    }

    const selectedRazorpayPlanId = discountedRazorpayPlan ? discountedRazorpayPlan.id : regularRazorpayPlan.id;

    autoPayRecord = await AutoPaySubscription.create({
      userId: user._id,
      userEmail: user.email,

      subscriptionPlanId: paidPlan._id,
      planName: paidPlan.planName,
      planCode: paidPlan.planCode,

      currency,

      regularAmount,
      discountedAmount,

      salesRegistrationId: salesRegistrationRef,

      salesmanId,

      discountType,
      discountValue,
      discountAmount,
      discountDurationCycles: discountCycles,
      discountCyclesConsumed: 0,

      salesOfferReservationStatus: registration ? 'reserved' : 'none',

      validity: paidPlan.validity,
      validityType: paidPlan.validityType,

      currentBillingCycle: 0,
      billingPhase: discountedRazorpayPlan ? 'discounted' : 'regular',

      razorpayPlanId: selectedRazorpayPlanId,
      razorpayDiscountPlanId: discountedRazorpayPlan?.id || null,
      razorpayFullPlanId: regularRazorpayPlan.id,

      totalBillingCycles: totalCount,
      paidBillingCycles: 0,

      discountTransitionScheduled: false,

      isFreeTrial,
      trialStatus: isFreeTrial ? 'scheduled' : 'none',

      trialPlanId: isFreeTrial ? selectedPlan._id : null,

      trialValidity: isFreeTrial ? selectedPlan.validity : null,

      trialValidityType: isFreeTrial ? selectedPlan.validityType : null,

      // Dynamic: taken from the trial plan configured by admin (3, 7, 10 days...)
      trialDurationDays: isFreeTrial && selectedPlan.validityType === 'days' ? Number(selectedPlan.validity) : 0,

      trialStartDate: null,
      trialEndDate: null,
      trialClaimedAt: isFreeTrial ? new Date() : null,
      trialCompletedAt: null,
      trialPaymentId: null,
      trialOrderId: null,
      trialOrderReceipt: null,

      nextPlanId: isFreeTrial ? paidPlan._id : null,

      nextPlanName: isFreeTrial ? paidPlan.planName : null,

      nextPlanCode: isFreeTrial ? paidPlan.planCode : null,

      nextPlanAmount: isFreeTrial ? regularAmount : null,

      nextPlanValidity: isFreeTrial ? paidPlan.validity : null,

      nextPlanValidityType: isFreeTrial ? paidPlan.validityType : null,

      billingStartsAt: null,
      trialTransitionCompleted: false,

      status: 'created',
      mandateStatus: 'created',

      notes: {
        discountCycles,
        isFreeTrial,
        trialPlanId: isFreeTrial ? selectedPlan._id.toString() : null,
        nextPlanId: isFreeTrial ? paidPlan._id.toString() : null,
      },

      history: [],
    });

    if (isFreeTrial) {
      await claimFreeTrial(user._id, autoPayRecord._id);

      trialClaimed = true;

      addHistory(
        autoPayRecord,
        'trial.reserved',
        'success',
        'Free Trial reserved. Lifetime usage will be confirmed after successful ₹1 payment.',
        {
          trialPlanId: selectedPlan._id,
          nextPlanId: paidPlan._id,
        }
      );

      await autoPayRecord.save();

      // Create a separate ₹1 order.
      const order = await createFreeTrialOrder({
        subscription: autoPayRecord,
        user,
        trialPlan: selectedPlan,
      });

      return {
        message: 'Free Trial order created successfully',
        data: autoPayRecord,
        razorpay: {
          orderId: order.id,
          amount: order.amount,
          currency: order.currency,
          receipt: order.receipt,
          keyId: process.env.RAZORPAY_KEY_ID,
        },
      };
    }

    // Normal paid AutoPay subscription.
    let razorpaySubscription;
    try {
      razorpaySubscription = await razorpay.subscriptions.create({
      plan_id: selectedRazorpayPlanId,
      total_count: totalCount,
      quantity: 1,
      customer_notify: true,
      notes: {
        autoPaySubscriptionId: autoPayRecord._id.toString(),
        userId: user._id.toString(),
        subscriptionPlanId: paidPlan._id.toString(),
        salesRegistrationId: salesRegistrationRef ? salesRegistrationRef.toString() : '',
        isFreeTrial: 'false',
      },
    });
    } catch (error) {
      throwRazorpayError(error, 'Razorpay subscription creation failed');
    }

    if (!razorpaySubscription?.id) {
      throw new Error('Razorpay did not return a subscription ID');
    }

    autoPayRecord.razorpaySubscriptionId = razorpaySubscription.id;

    autoPayRecord.razorpayShortUrl = razorpaySubscription.short_url || null;

    addHistory(autoPayRecord, 'subscription.created', 'success', 'Razorpay AutoPay subscription created', {
      razorpaySubscriptionId: razorpaySubscription.id,
      razorpayPlanId: selectedRazorpayPlanId,
    });

    await autoPayRecord.save();

    return {
      message: 'AutoPay subscription created successfully',
      data: autoPayRecord,
      razorpay: {
        subscriptionId: razorpaySubscription.id,
        shortUrl: razorpaySubscription.short_url,
        status: razorpaySubscription.status,
        startAt: razorpaySubscription.start_at || null,
      },
    };
  } catch (error) {
    if (autoPayRecord) {
      // Keep the reservation if a trial order was created.
      // Otherwise, safely release the trial claim and offer.
      const latestRecord = await AutoPaySubscription.findById(autoPayRecord._id);

      const hasTrialOrder = Boolean(latestRecord?.trialOrderId);

      if (!hasTrialOrder) {
        if (trialClaimed) {
          await releaseFreeTrialClaim(user._id, autoPayRecord._id);
        }

        if (registration) {
          await releaseSalesOffer(registration._id);
        }

        await AutoPaySubscription.deleteOne({
          _id: autoPayRecord._id,
        });
      } else {
        addHistory(
          autoPayRecord,
          'trial.order_creation_error',
          'failed',
          'Trial order flow encountered an error. Reservation retained for reconciliation.',
          { error: error.message }
        );

        await autoPayRecord.save().catch(() => null);
      }
    } else if (registration) {
      await releaseSalesOffer(registration._id);
    }

    throw error;
  }
};


// ==========================================
// CREATE PAID RAZORPAY SUBSCRIPTION
// AFTER SUCCESSFUL ₹1 TRIAL PAYMENT
// ==========================================

const createPaidSubscriptionAfterTrial = async (autoPaySubscriptionId, trialPayment) => {
  const subscriptionId = autoPaySubscriptionId;

  if (!subscriptionId || !trialPayment?.id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'AutoPay subscription ID and verified trial payment are required');
  }

  const now = new Date();
  const staleLockTime = new Date(now.getTime() - 10 * 60 * 1000);

  // ----------------------------------------------------------
  // 1. ATOMIC LOCK
  // ----------------------------------------------------------

  let subscription = await AutoPaySubscription.findOneAndUpdate(
    {
      _id: subscriptionId,
      isDeleted: false,
      isFreeTrial: true,
      trialStatus: 'active',
      trialOrderStatus: 'paid',
      $or: [
        {
          trialTransitionStatus: {
            $in: ['pending', 'failed'],
          },
        },
        {
          trialTransitionStatus: 'creating',
          trialTransitionLockAt: {
            $lt: staleLockTime,
          },
        },
      ],
    },
    {
      $set: {
        trialTransitionStatus: 'creating',
        trialTransitionLockAt: now,
      },
    },
    {
      new: true,
    }
  );

  // ----------------------------------------------------------
  // 2. CHECK WHETHER ANOTHER WEBHOOK ALREADY CREATED IT
  // ----------------------------------------------------------

  if (!subscription) {
    subscription = await AutoPaySubscription.findById(subscriptionId);

    if (!subscription) {
      throw new ApiError(httpStatus.NOT_FOUND, 'AutoPay subscription not found');
    }

    if (subscription.razorpaySubscriptionId) {
      return subscription;
    }

    if (subscription.trialTransitionStatus === 'creating') {
      return {
        success: true,
        pending: true,
        message: 'Paid subscription creation is already in progress',
      };
    }

    throw new ApiError(httpStatus.CONFLICT, 'Paid subscription transition cannot be started');
  }

  try {
    // --------------------------------------------------------
    // 3. VALIDATE FUTURE PAID PLAN
    // --------------------------------------------------------

    if (!subscription.nextPlanId) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Future paid subscription plan is missing');
    }

    const nextPlan = await SubscriptionPlan.findOne({
      _id: subscription.nextPlanId,
      status: 'active',
      isDeleted: false,
      isFreeTrialPlan: {
        $ne: true,
      },
    });

    if (!nextPlan) {
      throw new ApiError(httpStatus.NOT_FOUND, 'Selected future paid plan not found');
    }

    // --------------------------------------------------------
    // 4. DETERMINE THE FIRST PAID PLAN
    // --------------------------------------------------------

    const discountCycles = Number(subscription.discountDurationCycles || 0);

    const hasDiscount =
      Boolean(subscription.salesRegistrationId) && discountCycles > 0 && Boolean(subscription.razorpayDiscountPlanId);

    const razorpayPlanId = hasDiscount ? subscription.razorpayDiscountPlanId : subscription.razorpayFullPlanId;

    if (!razorpayPlanId) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Razorpay paid plan ID is missing');
    }

    // --------------------------------------------------------
    // 5. VALIDATE TRIAL END DATE
    // --------------------------------------------------------

    const startAtDate = subscription.trialEndDate;

    if (!startAtDate || new Date(startAtDate).getTime() <= Date.now()) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Trial end date must be in the future');
    }

    const startAt = Math.floor(new Date(startAtDate).getTime() / 1000);

    // --------------------------------------------------------
    // 6. CREATE RAZORPAY SUBSCRIPTION
    // --------------------------------------------------------

    let razorpaySubscription;
    try {
    razorpaySubscription = await razorpay.subscriptions.create({
      plan_id: razorpayPlanId,

      total_count: Math.min(Number(subscription.totalBillingCycles || 100), MAX_BILLING_CYCLES),

      quantity: 1,

      customer_notify: 1,

      start_at: startAt,

      notes: {
        autoPaySubscriptionId: String(subscription._id),
        userId: String(subscription.userId),
        nextPlanId: String(nextPlan._id),
        trialPaymentId: String(trialPayment.id),
        salesRegistrationId: subscription.salesRegistrationId ? String(subscription.salesRegistrationId) : '',
        isFreeTrialTransition: 'true',
      },
    });
    } catch (error) {
      throwRazorpayError(error, 'Razorpay subscription creation failed');
    }

    // --------------------------------------------------------
    // 7. SAVE PAID SUBSCRIPTION
    // --------------------------------------------------------

    subscription.razorpaySubscriptionId = razorpaySubscription.id;

    subscription.razorpayPlanId = razorpayPlanId;

    subscription.status = 'created';

    subscription.nextBillingDate = startAtDate;

    subscription.trialTransitionStatus = 'created';

    subscription.trialTransitionCompleted = true;

    subscription.trialTransitionLockAt = null;

    subscription.razorpaySubscriptionHistory.push({
      razorpayPlanId,
      phase: hasDiscount ? 'discounted' : 'regular',
      startAt: startAtDate,
      createdAt: new Date(),
    });

    subscription.history.push({
      event: 'trial.paid_subscription.created',
      status: 'created',
      message: 'Future paid Razorpay subscription created successfully',
      payload: {
        razorpaySubscriptionId: razorpaySubscription.id,
        razorpayPlanId,
        startAt: startAtDate,
        nextPlanId: nextPlan._id,
        trialPaymentId: trialPayment.id,
      },
    });

    await subscription.save();

    return subscription;
  } catch (error) {
    await AutoPaySubscription.updateOne(
      {
        _id: subscriptionId,
        trialTransitionStatus: 'creating',
      },
      {
        $set: {
          trialTransitionStatus: 'failed',
          trialTransitionLockAt: null,
        },
        $push: {
          history: {
            event: 'trial.paid_subscription.creation_failed',
            status: 'failed',
            message: error.message,
            createdAt: new Date(),
          },
        },
      }
    );

    throw error;
  }
};
// ==========================================
// GET AUTOPAY SUBSCRIPTION
// ==========================================

const getAutoPaySubscription = async (subscriptionId, loggedInUser) => {
  const userId = getUserId(loggedInUser);

  if (!isValidObjectId(subscriptionId) || !userId || !isValidObjectId(userId)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Invalid AutoPay subscription ID or user ID');
  }

  const subscription = await AutoPaySubscription.findOne({
    _id: subscriptionId,
    userId,
    isDeleted: false,
  });

  if (!subscription) {
    throw new ApiError(httpStatus.NOT_FOUND, 'AutoPay subscription not found');
  }

  return subscription;
};

// ==========================================
// FETCH RAZORPAY SUBSCRIPTION
// ==========================================

const fetchRazorpaySubscription = async (subscriptionId, loggedInUser) => {
  const subscription = await getAutoPaySubscription(subscriptionId, loggedInUser);

  if (!subscription.razorpaySubscriptionId) {
    return {
      data: subscription,
      razorpay: null,
      message: subscription.isFreeTrial
        ? 'Paid Razorpay subscription will be created after successful ₹1 trial payment'
        : 'Razorpay subscription ID is not available',
    };
  }

  const razorpayData = await razorpay.subscriptions.fetch(subscription.razorpaySubscriptionId);

  return {
    data: subscription,
    razorpay: razorpayData,
  };
};

// ==========================================
// CANCEL AUTOPAY + PRORATED REFUND
// ==========================================

const cancelAutoPaySubscription = async (subscriptionId, loggedInUser, cancelAtCycleEnd = true) => {
  const subscription = await getAutoPaySubscription(subscriptionId, loggedInUser);

  if (['cancelled', 'completed', 'expired'].includes(subscription.status)) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'AutoPay subscription is already ended');
  }

  // Before trial payment: cancel locally and release the trial claim.
  if (subscription.isFreeTrial === true && !subscription.trialPaymentId) {
    if (subscription.razorpaySubscriptionId) {
      await razorpay.subscriptions.cancel(subscription.razorpaySubscriptionId, false);
    }

    subscription.status = 'cancelled';
    subscription.trialStatus = 'cancelled';
    subscription.cancelledAt = new Date();

    await releaseFreeTrialClaim(subscription.userId, subscription._id);

    // if (subscription.salesRegistrationId && subscription.salesOfferReservationStatus === 'reserved') {
    //   const released = await SalesRegistration.updateOne(
    //     {
    //       _id: subscription.salesRegistrationId,
    //       discountReservedCount: { $gt: 0 },
    //     },
    //     {
    //       $inc: { discountReservedCount: -1 },
    //     }
    //   );

    //   if (released.modifiedCount === 1) {
    //     subscription.salesOfferReservationStatus = 'released';
    //   }
    // }
if (
  subscription.salesRegistrationId &&
  subscription.salesOfferReservationStatus === 'reserved'
) {
  const releaseResult = await releaseSalesOfferReservation(subscription._id);

  if (releaseResult.released) {
    subscription.salesOfferReservationStatus = 'released';
  }
}
    addHistory(
      subscription,
      'trial.cancelled_before_payment',
      'success',
      'Free Trial cancelled before successful ₹1 payment. Trial reservation released.'
    );

    await subscription.save();

    return {
      message: 'Free Trial cancelled successfully',
      data: subscription,
      refund: null,
    };
  }

  if (!subscription.razorpaySubscriptionId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Razorpay subscription ID not found');
  }

  const razorpayResponse = await razorpay.subscriptions.cancel(subscription.razorpaySubscriptionId, cancelAtCycleEnd);

  subscription.status = cancelAtCycleEnd ? 'pending_cancel' : 'cancelled';

  let refundResult = null;

  if (!cancelAtCycleEnd) {
    subscription.cancelledAt = new Date();

    const payment = await Payment.findOne({
      userId: subscription.userId,
      razorpaySubscriptionId: subscription.razorpaySubscriptionId,
      paymentType: 'autopay',
      status: {
        $in: ['paid', 'partially_refunded'],
      },
      isDeleted: false,
      razorpayPaymentId: { $type: 'string' },
    }).sort({
      subscriptionStartDate: -1,
      createdAt: -1,
    });

    if (payment) {
      const isTrialPayment = payment.planCode === 'FREE_TRIAL';

      const periodStart = isTrialPayment ? subscription.trialStartDate : payment.subscriptionStartDate;

      const periodEnd = isTrialPayment ? subscription.trialEndDate : payment.subscriptionExpiryDate;

      if (periodStart && periodEnd) {
        const eligibleRefund = calculateUnusedPeriodRefund({
          payment,
          periodStart,
          periodEnd,
        });

        if (eligibleRefund > 0) {
          refundResult = await createAutoPayRefund({
            payment,
            refundAmount: eligibleRefund,
            reason: isTrialPayment
              ? 'Free Trial cancelled before trial period ended'
              : 'AutoPay cancelled before current billing period ended',
            autoPaySubscriptionId: subscription._id,
            idempotencyKey: ['autopay-cancel', String(subscription._id), String(payment._id)].join('_'),
          });
        } else {
          refundResult = {
            success: true,
            refunded: false,
            amount: 0,
            message: 'No unused billing period is eligible for refund',
          };
        }
      } else {
        refundResult = {
          success: false,
          pending: false,
          amount: 0,
          message: 'Payment billing dates are missing. Manual review is required.',
        };
      }
    }
  }

  // A successful trial is lifetime-consumed even after cancellation.
  addHistory(
    subscription,
    'subscription.cancelled',
    'success',
    cancelAtCycleEnd
      ? 'AutoPay cancellation scheduled at the end of the billing cycle'
      : 'Immediate AutoPay cancellation submitted',
    {
      cancelAtCycleEnd,
      razorpayResponse,
      refundResult,
    }
  );

  await subscription.save();

  return {
    message: cancelAtCycleEnd
      ? 'AutoPay cancellation scheduled successfully'
      : 'AutoPay cancellation submitted successfully',
    data: subscription,
    razorpay: razorpayResponse,
    refund: refundResult,
  };
};

// ==========================================
// RECONCILE FULL PRICE TRANSITION
// ==========================================

const markFullPriceTransitionScheduled = async (subscription, pendingUpdate, source) => {
  if (!pendingUpdate || pendingUpdate.plan_id !== subscription.razorpayFullPlanId) {
    throw new ApiError(
      httpStatus.CONFLICT,
      'A different Razorpay subscription change is already scheduled. Manual reconciliation is required.'
    );
  }

  subscription.discountTransitionScheduled = true;

  addHistory(
    subscription,
    'subscription.plan_change_reconciled',
    'success',
    'Existing Razorpay full-price plan change verified',
    {
      razorpaySubscriptionId: subscription.razorpaySubscriptionId,
      expectedPlanId: subscription.razorpayFullPlanId,
      pendingPlanId: pendingUpdate.plan_id,
      source,
      pendingUpdate,
    }
  );

  await subscription.save();

  return {
    success: true,
    alreadyScheduled: true,
    message: 'Full price transition already scheduled',
    data: subscription,
    razorpay: pendingUpdate,
  };
};

// ==========================================
// SCHEDULE FULL PRICE AFTER DISCOUNT
// ==========================================

const scheduleFullPriceAfterDiscount = async (razorpaySubscriptionId, paidCount) => {
  const subscription = await AutoPaySubscription.findOne({
    razorpaySubscriptionId,
    isDeleted: false,
  });

  if (!subscription) {
    throw new ApiError(httpStatus.NOT_FOUND, 'AutoPay subscription not found');
  }

  const discountCycles = Number(subscription.discountDurationCycles || 0);

  if (discountCycles <= 0 || !subscription.razorpayFullPlanId || !subscription.razorpayDiscountPlanId) {
    return {
      success: false,
      message: 'Discount plan transition is not applicable',
    };
  }

  if (subscription.discountTransitionScheduled === true) {
    return {
      success: true,
      alreadyScheduled: true,
      message: 'Full price transition already scheduled',
    };
  }

  const successfulDiscountCycles = Number(paidCount);

  if (!Number.isInteger(successfulDiscountCycles) || successfulDiscountCycles < discountCycles) {
    return {
      success: false,
      message: 'Discount cycles are not completed',
    };
  }

  if (!['active', 'authenticated'].includes(subscription.status)) {
    return {
      success: false,
      message: 'Subscription is not eligible for plan transition',
    };
  }

  const gatewaySubscription = await razorpay.subscriptions.fetch(razorpaySubscriptionId);

  if (!gatewaySubscription) {
    throw new Error('Unable to fetch Razorpay subscription before plan transition');
  }

  if (['cancelled', 'completed', 'expired', 'halted'].includes(gatewaySubscription.status)) {
    return {
      success: false,
      message: `Razorpay subscription is ${gatewaySubscription.status}`,
    };
  }

  if (gatewaySubscription.has_scheduled_changes === true) {
    const pendingUpdate = await razorpay.subscriptions.pendingUpdate(razorpaySubscriptionId);

    return markFullPriceTransitionScheduled(subscription, pendingUpdate, 'existing_gateway_scheduled_change');
  }

  if (gatewaySubscription.plan_id !== subscription.razorpayDiscountPlanId) {
    throw new ApiError(httpStatus.CONFLICT, 'Razorpay subscription is not using the expected discounted plan');
  }

  const gatewayRemainingCount = Number(gatewaySubscription.remaining_count);

  const localRemainingCount = Number(subscription.totalBillingCycles) - successfulDiscountCycles;

  const remainingCount =
    Number.isInteger(gatewayRemainingCount) && gatewayRemainingCount >= 0 ? gatewayRemainingCount : localRemainingCount;

  if (!Number.isInteger(remainingCount) || remainingCount < 0) {
    throw new Error('Invalid remaining billing-cycle count');
  }

  if (remainingCount === 0) {
    return {
      success: true,
      message: 'All billing cycles are completed',
    };
  }

  let razorpayResponse;

  try {
    razorpayResponse = await razorpay.subscriptions.update(razorpaySubscriptionId, {
      plan_id: subscription.razorpayFullPlanId,
      remaining_count: remainingCount,
      schedule_change_at: 'cycle_end',
      customer_notify: true,
    });
  } catch (error) {
    try {
      const latestGatewaySubscription = await razorpay.subscriptions.fetch(razorpaySubscriptionId);

      if (latestGatewaySubscription?.has_scheduled_changes === true) {
        const pendingUpdate = await razorpay.subscriptions.pendingUpdate(razorpaySubscriptionId);

        return markFullPriceTransitionScheduled(subscription, pendingUpdate, 'gateway_update_error_reconciliation');
      }
    } catch (reconciliationError) {
      // Preserve the original Razorpay update error.
    }

    throw error;
  }

  subscription.discountTransitionScheduled = true;

  addHistory(
    subscription,
    'subscription.plan_change_scheduled',
    'success',
    'Regular price transition scheduled after discounted billing cycles',
    {
      razorpaySubscriptionId,
      oldPlanId: subscription.razorpayDiscountPlanId,
      newPlanId: subscription.razorpayFullPlanId,
      paidCount: successfulDiscountCycles,
      remainingCount,
      razorpayResponse,
    }
  );

  await subscription.save();

  return {
    success: true,
    message: 'Regular price transition scheduled successfully',
    data: subscription,
    razorpay: razorpayResponse,
  };
};

// ============================================================
// SALES OFFER RESERVATION RELEASE
// ============================================================

const releaseSalesOfferReservation = async (autoPaySubscriptionId) => {
  const subscription = await AutoPaySubscription.findOne({
    _id: autoPaySubscriptionId,
    isDeleted: false,
    salesOfferReservationStatus: 'reserved',
  });

  if (!subscription || !subscription.salesRegistrationId) {
    return {
      released: false,
      message: 'No active sales offer reservation found',
    };
  }

  // Atomically claim the release so webhook retries cannot
  // decrement the reservation more than once.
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
    return {
      released: false,
      message: 'Sales offer reservation already processed',
    };
  }

  const registration = await SalesRegistration.findOneAndUpdate(
    {
      _id: claimed.salesRegistrationId,
      discountReservedCount: { $gt: 0 },
    },
    {
      $inc: {
        discountReservedCount: -1,
      },
    },
    { new: true }
  );

  if (!registration) {
    // Do not silently lose track of an inconsistent reservation.
    throw new Error(`Unable to release SalesRegistration reservation: ${claimed.salesRegistrationId}`);
  }

  return {
    released: true,
    salesRegistrationId: registration._id,
  };
};

// ============================================================
// SALES OFFER REDEMPTION
// ============================================================

const redeemSalesOfferReservation = async (autoPaySubscriptionId) => {
  const subscription = await AutoPaySubscription.findOne({
    _id: autoPaySubscriptionId,
    isDeleted: false,
    salesOfferReservationStatus: 'reserved',
  });

  if (!subscription || !subscription.salesRegistrationId) {
    return {
      redeemed: false,
      message: 'No active sales offer reservation found',
    };
  }

  // Atomically claim redemption. Duplicate webhooks cannot
  // redeem the same reservation twice.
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
    return {
      redeemed: false,
      message: 'Sales offer reservation already processed',
    };
  }

  const registration = await SalesRegistration.findOneAndUpdate(
    {
      _id: claimed.salesRegistrationId,
      discountReservedCount: { $gt: 0 },
      $expr: {
        $lt: ['$discountUsedCount', '$discountMaxUses'],
      },
    },
    {
      $inc: {
        discountReservedCount: -1,
        discountUsedCount: 1,
      },
    },
    { new: true }
  );

  if (!registration) {
    throw new Error(`Unable to redeem SalesRegistration reservation: ${claimed.salesRegistrationId}`);
  }

  return {
    redeemed: true,
    salesRegistrationId: registration._id,
    discountUsedCount: registration.discountUsedCount,
  };
};

// TRIAL ELIGIBILITY (normal users, no sales offer needed)
const getTrialEligibility = async (loggedInUser) => {
  const userId = getUserId(loggedInUser);
  if (!userId || !isValidObjectId(userId)) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Valid logged-in user is required');
  }

  const user = await User.findById(userId)
    .select('freeTrialUsed freeTrialSubscriptionId')
    .lean();
  if (!user) throw new ApiError(httpStatus.NOT_FOUND, 'User not found');

  const trialUsed = user.freeTrialUsed === true || Boolean(user.freeTrialSubscriptionId);

  const trialPlan = await SubscriptionPlan.findOne({
    status: 'active',
    isDeleted: false,
    isFreeTrialPlan: true,
  })
    .sort({ createdAt: -1 })
    .lean();

  return {
    trialAvailable: Boolean(trialPlan) && !trialUsed,
    trialUsed,
    trialPlan: trialPlan
      ? {
          id: String(trialPlan._id),
          planName: trialPlan.planName,
          validity: trialPlan.validity,
          validityType: trialPlan.validityType,
          amount: trialPlan.amount,
        }
      : null,
  };
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  createAutoPaySubscription,
  createFreeTrialOrder,
  createPaidSubscriptionAfterTrial,
  createAutoPayRefund,
  getAutoPaySubscription,
  fetchRazorpaySubscription,
  cancelAutoPaySubscription,
  scheduleFullPriceAfterDiscount,
  confirmFreeTrialClaim,
  releaseFreeTrialClaim,
  releaseSalesOfferReservation,
  redeemSalesOfferReservation,
  getTrialEligibility,
};
