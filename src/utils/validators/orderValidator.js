const { check, param } = require("express-validator");
const validatorMiddleware = require("../../middlewares/validatorMiddleware");
const Offer = require("../../models/offerModel");
const Order = require("../../models/orderModel");

const createOrderValidator = [
	check("offer")
		// Ensure offer field exists
		.notEmpty()
		.withMessage("يجب إرسال معرف العرض")

		// Validate MongoDB ObjectId format
		.isMongoId()
		.withMessage("معرف العرض غير صالح")

		// Custom validation logic
		.custom(async (offerId, { req }) => {
			// Fetch offer with related request
			const offer = await Offer.findById(offerId).populate("request");

			// Check if offer exists (must come before reading its fields)
			if (!offer || !offer.request) {
				throw new Error("العرض غير موجود");
			}

			//offer finish and have prices
			if (!offer.priceUSD || !offer.estimatedTime) {
				throw new Error("العرض غير جاهز بعد لإنشاء طلب");
			}

			// Ensure offer is accepted before creating order
			if (offer.status !== "accepted") {
				throw new Error("لا يمكن إنشاء طلب إلا بعد قبول العرض");
			}

			// Ensure logged-in user is the student who owns the request
			if (offer.request.student.toString() !== req.user._id.toString()) {
				throw new Error("غير مسموح لك بإنشاء طلب لهذا العرض");
			}

			// Prevent duplicate orders for same offer
			const existingOrder = await Order.findOne({ offer: offerId });
			if (existingOrder) {
				throw new Error("تم إنشاء طلب مسبقاً لهذا العرض");
			}

			return true;
		}),

	validatorMiddleware,
];

const createLiveOrderValidator = [
	check("offer")
		// Ensure offer field exists
		.notEmpty()
		.withMessage("يجب إرسال معرف العرض")

		// Validate MongoDB ObjectId format
		.isMongoId()
		.withMessage("معرف العرض غير صالح")

		// Custom validation logic
		.custom(async (offerId, { req }) => {
			// Fetch offer with related request
			const offer = await Offer.findById(offerId).populate("request");

			// Check if offer exists (must come before reading its fields)
			if (!offer || !offer.request) {
				throw new Error("العرض غير موجود");
			}

			//offer finish and have prices
			if (!offer.priceUSD || !offer.estimatedTime) {
				throw new Error("العرض غير جاهز بعد لإنشاء طلب");
			}

			// Ensure offer is accepted before creating order
			if (offer.status !== "accepted") {
				throw new Error("لا يمكن إنشاء طلب إلا بعد قبول العرض");
			}

			// Ensure logged-in user is the student who owns the request
			if (offer.request.student.toString() !== req.user._id.toString()) {
				throw new Error("غير مسموح لك بإنشاء طلب لهذا العرض");
			}

			// Prevent duplicate orders for same offer
			const existingOrder = await Order.findOne({ offer: offerId });
			if (existingOrder) {
				throw new Error("تم إنشاء طلب مسبقاً لهذا العرض");
			}

			return true;
		}),

	check("timeOfNextSession")
		.notEmpty()
		.withMessage("يجب إرسال وقت الجلسة القادمة")
		.isISO8601()
		.withMessage("صيغة وقت الجلسة القادمة غير صحيحة")
		.custom((value) => {
			const sessionTime = new Date(value);
			const now = new Date();
			if (sessionTime <= now) {
				throw new Error("وقت الجلسة القادمة يجب أن يكون في المستقبل");
			}
			return true;
		}),

	check("numberOfTotalSessions")
		.notEmpty()
		.withMessage("يجب إرسال عدد الجلسات")
		.isNumeric()
		.withMessage("عدد الجلسات يجب أن يكون رقماً"),

	validatorMiddleware,
];

const finishAndSubmitOrderValidator = [
	// 1- Validate order id format
	check("id")
		.isMongoId()
		.withMessage("صيغة رقم الطلب غير صحيحة")

		// 2- Check order existence and business rules
		.custom(async (value, { req }) => {
			// Fetch order from database
			const order = await Order.findById(value);

			// Check if order exists
			if (!order) {
				throw new Error("لا يوجد طلب بهذا الرقم");
			}

			// Check if order is in correct status
			if (!["in_progress", "submitted"].includes(order.status)) {
				throw new Error("لا يمكن إنهاء الطلب في حالته الحالية");
			}

			// Check if current user is instructor
			if (req.user.role !== "instructor") {
				throw new Error("فقط المدرس يمكنه إنهاء الطلب");
			}

			// Check if this instructor owns the order
			if (order.instructor.toString() !== req.user._id.toString()) {
				throw new Error("ليس لديك صلاحية على هذا الطلب");
			}

			// Attach order to request to avoid querying again in controller
			req.order = order;

			return true;
		}),

	validatorMiddleware,
];

const getOrderValidator = [
	// 1- Validate order id format
	check("id")
		.isMongoId()
		.withMessage("صيغة رقم الطلب غير صحيحة")

		// 2- Check order existence and business rules
		.custom(async (value, { req }) => {
			// Fetch order from database
			const order = await Order.findById(value);

			// Check if order exists
			if (!order) {
				throw new Error("لا يوجد طلب بهذا الرقم");
			}

			// Check if this user owns the order
			if (req.user.role === "student") {
				if (order.student.toString() !== req.user._id.toString()) {
					throw new Error("ليس لديك صلاحية على هذا الطلب");
				}
			} else if (req.user.role === "instructor") {
				if (order.instructor.toString() !== req.user._id.toString()) {
					throw new Error("ليس لديك صلاحية على هذا الطلب");
				}
			}

			return true;
		}),

	validatorMiddleware,
];

const uploadDocsValidator = [
	// 1- Validate order id format
	check("id")
		.isMongoId()
		.withMessage("صيغة رقم الطلب غير صحيحة")

		// 2- Check order existence and business rules
		.custom(async (value, { req }) => {
			// Fetch order from database
			const order = await Order.findById(value);

			// Check if order exists
			if (!order) {
				throw new Error("لا يوجد طلب بهذا الرقم");
			}

			// Check if order is in correct status
			if (!["in_progress", "submitted"].includes(order.status)) {
				throw new Error("لا يمكن إنهاء الطلب في حالته الحالية");
			}

			// Check if current user is instructor
			if (req.user.role !== "instructor") {
				throw new Error("فقط المدرس يمكنه رفع الملفات");
			}

			// Check if this instructor owns the order
			if (order.instructor.toString() !== req.user._id.toString()) {
				throw new Error("ليس لديك صلاحية على هذا الطلب");
			}

			// Attach order to request to avoid querying again in controller
			req.order = order;

			return true;
		}),

	validatorMiddleware,
];

const getUploadVideoUrlValidator = [
	param("orderId")
		.notEmpty()
		.withMessage("معرّف الطلب مطلوب")
		.isMongoId()
		.withMessage("معرّف الطلب غير صحيح")
		.custom(async (val, { req }) => {
			const order = await Order.findById(val);
			if (!order) throw new Error("هذا الطلب غير موجود");

			if (order.instructor.toString() !== req.user._id.toString())
				throw new Error("ليس لديك الصلاحية لرفع فيديو لهذا العرض");

			if (order.isDeleted) throw new Error("لا يمكن رفع فيديو لعرض محذوف");

			return true;
		}),

	validatorMiddleware,
];

module.exports = {
	createOrderValidator,
	finishAndSubmitOrderValidator,
	getOrderValidator,
	uploadDocsValidator,
	getUploadVideoUrlValidator,
	createLiveOrderValidator,
};
