
const httpStatus = require('http-status');

const {
  User,
  SubscriptionPlan,
  SalesRegistration,
} = require('../../models');

const ApiError = require('../../utils/ApiError');
const userService = require('../user.service');

const roundMoney = (value) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Create customer with salesman discount and promo code
 */
const createSalesRegistration = async (body, loggedInUser) => {
  if (!['sales', 'superadmin'].includes(loggedInUser.role)) {
    throw new ApiError(
      httpStatus.FORBIDDEN,
      'Only sales or superadmin can register customers'
    );
  }

  const {
    customer,
    subscriptionId,
    discountType,
    discountValue,
    discountMaxUses,
    remarks,
  } = body;

  // Explicitly declare and normalize promoCode
  const promoCode = body.promoCode
    ? String(body.promoCode).trim().toUpperCase()
    : '';

  if (!customer) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Customer details are required'
    );
  }

  // Validate customer role
  const allowedRoles = [
    'manufacture',
    'wholesaler',
    'retailer',
    'channelPartner',
  ];

  if (!allowedRoles.includes(customer.role)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid customer role'
    );
  }

  if (!customer.email) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Customer email is required'
    );
  }

  const email = customer.email.toLowerCase().trim();

  // Check duplicate customer email
  const existingUser = await User.findOne({ email });

  if (existingUser) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Customer email already registered'
    );
  }

  // Find active subscription plan
  const plan = await SubscriptionPlan.findOne({
    _id: subscriptionId,
    status: 'active',
    isDeleted: false,
  });

  if (!plan) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      'Subscription plan not found'
    );
  }

  const originalAmount = roundMoney(Number(plan.finalAmount));

  if (!Number.isFinite(originalAmount) || originalAmount < 1) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid subscription amount'
    );
  }

  // Validate discount type
  if (!['percentage', 'fixed'].includes(discountType)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid discount type'
    );
  }

  // Validate discount value
  if (
    !Number.isFinite(Number(discountValue)) ||
    Number(discountValue) < 0
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Invalid discount value'
    );
  }

  const validDiscountValue = Number(discountValue);

  // Maximum 30% discount
  if (
    discountType === 'percentage' &&
    validDiscountValue > 30
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Maximum discount allowed is 30%'
    );
  }

  if (
    discountType === 'fixed' &&
    validDiscountValue >= originalAmount
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Discount must be less than plan amount'
    );
  }

  // Validate maximum discount uses
  const validDiscountMaxUses = Number(discountMaxUses);

  if (
    !Number.isInteger(validDiscountMaxUses) ||
    validDiscountMaxUses < 1 ||
    validDiscountMaxUses > 100
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Discount uses must be between 1 and 100'
    );
  }

  // Calculate discount
  const discountAmount = roundMoney(
    discountType === 'percentage'
      ? (originalAmount * validDiscountValue) / 100
      : validDiscountValue
  );

  const discountedAmount = roundMoney(
    originalAmount - discountAmount
  );

  if (discountedAmount < 1) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      'Minimum payable amount is ₹1'
    );
  }

  // Create customer using existing user service
  const createdUser = await userService.createUser(
    {
      ...customer,
      email,
    },
    loggedInUser
  );

  // Create sales registration
  try {
    const registration = await SalesRegistration.create({
      salesmanId: loggedInUser._id,
      salesmanEmail: loggedInUser.email,

      customerId: createdUser._id,
      customerName: createdUser.fullName,
      companyName: createdUser.companyName || '',
      customerEmail: createdUser.email,
      customerMobile: createdUser.mobileNumber,
      customerRole: createdUser.role,

      subscriptionId: plan._id,
      planName: plan.planName,
      planCode: plan.planCode,

      originalAmount,
      discountType,
      discountValue: validDiscountValue,
      discountAmount,
      discountedAmount,

      // Save promo code
      promoCode: promoCode,

      discountMaxUses: validDiscountMaxUses,
      discountUsedCount: 0,

      totalPaid: 0,
      status: 'active',
      remarks: remarks || '',
    });

    return registration;
  } catch (error) {
    throw error;
  }
};

/**
 * Get salesman-wise customers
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
    throw new ApiError(
      httpStatus.FORBIDDEN,
      'Not authorized'
    );
  }

  if (options.customerRole) {
    filter.customerRole = options.customerRole;
  }

  if (options.status) {
    filter.status = options.status;
  }

  if (options.search) {
    filter.$or = [
      {
        customerName: {
          $regex: options.search,
          $options: 'i',
        },
      },
      {
        companyName: {
          $regex: options.search,
          $options: 'i',
        },
      },
      {
        customerEmail: {
          $regex: options.search,
          $options: 'i',
        },
      },
      {
        customerMobile: {
          $regex: options.search,
          $options: 'i',
        },
      },
      {
        promoCode: {
          $regex: options.search,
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
 * Salesman / Super Admin dashboard
 */
const getSalesDashboard = async (loggedInUser) => {
  const match = {
    isDeleted: false,
  };

  if (loggedInUser.role === 'sales') {
    match.salesmanId = loggedInUser._id;
  } else if (loggedInUser.role !== 'superadmin') {
    throw new ApiError(
      httpStatus.FORBIDDEN,
      'Not authorized'
    );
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
            $multiply: [
              '$discountAmount',
              '$discountUsedCount',
            ],
          },
        },

        totalPaid: {
          $sum: '$totalPaid',
        },
      },
    },
  ]);

  return dashboard || {
    totalCustomers: 0,
    totalDiscountUses: 0,
    totalDiscountAmount: 0,
    totalPaid: 0,
  };
};

/**
 * Get customer's salesman registration and assigned plan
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
    throw new ApiError(
      httpStatus.NOT_FOUND,
      'Assigned subscription plan not found'
    );
  }

  const originalAmount = Number(
    subscription.finalAmount
  );

  const discountUsedCount = Number(
    registration.discountUsedCount || 0
  );

  const discountMaxUses = Number(
    registration.discountMaxUses || 0
  );

  const remainingUses = Math.max(
    discountMaxUses - discountUsedCount,
    0
  );

  const discountAvailable = remainingUses > 0;

  let discountAmount = 0;

  if (discountAvailable) {
    if (registration.discountType === 'percentage') {
      discountAmount =
        (originalAmount * registration.discountValue) / 100;
    } else if (registration.discountType === 'fixed') {
      discountAmount = Number(
        registration.discountValue
      );
    }
  }

  discountAmount = roundMoney(
    Math.min(
      Math.max(discountAmount, 0),
      originalAmount
    )
  );

  const payableAmount = roundMoney(
    Math.max(originalAmount - discountAmount, 0)
  );

  return {
    salesRegistration: {
      _id: registration._id,
      salesmanId: registration.salesmanId,
      customerId: registration.customerId,
      customerEmail: registration.customerEmail,

      // Return promo code
      promoCode: registration.promoCode || '',

      discountType: registration.discountType,
      discountValue: registration.discountValue,
      discountMaxUses,
      discountUsedCount,
      remainingUses,
      status: registration.status,
    },

    subscription,

    pricing: {
      originalAmount,
      discountType: registration.discountType,
      discountValue: registration.discountValue,
      discountAmount,
      payableAmount,
      discountAvailable,
      remainingUses,
    },
  };
};

module.exports = {
  createSalesRegistration,
  getSalesRegistrations,
  getSalesDashboard,
  getMySalesOffer,
};
