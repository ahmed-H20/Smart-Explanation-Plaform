const crypto = require("crypto");

const asyncHandler = require("express-async-handler");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const { generateToken } = require("../utils/generateToken");
const ApiError = require("../utils/ApiError");
const sendEmail = require("../utils/sendEmail");
const { passwordResetTemplate } = require("../utils/emailTemplates");
const studentModel = require("../models/studentsModel");
const instructorModel = require("../models/instructorsModel");
const { uploadStudentImage } = require("../middlewares/uploadFilesMiddleware");

const uploadFiles = uploadStudentImage("StudentIdImage");

const fileLocalUpdate = (req, res, next) => {
	// Save image into db
	if (req.file) {
		if (!req.body.StudentIdImage) req.body.StudentIdImage = "";
		req.body.idImage = req.file.filename;
	}

	next();
};

// Fields a user must never set on themselves at signup (privilege / account state)
const SIGNUP_FORBIDDEN_FIELDS = [
	"_id",
	"role",
	"active",
	"wallet",
	"passChangedAt",
	"passResetCode",
	"passResetCodeExpire",
	"passResetCodeVerified",
	"createdAt",
	"updatedAt",
];

// @desc signup user
// @route /api/v1/auth/:model/signup
// @access public
const signup = (Model) =>
	asyncHandler(async (req, res, next) => {
		//1- create new user (strip privileged fields so nobody can sign up as admin)
		const body = { ...req.body };
		SIGNUP_FORBIDDEN_FIELDS.forEach((field) => delete body[field]);
		const user = await Model.create(body);

		//2- generate token
		const token = generateToken({ id: user._id });

		// return res
		res
			.cookie("token", token, {
				httpOnly: true,
				secure: process.env.NODE_ENV === "production", //when production it will true
				sameSite: "none",
				maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
			})
			.status(201)
			.json({
				message: `Signup ${Model.modelName} successful`,
				data: user,
			});
	});

// @desc login user
// @route /api/v1/auth/:model/login
// @access public
const login = (Model) =>
	asyncHandler(async (req, res, next) => {
		// 1- get email , password
		const { email, password } = req.body;

		// 2- check user from email
		const user = await Model.findOne({ email }).select("+password");

		// 3- check password correct
		if (!user || !(await bcrypt.compare(password, user.password))) {
			return next(new ApiError("Incorrect email or password", 401));
		}

		user.active = true;
		await user.save();

		// 4- Generate token
		const token = generateToken({ id: user._id });

		// 5- send res
		res
			.cookie("token", token, {
				httpOnly: true,
				secure: process.env.NODE_ENV === "production", //when production it will true
				sameSite: "none",
				maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
				domain: ".up.railway.app", // مهم جدًا
				path: "/",
			})
			.status(201)
			.json({
				message: `login ${Model.modelName} successful`,
				data: user,
				token,
			});
	});

// @desc Authentication (protect apis)
const protect = (Model) =>
	asyncHandler(async (req, res, next) => {
		// 1- check if req have token , if exist get in variable
		let token;
		if (
			req.headers.authorization &&
			req.headers.authorization.startsWith("Bearer")
		) {
			token = req.headers.authorization.split(" ")[1];
		}
		// If not in header, check cookies
		if (!token && req.cookies?.token) {
			// eslint-disable-next-line prefer-destructuring
			token = req.cookies.token;
		}

		if (!token) {
			return next(new ApiError("You are not authenticated, Please login", 401));
		}

		// 2- check token valid
		const decode = jwt.verify(token, process.env.JWT_SECRET_KEY);

		let currentUser;

		if (!Model) {
			const models = [studentModel, instructorModel];

			const results = await Promise.all(
				models.map((model) =>
					model.findById(decode.id).populate({
						path: "country",
						select: "currencyCode",
					}),
				),
			);

			currentUser = results.find(Boolean);
		} else {
			currentUser = await Model.findById(decode.id).populate({
				path: "country",
				select: "currencyCode",
			});
		}

		if (!currentUser) {
			return next(
				new ApiError("The user belong to this token has no longer exist", 401),
			);
		}
		if (!currentUser.active) {
			return next(new ApiError("The user not active ❌", 401));
		}

		// 4- check if user not change password after token created
		if (currentUser.passChangedAt) {
			const passChangedTimestamp = parseInt(
				// convert to timestamp in sec
				currentUser.passChangedAt.getTime() / 1000,
				10,
			);
			if (passChangedTimestamp > decode.iat) {
				return next(
					new ApiError("User change his password , please login again ... "),
				);
			}
		}

		req.user = currentUser;

		next();
	});

