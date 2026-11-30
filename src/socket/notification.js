const notificationModel = require("../models/notificationModel");

module.exports = (io, socket) => {
	// create a notification for the connected user (only ever for themselves)
	socket.on("create_Notification", async (data) => {
		try {
			const { title, message, link } = data || {};
			const notification = await notificationModel.create({
				title,
				body: message,
				data: link ? { link } : {},
				userId: socket.user.id,
				userType: socket.user.role === "student" ? "Student" : "Instructor",
			});

			io.to(socket.user.id.toString()).emit("notification", notification);
		} catch (err) {
			console.error("Error creating notification:", err);
		}
	});

	// Removed: an `io.on("notification", ...)` listener was registered on the
	// server for every connection. Server-level `io` never emits that event,
	// so it did nothing except pile up a new listener per connected socket.
};
