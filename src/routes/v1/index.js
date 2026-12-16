const express = require('express');
const authRoute = require('./auth.route');
const userRoute = require('./user.route');
const docsRoute = require('./docs.route');
const config = require('../../config/config');
const manufactureRoute = require('./manufacture.route');
const invitationsRoute = require('./invitation.route');
const wholesalerRoute = require('./wholesaler.route');
const clothingMensRoute = require('./clothing.mens.route');
const materialRoute = require('./material.route');
const patternRoute = require('./pattern.route');
const fitTypeRoute = require('./fit.type.route');
const sleeveCutStyleRoute = require('./sleev.cut.style.route');
const pocketDiscriptionRoute = require('./pocket.discription.route');
const sleeveLengthRoute = require('./sleeve.length.route');
const careInstructionRoute = require('./care.instruction.route');
const specialFeatureRoute = require('./special.feature.route');
const occasionRoute = require('./occasion.route');
const menStandardSizeRoute = require('./men.standard.size.route');
const socksSizeRoute = require('./socks.size.route');
const socksStyleRoute = require('./socks.style.route');
const seasonRoute = require('./season.route');
const lengthWomenDressRoute = require('./length.women.dress.route');
const womenDressStyleRoute = require('./women.dress.style.route');
const elasticRoute = require('./elastic.route');
const includeComponentRoute = require('./include.component.route');
const collarStyleRoute = require('./collar.style.route');
const neckStyleRoute = require('./neck.style.route');
const closureTypeRoute = require('./closure.type.route');
const lifestyleRoute = require('./lifestyle.route');
const productRoute = require('./product.route');
const brandRoute = require('./brand.route');
const subCategoryRoute = require('./sub.category.route');
const retailersRoute = require('./retailer.route');
const discountCategoryRoute = require('./wholesaler.category.route');
const retailerCategoryRoute = require('./retailer.category.route');
const currencyRoute = require('./currency.route');
const wishlistRoute = require('./wishlist.route');
const cartRoute = require('./cart.route');
const requestRoute = require('./request.route');
const dockRoute = require('./doc.route');
const mappingRoute = require('./mapping.route');
const productTypeRoute = require('./product.type.route');
const womenSleeveTypeRoute = require('./women.sleeve.type.route');
const topstyleRoute = require('./top.style.route');
const embellishmentFeatureRoute = require('./embellishment.feature.route');
const noOfPocketsRoute = require('./no.of.pockets.route');
const coinPocketRoute = require('./coin.pocket.route');
const waistSizeSetRoute = require('./waist.size.set.route');
const trouserFitTypeRoute = require('./trouser.fit.type.route');
const riseStyleRoute = require('./rise.style.route');
const trouserStyleRoute = require('./trouser.style.route');
const trouserPocketRoute = require('./trouser.pocket.route');
const shirtSizeSetRoute = require('./shirt.size.set.route');
const productOrderRoute = require('./product.order.route');
const dileveryOrderRoute = require('./dilevery.order.route');
const courierRoute = require('./courier.route');
const issueProductsRoute = require('./issue.product.route');
const wholesalerProductsRoute = require('./wholesaler.products.route');
const returnOrderRoute = require('./return.order.route');
const blazerClouserTypeRoute = require('./blazer.clouser.type.route');
const waistTypeRoute = require('./waist.type.route');
const weaveTypeRoute = require('./weave.type.route');
const ethnicdesignRoute = require('./ethnic.design.route');
const sareeStyleRoute = require('./saree.style.route');
const womenStyleRoute = require('./women.style.route');
const womenKurtaLengthRoute = require('./women.kurta.length.route');
const workTypeRoute = require('./work.type.route');
const finishTypeRoute = require('./finish.type.route');
const apparelSilhouetteRoute = require('./apparel.silhouette.route');
const ethnicBottomsStyleRoute = require('./ethnic.bottoms.style.route');
const backStyleRoute = require('./back.style.route');
const braSizeRoute = require('./bra.size.route');
const braStyleRoute = require('./bra.style.route');
const braPadTypeRoute = require('./bra.pad.type.route');
const braClosureRoute = require('./bra.closure.route');
const cupSizeRoute = require('./cup.size.route');
const opacityRoute = require('./opacity.route');
const entitytypeRoute = require('./entity.type.route');
const sizeSetRoute = require('./size.set.route');
const layerCompressionRoute = require('./layer.compression.route');
const waistBandRoute = require('./waistband.route');
const subscriptionPlanRoute = require('./type2.routes/subcription.plan.route');
const genderRoute = require('./gender.route');
const countryCodeRoute = require('./country.code.route');
const newCountryRoute = require('./new.country.route');
const stateroute = require('./state.route');
const cityroute = require('./city.route');
const type2Produnct = require('./type2.routes/product.route');
const type2CartRoute = require('./type2.routes/cart.route');
const type2PurchaseOrderRoute = require('./type2.routes/purchase.order.route');
const type2WishListRoute = require('./type2.routes/wishlist.route');
const type2WholesalerPriceRoute = require('./type2.routes/wholesaler.price.route');
const retailertype2CartRoute = require('./type2.routes/retailer.cart.route');
const retailePurchaseOrdertype2Route = require('./type2.routes/purchase.order.retailer.route');
const mnfDeliveryChallanRoute = require('./type2.routes/mnf.delivery.challan.route');
const wholesalerReturnRoute = require('./type2.routes/wholesaler.return.route');
const finalProductWRoute = require('./type2.routes/final.product.w.route');
const whDeliveryChallanRoute = require('./type2.routes/wh.delivery.challan.route');
const cdnPathRoute = require('./cdn.path.routes');
const rtlToMnfCartRoute = require('./type2.routes/rtlToMnf.cart.route');
const rtlToMnfPORoute = require('./type2.routes/rtlToMnf.po.route');
const rtlOrderPRequestRoute = require('./type2.routes/retailer.orderP.request.route');
const performInvoiceRoute = require('./type2.routes/perform.invoice.route');
// new flow apis
const PORetailerToWholesalerRoute = require('./type2.routes/po.retailer.to.wholesaler.route');
const PORetailerToManufactureRoute = require('./type2.routes/po.retailer.to.manufacture.route');
const POWholesalerToManufactureRoute = require('./type2.routes/po.wholesaler.to.manufacture.route');
// performa invoice
const M2RPerformaInvoiceRoute = require('./type2.routes/pi.manufacture.to.retailer.route');
const M2WPerformaInvoiceRoute = require('./type2.routes/pi.manufacture.to.wholesaler.route');
// inventory
const ManufactureInventoryRoute = require('./type2.routes/inventory.manufacture.route');
const WholesalerInventoryRoute = require('./type2.routes/inventory.wholesaler.route');
const RetailerInventoryRoute = require('./type2.routes/inventory.retailer.route');
const ManufactureInventoryLogsRoute = require('./type2.routes/manufacture.inventory.logs.route');
// hsn gst route
const HsnGstRoute = require('./type2.routes/hsn.gst.data.route');
const ReturnReasonRoute = require('./type2.routes/return.reason.master.route');
// credit note
const mToRCreditNoteRoute = require('./type2.routes/credit.note.manufacture.to.retailer.route');
const w2rCreditNoteRoute = require('./type2.routes/credit.note.wholesaler.to.retailer.route');
const m2wCreditNoteRoute = require('./type2.routes/credit.note.manufacture.to.wholesaler.route');
// return request
const rToMReturnRoute = require('./type2.routes/return.retailer.to.manufacture.model');
const rToWReturnRoute = require('./type2.routes/return.retailer.to.wholesaler.route');
const wToMReturnRoute = require('./type2.routes/return.wholesaler.to.manufacture.route');
// wallet manufacture to retailer
const mToRWalletRoute = require('./type2.routes/wallet.m.to.r.route');
const wToRWalletRoute = require('./type2.routes/wallet.w.to.r.route');
const mToWWalletRoute = require('./type2.routes/wallet.m.to.w.route');
// manufacture Masters
const manufacturerVendorRoute = require('./type2.routes/manufacture.vendors.route');
const manufactureWarehouseRoute = require('./type2.routes/manufacture.warehouse.route');
const manufactureCategoryRoute = require('./type2.routes/manufacture.master.category.route');
const manufactureSubCategoryRoute = require('./type2.routes/manufacture.master.subcategory.route');
const manufactureItemRoute = require('./type2.routes/manufacture.master.item.route');
const manufactureBOMRoute = require('./type2.routes/manufacture.bom.route');
const ManufactureRawMaterialInventoryLogsRoute = require('./type2.routes/manufacture.raw.material.inventory.logs.route');
// manufacture dashboard counts
const manufactureDashboardCountsRoute = require('./type2.routes/manufacture.dashboard.count.route');
// wholesaler dashboard counts
const wholesalerDashboardCountsRoute = require('./type2.routes/wholesaler.dashboard.count.route');
// wholesaler inventory logs
const WholesalerInventoryLogsRoute = require('./type2.routes/wholesaler.inventory.logs.route');
// wholesaler to retailer performa invoice
const W2RPerformaInvoiceRoute = require('./type2.routes/pi.whosaler.to.retailer.route');
// wholesaler cart to manufacturer
const wholesalerCartToManufacturerRoute = require('./type2.routes/wholesaler.cart.route');
// channel partner route
const channelPartnerRoute = require('./channel.partner.route');
// manufacture commission route
const manufactureCommissionRoute = require('./type2.routes/manufacture.commision.master.route');
// channel Partner Connected Retailer
const channelPartnerCustomerRoute = require('./type2.routes/channel.partner.customer.route');
const wholesalerProductAssignmentRoute = require('./type2.routes/wholesaler.product.assignment.route');
const cpCartRoute = require('./type2.routes/cp.cart.route');
const cpWishlistRoute = require('./type2.routes/cp.wishlist.route');
const POChannelPartnerToManufactureRoute = require('./type2.routes/po.channelPartner.to.manufacture.route');
// new saree master
const weaveMethodRoute = require('./weave.method.route');
const embroideryTypesRoute = require('./embroidery.types.route');
const printDesignRoute = require('./print.design.route');
const dyeingDesignRoute = require('./dyeing.design.route');
const surfaceEmbellishmentRoute = require('./surface.embellishment.route');
const patchworkDesignRoute = require('./patchwork.design.route');
const paymentRoute = require('./payment.route');
const referralCodeMasterRoute = require('./type2.routes/referralCodeMaster.route');
const referralCodeUsedRoute = require('./type2.routes/referralCodeUsed.route');
const salesRegistrationRoute = require('./type2.routes/salesRegistration.route');
// weaver manufacturer route
const weaverManufacturerRoute = require('./weaver.manufacturer.route');
const weaverBrandRoute = require('./weaver/brand.route');
const weaverProductRoute = require('./weaver/weaverProduct.route');
// weaver masters route path
const weaverAcountMasterRoute = require('./weaver/acount.master.route');
const weaverItemGroupMasterRoute = require('./weaver/item.group.master.route');
const weaverBrokerMasterRoute = require('./weaver/broker.master.route');
const weaverTransporterMasterRoute = require('./weaver/transporter.master.route');
const weaverCityMasterRoute = require('./weaver/city.master.route');
const weaverItemCopsMasterRoute = require('./weaver/item.cops.master.route');
const weaverItemPackingMasterRoute = require('./weaver/item.packing.master.route');
const weaverItemLotDesignMasterRoute = require('./weaver/item.lot.design.master.route');
const weaverItemColorShadeMasterRoute = require('./weaver/item.color.shade.master.route');
const weaverItemStockTypeMasterRoute = require('./weaver/item.stock.type.master.route');
const weaverItemTypeMasterRoute = require('./weaver/item.type.master.route');
const weaverItemSubGroupMasterRoute = require('./weaver/item.sub.group.master.route');
const weaverItemMasterRoute = require('./weaver/item.master.route');
const weaverFirmMasterRoute = require('./weaver/firm.master.route');
const weaverMainGroupMasterRoute = require('./weaver/main.group.master.route');
const weaverSalesPurchaseBookMasterRoute = require('./weaver/book.sales.purchase.master.route');
const weaverCashBankBookMasterRoute = require('./weaver/book.cash.bank.book.master.route');
const weaverFormulaMasterRoute = require('./weaver/book.weaver.formula.master.route');
const weaverJobworkProcessMasterRoute = require('./weaver/jobwork.process.master.route');
const salesAdminDashboardRoute = require('./type2.routes/salesAdminDashboard.route');
const autoPayRoute = require('./autoPay.route');
const autoPayWebhookRoute = require('./autoPayWebhook.route');
const autoPaySubscriptionRoute = require('./autoPaySubscription.route');

