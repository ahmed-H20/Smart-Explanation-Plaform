// Strip secret fields whenever a user document is turned into JSON / a plain object,
// so password hashes and reset codes never leave the API (even if selected explicitly).
const SECRET_FIELDS = [
	"password",
	"passResetCode",
	"passResetCodeExpire",
	"passResetCodeVerified",
];

const hideSecrets = (doc, ret) => {
	SECRET_FIELDS.forEach((field) => delete ret[field]);
	return ret;
};

module.exports = hideSecrets;
