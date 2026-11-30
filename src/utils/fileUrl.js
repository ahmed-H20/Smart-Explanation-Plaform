// Builds public URLs for uploaded files, and signs links to private files.
//
// Private folders (student ID photos, order/request/offer files, withdrawal
// receipts) get links like  /students/files/x.pdf?exp=1767225600&sig=...
// that stop working after FILE_URL_TTL_HOURS (default 24).
// With PRIVATE_UPLOADS=true the server refuses private files without a valid
// signature; otherwise signatures are added but not yet enforced, so the
// frontend can be checked before switching it on.
const crypto = require("crypto");

const PRIVATE_DIRS = ["students/files", "receipts"];

const secret = () =>
	process.env.FILE_URL_SECRET || process.env.JWT_SECRET_KEY || "";

const ttlSeconds = () =>
	(Number(process.env.FILE_URL_TTL_HOURS) || 24) * 60 * 60;

const sign = (relPath, exp) =>
	crypto
		.createHmac("sha256", secret())
		.update(`${relPath}:${exp}`)
		.digest("base64url");

const isPrivateDir = (dir) => PRIVATE_DIRS.includes(dir);

// Accept a bare filename or a previously stored full URL and return the filename.
// Values pointing somewhere else entirely (another host/folder) return null.
const toFileName = (value, dir) => {
	if (typeof value !== "string" || !value) return null;
	const marker = `/${dir}/`;
	const index = value.indexOf(marker);
	if (index >= 0) return value.slice(index + marker.length).split("?")[0];
	if (/^https?:\/\//i.test(value)) return null;
	return value;
};

/**
 * Full URL for a file in `dir` ("students/files", "receipts", "students/profileImages", ...).
 * Private dirs get an expiring signature.
 */
const fileUrl = (dir, value) => {
	const name = toFileName(value, dir);
	if (!name) return value; // leave foreign URLs / empty values untouched

	const relPath = `${dir}/${name}`;
	const base = `${process.env.BASE_URL}/${relPath}`;
	if (!isPrivateDir(dir)) return base;

	// Round expiry up to the hour so URLs stay stable (and cacheable) for a while
	const hour = 60 * 60;
	const exp = Math.ceil(Date.now() / 1000 / hour) * hour + ttlSeconds();
	return `${base}?exp=${exp}&sig=${sign(relPath, exp)}`;
};

const fileUrls = (dir, values) =>
	Array.isArray(values) ? values.map((v) => fileUrl(dir, v)) : values;

// Express middleware placed before express.static: guards private folders.
const protectPrivateFiles = (req, res, next) => {
	let relPath;
	try {
		relPath = decodeURIComponent(req.path).replace(/^\/+/, "");
	} catch (err) {
		return res.status(400).json({ status: "fail", message: "Bad file path" });
	}
	const dir = PRIVATE_DIRS.find((d) => relPath.startsWith(`${d}/`));
	if (!dir || process.env.PRIVATE_UPLOADS !== "true") return next();

	const exp = Number(req.query.exp);
	const sig = typeof req.query.sig === "string" ? req.query.sig : "";
	const expected = sign(relPath, exp);

	const valid =
		Number.isFinite(exp) &&
		exp > Date.now() / 1000 &&
		sig.length === expected.length &&
		crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));

	if (!valid) {
		return res
			.status(403)
			.json({ status: "fail", message: "This file link is invalid or expired" });
	}
	next();
};

module.exports = {
	PRIVATE_DIRS,
	fileUrl,
	fileUrls,
	toFileName,
	protectPrivateFiles,
};
