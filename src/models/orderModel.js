const mongoose = require("mongoose");
const { fileUrls } = require("../utils/fileUrl");

const orderSchema = mongoose.Schema(
	{
		student: {
			type: mongoose.Schema.ObjectId,
			ref: "Student",
			required: [true, "Student is required"],
		},
		instructor: {
			type: mongoose.Schema.ObjectId,
			ref: "Instructor",
			required: [true, "Instructor is required"],
		},
		offer: {
			type: mongoose.Schema.ObjectId,
			ref: "Offer",
			required: [true, "Offer is required"],
		},
		type: {
			type: String,
			enum: ["video", "assignment", "live"],
			default: "video",
		},
		status: {
			type: String,
			enum: [
				"paid",
				"in_progress",
				"submitted",
				"completed",
				"meeting_requested",
				"meeting_scheduled",
				"cancelled",
				"approved",
				"disputed", // حالة النزاع
				"revision_requested", // not understand assignment yet
			],
			default: "in_progress",
		},
		paymentStatus: {
			type: String,
			enum: ["held", "released", "refunded"],
			default: "held",
		},
		paymentMethod: {
			type: String,
			enum: ["subscription", "wallet"],
		},
		paidBySubscription: Boolean,
		subscription: String,
		subscriptionHoursAmount: Number,
		studentPriceUSD: {
			type: Number,
			required: [true, "studentPrice is required"],
		},
		instructorPriceUSD: {
			type: Number,
			required: [true, "instructorPrice is required"],
		},
		platformProfit: Number,
		deadline: {
			type: Date,
			required: [true, "deadline is required"],
		},
		videos: [
			{
				assetId: {
					type: String,
				},
				playbackId: {
					type: String,
				},
				status: {
					type: String,
					enum: ["waiting", "processing", "ready", "failed"],
					default: "waiting",
				},
				duration: Number,
				uploadUrl: String,
				updatedAt: Date,
			},
		],
		AssignmentMeeting: {
			link: String,
			time: Date,
		},
		documents: [String],
		quizzes: [String],
		paidAt: Date,
		chatId: {
			type: mongoose.Schema.ObjectId,
			ref: "Chat",
		},
		liveId: {
			type: mongoose.Schema.ObjectId,
			ref: "Live",
		},
		startedAt: Date,
		completedAt: Date,
		cancelledAt: Date,
		isDeleted: {
			type: Boolean,
			default: false,
		},
	},
	{
		timestamps: true,
		strict: "throw",
	},
);

// Files are private: add expiring signed URLs only when the order is
// serialized, so the stored values stay plain filenames.
const addFileURLs = (doc, ret) => {
	if (ret.documents) ret.documents = fileUrls("students/files", ret.documents);
	if (ret.quizzes) ret.quizzes = fileUrls("students/files", ret.quizzes);
	return ret;
};
orderSchema.set("toJSON", { transform: addFileURLs });
orderSchema.set("toObject", { transform: addFileURLs });

// populate chatId automatically
orderSchema.pre(/^find/, function () {
	this.populate({
		path: "chatId",
	});
});

module.exports = mongoose.model("Order", orderSchema);
