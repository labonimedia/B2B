const httpStatus = require('http-status');

const { User, SubscriptionPlan, SalesRegistration } = require('../../models');

const ApiError = require('../../utils/ApiError');
const userService = require('../user.service');

const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

/**
 * Calculate discount from the plan's payable amount.
 */
// const calculateDiscount = (amount, discountType, discountValue) => {
//   const discountAmount = roundMoney(
//     discountType === 'percentage'
//       ? (amount * discountValue) / 100
//       : discountValue
//   );

//   return {
//     discountAmount,
//     discountedAmount: roundMoney(amount - discountAmount),
//   };
// };

/**
 * Create customer with salesperson discount and promo code.
 *
 * discountMaxUses:
 * Maximum number of customers who can redeem this offer.
 *
 * discountDurationCycles:
 * Number of successful recurring billing cycles for which
 * the customer receives the discount.
 */
// const createSalesRegistration = async (body, loggedInUser) => {
//   if (!loggedInUser || !['sales', 'superadmin'].includes(loggedInUser.role)) {
//     throw new ApiError(
//       httpStatus.FORBIDDEN,
//       'Only sales or superadmin can register customers'
//     );
//   }

//   const {
//     customer,
//     subscriptionId,
//     discountType,
//     discountValue,
//     discountMaxUses,
//     discountDurationCycles = 1,
//     remarks,
//   } = body;

//   const promoCode = body.promoCode
//     ? String(body.promoCode).trim().toUpperCase()
//     : '';

//   if (!customer) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Customer details are required'
//     );
//   }

//   const allowedRoles = [
//     'manufacture',
//     'wholesaler',
//     'retailer',
//     'channelPartner',
//   ];

//   if (!allowedRoles.includes(customer.role)) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Invalid customer role'
//     );
//   }

//   if (!customer.email) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Customer email is required'
//     );
//   }

//   const email = String(customer.email).trim().toLowerCase();

//   const existingUser = await User.findOne({ email });

//   if (existingUser) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Customer email already registered'
//     );
//   }

//   const plan = await SubscriptionPlan.findOne({
//     _id: subscriptionId,
//     status: 'active',
//     isDeleted: false,
//   });

//   if (!plan) {
//     throw new ApiError(
//       httpStatus.NOT_FOUND,
//       'Subscription plan not found'
//     );
//   }

//   // Keep the original plan amount consistent with AutoPay offer validation.
//   const originalAmount = roundMoney(Number(plan.amount));

//   // Sales discount is calculated on the plan's actual payable amount.
//   const pricingAmount = roundMoney(Number(plan.finalAmount));

//   if (
//     !Number.isFinite(originalAmount) ||
//     originalAmount <= 0 ||
//     !Number.isFinite(pricingAmount) ||
//     pricingAmount <= 0
//   ) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Invalid subscription plan amount'
//     );
//   }

//   if (!['percentage', 'fixed'].includes(discountType)) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Invalid discount type'
//     );
//   }

//   const validDiscountValue = Number(discountValue);

//   if (
//     !Number.isFinite(validDiscountValue) ||
//     validDiscountValue < 0
//   ) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Invalid discount value'
//     );
//   }

//   if (
//     discountType === 'percentage' &&
//     validDiscountValue > 30
//   ) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Maximum discount allowed is 30%'
//     );
//   }

//   if (
//     discountType === 'fixed' &&
//     validDiscountValue >= pricingAmount &&
//     validDiscountValue !== 0
//   ) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Discount must be less than plan amount'
//     );
//   }

//   const validDiscountMaxUses = Number(discountMaxUses);

//   if (
//     !Number.isInteger(validDiscountMaxUses) ||
//     validDiscountMaxUses < 1 ||
//     validDiscountMaxUses > 100
//   ) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Discount uses must be between 1 and 100'
//     );
//   }

//   const validDiscountDurationCycles = Number(discountDurationCycles);

//   if (
//     !Number.isInteger(validDiscountDurationCycles) ||
//     validDiscountDurationCycles < 1 ||
//     validDiscountDurationCycles > 120
//   ) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Discount duration must be between 1 and 120 billing cycles'
//     );
//   }

//   const {
//     discountAmount,
//     discountedAmount,
//   } = calculateDiscount(
//     pricingAmount,
//     discountType,
//     validDiscountValue
//   );

//   if (discountedAmount < 1) {
//     throw new ApiError(
//       httpStatus.BAD_REQUEST,
//       'Minimum payable amount is ₹1'
//     );
//   }

//   // Create customer using the existing user service.
//   const createdUser = await userService.createUser(
//     {
//       ...customer,
//       email,
//     },
//     loggedInUser
//   );

//   const registration = await SalesRegistration.create({
//     salesmanId: loggedInUser._id,
//     salesmanEmail: loggedInUser.email,

