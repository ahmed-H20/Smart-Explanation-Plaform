require("dotenv").config({ path: ".env" });
const fs = require("fs");
const path = require("path");
const express = require("express");
const { Server } = require("socket.io");
const cors = require("cors");
const http = require("http");
const morgan = require("morgan");
const socketInit = require("./src/socket");
const dbConnecting = require("./src/config/database");
const GlobalError = require("./src/middlewares/errorMiddleware");
const ApiError = require("./src/utils/ApiError");
const InstructorRoutes = require("./src/routes/instructorsRoutes");
const StudentRoutes = require("./src/routes/studentsRoutes");
const AuthRoutes = require("./src/routes/authRoutes");
const CountryRoutes = require("./src/routes/countryRoutes");
const FieldsRoutes = require("./src/routes/fieldRoutes");
const MajorsRoutes = require("./src/routes/majorRoutes");
const WalletsRoutes = require("./src/routes/walletRoutes");
const TransactionRoutes = require("./src/routes/transactionRoutes");
const RequestRoutes = require("./src/routes/requestRoutes");
const OffersRoutes = require("./src/routes/offerRoutes");
const OrderRoutes = require("./src/routes/orderRoutes");
const AssignmentRoutes = require("./src/routes/assignmentRoutes");
const SubscriptionPlanRoutes = require("./src/routes/subscriptionplanRoutes");
const Subscription = require("./src/routes/subscriptionRoutes");
const HourlyPrices = require("./src/routes/CountryHourlyPricingRoutes");
const chatRoutes = require("./src/routes/chatRoutes");
const messagesRoutes = require("./src/routes/messagesRoutes");
const notificationsRoutes = require("./src/routes/notificationsRoutes");
const liveRoutes = require("./src/routes/liveRoutes");
const { connectRedis } = require("./src/config/redis");
const expireSubscriptions = require("./src/crons/Expiresubscriptions");
const { responseFormatter } = require("./src/middlewares/responseFormatter");
const { protectPrivateFiles } = require("./src/utils/fileUrl");
const {
	cookieParser,
	getAllowedOrigins,
} = require("./src/middlewares/security");

// Make sure upload folders exist (they are git-ignored, so a fresh clone has none)
[
	"upload/students/files",
	"upload/students/profileImages",
	"upload/instructors/profileImages",
	"upload/receipts",
].forEach((dir) => fs.mkdirSync(dir, { recursive: true }));

// Create app
const app = express();
const server = http.createServer(app);

// Behind Traefik/other proxies req.ip must come from X-Forwarded-For (needed by the rate limiter).
// Set TRUST_PROXY=0 when the app is reached directly without a proxy.
app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 1));

// Allowed browser origins come from CORS_ORIGINS (defaults to http://localhost:5173)
const allowedOrigins = getAllowedOrigins();

app.use(
	cors({
		origin: allowedOrigins,
		credentials: true,
	}),
);

// Real-time with socket.io
const io = new Server(server, {
	cors: {
		origin: allowedOrigins,
		credentials: true,
	},
});

// Connect db
dbConnecting();

// Connect redis
connectRedis();

// Middlewares
app.use(morgan("dev")); //logging
app.use(
	express.json({
		// keep the raw body so webhook signatures (Mux) can be verified
		verify: (req, res, buf) => {
			req.rawBody = buf;
		},
	}),
);
app.use(cookieParser);
// private folders need a valid signed link when PRIVATE_UPLOADS=true
app.use(protectPrivateFiles);
// serve uploaded files; nosniff stops browsers from running an upload as HTML/JS
app.use(
	express.static(path.join("upload"), {
		dotfiles: "deny",
		index: false,
		setHeaders: (res) => {
			res.set("X-Content-Type-Options", "nosniff");
		},
	}),
);
app.use(responseFormatter);

// Add io to req
app.use((req, res, next) => {
	req.io = io;
	next();
});

// Mount Routes
app.use("/api/v1/instructors", InstructorRoutes);
app.use("/api/v1/students", StudentRoutes);
app.use("/api/v1/auth", AuthRoutes);
app.use("/api/v1/countries", CountryRoutes);
app.use("/api/v1/fields", FieldsRoutes);
app.use("/api/v1/majors", MajorsRoutes);
app.use("/api/v1/wallets", WalletsRoutes);
app.use("/api/v1/transactions", TransactionRoutes);
app.use("/api/v1/requests", RequestRoutes);
app.use("/api/v1/offers", OffersRoutes);
app.use("/api/v1/orders", OrderRoutes);
app.use("/api/v1/assignments", AssignmentRoutes);
app.use("/api/v1/subscriptionPlan", SubscriptionPlanRoutes);
app.use("/api/v1/subscriptions", Subscription);
app.use("/api/v1/hourlyPrices", HourlyPrices);
app.use("/api/v1/chats", chatRoutes);
app.use("/api/v1/messages", messagesRoutes);
app.use("/api/v1/notifications", notificationsRoutes);
app.use("/api/v1/lives", liveRoutes);

// Not found route
app.use((req, res, next) => {
	next(new ApiError(`cant find this : ${req.originalUrl}`, 404));
});

// Global Error Handling in Express
app.use(GlobalError);

// create server listener
socketInit(io); // Initialize socket connections and events
const port = process.env.PORT || 8000;
server.listen(port, () => {
	console.log(`server running on ${port} 🚀 `);
});

// Get your endpoint online in dev mode
// if (process.env.NODE_ENV === "development") {
// 	ngrok
// 		.connect({ addr: process.env.PORT, authtoken_from_env: true })
// 		.then((listener) =>
// 			console.log(`Ingress established at: ${listener.url()}`),
// 		);

// 	// createMuxPlaybackTokens("siuBcAWgenpHmhyCtb5GQZh8U65b8HhA00j27Kj5A5ns").then(
// 	// 	(result) => {
// 	// 		console.log(result);
// 	// 	},
// 	// );
// }

// Global Error Handling Outside Express
process.on("unhandledRejection", (err) => {
	console.log(`RejectionHandled Error: ${err.name} | ${err.message}`);
	server.close(() => {
		console.log("shutting down.....");
		process.exit(1);
	});
});
