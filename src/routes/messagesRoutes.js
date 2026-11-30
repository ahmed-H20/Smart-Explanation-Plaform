// Messages Routes
const express = require("express");
const {
	sendMessage,
	getMessages,
	markMessagesAsSeen,
} = require("../controllers/chatting/messageController");
const { protect, allowedTo } = require("../controllers/authController");

const router = express.Router();
// Every handler checks that the logged-in user is a participant of the chat
router.use(protect(), allowedTo("student", "instructor"));

router.post("/:chatId/send", sendMessage);
router.get("/:chatId/getMessages", getMessages);
router.patch("/:messageId/seen", markMessagesAsSeen);

module.exports = router;
