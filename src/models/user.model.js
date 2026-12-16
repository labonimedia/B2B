// const mongoose = require('mongoose');
// const validator = require('validator');
// const bcrypt = require('bcryptjs');
// const { toJSON, paginate } = require('./plugins');

// const userSchema = mongoose.Schema(
//   {
//     userCategory: {
//       type: String,
//       default: 'orderwise',
//       enum: ['setwise', 'orderwise'],
//     },

//     subscriptionId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'Subscription',
//     },

//     products: [
//       {
//         type: mongoose.Schema.Types.ObjectId,
//         ref: 'Product',
//       },
//     ],

//     isActive: {
//       type: Boolean,
//       default: true,
//     },

//     fullName: {
//       type: String,
//       required: true,
//       trim: true,
//     },

//     companyName: {
//       type: String,
//     },

//     email: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       lowercase: true,
//       validate(value) {
//         if (!validator.isEmail(value)) {
//           throw new Error('Invalid email');
//         }
//       },
//     },

//     password: {
//       type: String,
//       trim: true,
//       minlength: 8,
//       validate(value) {
//         if (!value.match(/\d/) || !value.match(/[a-zA-Z]/)) {
//           throw new Error('Password must contain at least one letter and one number');
//         }
//       },
//       private: true,
//     },

//     // 🔥 UPDATED ROLE ENUM
//     role: {
//       type: String,
//       enum: [
//         'superadmin',
//         'manufacture',
//         'wholesaler',
//         'retailer',
//         'channelPartner',
//         'shopKeeper',
//         'masteradmin',
//         'sales',
//         'weaverManufacture',

//         // ✅ Staff Roles
//         'rawMaterialManager',
//         'finishedGoodsManager',
//         'productManager',
//         'orderManager',
//       ],
//       default: 'retailer',
//     },

//     // ✅ NEW (Optional - Email Based)
//     createdBy: {
//       type: String, // manufacturer email
//       trim: true,
//       index: true,
//     },

//     code: {
//       type: String,
//     },
//     promoCode: {
//       type: String,
//     },
//     contryCode: {
//       type: String,
//     },

//     mobileNumber: {
//       type: String,
//       required: true,
//       unique: true,
//       validate(value) {
//         if (!/^[0-9]{10}$/.test(value)) {
//           throw new Error('Invalid mobile number');
//         }
//       },
//     },

//     isEmailVerified: {
//       type: Boolean,
//       default: false,
//     },

//     refByEmail: [
//       {
//         type: String,
//       },
//     ],

//     blackListed: [{ type: String }],

//     referralCode: {
//       type: String,
//     },
    
//     subscriptionId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'SubscriptionPlan',
//     },

//     subscriptionStatus: {
//       type: String,
//       enum: ['active', 'expired', 'cancelled'],
//       default: 'expired',
//     },

//     subscriptionStartDate: Date,

//     subscriptionExpiryDate: Date,

//     lastPaymentId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'Payment',
//     },
//   },
//   {
//     timestamps: true,
//   }
// );

// // plugins
// userSchema.plugin(toJSON);
// userSchema.plugin(paginate);

// // check email taken
// userSchema.statics.isEmailTaken = async function (email, excludeUserId) {
//   const user = await this.findOne({ email, _id: { $ne: excludeUserId } });
//   return !!user;
// };

// // password match
// userSchema.methods.isPasswordMatch = async function (password) {
//   return bcrypt.compare(password, this.password);
// };

// // hash password
// userSchema.pre('save', async function (next) {
//   if (this.isModified('password')) {
//     this.password = await bcrypt.hash(this.password, 8);
//   }
//   next();
// });

// // index
// userSchema.index({ refByEmail: 1 });

// userSchema.index({
//   subscriptionStatus: 1,
//   subscriptionExpiryDate: 1,
// });

// const User = mongoose.model('User', userSchema);

// module.exports = User;


// const mongoose = require('mongoose');
// const validator = require('validator');
// const bcrypt = require('bcryptjs');
// const { toJSON, paginate } = require('./plugins');

// const userSchema = mongoose.Schema(
//   {
//     userCategory: {
//       type: String,
//       default: 'orderwise',
//       enum: ['setwise', 'orderwise'],
//     },