//     customerId: createdUser._id,
//     customerName: createdUser.fullName,
//     companyName: createdUser.companyName || '',
//     customerEmail: createdUser.email,
//     customerMobile: createdUser.mobileNumber,
//     customerRole: createdUser.role,

//     subscriptionId: plan._id,
//     planName: plan.planName,
//     planCode: plan.planCode,

//     // This value is used for matching the assigned plan in AutoPay.
//     originalAmount,

//     discountType,
//     discountValue: validDiscountValue,
//     discountAmount,
//     discountedAmount,

//     promoCode,

//     discountMaxUses: validDiscountMaxUses,
//     discountUsedCount: 0,
//     discountReservedCount: 0,

//     // Number of successful discounted billing cycles.
//     discountDurationCycles: validDiscountDurationCycles,
//     discountCyclesConsumed: 0,

//     totalPaid: 0,
//     status: 'active',
//     remarks: remarks || '',
//   });

//   return registration;
// };

const hasSalesDiscount = (r) => ['percentage', 'fixed'].includes(r?.discountType) && Number(r?.discountValue) > 0;

const calcDiscount = (amount, type, value) => {
  const raw = type === 'percentage' ? (amount * value) / 100 : value;
  return Math.min(Math.round(raw * 100) / 100, amount);
};

const createSalesRegistration = async (body, salesman) => {
  const {
    customer,
    subscriptionId,
    trialPlanId,
    discountType,
    discountValue,
    discountMaxUses,
    discountDurationCycles,
    promoCode,
    remarks,
  } = body;

  const paidPlan = await SubscriptionPlan.findOne({
    _id: subscriptionId,
    status: 'active',
    isDeleted: false,
    isFreeTrialPlan: { $ne: true },
  });
  if (!paidPlan) throw new ApiError(httpStatus.NOT_FOUND, 'Paid subscription plan not found');

  let trialPlan = null;
  if (trialPlanId) {
    trialPlan = await SubscriptionPlan.findOne({
      _id: trialPlanId,
      status: 'active',
      isDeleted: false,
      isFreeTrialPlan: true,
    });
    if (!trialPlan) throw new ApiError(httpStatus.NOT_FOUND, 'Free Trial plan not found');
  }

  const pricingAmount = Number(paidPlan.finalAmount ?? paidPlan.amount);
  const withDiscount = Boolean(discountType);

  let discountAmount = 0;
  let discountedAmount = pricingAmount;
  if (withDiscount) {
    discountAmount = calcDiscount(pricingAmount, discountType, Number(discountValue));
    discountedAmount = pricingAmount - discountAmount;
    if (discountedAmount < 1) {
      throw new ApiError(httpStatus.BAD_REQUEST, 'Discounted amount must be at least ₹1');
    }
    // keep your existing maximum-discount rule here (for example the 30% cap)
  }

  const createdUser = await userService.createUser({ ...customer, isSalesRegistered: true });

  try {
    return await SalesRegistration.create({
      salesmanId: salesman._id,
      customerId: createdUser._id,
      customerRole: customer.role,
      promoCode: promoCode || undefined,
      subscriptionId: paidPlan._id,
      subscriptionPlanName: paidPlan.planName,
      originalAmount: paidPlan.amount,
      pricingAmount,
      offerType: trialPlan ? 'trial_then_paid' : 'direct_paid',
      trialPlanId: trialPlan ? trialPlan._id : null,
      trialPlanName: trialPlan ? trialPlan.planName : null,
      discountType: withDiscount ? discountType : null,
      discountValue: withDiscount ? Number(discountValue) : 0,
      discountAmount,
      discountedAmount,
      discountMaxUses: withDiscount ? Number(discountMaxUses) : 0,
      discountDurationCycles: withDiscount ? Number(discountDurationCycles) : 0,
      remarks,
    });
  } catch (error) {
    // Roll back so the sales person can retry with the same email
    try {
      await userService.deleteUserByEmail(createdUser.email);
    } catch (rollbackError) {
      logger.error(`Rollback failed for ${createdUser.email}: ${rollbackError.message}`);
    }
    throw error;
  }
};
/**
 * Get salesman-wise customers.
 */
const getSalesRegistrations = async (loggedInUser, options = {}) => {
  const filter = {
    isDeleted: false,
  };

  if (loggedInUser.role === 'sales') {
    filter.salesmanId = loggedInUser._id;
  } else if (loggedInUser.role === 'superadmin') {
    if (options.salesmanId) {
      filter.salesmanId = options.salesmanId;
    }
  } else {
    throw new ApiError(httpStatus.FORBIDDEN, 'Not authorized');
  }

  if (options.customerRole) {
    filter.customerRole = options.customerRole;
  }

  if (options.status) {
    filter.status = options.status;
  }

  if (options.search) {
    const search = String(options.search).trim();

    filter.$or = [
      {
        customerName: {
          $regex: search,
          $options: 'i',
        },
      },
      {
        companyName: {
          $regex: search,
          $options: 'i',
        },
      },
      {
        customerEmail: {
          $regex: search,
          $options: 'i',
        },
      },
      {
        customerMobile: {
          $regex: search,
          $options: 'i',
        },
      },
      {
        promoCode: {
          $regex: search,
          $options: 'i',
        },
      },
    ];
  }

  return SalesRegistration.paginate(filter, {
    page: Number(options.page) || 1,
    limit: Math.min(Number(options.limit) || 10, 100),
    sortBy: options.sortBy || 'createdAt:desc',
  });
};