// @desc Authentication (Permeation)
const allowedTo = (...roles) =>
	asyncHandler(async (req, res, next) => {
		// 2- check user role in roles
		if (!roles.includes(req.user.role)) {
			return next(
				new ApiError("You don't have permission to access this route!", 403),
			);
		}
		next();
	});

// @desc forget password
// @route POST api/v1/auth/:model/forgetPassword
// @access private
const forgetPassword = (Model) =>
	asyncHandler(async (req, res, next) => {
		// 1- get user by email
		const user = await Model.findOne({ email: req.body.email });
		if (!user)
			return next(
				new ApiError(`There is no user with this email: ${req.body.email}`),
			);

		// 2- if exist generate a cryptographically random 6-digit code, hash it, save in db
		const resetCode = crypto.randomInt(100000, 1000000).toString();
		const hashResetCode = crypto
			.createHash("sha256")
			.update(resetCode)
			.digest("hex");
		user.passResetCode = hashResetCode;
		user.passResetCodeExpire = Date.now() + 10 * 60 * 1000; //expire in +10 min from now
		user.passResetCodeVerified = false;
		await user.save();

		// 3- send this code to the user's own email
		await sendEmail({
			to: user.email,
			subject: "رمز إعادة تعيين كلمة المرور | Password Reset Code",
			html: passwordResetTemplate(resetCode, user.fullName || user.email),
		});

		// 4- send res
		res.status(200).json({
			status: "Success",
			message: "Reset code is sent to email💌",
		});
	});

// @desc Verify Reset Code
// @route POST api/v1/auth/:model/verifyResetCode
// @access Public
const verifyResetCode = (Model) =>
	asyncHandler(async (req, res, next) => {
		// 1- take email + reset code, hash the code, compare with db reset code
		const hashResetCode = crypto
			.createHash("sha256")
			.update(String(req.body.resetCode))
			.digest("hex");
		const user = await Model.findOne({
			email: req.body.email,
			passResetCode: hashResetCode,
			passResetCodeExpire: { $gt: Date.now() },
		});
		if (!user) {
			return next(new ApiError("Invalid reset code or expired", 404));
		}

		// 2- if valid make verify in db true
		user.passResetCodeVerified = true;
		await user.save();

		res.status(200).json({
			status: "success",
			message: "reset code verified ✅",
		});
	});

// @desc reset password
// @route POST api/v1/auth/:model/resetPassword
// @access private
const resetPassword = (Model) =>
	asyncHandler(async (req, res, next) => {
		// 1- get user from email
		const user = await Model.findOne({ email: req.body.email });
		if (!user)
			return next(
				new ApiError(`There is no user with email: ${req.body.email}`, 404),
			);

		// 2- check if reset verify true and the code hasn't expired
		if (
			!user.passResetCodeVerified ||
			!user.passResetCodeExpire ||
			user.passResetCodeExpire.getTime() < Date.now()
		)
			return next(new ApiError(`Reset code not verified or expired!`, 400));

		// 3- reset password and make others undefined and false
		user.password = req.body.newPassword;
		user.passChangedAt = Date.now();
		user.passResetCode = undefined;
		user.passResetCodeExpire = undefined;
		user.passResetCodeVerified = undefined;
		await user.save();

		// 4- generate new token (after save, so it is newer than passChangedAt) and send with req
		const token = generateToken({ id: user._id });
		res.status(200).json({
			message: "Password reset successfully✅",
			token: token,
		});
	});

module.exports = {
	signup,
	login,
	forgetPassword,
	verifyResetCode,
	resetPassword,
	protect,
	allowedTo,
	fileLocalUpdate,
	uploadFiles,
};
