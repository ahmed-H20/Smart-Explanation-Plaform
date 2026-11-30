const mongoose = require("mongoose");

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

//Add full file url
const addFileURL = (doc) => {
	if (doc.documents) {
		doc.documents = doc.documents.map((file) => {
			// لو already starts with http
			if (file.startsWith("http")) return file;
			return `${process.env.BASE_URL}/students/files/${file}`;
		});
	}
	if (doc.quizzes) {
		doc.quizzes = doc.quizzes.map((file) => {
			// لو already starts with http
			if (file.startsWith("http")) return file;
			return `${process.env.BASE_URL}/students/files/${file}`;
		});
	}
};
orderSchema.post("init", addFileURL);
orderSchema.post("save", addFileURL);

// populate chatId automatically
orderSchema.pre(/^find/, function () {
	this.populate({
		path: "chatId",
	});
});

module.exports = mongoose.model("Order", orderSchema);
