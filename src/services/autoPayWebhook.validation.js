
const crypto = require('crypto');
const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');

/**
 * Verify Razorpay AutoPay webhook signature.
 *
 * Required environment variable:
 * RAZORPAY_AUTOPAY_WEBHOOK_SECRET
 *
 * Falls back to:
 * RAZORPAY_WEBHOOK_SECRET
 */
const verifyAutoPayWebhookSignature = (headers, rawBody) => {
  const webhookSecret =
    process.env.RAZORPAY_AUTOPAY_WEBHOOK_SECRET ||
    process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!webhookSecret) {
    throw new ApiError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'Razorpay AutoPay webhook secret is not configured'
    );
  }

  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Original webhook request body is missing'
    );
  }

  const receivedSignature =
    headers?.['x-razorpay-signature'];

  if (
    typeof receivedSignature !== 'string' ||
    !receivedSignature.trim()
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Razorpay webhook signature is missing'
    );
  }

  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const receivedBuffer = Buffer.from(
    receivedSignature,
    'hex'
  );

  const expectedBuffer = Buffer.from(
    expectedSignature,
    'hex'
  );

  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid Razorpay webhook signature'
    );
  }

  return true;
};

module.exports = {
  verifyAutoPayWebhookSignature,
};