//     products: [
//       {
//         type: mongoose.Schema.Types.ObjectId,
//         ref: 'Product',
//       },
//     ],

//     isActive: {
//       type: Boolean,
//       default: true,
//     },

//     fullName: {
//       type: String,
//       required: true,
//       trim: true,
//     },

//     companyName: {
//       type: String,
//     },

//     email: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       lowercase: true,
//       validate(value) {
//         if (!validator.isEmail(value)) {
//           throw new Error('Invalid email');
//         }
//       },
//     },

//     password: {
//       type: String,
//       trim: true,
//       minlength: 8,
//       validate(value) {
//         if (!value.match(/\d/) || !value.match(/[a-zA-Z]/)) {
//           throw new Error(
//             'Password must contain at least one letter and one number'
//           );
//         }
//       },
//       private: true,
//     },

//     role: {
//       type: String,
//       enum: [
//         'superadmin',
//         'manufacture',
//         'wholesaler',
//         'retailer',
//         'channelPartner',
//         'shopKeeper',
//         'masteradmin',
//         'sales',
//         'weaverManufacture',
//         'rawMaterialManager',
//         'finishedGoodsManager',
//         'productManager',
//         'orderManager',
//       ],
//       default: 'retailer',
//     },

//     createdBy: {
//       type: String,
//       trim: true,
//       index: true,
//     },

//     code: {
//       type: String,
//     },

//     promoCode: {
//       type: String,
//     },

//     contryCode: {
//       type: String,
//     },

//     mobileNumber: {
//       type: String,
//       required: true,
//       unique: true,
//       validate(value) {
//         if (!/^[0-9]{10}$/.test(value)) {
//           throw new Error('Invalid mobile number');
//         }
//       },
//     },

//     isEmailVerified: {
//       type: Boolean,
//       default: false,
//     },

//     refByEmail: [
//       {
//         type: String,
//       },
//     ],

//     blackListed: [
//       {
//         type: String,
//       },
//     ],

//     referralCode: {
//       type: String,
//     },

//     // Subscription Plan
//     subscriptionId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'SubscriptionPlan',
//     },

//     subscriptionStatus: {
//       type: String,
//       enum: ['active', 'expired', 'cancelled'],
//       default: 'expired',
//     },

//     subscriptionStartDate: {
//       type: Date,
//     },

//     subscriptionExpiryDate: {
//       type: Date,
//     },

//     lastPaymentId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'Payment',
//     },
//   },
//   {
//     timestamps: true,
//   }
// );

// // Plugins
// userSchema.plugin(toJSON);
// userSchema.plugin(paginate);

// // Check whether email is already taken
// userSchema.statics.isEmailTaken = async function (
//   email,
//   excludeUserId
// ) {
//   const user = await this.findOne({
//     email,
//     _id: { $ne: excludeUserId },
//   });

//   return !!user;
// };

// // Password match
// userSchema.methods.isPasswordMatch = async function (password) {
//   return bcrypt.compare(password, this.password);
// };

// // Hash password
// userSchema.pre('save', async function (next) {
//   if (this.isModified('password')) {
//     this.password = await bcrypt.hash(this.password, 8);
//   }

//   next();
// });

// // Indexes
// userSchema.index({ refByEmail: 1 });

// userSchema.index({
//   subscriptionStatus: 1,
//   subscriptionExpiryDate: 1,
// });

// const User =
//   mongoose.models.User || mongoose.model('User', userSchema);

// module.exports = User;



// const mongoose = require('mongoose');
// const validator = require('validator');
// const bcrypt = require('bcryptjs');
// const { toJSON, paginate } = require('./plugins');

// const userSchema = mongoose.Schema(
//   {
//     userCategory: {
//       type: String,
//       default: 'orderwise',
//       enum: ['setwise', 'orderwise'],
//     },

//     products: [
//       {
//         type: mongoose.Schema.Types.ObjectId,
//         ref: 'Product',
//       },
//     ],

//     isActive: {
//       type: Boolean,
//       default: true,
//     },

//     fullName: {
//       type: String,
//       required: true,
//       trim: true,
//     },

//     companyName: {
//       type: String,
//     },

//     email: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       lowercase: true,
//       validate(value) {
//         if (!validator.isEmail(value)) {
//           throw new Error('Invalid email');
//         }
//       },
//     },

