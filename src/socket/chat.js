const mongoose = require("mongoose");
const Message = require("../models/messagesModel");
const Chat = require("../models/chatModel");

// Return the chat only if the socket's user is one of its participants
const getChatForUser = async (chatId, user) => {
	if (!chatId || !mongoose.isValidObjectId(chatId)) return null;

	const participantField =
		user.role === "instructor"
			? "participants.instructor"
			: "participants.student";

	return Chat.findOne({
		_id: chatId,
		[participantField]: user.id,
		isActive: true,
	});
};

module.exports = (io, socket) => {
	// 🟢 join chat (only participants)
	socket.on("join_chat", async (chatId) => {
		try {
			const chat = await getChatForUser(chatId, socket.user);
			if (!chat) {
				socket.emit("chat_error", { chatId, message: "Not allowed" });
				return;
			}
			socket.join(chat._id.toString());
		} catch (err) {
			console.error("join_chat error:", err);
		}
	});

	// 🟢 leave chat
	socket.on("leave_chat", (chatId) => {
		if (typeof chatId === "string") socket.leave(chatId);
	});

	// 💬 send message (only participants)
	socket.on("send_message", async (data) => {
		try {
			const { chatId, content } = data || {};

			if (!chatId || typeof content !== "string" || !content.trim()) return;

			const chat = await getChatForUser(chatId, socket.user);
			if (!chat) {
				socket.emit("chat_error", { chatId, message: "Not allowed" });
				return;
			}

			// save message
			const message = await Message.create({
				chatId: chat._id,
				sender: {
					id: socket.user.id,
					type: socket.user.role === "student" ? "Student" : "Instructor",
				},
				content,
			});

			// update last message
			await Chat.findByIdAndUpdate(chat._id, {
				lastMessage: message._id,
			});

			// 🔥 emit to room
			socket.to(chat._id.toString()).emit("new_message", message);
		} catch (err) {
			console.error("send_message error:", err);
		}
	});

	// 👀 seen (only the other participant of the message's chat)
	socket.on("seen_message", async ({ messageId } = {}) => {
		try {
			if (!messageId || !mongoose.isValidObjectId(messageId)) return;

			const message = await Message.findById(messageId);
			if (!message) return;

			const chat = await getChatForUser(message.chatId, socket.user);
			if (!chat) return;

			// the sender can't mark their own message as seen
			if (message.sender?.id?.toString() === socket.user.id.toString()) return;

			message.isSeen = true;
			message.seenAt = new Date();
			await message.save();

			io.to(chat._id.toString()).emit("message_seen", { messageId });
		} catch (err) {
			console.error("seen_message error:", err);
		}
	});

	// ⌨️ typing — only rooms the socket has actually joined (joining is checked above)
	socket.on("typing", ({ chatId } = {}) => {
		if (!chatId || !socket.rooms.has(chatId)) return;
		socket.to(chatId).emit("typing", {
			userId: socket.user.id,
		});
	});

	socket.on("stop_typing", ({ chatId } = {}) => {
		if (!chatId || !socket.rooms.has(chatId)) return;
		socket.to(chatId).emit("stop_typing", {
			userId: socket.user.id,
		});
	});
};
