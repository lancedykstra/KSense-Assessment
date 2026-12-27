'use strict';

const RETRYABLE_STATUS = new Set([429, 500, 502, 503]);

const breathe = function(ms){
	console.log("Breathing", (ms/1000));
    return new Promise(function(resolve){ setTimeout(resolve, ms); });
};

const inRange = function(x, min, max) {
    return ((x-min)*(x-max) <= 0);
};

const badData = function(ob, el){
	return (
		!Object.hasOwn(ob, el) || 
		ob[el] === undefined || 
		ob[el] === null ||  
		ob[el] === ''
	);
};

function checkApiConfig(options = {}){
	const apiKey = options.apiKey ?? process.env.API_KEY;
	const apiURL = options.apiURL ?? process.env.API_URL;
	
	if(!apiKey){ 
		throw new Error('API_KEY is not set. Add it to your local .env file.');
	}
	
	if(!apiURL) {
		throw new Error('API_URL is not set. Add it to your local .env file.');
	}
	
	return { apiKey: apiKey, apiURL: apiURL };
}

async function fetchPage(fetchImpl, apiURL, apiKey, page, limit, fetchOptions = {}){
	const retryDelay = fetchOptions.retryDelay ?? 1000;
	const rateLimitDelay = fetchOptions.rateLimitDelay ?? 30000;
	const maxRetries = fetchOptions.maxRetries ?? 3;
	const url = apiURL+"/patients?page="+ page +"&limit="+ limit;
		
	for(let attempt = 0; attempt <= maxRetries; attempt++){
		const response = await fetchImpl(url, { 
			method: 'GET', 
			headers: { 'x-api-key': apiKey } 
		});
		
		if(RETRYABLE_STATUS.has(response.status)) {
			if(attempt === maxRetries){
				throw new Error('Request failed after '+ maxRetries +' retries with status '+ response.status);
			}
			
			console.log("Error:", response.status, "Retrying page:", page);
			
			const wait = response.status === 429 ? rateLimitDelay : retryDelay;
			await breathe(wait);
			continue;
		}
		
		if(!response.ok){
			throw new Error('Request failed with status '+ response.status);
		}
		
		return await response.json();
	}
	
	throw new Error('fetchPage retry loop exited unexpectedly');
}

async function submitResults(fetchImpl, apiURL, apiKey, results){
	const url = apiURL+"/submit-assessment";
	//const fetchImpl = fetchImpl ?? globalThis.fetch;
	
	const response = await fetchImpl(url, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'x-api-key': apiKey
		},
		body: JSON.stringify(results)
	});
	
	if(!response.ok){
		throw new Error(`Submit failed with status ${response.status}`);
	}
	
	return await response.json();
}

async function sendProcessedPatients(fetchImpl, apiURL, apiKey, results){
	const data = await submitResults(fetchImpl, apiURL, apiKey, results);
}

async function getPatients(fetchImpl, apiURL, apiKey, requestOptions = {}){
	const limit = requestOptions.limit ?? 5;
	const patients = [];
	
	let page = 1;
	let hasNext = true;
	
	while(hasNext){
		console.log('Fetching ', limit, ' records, page:', page);
		const data = await fetchPage(fetchImpl, apiURL, apiKey, page, limit, requestOptions);
		
		if(Object.hasOwn(data, 'pagination')){
			const rows = Array.isArray(data.data) ? data.data : [];
			patients.push(...rows);
			
			hasNext = Boolean(data.pagination.hasNext);
		}
		else if(Object.hasOwn(data, 'patients')) {
			const rows = Array.isArray(data.patients) ? data.patients : [];
			patients.push(...rows);
			
			hasNext = Number(data.current_page) * Number(data.per_page) < Number(data.total_records);
		}
		else {
			hasNext = false;
		}
		
		if(hasNext){
			page += 1;
		}
	}
	
	console.log(patients);
	
	return patients;
}

function processPatients(patients) {
	const high_risk_patients = [];
	const fever_patients = [];
	const data_quality_issues = [];
	
	for(const patient of patients){
		let riskScore = 0;
		let hasFever = false;
		let hasDataIssue = false;
		
		if(badData(patient, 'name')){ hasDataIssue = true; }
		
		if(badData(patient, 'age')){ hasDataIssue = true; }
		else if(Number.isNaN(Number(patient.age))) { hasDataIssue = true; }
		else {
			const age = Number(patient.age);
			
			if(inRange(age, 40, 65)){ riskScore += 1; }
			else if(inRange(age, 65, 120)){ riskScore += 2; }
		}
		
		if(badData(patient, 'gender')){ hasDataIssue = true; }
		
		if(badData(patient, 'blood_pressure')){ hasDataIssue = true; }
		else {
			const pressure = String(patient.blood_pressure).split('/');
			
			if(pressure.some(part => Number.isNaN(Number.parseInt(part, 10)))){
				hasDataIssue = true;
			}
			else {
				const syst = Number.parseInt(pressure[0], 10);
				const dias = Number.parseInt(pressure[1], 10);
				
				if(inRange(syst, 140, 200) || inRange(dias, 90, 200)){
					riskScore += 3;
				}
				else if(inRange(syst, 130, 139) || inRange(dias, 80, 89)){
					riskScore += 2;
				}
				else if(inRange(syst, 120, 129) && inRange(dias, 0, 80)){
					riskScore += 1;
				}
			}
		}
		
		if(badData(patient, 'temperature')){ hasDataIssue = true; }
		else if(Number.isNaN(Number(patient.temperature))){ hasDataIssue = true; }
		else {
			const temp = Number(patient.temperature);
			
			if(inRange(temp, 99.6, 100.9)){ 
				riskScore += 1; 
				hasFever = true; 
			}
			else if(inRange(temp, 100.9, 120)){
				riskScore += 2;
				hasFever = true;
			}
		}
		
		if(badData(patient, 'visit_date')){ hasDataIssue = true; }
		
		if(badData(patient, 'diagnosis')){ hasDataIssue = true; }
		
		if(badData(patient, 'medications')){ hasDataIssue = true; }
		
		if(hasDataIssue){ data_quality_issues.push(patient.patient_id); }
		if(hasFever){ fever_patients.push(patient.patient_id); }
		
		if(riskScore >= 4){ high_risk_patients.push(patient.patient_id); }
	}
	
	return { high_risk_patients , fever_patients , data_quality_issues };
}

async function run(options = {}){
	const config = checkApiConfig(options);
	const fetchImpl = options.fetchImpl ?? globalThis.fetch;
	
	const patients = await getPatients(
		fetchImpl, 
		config.apiURL, 
		config.apiKey, 
		{
			limit: options.limit,
			retryDelay: options.retryDelay,
			rateLimitDelay: options.rateLimitDelay,
			maxRetries: options.maxRetries
		}
	);
	
	const process = processPatients(patients);
	
	return {patients, ...process};
}

module.exports = {
  inRange,
  badData,
  getPatients,
  processPatients,
  submitResults,
  run
};
