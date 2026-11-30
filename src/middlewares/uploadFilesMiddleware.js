const multer = require("multer");
const { v4: uuidv4 } = require("uuid");

// Allowed mime types → the extension we save with.
// The file name is never built from user input (that allowed writing outside the upload folder).
const PDF_TYPES = { "application/pdf": "pdf" };
const IMAGE_TYPES = {
	"image/jpeg": "jpeg",
	"image/jpg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
};

const buildUploader = ({ allowedTypes, errorMessage }) => {
	const storage = multer.diskStorage({
		destination: (req, file, cb) => {
			cb(null, "upload/students/files");
		},
		filename: (req, file, cb) => {
			const extension = allowedTypes[file.mimetype];
			cb(null, `file-${uuidv4()}.${extension}`);
		},
	});

	const fileFilter = (req, file, cb) => {
		if (Object.prototype.hasOwnProperty.call(allowedTypes, file.mimetype)) {
			cb(null, true);
		} else {
			cb(new Error(errorMessage), false);
		}
	};

	return multer({
		storage,
		fileFilter,
		limits: {
			fileSize: 15 * 1024 * 1024, // 15MB
		},
	});
};

const uploadOptions = () =>
	buildUploader({
		allowedTypes: PDF_TYPES,
		errorMessage: "يسمح برفع ملفات PDF فقط",
	});

const uploadImageOptions = () =>
	buildUploader({
		allowedTypes: IMAGE_TYPES,
		errorMessage: "يسمح برفع الصور فقط (jpeg, png, webp)",
	});

const uploadStudentImage = (image) => uploadImageOptions().single(image);

const uploadMixOfFiles = (arrayOfFields) =>
	uploadOptions().fields(arrayOfFields);

module.exports = {
	uploadMixOfFiles,
	uploadStudentImage,
};
