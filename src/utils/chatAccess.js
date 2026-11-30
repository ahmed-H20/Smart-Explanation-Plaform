const mongoose = require("mongoose");
const Chat = require("../models/chatModel");

/**
 * Return the chat only if `user` is one of its participants (and it is active).
 * `user` is { id, role } — works for both socket.user and req.user.
 */
const getChatForUser = async (chatId, user) => {
	if (!chatId || !mongoose.isValidObjectId(chatId) || !user?.id) return null;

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

const senderTypeFor = (role) => (role === "student" ? "Student" : "Instructor");

module.exports = { getChatForUser, senderTypeFor };
