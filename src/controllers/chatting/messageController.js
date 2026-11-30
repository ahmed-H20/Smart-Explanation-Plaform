const asyncHandler = require("express-async-handler");
const mongoose = require("mongoose");
const Chat = require("../../models/chatModel");
const Message = require("../../models/messagesModel");
const ApiError = require("../../utils/ApiError");
const { getChatForUser, senderTypeFor } = require("../../utils/chatAccess");

const currentUser = (req) => ({ id: req.user._id, role: req.user.role });

//@desc send message in a chat (participants only)
//@route POST /api/v1/messages/:chatId/send
//@access private
const sendMessage = asyncHandler(async (req, res, next) => {
	const { chatId } = req.params;
	const { content } = req.body;

	if (typeof content !== "string" || !content.trim()) {
		return next(new ApiError("Message content is required", 400));
	}

	const chat = await getChatForUser(chatId, currentUser(req));
	if (!chat) {
		return next(new ApiError("Chat not found or you are not a member", 404));
	}

	const message = await Message.create({
		chatId: chat._id,
		sender: { id: req.user._id, type: senderTypeFor(req.user.role) },
		content,
	});

	// update last message
	await Chat.findByIdAndUpdate(chat._id, { lastMessage: message._id });

	// 🔥 real-time to everyone in the chat room
	req.io.to(chat._id.toString()).emit("new_message", message);

	res.status(201).json({ message });
});

//@desc get messages of a chat (participants only), newest first, cursor paginated
//@route GET /api/v1/messages/:chatId/getMessages?limit=20&cursor=<messageId>
//@access private
const getMessages = asyncHandler(async (req, res, next) => {
	const { chatId } = req.params;
	const { cursor } = req.query;
	const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));

	const chat = await getChatForUser(chatId, currentUser(req));
	if (!chat) {
		return next(new ApiError("Chat not found or you are not a member", 404));
	}

	const query = { chatId: chat._id };
	if (cursor) {
		if (!mongoose.isValidObjectId(cursor)) {
			return next(new ApiError("Invalid cursor", 400));
		}
		query._id = { $lt: cursor };
	}

	const messages = await Message.find(query).sort({ _id: -1 }).limit(limit);

	const nextCursor =
		messages.length === limit ? messages[messages.length - 1]._id : null;
	res.json({ messages, nextCursor });
});

//@desc mark a message as seen (only the other participant of its chat)
//@route PATCH /api/v1/messages/:messageId/seen
//@access private
const markMessagesAsSeen = asyncHandler(async (req, res, next) => {
	const { messageId } = req.params;
	if (!mongoose.isValidObjectId(messageId)) {
		return next(new ApiError("Invalid message id", 400));
	}

	const message = await Message.findById(messageId);
	const chat =
		message && (await getChatForUser(message.chatId, currentUser(req)));
	if (!message || !chat) {
		return next(new ApiError("Message not found", 404));
	}

	if (message.sender?.id?.toString() !== req.user._id.toString()) {
		message.isSeen = true;
		message.seenAt = new Date();
		await message.save();
		req.io.to(chat._id.toString()).emit("message_seen", { messageId });
	}

	res.status(200).json({ message });
});

module.exports = {
	sendMessage,
	getMessages,
	markMessagesAsSeen,
};