//     password: {
//       type: String,
//       trim: true,
//       minlength: 8,
//       validate(value) {
//         if (!value.match(/\d/) || !value.match(/[a-zA-Z]/)) {
//           throw new Error(
//             'Password must contain at least one letter and one number'
//           );
//         }
//       },
//       private: true,
//     },

//     role: {
//       type: String,
//       enum: [
//         'superadmin',
//         'manufacture',
//         'wholesaler',
//         'retailer',
//         'channelPartner',
//         'shopKeeper',
//         'masteradmin',
//         'sales',
//         'weaverManufacture',
//         'rawMaterialManager',
//         'finishedGoodsManager',
//         'productManager',
//         'orderManager',
//       ],
//       default: 'retailer',
//     },

//     createdBy: {
//       type: String,
//       trim: true,
//       index: true,
//     },

//     code: {
//       type: String,
//     },

//     promoCode: {
//       type: String,
//     },

//     contryCode: {
//       type: String,
//     },

//     mobileNumber: {
//       type: String,
//       required: true,
//       unique: true,
//       validate(value) {
//         if (!/^[0-9]{10}$/.test(value)) {
//           throw new Error('Invalid mobile number');
//         }
//       },
//     },

//     isEmailVerified: {
//       type: Boolean,
//       default: false,
//     },

//     refByEmail: [
//       {
//         type: String,
//       },
//     ],

//     blackListed: [
//       {
//         type: String,
//       },
//     ],

//     referralCode: {
//       type: String,
//     },

//     // ==========================================
//     // SUBSCRIPTION PLAN
//     // ==========================================

//     subscriptionId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'SubscriptionPlan',
//     },

//     subscriptionStatus: {
//       type: String,
//       enum: ['active', 'expired', 'cancelled'],
//       default: 'expired',
//     },

//     subscriptionStartDate: {
//       type: Date,
//     },

//     subscriptionExpiryDate: {
//       type: Date,
//     },

//     lastPaymentId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'Payment',
//     },

//     // ==========================================
//     // FREE TRIAL LIFETIME TRACKING
//     // ==========================================

//     // Becomes true when the customer's free trial
//     // is successfully started. Never reset on cancellation.

//     freeTrialUsed: {
//       type: Boolean,
//       default: false,
//       index: true,
//     },

//     // Date when the customer first used the free trial.

//     freeTrialUsedAt: {
//       type: Date,
//       default: null,
//     },

//     // AutoPay subscription associated with the first trial.

//     freeTrialSubscriptionId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'AutoPaySubscription',
//       default: null,
//     },
//   },
//   {
//     timestamps: true,
//   }
// );

// // ==========================================
// // PLUGINS
// // ==========================================

// userSchema.plugin(toJSON);
// userSchema.plugin(paginate);

// // ==========================================
// // CHECK WHETHER EMAIL IS ALREADY TAKEN
// // ==========================================

// userSchema.statics.isEmailTaken = async function (
//   email,
//   excludeUserId
// ) {
//   const user = await this.findOne({
//     email,
//     _id: { $ne: excludeUserId },
//   });

//   return !!user;
// };

// // ==========================================
// // PASSWORD MATCH
// // ==========================================

// userSchema.methods.isPasswordMatch = async function (password) {
//   return bcrypt.compare(password, this.password);
// };

// // ==========================================
// // HASH PASSWORD
// // ==========================================

// userSchema.pre('save', async function (next) {
//   if (this.isModified('password')) {
//     this.password = await bcrypt.hash(this.password, 8);
//   }

//   next();
// });

// // ==========================================
// // INDEXES
// // ==========================================

// userSchema.index({ refByEmail: 1 });

// userSchema.index({
//   subscriptionStatus: 1,
//   subscriptionExpiryDate: 1,
// });

// userSchema.index({
//   freeTrialUsed: 1,
//   freeTrialUsedAt: 1,
// });

// // ==========================================
// // MODEL
// // ==========================================

// const User =
//   mongoose.models.User || mongoose.model('User', userSchema);

// module.exports = User;



const mongoose = require('mongoose');
const validator = require('validator');
const bcrypt = require('bcryptjs');
const { toJSON, paginate } = require('./plugins');

