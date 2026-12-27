'use strict';

require('dotenv').config();

const api = require('./api.cjs');

(async function main() {
	const result = await api.run({
		apiKey: process.env.API_KEY,
		apiURL: process.env.API_URL,
		limit: Number(process.env.LIMIT ?? 5),
		retryDelay: Number(process.env.RETRY_DELAY ?? 1000),
		rateLimitDelay: Number(process.env.RATE_LIMIT_DELAY ?? 30000),
		maxRetries: Number(process.env.MAX_RETRIES ?? 3)
	});
	
	console.log('Patients fetched:', result.patients.length);
	console.log('High-risk patients:', result.high_risk_patients);
	console.log('Fever patients:', result.fever_patients);
	console.log('Data-quality issues:', result.data_quality_issues);
	
	const assess = await api.submitResults(
		globalThis.fetch, 
		process.env.API_URL,
		process.env.API_KEY,
		{ 
			high_risk_patients: result.high_risk_patients,
			fever_patients: result.fever_patients,
			data_quality_issues: result.data_quality_issues
		}
	);
	
	console.log(assess);
	
})().catch(function(err){
	console.error(err);
	process.exitCode = 1;
});
