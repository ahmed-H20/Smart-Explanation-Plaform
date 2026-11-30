const { request } = require("express");
const mongoose = require("mongoose");

const Request = require("./requestModel");
const Instructor = require("./instructorsModel");
const { fileUrls } = require("../utils/fileUrl");

const offerSchema = mongoose.Schema(
	{
		request: {
			type: mongoose.Schema.ObjectId,
			ref: "Request",
			required: [true, "request id is required"],
		},

		instructor: {
			type: mongoose.Schema.ObjectId,
			ref: "Instructor",
			required: [true, "instructor id is required"],
		},

		estimatedTime: {
			type: Number,
		},

		chatId: {
			type: mongoose.Schema.ObjectId,
			ref: "chat",
		},

		demoVideo: {
			assetId: {
				type: String,
			},
			playbackId: {
				type: String,
			},
			status: {
				type: String,
				enum: ["waiting", "processing", "ready", "failed", "without videos"],
				default: "waiting",
			},
			duration: Number,
			uploadUrl: String,
			updatedAt: Date,
		},

		priceUSD: Number, // total price
		instructorEarningUSD: Number,
		platformProfitUSD: Number,

		status: {
			type: String,
			enum: ["is-processing", "pending", "accepted", "rejected", "cancelled"],
			default: "is-processing",
		},

		isDeleted: {
			type: Boolean,
			default: false,
		},

		allFiles: [String],
	},
	{
		timestamps: true,
		strict: "throw",
	},
);

offerSchema.index(
	{ request: 1, instructor: 1 },
	{
		unique: true,
		partialFilterExpression: { isDeleted: false },
	},
);

//Not find deleted data
offerSchema.pre(/^find/, async function () {
	this.find({ isDeleted: { $ne: true } });
});

// Files are private: add expiring signed URLs only when the offer is
// serialized, so the stored values stay plain filenames.
const addFileURLs = (doc, ret) => {
	if (ret.allFiles) ret.allFiles = fileUrls("students/files", ret.allFiles);
	return ret;
};
offerSchema.set("toJSON", { transform: addFileURLs });
offerSchema.set("toObject", { transform: addFileURLs });

//Add currency
offerSchema.pre("validate", async function () {
	// 1- get currencyCode from student
	const requestDoc = await Request.findById(this.request).populate({
		path: "student",
		populate: {
			path: "country",
			select: "currencyCode",
		},
	});

	// 2- get currencyCode from instructor
	const instructorDoc = await Instructor.findById(this.instructor).populate({
		path: "country",
		select: "currencyCode",
	});

	// 3- add studentCurrency & instructorCurrency
	this.studentCurrency = requestDoc.student.country.currencyCode;
	this.instructorCurrency = instructorDoc.country.currencyCode;
});

// update numberOfOffers on request after saving an offer
// eslint-disable-next-line prefer-arrow-callback
offerSchema.post("save", async function (doc) {
	// count offers related to this request
	const offersCount = await mongoose.model("Offer").countDocuments({
		request: doc.request,
		isDeleted: false,
	});

	// update request with new numberOfOffers
	await Request.findByIdAndUpdate(
		doc.request,
		{ numberOfOffers: offersCount },
		{ new: true },
	);
});

module.exports = mongoose.model("Offer", offerSchema);
