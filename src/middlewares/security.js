// Small dependency-free security middlewares (no new npm packages needed).

// ─────────────────────────────────────────────
// Cookie parser: fills req.cookies from the Cookie header
// (protect() reads req.cookies.token, which was always undefined before)
// ─────────────────────────────────────────────
const cookieParser = (req, res, next) => {
	const cookies = {};
	const header = req.headers.cookie;

	if (header) {
		header.split(";").forEach((pair) => {
			const index = pair.indexOf("=");
			if (index < 0) return;
			const name = pair.slice(0, index).trim();
			const value = pair.slice(index + 1).trim();
			if (!name || Object.prototype.hasOwnProperty.call(cookies, name)) return;
			try {
				cookies[name] = decodeURIComponent(value.replace(/^"|"$/g, ""));
			} catch (err) {
				cookies[name] = value;
			}
		});
	}

	req.cookies = cookies;
	next();
};

// ─────────────────────────────────────────────
// In-memory fixed-window rate limiter.
// Fine for a single API instance; use a Redis-backed limiter if you run several.
// ─────────────────────────────────────────────
const rateLimit = ({
	windowMs,
	max,
	keyGenerator = (req) => `${req.ip}:${req.baseUrl}${req.path}`,
	message = "Too many requests, please try again later.",
}) => {
	const hits = new Map();

	// drop expired entries so the map doesn't grow forever
	const cleanup = setInterval(() => {
		const now = Date.now();
		hits.forEach((entry, key) => {
			if (entry.resetAt <= now) hits.delete(key);
		});
	}, windowMs);
	cleanup.unref();

	return (req, res, next) => {
		const key = keyGenerator(req);
		if (!key) return next();

		const now = Date.now();
		let entry = hits.get(key);
		if (!entry || entry.resetAt <= now) {
			entry = { count: 0, resetAt: now + windowMs };
			hits.set(key, entry);
		}
		entry.count += 1;

		if (entry.count > max) {
			res.set("Retry-After", Math.ceil((entry.resetAt - now) / 1000));
			return res.status(429).json({ status: "fail", message });
		}
		next();
	};
};

// Login / forgot-password: per IP and route
const authLimiter = rateLimit({
	windowMs: 15 * 60 * 1000, // 15 min
	max: 10,
});

// Reset-code checks: per email, so a 6-digit code can't be brute-forced from many IPs
const resetCodeLimiter = rateLimit({
	windowMs: 10 * 60 * 1000, // same as the code lifetime
	max: 5,
	keyGenerator: (req) =>
		typeof req.body?.email === "string"
			? `reset:${req.body.email.toLowerCase()}`
			: `reset-ip:${req.ip}`,
	message: "Too many attempts for this email, request a new code later.",
});

// ─────────────────────────────────────────────
// Allowed browser origins for the API and Socket.IO,
// from CORS_ORIGINS="https://a.com,https://b.com"
// ─────────────────────────────────────────────
const DEFAULT_ORIGINS = ["http://localhost:5173"]; // the previous hard-coded value

const getAllowedOrigins = () => {
	const origins = (process.env.CORS_ORIGINS || "")
		.split(",")
		.map((o) => o.trim())
		.filter(Boolean);

	if (origins.length === 0) {
		console.warn(
			`⚠️ CORS_ORIGINS is not set — only ${DEFAULT_ORIGINS.join(", ")} is allowed. Set it in .env for production.`,
		);
		return DEFAULT_ORIGINS;
	}
	return origins;
};

module.exports = {
	cookieParser,
	rateLimit,
	authLimiter,
	resetCodeLimiter,
	getAllowedOrigins,
};
