const express = require("express");
const {
	signup,
	login,
	forgetPassword,
	verifyResetCode,
	resetPassword,
	fileLocalUpdate,
	uploadFiles,
} = require("../controllers/authController");

// models
const Instructors = require("../models/instructorsModel");
const Students = require("../models/studentsModel");

// instructor validation
const {
	loginValidator,
	signupInstructorValidator,
	forgetPasswordValidator,
	verifyResetCodeValidator,
	resetPasswordValidator,
	signupStudentValidator,
} = require("../utils/validators/authValidator");

const {
	authLimiter,
	resetCodeLimiter,
} = require("../middlewares/security");

const router = express.Router();

// Instructor Routes
router.post(
	"/instructors/signup",
	signupInstructorValidator,
	signup(Instructors),
);
router.post("/instructors/login", authLimiter, loginValidator, login(Instructors));
router.post(
	"/instructors/forgetPassword",
	authLimiter,
	forgetPasswordValidator,
	forgetPassword(Instructors),
);
router.post(
	"/instructors/verifyResetCode",
	authLimiter,
	resetCodeLimiter,
	verifyResetCodeValidator,
	verifyResetCode(Instructors),
);
router.put(
	"/instructors/resetPassword",
	authLimiter,
	resetPasswordValidator,
	resetPassword(Instructors),
);

// Student Routes
router.post(
	"/students/signup",
	uploadFiles,
	fileLocalUpdate,
	signupStudentValidator,
	signup(Students),
);
router.post("/students/login", authLimiter, loginValidator, login(Students));
router.post(
	"/students/forgetPassword",
	authLimiter,
	forgetPasswordValidator,
	forgetPassword(Students),
);
router.post(
	"/students/verifyResetCode",
	authLimiter,
	resetCodeLimiter,
	verifyResetCodeValidator,
	verifyResetCode(Students),
);
router.put(
	"/students/resetPassword",
	authLimiter,
	resetPasswordValidator,
	resetPassword(Students),
);

module.exports = router;
