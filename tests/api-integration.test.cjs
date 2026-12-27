'use strict';

const http = require('http');
const api = require('../api.cjs');

function makePatients(id, overrides = {}){
	return {
		patient_id: id,
		name: 'Test Patient'+ id,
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

describe('integration', function(){
	let server;
	let apiUrl;
	
	beforeAll(async function(){
		server = http.createServer(function(req, res){
			const url = new URL(req.url, 'http://127.0.0.1');
			
			if(url.pathname !== '/patients' && url.pathname !== '/submit-assessment'){
				res.writeHead(404);
				res.end();
				return;
			}
			
			if(url.pathname === '/patients'){
				const page = Number(url.searchParams.get('page'));
				const limit = Number(url.searchParams.get('limit'));
				
				let body;
				
				if(page === 1){
					body = {
						pagination: { hasNext: true },
						data: [
							makePatients('LOCAL_P1'),
							makePatients('LOCAL_P2')
						]
					};
				}
				else if(page === 2) {
					body = {
						pagination: { hasNext: false },
						data: [
							makePatients('LOCAL_P3', {
								temperature: 101.5
							})
						]
					};
				}
				else {
					res.writeHead(404);
					res.end();
					return;
				}
				
				res.writeHead(200, { 'Content-Type': 'application/json' });
				res.end(JSON.stringify(body));
			}
			else if(url.pathname === '/submit-assessment'){
				let body = {
					success: true,
					message: "Assessment submitted",
					results: {
						score: 90,
						status: "PASS"
					}
				};
				
				res.writeHead(200, { 'Content-Type': 'application/json' });
				res.end(JSON.stringify(body));
			}
			
		});
		
		await new Promise(function(resolve){
			server.listen(0, '127.0.0.1', resolve);
		});
		
		const address = server.address();
		apiUrl = `http://${address.address}:${address.port}`;
	});
	
	afterAll(async function(){
		await server.close();
	});
	
	it('fetches paginated patients from a local HTTP server', async function(){
		const patients = await api.getPatients(
			globalThis.fetch,
			apiUrl,
			'LOCAL_TEST_KEY',
			{
				limit: 2,
				retryDelay: 0,
				rateLimitDelay: 0
			}
		);
		
		expect(patients.map(patients => patients.patient_id)).toEqual([
			'LOCAL_P1',
			'LOCAL_P2',
			'LOCAL_P3'
		]);
	});
	
	it('processes locally fetched patients', async function(){
		const result = await api.run({
			apiKey: 'LOCAL_TEST_KEY',
			apiURL: apiUrl,
			fetchImpl: globalThis.fetch,
			limit: 2,
			retryDelay: 0,
			rateLimitDelay: 0
		});
		
		expect(result.patients.length).toBe(3);
		expect(result.high_risk_patients).toEqual([]);
		expect(result.fever_patients).toEqual(['LOCAL_P3']);
		expect(result.data_quality_issues).toEqual([]);
	});
	
	it('retries after a local 429 response', async function(){
		let retryServer;
		let requestCount = 0;
		
		retryServer = http.createServer(function(req, res){
			requestCount += 1;
			
			if(requestCount === 1){
				res.writeHead(429);
				res.end();
				return;
			}
			
			res.writeHead(200,{ 'Content-Type': 'application/json' });
			res.end(
				JSON.stringify({
					pagination: { hasNext: false },
					data: [ makePatients('RETRY_P1') ]
				})
			);
		});
		
		await new Promise(function(resolve){
			retryServer.listen(0, '127.0.0.1', resolve);
		});
		
		const address = retryServer.address();
		const retryUrl = `http://${address.address}:${address.port}`;
		
		const patients = await api.getPatients(
			globalThis.fetch,
			retryUrl,
			'LOCAL_TEST_KEY',
			{
				limit: 5,
				retryDelay: 0,
				rateLimitDelay: 0
			}
		);
		
		expect(requestCount).toBe(2);
		expect(patients.map(patient => patient.patient_id)).toEqual([
			'RETRY_P1'
		]);
		
		await retryServer.close();
	});
	
	it('fetches results from a local HTTP server', async function(){
		const patientResults = {
			high_risk_patients: ["DEMO002", "DEMO031"],
			fever_patients: ["DEMO005", "DEMO021"],
			data_quality_issues: ["DEMO004", "DEMO007"]
		};
		
		const results = await api.submitResults(
			globalThis.fetch,
			apiUrl,
			'LOCAL_TEST_KEY',
			patientResults
		);
		
		console.log(results);
		
		expect(results.success).toEqual(true);
	});
	
	
	
	
	
	
});