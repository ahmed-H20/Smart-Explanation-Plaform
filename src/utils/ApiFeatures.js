const qs = require("qs");

// Only these comparison operators may come from the query string (?price[gte]=10).
const ALLOWED_OPERATORS = ["$gte", "$gt", "$lte", "$lt"];

// Fields that must never be filtered, sorted or selected from the query string
const BLOCKED_FIELDS = [
	"password",
	"passResetCode",
	"passResetCodeExpire",
	"passResetCodeVerified",
];

const isBlockedField = (key) =>
	BLOCKED_FIELDS.some((f) => key === f || key.startsWith(`${f}.`));

// Escape user text before using it in a RegExp (prevents ReDoS / regex injection)
const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Turn the parsed query into a safe Mongo filter:
// - top-level keys are plain field names (no "$where", "$expr", ...)
// - values are primitives, or an object of whitelisted comparison operators
const sanitizeFilter = (parsed) => {
	const safe = {};

	Object.entries(parsed).forEach(([key, value]) => {
		if (key.startsWith("$") || isBlockedField(key)) return;

		if (value === null || typeof value !== "object") {
			safe[key] = value;
			return;
		}

		if (Array.isArray(value)) return; // no arrays / $in from the query string

		const ops = {};
		Object.entries(value).forEach(([op, opValue]) => {
			const mongoOp = op.startsWith("$") ? op : `$${op}`;
			if (
				ALLOWED_OPERATORS.includes(mongoOp) &&
				(opValue === null || typeof opValue !== "object")
			) {
				ops[mongoOp] = opValue;
			}
		});
		if (Object.keys(ops).length > 0) safe[key] = ops;
	});

	return safe;
};

// Keep only plain field names (letters, digits, _, ., optional leading "-")
const sanitizeFieldList = (value, { allowMinus }) =>
	String(value)
		.split(",")
		.map((f) => f.trim())
		.filter((f) => {
			const name = allowMinus && f.startsWith("-") ? f.slice(1) : f;
			return /^[A-Za-z0-9_.]+$/.test(name) && !isBlockedField(name);
		})
		.join(" ");

class ApiFeatures {
	constructor(mongooseQuery, queryString) {
		this.mongooseQuery = mongooseQuery;
		this.queryString = queryString;
		this.queryObj = {};
	}

	filter() {
		const excludesFields = { ...this.queryString };
		const queryWords = ["page", "limit", "sort", "search", "field"];
		// check no query words
		queryWords.forEach((element) => delete excludesFields[element]);
		Object.assign(this.queryObj, sanitizeFilter(qs.parse(excludesFields)));
		return this;
	}

	search(modelName) {
		if (this.queryString.search) {
			const keyword = escapeRegex(this.queryString.search);
			let searchQuery = {};
			if (modelName === "product") {
				searchQuery.$or = [
					{ title: { $regex: keyword, $options: "i" } },
					{ description: { $regex: keyword, $options: "i" } },
				];
			} else {
				searchQuery = { name: { $regex: keyword, $options: "i" } };
			}
			Object.assign(this.queryObj, searchQuery);
		}
		return this;
	}

	// To Make all query in one find to search and filter work together
	build() {
		this.mongooseQuery = this.mongooseQuery.find(this.queryObj);
		return this;
	}

	sort() {
		const sortedBy = this.queryString.sort
			? sanitizeFieldList(this.queryString.sort, { allowMinus: true })
			: "";
		this.mongooseQuery = this.mongooseQuery.sort(sortedBy || "-createdAt");

		return this;
	}

	pagination(documentsCount) {
		const page = Math.max(1, parseInt(this.queryString.page, 10) || 1);
		const limit = Math.min(
			100,
			Math.max(1, parseInt(this.queryString.limit, 10) || 10),
		);
		const skip = (page - 1) * limit;
		const lastIndex = page * limit;

		const pagination = {};
		pagination.currentPage = page;
		pagination.limit = limit;
		pagination.numberOfPages = Math.ceil(documentsCount / limit);

		// Next Page page * limit = 2 * 10 = 20
		if (lastIndex < documentsCount) {
			pagination.nextPage = page + 1;
		}

		// Prev Page pages skipped > 0
		if (skip > 0) {
			pagination.prevPage = page - 1;
		}

		this.pagination = pagination;

		this.mongooseQuery = this.mongooseQuery.skip(skip).limit(limit);
		return this;
	}

	limitation() {
		const fields = this.queryString.field
			? sanitizeFieldList(this.queryString.field, { allowMinus: true })
			: "";
		this.mongooseQuery = this.mongooseQuery.select(fields || "-__v");
		return this;
	}

	populated(path, select) {
		if (
			typeof this.queryString.field === "string" &&
			this.queryString.field.includes("category") // only for products
		) {
			this.mongooseQuery = this.mongooseQuery.populate({
				path: path,
				select: select,
			});
		}
		return this;
	}
}

module.exports = ApiFeatures;