const userSchema = mongoose.Schema(
  {
    userCategory: {
      type: String,
      default: 'orderwise',
      enum: ['setwise', 'orderwise'],
    },

    products: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
      },
    ],

    isActive: {
      type: Boolean,
      default: true,
    },

    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    companyName: {
      type: String,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      validate(value) {
        if (!validator.isEmail(value)) {
          throw new Error('Invalid email');
        }
      },
    },

    password: {
      type: String,
      trim: true,
      minlength: 8,
      validate(value) {
        if (!value.match(/\d/) || !value.match(/[a-zA-Z]/)) {
          throw new Error(
            'Password must contain at least one letter and one number'
          );
        }
      },
      private: true,
    },

    role: {
      type: String,
      enum: [
        'superadmin',
        'manufacture',
        'wholesaler',
        'retailer',
        'channelPartner',
        'shopKeeper',
        'masteradmin',
        'sales',
        'weaverManufacture',
        'rawMaterialManager',
        'finishedGoodsManager',
        'productManager',
        'orderManager',
      ],
      default: 'retailer',
    },

    createdBy: {
      type: String,
      trim: true,
      index: true,
    },

    code: {
      type: String,
    },

    promoCode: {
      type: String,
    },

    contryCode: {
      type: String,
    },

    mobileNumber: {
      type: String,
      required: true,
      unique: true,
      validate(value) {
        if (!/^[0-9]{10}$/.test(value)) {
          throw new Error('Invalid mobile number');
        }
      },
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    refByEmail: [
      {
        type: String,
      },
    ],

    blackListed: [
      {
        type: String,
      },
    ],

    referralCode: {
      type: String,
    },

    // ==========================================
    // SUBSCRIPTION PLAN
    // ==========================================

    subscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubscriptionPlan',
    },

    subscriptionStatus: {
      type: String,
      enum: ['active', 'expired', 'cancelled'],
      default: 'expired',
    },

    subscriptionStartDate: {
      type: Date,
    },

    subscriptionExpiryDate: {
      type: Date,
    },

    lastPaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
    },

    // ==========================================
    // FREE TRIAL LIFETIME TRACKING
    // ==========================================

    // True only after successful verification of the
    // customer's ₹1 Free Trial payment.
    // Never reset this field after cancellation.

    freeTrialUsed: {
      type: Boolean,
      default: false,
      index: true,
    },

    // Date when the first Free Trial payment was verified.

    freeTrialUsedAt: {
      type: Date,
      default: null,
    },

    // Holds the AutoPay subscription currently reserving
    // the customer's one-time Free Trial.
    //
    // During creation:
    // freeTrialUsed = false
    // freeTrialSubscriptionId = AutoPaySubscription ID
    //
    // After successful trial payment:
    // freeTrialUsed = true
    // freeTrialUsedAt = payment verification date
    // freeTrialSubscriptionId remains unchanged
    //
    // If creation fails and gateway cancellation is confirmed,
    // the reservation can be released.

    freeTrialSubscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AutoPaySubscription',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// PLUGINS
// ==========================================

userSchema.plugin(toJSON);
userSchema.plugin(paginate);

// ==========================================
// CHECK WHETHER EMAIL IS ALREADY TAKEN
// ==========================================

userSchema.statics.isEmailTaken = async function (
  email,
  excludeUserId
) {
  const user = await this.findOne({
    email,
    _id: { $ne: excludeUserId },
  });

  return !!user;
};

// ==========================================
// PASSWORD MATCH
// ==========================================

userSchema.methods.isPasswordMatch = async function (password) {
  return bcrypt.compare(password, this.password);
};

// ==========================================
// HASH PASSWORD
// ==========================================

userSchema.pre('save', async function (next) {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 8);
  }

  next();
});

// ==========================================
// INDEXES
// ==========================================

userSchema.index({ refByEmail: 1 });

userSchema.index({
  subscriptionStatus: 1,
  subscriptionExpiryDate: 1,
});

userSchema.index({
  freeTrialUsed: 1,
  freeTrialUsedAt: 1,
});

// ==========================================
// MODEL
// ==========================================

const User =
  mongoose.models.User || mongoose.model('User', userSchema);

module.exports = User;
