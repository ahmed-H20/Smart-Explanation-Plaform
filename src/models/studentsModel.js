const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const Country = require("./countryModel");
const Wallet = require("./walletModel");
const hideSecrets = require("./hideSecrets");
const { fileUrl } = require("../utils/fileUrl");

// Hide secrets and give the private ID image an expiring signed URL
const studentTransform = (doc, ret) => {
	hideSecrets(doc, ret);
	if (ret.idImage) ret.idImage = fileUrl("students/files", ret.idImage);
	return ret;
};

const studentSchema = mongoose.Schema(
	{
		fullName: {
			type: String,
			required: [true, "name is required"],
			trim: true,
		},
		university: {
			type: String,
			required: [true, "university is required"],
		},
		faculty: {
			type: String,
			required: [true, "faculty is required"],
		},
		major: {
			type: mongoose.Schema.ObjectId,
			ref: "Major",
			required: [true, "major is required"],
		},
		year: {
			type: String,
			enum: ["first", "second", "third", "fourth", "fifth", "sixth", "seventh"],
			message: "year must be between first and seventh",
			required: [true, "year is required"],
		},
		email: {
			type: String,
			required: [true, "email is required"],
			unique: true,
			trim: true,
		},
		password: {
			type: String,
			required: [true, "password is required"],
			select: false, // important for security, not return in res
		},
		phoneNumber: {
			type: String,
			required: [true, "phoneNumber is required"],
			unique: true,
		},
		coverImage: String,
		idImage: { type: String, required: [true, "Id Image is required"] },
		active: {
			type: Boolean,
			default: true,
		},
		role: {
			type: String,
			default: "student",
			immutable: true,
		},
		wallet: {
			type: mongoose.Schema.ObjectId,
			ref: "Wallet",
		},
		passChangedAt: Date,
		passResetCode: String,
		passResetCodeExpire: Date,
		passResetCodeVerified: Boolean,
		country: {
			type: mongoose.Schema.ObjectId,
			ref: "Country",
			required: [true, "country is required"],
		},
	},
	{
		timestamps: true,
		toJSON: { transform: studentTransform },
		toObject: { transform: studentTransform },
	},
);

const addImageURL = (doc) => {
	// profile image (public)
	if (doc.profileImage && !doc.profileImage.startsWith("http")) {
		doc.profileImage = `${process.env.BASE_URL}/students/profileImages/${doc.profileImage}`;
	}
	// The ID image is private: its signed URL is added only when the document
	// is serialized (studentTransform), so the stored value stays a filename.
};
studentSchema.post("init", addImageURL);
studentSchema.post("save", addImageURL);

// Hash password
studentSchema.pre("save", async function () {
	// If password  not modified, skip
	if (!this.isModified("password")) return;

	// Hash the new password
	this.password = await bcrypt.hash(this.password, 12);

	// Update passChangedAt to current time (minus 1 sec for token timing issues)
	this.passChangedAt = Date.now() - 1000;
});

// Create User Wallet

studentSchema.pre("save", async function createWallet() {
	if (!this.isNew) return;

	// Get Country
	const country = await Country.findById(this.country);
	if (!country) {
		throw new Error("الدولة غير موجودة");
	}

	// Create Wallet
	const wallet = await Wallet.create({
		userId: this._id,
		userType: "Student",
		currencyCode: country.currencyCode,
	});

	this.wallet = wallet._id;
});

const studentModel = mongoose.model("Student", studentSchema);
module.exports = studentModel;