/**
 * Salesman / Superadmin dashboard.
 */
const getSalesDashboard = async (loggedInUser) => {
  const match = {
    isDeleted: false,
  };

  if (loggedInUser.role === 'sales') {
    match.salesmanId = loggedInUser._id;
  } else if (loggedInUser.role !== 'superadmin') {
    throw new ApiError(httpStatus.FORBIDDEN, 'Not authorized');
  }

  const [dashboard] = await SalesRegistration.aggregate([
    {
      $match: match,
    },
    {
      $group: {
        _id: null,

        totalCustomers: {
          $sum: 1,
        },

        totalDiscountUses: {
          $sum: '$discountUsedCount',
        },

        totalDiscountAmount: {
          $sum: {
            $multiply: ['$discountAmount', '$discountUsedCount'],
          },
        },

        totalPaid: {
          $sum: '$totalPaid',
        },
      },
    },
  ]);

  return (
    dashboard || {
      totalCustomers: 0,
      totalDiscountUses: 0,
      totalDiscountAmount: 0,
      totalPaid: 0,
    }
  );
};

/**
 * Get customer's salesperson registration and assigned plan.
 */
const getMySalesOffer = async (customerId) => {
  const registration = await SalesRegistration.findOne({
    customerId,
    isDeleted: false,
  })
    .sort({ createdAt: -1 })
    .populate('subscriptionId');

  if (!registration) {
    return null;
  }

  const subscription = registration.subscriptionId;

  if (!subscription) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Assigned subscription plan not found');
  }

  // Must match the value stored during Sales Registration.
  const originalAmount = roundMoney(Number(subscription.amount));

  // Discount is calculated on the actual plan payable amount.
  const pricingAmount = roundMoney(Number(subscription.finalAmount));

  const discountUsedCount = Number(registration.discountUsedCount || 0);

  const discountReservedCount = Number(registration.discountReservedCount || 0);

  const discountMaxUses = Number(registration.discountMaxUses || 0);

  const remainingUses = Math.max(discountMaxUses - discountUsedCount - discountReservedCount, 0);

  const discountAvailable = remainingUses > 0 && registration.status === 'active' && !registration.isDeleted;

  let discountAmount = 0;

  if (discountAvailable) {
    if (registration.discountType === 'percentage') {
      discountAmount = (pricingAmount * registration.discountValue) / 100;
    } else if (registration.discountType === 'fixed') {
      discountAmount = Number(registration.discountValue);
    }
  }

  discountAmount = roundMoney(Math.min(Math.max(discountAmount, 0), pricingAmount));

  const payableAmount = roundMoney(Math.max(pricingAmount - discountAmount, 0));
  const withDiscount = hasSalesDiscount(registration);
  const trialPlan = registration.trialPlanId || null;
  let trialAvailable = false;
  if (registration.offerType === 'trial_then_paid' && trialPlan) {
    const u = await User.findById(customerId).select('freeTrialUsed freeTrialSubscriptionId').lean();
    trialAvailable = Boolean(u) && u.freeTrialUsed !== true && !u.freeTrialSubscriptionId && trialPlan.status === 'active';
  }

  return {
    salesRegistration: {
      _id: registration._id,
      salesmanId: registration.salesmanId,
      customerId: registration.customerId,
      customerEmail: registration.customerEmail,

      promoCode: registration.promoCode || '',

      discountType: registration.discountType,
      discountValue: registration.discountValue,
      discountDurationCycles: registration.discountDurationCycles,

      discountMaxUses,
      discountUsedCount,
      discountReservedCount,
      remainingUses,
      trialPlan,
      trialAvailable,
      discountAvailable,
      offerType: registration.offerType || 'direct_paid',
      hasDiscount: withDiscount,
      discountCyclesConsumed: registration.discountCyclesConsumed,
      status: registration.status,
    },

    subscription,

    pricing: {
      originalAmount,
      pricingAmount,
      discountType: registration.discountType,
      discountValue: registration.discountValue,
      discountAmount,
      payableAmount,
      discountAvailable,
      remainingUses,
      discountDurationCycles: registration.discountDurationCycles,
    },
  };
};

module.exports = {
  createSalesRegistration,
  getSalesRegistrations,
  getSalesDashboard,
  getMySalesOffer,
};