const router = express.Router();

const defaultRoutes = [
  {
    path: '/auth',
    route: authRoute,
  },
  {
    path: '/users',
    route: userRoute,
  },
  {
    path: '/manufacturers',
    route: manufactureRoute,
  },
  {
    path: '/invitations',
    route: invitationsRoute,
  },
  {
    path: '/wholesaler',
    route: wholesalerRoute,
  },
  {
    path: '/clothing-mens',
    route: clothingMensRoute,
  },
  {
    path: '/material',
    route: materialRoute,
  },
  {
    path: '/pattern',
    route: patternRoute,
  },
  {
    path: '/fit-type',
    route: fitTypeRoute,
  },
  {
    path: '/sleev-cut-style',
    route: sleeveCutStyleRoute,
  },
  {
    path: '/pocket-discription',
    route: pocketDiscriptionRoute,
  },
  {
    path: '/sleeve-length',
    route: sleeveLengthRoute,
  },
  {
    path: '/care-instruction',
    route: careInstructionRoute,
  },
  {
    path: '/special-feature',
    route: specialFeatureRoute,
  },
  {
    path: '/occasion',
    route: occasionRoute,
  },
  {
    path: '/men-standard-size',
    route: menStandardSizeRoute,
  },
  {
    path: '/socks-size',
    route: socksSizeRoute,
  },
  {
    path: '/socks-style',
    route: socksStyleRoute,
  },
  {
    path: '/weavemethod',
    route: weaveMethodRoute,
  },
  {
    path: '/embroiderytypes',
    route: embroideryTypesRoute,
  },
  {
    path: '/printdesign',
    route: printDesignRoute,
  },
  {
    path: '/dyeingdesigns',
    route: dyeingDesignRoute,
  },
  {
    path: '/surfaceembellishments',
    route: surfaceEmbellishmentRoute,
  },
  {
    path: '/patchworkdesigns',
    route: patchworkDesignRoute,
  },
  {
    path: '/products',
    route: productRoute,
  },
  {
    path: '/season',
    route: seasonRoute,
  },
  {
    path: '/currency',
    route: currencyRoute,
  },
  {
    path: '/producttype',
    route: productTypeRoute,
  },

  {
    path: '/length-women-dress',
    route: lengthWomenDressRoute,
  },
  {
    path: '/women-dress-style',
    route: womenDressStyleRoute,
  },
  {
    path: '/elastic',
    route: elasticRoute,
  },
  {
    path: '/include-componenet',
    route: includeComponentRoute,
  },
  {
    path: '/collar-style',
    route: collarStyleRoute,
  },
  {
    path: '/neck-style',
    route: neckStyleRoute,
  },
  {
    path: '/closure-type',
    route: closureTypeRoute,
  },
  {
    path: '/lifestyle',
    route: lifestyleRoute,
  },
  {
    path: '/brand',
    route: brandRoute,
  },
  {
    path: '/sub-category',
    route: subCategoryRoute,
  },
  {
    path: '/retailer',
    route: retailersRoute,
  },
  {
    path: '/wholesaler-category',
    route: discountCategoryRoute,
  },
  {
    path: '/retailer-category',
    route: retailerCategoryRoute,
  },
  {
    path: '/wishlist',
    route: wishlistRoute,
  },
  {
    path: '/cart',
    route: cartRoute,
  },
  {
    path: '/request',
    route: requestRoute,
  },
  {
    path: '/doc',
    route: dockRoute,
  },
  {
    path: '/womensleevetype',
    route: womenSleeveTypeRoute,
  },
  {
    path: '/topstyle',
    route: topstyleRoute,
  },
  {
    path: '/embellishmentfeature',
    route: embellishmentFeatureRoute,
  },
  {
    path: '/noofpockets',
    route: noOfPocketsRoute,
  },
  {
    path: '/coinpocket',
    route: coinPocketRoute,
  },
  {
    path: '/waistsizeset',
    route: waistSizeSetRoute,
  },
  {
    path: '/trouserfittype',
    route: trouserFitTypeRoute,
  },
  {
    path: '/risestyle',
    route: riseStyleRoute,
  },
  {
    path: '/trouserstyle',
    route: trouserStyleRoute,
  },
  {
    path: '/trouserpocket',
    route: trouserPocketRoute,
  },
  {
    path: '/shirt-size-set',
    route: shirtSizeSetRoute,
  },
  {
    path: '/mapping',
    route: mappingRoute,
  },
  {
    path: '/product-order',
    route: productOrderRoute,
  },
  {
    path: '/dilevery-order',
    route: dileveryOrderRoute,
  },
  {
    path: '/courier',
    route: courierRoute,
  },
  {
    path: '/issue-products',
    route: issueProductsRoute,
  },
  {
    path: '/wholesaler-products',
    route: wholesalerProductsRoute,
  },
  {
    path: '/return-order',
    route: returnOrderRoute,
  },
  {
    path: '/blazerclousertype',
    route: blazerClouserTypeRoute,
  },
  {
    path: '/waisttype',
    route: waistTypeRoute,
  },
  {
    path: '/weavetype',
    route: weaveTypeRoute,
  },
  {
    path: '/ethnicdesign',
    route: ethnicdesignRoute,
  },
  {
    path: '/sareestyle',
    route: sareeStyleRoute,
  },
  {
    path: '/womenstyle',
    route: womenStyleRoute,
  },
  {
    path: '/women-kurta-length',
    route: womenKurtaLengthRoute,
  },
  {
    path: '/worktype',
    route: workTypeRoute,
  },

  {
    path: '/finishtype',
    route: finishTypeRoute,
  },
  {
    path: '/apparelsilhouette',
    route: apparelSilhouetteRoute,
  },
  {
    path: '/ethnic-bottoms-style',
    route: ethnicBottomsStyleRoute,
  },
  {
    path: '/backstyle',
    route: backStyleRoute,
  },
  {
    path: '/brasize',
    route: braSizeRoute,
  },
  {
    path: '/brastyle',
    route: braStyleRoute,
  },
  {
    path: '/brapadtype',
    route: braPadTypeRoute,
  },
  {
    path: '/braclosure',
    route: braClosureRoute,
  },
  {
    path: '/cupsize',
    route: cupSizeRoute,
  },
  {
    path: '/opacity',
    route: opacityRoute,
  },
  {
    path: '/entitytype',
    route: entitytypeRoute,
  },
  {
    path: '/size-set',
    route: sizeSetRoute,
  },
  {
    path: '/layer-compression',
    route: layerCompressionRoute,
  },
  {
    path: '/waistband',
    route: waistBandRoute,
  },
  // {
  //   path: '/subscription',
  //   route: subscriptionRoute,
  // },
  {
    path: '/subscription-plan',
    route: subscriptionPlanRoute,
  },

  // routes for type2 products
  {
    path: '/type2-products',
    route: type2Produnct,
  },
  {
    path: '/type2-cart',
    route: type2CartRoute,
  },
  {
    path: '/type2-purchaseorder',
    route: type2PurchaseOrderRoute,
  },
  {
    path: '/gender',
    route: genderRoute,
  },
  {
    path: '/type2-wishlist',
    route: type2WishListRoute,
  },
  {
    path: '/wholesaler-price-type2',
    route: type2WholesalerPriceRoute,
  },
  {
    path: '/retailer-cart-type2',
    route: retailertype2CartRoute,
  },
  {
    path: '/retailer-purchase-order-type2',
    route: retailePurchaseOrdertype2Route,
  },
  {
    path: '/mnf-delivery-challan',
    route: mnfDeliveryChallanRoute,
  },
  {
    path: '/wholesaler-return',
    route: wholesalerReturnRoute,
  },
  {
    path: '/final-product',
    route: finalProductWRoute,
  },
  {
    path: '/wh-delivery-challan',
    route: whDeliveryChallanRoute,
  },
  {
    path: '/countrycode',
    route: countryCodeRoute,
  },
  {
    path: '/newcountry',
    route: newCountryRoute,
  },
  {
    path: '/state',
    route: stateroute,
  },
  {
    path: '/city',
    route: cityroute,
  },
  {
    path: '/cdn-path',
    route: cdnPathRoute,
  },
  {
    path: '/rtl-toMnf-cart',
    route: rtlToMnfCartRoute,
  },
  {
    path: '/wholesaler-cart',
    route: wholesalerCartToManufacturerRoute,
  },
  {
    path: '/rtl-toMnf-po',
    route: rtlToMnfPORoute,
  },
  {
    path: '/rtl-orderP-request',
    route: rtlOrderPRequestRoute,
  },
  {
    path: '/perform-invoice',
    route: performInvoiceRoute,
  },
  // new flow apis for order flow
  {
    path: '/po-retailer-to-wholesaler',
    route: PORetailerToWholesalerRoute,
  },
  {
    path: '/po-retailer-to-manufacture',
    route: PORetailerToManufactureRoute,
  },
  {
    path: '/po-wholesaler-to-manufacture',
    route: POWholesalerToManufactureRoute,
  },
  {
    path: '/po-cp-to-manufacture',
    route: POChannelPartnerToManufactureRoute,
  },
  // performa invoice
  {
    path: '/pi-manufacture-to-retailer',
    route: M2RPerformaInvoiceRoute,
  },
  {
    path: '/pi-manufacture-to-wholesaler',
    route: M2WPerformaInvoiceRoute,
  },
  {
    path: '/pi-wholesaler-to-retailer',
    route: W2RPerformaInvoiceRoute,
  },
  // inventory
  {
    path: '/manufacture-inventory',
    route: ManufactureInventoryRoute,
  },
  {
    path: '/wholesaler-inventory',
    route: WholesalerInventoryRoute,
  },
  {
    path: '/retailer-inventory',
    route: RetailerInventoryRoute,
  }, // inventory
  {
    path: '/manufacture-inventory-logs',
    route: ManufactureInventoryLogsRoute,
  },
  {
    path: '/wholesaler-inventory-logs',
    route: WholesalerInventoryLogsRoute,
  },
  {
    path: '/hsn-gst',
    route: HsnGstRoute,
  },
  {
    path: '/return-reason',
    route: ReturnReasonRoute,
  },
  // credit note
  {
    path: '/m-r-credit-note',
    route: mToRCreditNoteRoute,
  },
  {
    path: '/w-r-credit-note',
    route: w2rCreditNoteRoute,
  },
  {
    path: '/m-w-credit-note',
    route: m2wCreditNoteRoute,
  },
  // return request
  {
    path: '/return-r2m',
    route: rToMReturnRoute,
  },
  {
    path: '/return-r2w',
    route: rToWReturnRoute,
  },
  {
    path: '/return-w2m',
    route: wToMReturnRoute,
  },
  // wallet manufacture to retailer
  {
    path: '/m-to-r-wallet',
    route: mToRWalletRoute,
  },
  {
    path: '/w-to-r-wallet',
    route: wToRWalletRoute,
  },
  {
    path: '/m-to-w-wallet',
    route: mToWWalletRoute,
  },
  //
  {
    path: '/manufacturer-vendors',
    route: manufacturerVendorRoute,
  },
  // manufacture warehouse
  {
    path: '/manufacture-warehouse',
    route: manufactureWarehouseRoute,
  },
  // manufacture category
  {
    path: '/manufacture-category',
    route: manufactureCategoryRoute,
  },
  {
    path: '/manufacture-subcategory',
    route: manufactureSubCategoryRoute,
  },
  {
    path: '/manufacture-item',
    route: manufactureItemRoute,
  },
  {
    path: '/manufacture-bom',
    route: manufactureBOMRoute,
  },
  {
    path: '/manufacture-raw-material-inventory-logs',
    route: ManufactureRawMaterialInventoryLogsRoute,
  },
  {
    path: '/manufacture-dashboard',
    route: manufactureDashboardCountsRoute,
  },
  {
    path: '/wholesaler-dashboard',
    route: wholesalerDashboardCountsRoute,
  },
  // channel partner routes
  {
    path: '/channel-partner',
    route: channelPartnerRoute,
  },
  // manufacture commision routes
  {
    path: '/manufacture-commission',
    route: manufactureCommissionRoute,
  },
  // channel Partner Connected Retailer
  {
    path: '/channel-partner-customers',
    route: channelPartnerCustomerRoute,
  },
  {
    path: '/wholesaler-product-assignment',
    route: wholesalerProductAssignmentRoute,
  },
  {
    path: '/cp-cart',
    route: cpCartRoute,
  },
  {
    path: '/cp-wishlist',
    route: cpWishlistRoute,
  },
  {
    path: '/payments',
    route: paymentRoute,
  },
  {
    path: '/referral-code-master',
    route: referralCodeMasterRoute,
  },
  {
    path: '/referral-code-used',
    route: referralCodeUsedRoute,
  },
  {
    path: '/sales-registrations',
    route: salesRegistrationRoute,
  },
  // weaver routes path
  {
    path: '/weaver-manufacturer',
    route: weaverManufacturerRoute,
  },
  {
    path: '/weaver-brand',
    route: weaverBrandRoute,
  },
  {
    path: '/weaver-product',
    route: weaverProductRoute,
  },
  // weaver masters path
  {
    path: '/weaver-account-master',
    route: weaverAcountMasterRoute,
  },
  {
    path: '/weaver-item-group-master',
    route: weaverItemGroupMasterRoute,
  },
  {
    path: '/weaver-broker-master',
    route: weaverBrokerMasterRoute,
  },
  {
    path: '/weaver-transporter-master',
    route: weaverTransporterMasterRoute,
  },
  {
    path: '/weaver-city-master',
    route: weaverCityMasterRoute,
  },
  {
    path: '/weaver-item-cops-master',
    route: weaverItemCopsMasterRoute,
  },
  {
    path: '/weaver-item-packing-master',
    route: weaverItemPackingMasterRoute,
  },
  {
    path: '/weaver-item-lot-design-master',
    route: weaverItemLotDesignMasterRoute,
  },
  {
    path: '/weaver-item-color-shade-master',
    route: weaverItemColorShadeMasterRoute,
  },
  {
    path: '/weaver-item-stock-type-master',
    route: weaverItemStockTypeMasterRoute,
  },
  {
    path: '/weaver-item-type-master',
    route: weaverItemTypeMasterRoute,
  },
  {
    path: '/weaver-item-sub-group-master',
    route: weaverItemSubGroupMasterRoute,
  },
  {
    path: '/weaver-item-master',
    route: weaverItemMasterRoute,
  },
  {
    path: '/weaver-firm-master',
    route: weaverFirmMasterRoute,
  },
  {
    path: '/weaver-main-group-master',
    route: weaverMainGroupMasterRoute,
  },
  //book master
  {
    path: '/weaver-sales-purchase-book-master',
    route: weaverSalesPurchaseBookMasterRoute,
  },
  {
    path: '/weaver-cash-bank-book-master',
    route: weaverCashBankBookMasterRoute,
  },
  {
    path: '/weaver-formula-master',
    route: weaverFormulaMasterRoute,
  },
  // jobwork process master
  {
    path: '/weaver-jobwork-process-master',
    route: weaverJobworkProcessMasterRoute,
  },
  //
  {
    path: '/sales-admin/dashboard',
    route: salesAdminDashboardRoute,
  },
  {
    path: '/auto-pay/webhook',
    route: autoPayWebhookRoute,
  },
  {
    path: '/auto-pay',
    route: autoPayRoute,
  },
  {
    path: '/auto-pay-subscriptions',
    route: autoPaySubscriptionRoute,
  },
];

const devRoutes = [
  // routes available only in development mode
  {
    path: '/docs',
    route: docsRoute,
  },
];

defaultRoutes.forEach((route) => {
  router.use(route.path, route.route);
});

/* istanbul ignore next */
if (config.env === 'development') {
  devRoutes.forEach((route) => {
    router.use(route.path, route.route);
  });
}

module.exports = router;
