const api = require('../api.cjs');

function makeResponse(status, body) {
	return {
		status: status,
		ok: status >= 200 && status < 300,
		json: async function(){ return body; }
	};
}

function makePatients(overrides = {}){
	return {
		patient_id: 'TEST001',
		name: 'Test Patient',
		age: 30,
		gender: 'F',
		blood_pressure: '110/70',
		temperature: 98.6,
		visit_date: '2024-01-01',
		diagnosis: 'Routine',
		medications: 'n/a',
		...overrides
	};
}

describe('getPatients', function(){
	it('fetches and returns patients from a single page', async function(){
		const fakeFetch = async function(url, init){
			return makeResponse(200, {
				pagination: { hasNext: false },
				data: [
					{ patient_id: 'P1' },
					{ patient_id: 'P2' }
				]
			});
		};
		
		const patients = await api.getPatients(
			fakeFetch,
			'https://127.0.0.1',
			'TEST_API_KEY',
			{
				limit: 5,
				retryDelay: 0,
				rateLimitDelay: 0
			}
		);
		
		expect(patients).toEqual([
			{ patient_id: 'P1' },
			{ patient_id: 'P2' }
		]);
	});
	
	it('fetches multiple pages when pagination.hasNext is true', async function(){
		let page = 1;
		
		const fakeFetch = async function(url, init){
			if(page === 1){
				page += 1;
				
				return makeResponse(200, {
					pagination: { hasNext: true },
					data: [
						{ patient_id: 'P1' },
						{ patient_id: 'P2' }
					]
				});
			}
			
			return makeResponse(200, {
				pagination: { hasNext: false },
				data: [
					{ patient_id: 'P3' },
					{ patient_id: 'P4' }
				]
			});
		};
		
		const patients = await api.getPatients(
			fakeFetch,
			'http://127.0.0.1',
			'TEST_API_KEY',
			{
				limit: 2,
				retryDelay: 0,
				rateLimitDelay: 0
			}
		);
		
		expect(patients).toEqual([
			{ patient_id: 'P1' },
			{ patient_id: 'P2' },
			{ patient_id: 'P3' },
			{ patient_id: 'P4' }
		]);
	});
	
	it('supports the patients/current_page response shape', async function(){
		let page = 1;
		
		const fakeFetch = async function(url, init){
			if(page === 1) {
				page += 1;
				
				return makeResponse(200, {
					patients: [
						{ patient_id: 'P1' },
						{ patient_id: 'P2' }
					],
					current_page: 1,
					per_page: 2,
					total_records: 3
				});
			}
			
			return makeResponse(200, {
				patients: [
					{ patient_id: 'P3' }
				],
				current_page: 2,
				per_page: 2,
				total_records: 3
			});
		};
		
		const patients = await api.getPatients(
			fakeFetch,
			'http://127.0.0.1',
			'TEST_API_KEY',
			{
				limit: 2,
				retryDelay: 0,
				rateLimitDelay: 0
			}
		);
		
		expect(patients).toEqual([
			{ patient_id: 'P1' },
			{ patient_id: 'P2' },
			{ patient_id: 'P3' }
		]);
	});
	
	it('sends the x-api-key header and GET method', async function(){
		let capturedUrl = null;
		let capturedInit = null;
		
		const fakeFetch = async function(url, init){
			capturedUrl = url;
			capturedInit = init;
			
			return makeResponse(200, {
				pagination: { hasNext: false },
				data: []
			});
		};
		
		await api.getPatients(
			fakeFetch,
			'http://127.0.0.1',
			'SECRET_KEY',
			{
				limit: 7,
				retryDelay: 0
			}
		);
		
		expect(capturedInit.method).toBe('GET');
		expect(capturedInit.headers['x-api-key']).toBe('SECRET_KEY');
		
		const parsedUrl = new URL(capturedUrl);
		expect(parsedUrl.searchParams.get('page')).toBe('1');
		expect(parsedUrl.searchParams.get('limit')).toBe('7');
	});
	
	it('retries after a 429 rate limit response', async function(){
		let callCount = 0;
		
		const fakeFetch = async function(url, init){
			callCount += 1;
			
			if(callCount === 1){
				return makeResponse(429, {});
			}
			
			return makeResponse(200, {
				pagination: { hasNext: false },
				data: [
					{ patient_id: 'P1' }
				]
			});
		};
		
		const patients = await api.getPatients(
			fakeFetch,
			'http://127.0.0.1',
			'TEST_API_KEY',
			{
				limit: 5,
				retryDelay: 0,
				rateLimitDelay: 0
			}
		);
		
		expect(callCount).toBe(2);
		expect(patients).toEqual([
			{ patient_id: 'P1' }
		]);
	});
	
	it('retries after a 500 error', async function(){
		let callCount = 0;
		
		const fakeFetch = async function(url, init){
			callCount += 1;
			
			if(callCount === 1){ 
				return makeResponse(500, {}); 
			}
			
			return makeResponse(200, {
				pagination: { hasNext: false },
				data: [
					{ patient_id: 'P2'}
				]
			});
		};
		
		const patients = await api.getPatients(
			fakeFetch,
			'http://127.0.0.1',
			'TEST_API_KEY',
			{
				limit: 5,
				retryDelay: 0
			}
		);
		
		expect(callCount).toBe(2);
		expect(patients).toEqual([
			{ patient_id: 'P2' }
		]);
	});
	
	it('retries after a 503 error', async function(){
		let callCount = 0;
		
		const fakeFetch = async function(url, init){
			callCount += 1;
			
			if(callCount === 1){ 
				return makeResponse(503, {}); 
			}
			
			return makeResponse(200, {
				pagination: { hasNext: false },
				data: [
					{ patient_id: 'P3'}
				]
			});
		};
		
		const patients = await api.getPatients(
			fakeFetch,
			'http://127.0.0.1',
			'TEST_API_KEY',
			{
				limit: 5,
				retryDelay: 0
			}
		);
		
		expect(callCount).toBe(2);
		expect(patients).toEqual([
			{ patient_id: 'P3' }
		]);
	});
	
	it('does not retry 404 and throws instead', async function(){
		let callCount = 0;
		
		const fakeFetch = async function(url, init){
			callCount += 1;
			return makeResponse(404, {});
		};
		
		await expect(
			api.getPatients(
				fakeFetch,
				'http://127.0.0.1',
				'TEST_API_KEY',
				{
					limit: 5,
					retryDelay: 0
				}
			)	
		).rejects.toThrow(/404/);
		
		expect(callCount).toBe(1);
	});
});

