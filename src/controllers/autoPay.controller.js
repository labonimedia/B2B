
const catchAsync = require('../utils/catchAsync');
const httpStatus = require('http-status');

const autoPayService = require('../services/autoPay.service');

// ============================================================
// CREATE AUTOPAY SUBSCRIPTION
// POST /v1/auto-pay/create
// ============================================================

const createAutoPaySubscription = catchAsync(async (req, res) => {
  const result = await autoPayService.createAutoPaySubscription(
    req.body,
    req.user
  );

  return res.status(httpStatus.CREATED).json({
    success: true,
    message: 'AutoPay subscription created successfully',
    data: result,
  });
});

// ============================================================
// GET AUTOPAY SUBSCRIPTION
// GET /v1/auto-pay/:subscriptionId
// ============================================================

const getAutoPaySubscription = catchAsync(async (req, res) => {
  const subscription = await autoPayService.getAutoPaySubscription(
    req.params.subscriptionId,
    req.user
  );

  return res.status(httpStatus.OK).json({
    success: true,
    subscription,
  });
});

// ============================================================
// REFRESH RAZORPAY SUBSCRIPTION
// GET /v1/auto-pay/:subscriptionId/refresh
// ============================================================

const fetchRazorpaySubscription = catchAsync(async (req, res) => {
  const result = await autoPayService.fetchRazorpaySubscription(
    req.params.subscriptionId,
    req.user
  );

  return res.status(httpStatus.OK).json({
    success: true,
    data: result,
  });
});

// ============================================================
// CANCEL AUTOPAY SUBSCRIPTION
// POST /v1/auto-pay/:subscriptionId/cancel
// ============================================================

const cancelAutoPaySubscription = catchAsync(async (req, res) => {
  const { cancelAtCycleEnd = true } = req.body || {};

  if (typeof cancelAtCycleEnd !== 'boolean') {
    return res.status(httpStatus.BAD_REQUEST).json({
      success: false,
      message: 'cancelAtCycleEnd must be a boolean',
    });
  }

  const result = await autoPayService.cancelAutoPaySubscription(
    req.params.subscriptionId,
    req.user,
    cancelAtCycleEnd
  );

  return res.status(httpStatus.OK).json({
    success: true,
    message: cancelAtCycleEnd
      ? 'AutoPay cancellation scheduled successfully'
      : 'AutoPay subscription cancelled successfully',
    data: result,
  });
});

// GET /v1/auto-pay/trial-eligibility
const getTrialEligibility = catchAsync(async (req, res) => {
  const result = await autoPayService.getTrialEligibility(req.user);
  return res.status(httpStatus.OK).json({
    success: true,
    data: result,
  });
});

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  createAutoPaySubscription,
  getAutoPaySubscription,
  fetchRazorpaySubscription,
  cancelAutoPaySubscription,
  getTrialEligibility,
};
