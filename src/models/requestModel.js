/* eslint-disable prefer-arrow-callback */
const mongoose = require("mongoose");
const { fileUrls } = require("../utils/fileUrl");

const requestSchema = mongoose.Schema(
	{
		student: {
			type: mongoose.Schema.ObjectId,
			ref: "Student",
			required: [true, "Student id is required"],
		},
		type: {
			type: String,
			enum: ["video", "assignment", "live"],
			default: "video",
		},
		creationType: {
			type: String,
			enum: ["withDemoVideo", "directAccept"],
			default: "withDemoVideo",
		},
		major: {
			type: mongoose.Schema.ObjectId,
			ref: "Major",
			required: [true, "Major is required"],
		},
		title: String,
		description: {
			type: String,
			required: [true, "Request description is required"],
		},
		budget: {
			type: Number,
		},
		assignmentInstructorPrice: Number,
		files: [
			{
				type: String,
				required: [true, "files is required"],
			},
		],

		status: {
			type: String,
			enum: ["open", "in-progress", "completed", "cancelled"],
			default: "open",
		},
		// open	مستني عروض
		// in-progress	فيه offer اتقبل
		// completed	الطلب خلص
		// cancelled	الطالب لغاه
		demoFiles: [
			{
				type: String,
				required: [true, "demo file is required"],
			},
		],
		deadline: {
			type: Date,
			required: [true, "deadline is required for instructor"],
		},
		numberOfOffers: {
			type: Number,
			default: 0,
		},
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

// Files are private: add expiring signed URLs only when the request is
// serialized, so the stored values stay plain filenames.
// `files` is included too, so every private link the API hands out is signed
// and keeps working when PRIVATE_UPLOADS=true.
const addFileURLs = (doc, ret) => {
	if (ret.demoFiles) ret.demoFiles = fileUrls("students/files", ret.demoFiles);
	if (ret.files) ret.files = fileUrls("students/files", ret.files);
	return ret;
};
requestSchema.set("toJSON", { transform: addFileURLs });
requestSchema.set("toObject", { transform: addFileURLs });

module.exports = mongoose.model("Request", requestSchema);