describe('run', function(){
	it('throws when API_KEY is missing', async function(){
		await expect(
			api.run({
				apiKey: '',
				apiURL: 'http://127.0.0.1',
				fetchImpl: async () => makeResponse(200, { data: [] })
			})
		).rejects.toThrow(/API_KEY/);
	});
	
	it('throws when API_URL is missing', async function(){
		await expect(
			api.run({
				apiKey: 'TEST_API_KEY',
				apiURL: '',
				fetchImpl: async () => makeResponse(200, { data: [] })
			})
		).rejects.toThrow(/API_URL/);
	});
	
	it('fetches patients and returns process results', async function(){
		const fakeFetch = async function(url, init){
			return makeResponse(200, {
				pagination: { hasNext: false },
				data: [
					makePatients(),
					makePatients({
						patient_id: 'FEVER01',
						temperature: 101.5
					}),
					makePatients({
						patient_id: 'HIGHRISK01',
						age: 45,
						blood_pressure: '150/95'
					}),
					makePatients({
						patient_id: 'BADDATA01',
						age: null
					})
				]
			});
		};
		
		const result = await api.run({
			apiKey: 'TEST_API_KEY',
			apiURL: 'http://127.0.0.1',
			fetchImpl: fakeFetch,
			limit: 5,
			retryDelay: 0,
			rateLimitDelay: 0
		});
		
		expect(result.patients.length).toBe(4);
		expect(result.fever_patients).toEqual(['FEVER01']);
		expect(result.high_risk_patients).toEqual(['HIGHRISK01']);
		expect(result.data_quality_issues).toEqual(['BADDATA01']);
	});
	
});

describe('submitResults', function(){
	it('sends the x-api-key header and POST method', async function(){
		let capturedUrl = null;
		let capturedInit = null;
		
		const fakeFetch = async function(url, init){
			capturedUrl = url;
			capturedInit = init;
			
			return makeResponse(200, {
				success: true,
				message: "Assessment submitted",
				results: {}
			});
		};
		
		const results = {
			high_risk_patients: ["DEMO002", "DEMO031"],
			fever_patients: ["DEMO005", "DEMO021"],
			data_quality_issues: ["DEMO004", "DEMO007"]
		};
		
		await api.submitResults(
			fakeFetch,
			'http://127.0.0.1',
			'SECRET_KEY',
			results
		);
		
		expect(capturedInit.method).toBe('POST');
		expect(capturedInit.headers['x-api-key']).toBe('SECRET_KEY');
	});
});



