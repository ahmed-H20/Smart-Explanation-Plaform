const { default: axios } = require("axios");
const cron = require("node-cron");
const CurrencyRate = require("../models/currencyRateModel");

// "0 0 * * *" = once a day at midnight. (The old "* 0 * * *" ran every minute
// from 00:00 to 00:59, i.e. 60 calls to the exchange-rate API per day.)
const updateRate = cron.schedule("0 0 * * *", async () => {
	const res = await axios.get("https://api.exchangerate-api.com/v4/latest/USD");

	const currency = await CurrencyRate.updateOne(
		{ base: "USD" },
		{ rates: res.data.rates, updatedAt: new Date() },
		{ upsert: true },
	);
});

module.exports = updateRate;
