const api = require('../api.cjs');
require('dotenv').config();

describe('Live API Test', function(){
	const LIVE_API_TEST = Boolean(process.env.LIVE_API_TEST);

	if(LIVE_API_TEST){
		it('live API test', async function(){
			const result = await api.run({
				apiKey: process.env.API_KEY,
				apiURL: process.env.API_URL,
				limit: Number(process.env.LIMIT ?? 5),
				retryDelay: Number(process.env.RETRY_DELAY ?? 1000),
				rateLimitDelay: Number(process.env.RATE_LIMIT_DELAY ?? 30000),
				maxRetries: Number(process.env.MAX_RETRIES ?? 3)
			});
			
			console.log(result);
			
			expect(result.patients.length).toBeGreaterThan(0);
		});
	}
});