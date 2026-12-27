const api = require('../api.cjs');

describe('inRange', function(){
	it('returns true for values inside the range', function(){
		expect(api.inRange(50, 40, 65)).toBe(true);
	});
	it('returns true for the minimum boundary', function () {
		expect(api.inRange(40, 40, 65)).toBe(true);
	});

	it('returns true for the maximum boundary', function () {
		expect(api.inRange(65, 40, 65)).toBe(true);
	});

	it('returns false for values below the range', function () {
		expect(api.inRange(39, 40, 65)).toBe(false);
	});

	it('returns false for values above the range', function () {
		expect(api.inRange(66, 40, 65)).toBe(false);
	});
});

describe('badData', function(){
	it('returns true when a property is missing', function(){
		expect(api.badData({}, 'age')).toBe(true);
	});
	it('returns true when a value is undefined', function () {
		expect(api.badData({ age: undefined }, 'age')).toBe(true);
	});

	it('returns true when a value is null', function () {
		expect(api.badData({ age: null }, 'age')).toBe(true);
	});

	it('returns true when a value is an empty string', function () {
		expect(api.badData({ age: '' }, 'age')).toBe(true);
	});

	it('returns false when a valid number exists', function () {
		expect(api.badData({ age: 45 }, 'age')).toBe(false);
	});
	
	const patient = makePatients();
	
	for(var e in patient){
		it('returns false for the '+ e +' element of this test patient', function(){
			expect(api.badData({[e]: patient[e]}, e)).toBe(false);
		});
	}
	//*/
	
});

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

describe('processPatients', function(){
	it('marks a patient as high risk when risk score is 4 or greater', function(){
		const patient = makePatients({
			patient_id: 'HIGHRISK01',
			age: 45,
			blood_pressure: '150/95'
		});
		
		const result = api.processPatients([patient]);
		
		expect(result.high_risk_patients).toEqual(['HIGHRISK01']);
		expect(result.fever_patients).toEqual([]);
		expect(result.data_quality_issues).toEqual([]);
	});
	it('does not mark a patient as high risk when risk score is below 4', function(){
		const patient = makePatients({
			patient_id: 'NORMAL01',
			age: 30,
			blood_pressure: '110/70'
		});
		
		const result = api.processPatients([patient]);
		
		expect(result.high_risk_patients).toEqual([]);
		expect(result.fever_patients).toEqual([]);
		expect(result.data_quality_issues).toEqual([]);
	});
	
	it('marks patients with fever as fever patients', function(){
		const patient = makePatients({
			patient_id: 'FEVER01',
			age: 30,
			blood_pressure: '110/70',
			temperature: 101.5
		});
		
		const result = api.processPatients([patient]);
		
		expect(result.high_risk_patients).toEqual([]);
		expect(result.fever_patients).toEqual(['FEVER01']);
		expect(result.data_quality_issues).toEqual([]);
	});
	it('marks very high temperature as fever patient', function(){
		const patient = makePatients({
			patient_id: 'FEVER02',
			age: 30,
			blood_pressure: '110/70',
			temperature: 103.5
		});
		
		const result = api.processPatients([patient]);
		
		expect(result.high_risk_patients).toEqual([]);
		expect(result.fever_patients).toEqual(['FEVER02']);
		expect(result.data_quality_issues).toEqual([]);
	});
	
	it('marks missing blood pressure as a data quality issue', function(){
		const patient = makePatients({
			patient_id: 'MISSINGBP',
			blood_pressure: null
		});
		
		const result = api.processPatients([patient]);
		
		expect(result.high_risk_patients).toEqual([]);
		expect(result.fever_patients).toEqual([]);
		expect(result.data_quality_issues).toEqual(['MISSINGBP']);
	});
	it('marks invalid blood pressure format as data quality issue', function(){
		const patient = makePatients({
			patient_id: 'BADBP',
			blood_pressure: 'invalid bp format'
		});
		
		const result = api.processPatients([patient]);
		
		expect(result.high_risk_patients).toEqual([]);
		expect(result.fever_patients).toEqual([]);
		expect(result.data_quality_issues).toEqual(['BADBP']);
	});
	
	it('marks incomplete blood pressure as data quality issue', function(){
		const patient = makePatients({
			patient_id: 'INCOMPLETEBP',
			blood_pressure: '150/'
		});
		
		const result = api.processPatients([patient]);
		
		expect(result.high_risk_patients).toEqual([]);
		expect(result.fever_patients).toEqual([]);
		expect(result.data_quality_issues).toEqual(['INCOMPLETEBP']);
	});
	
	it('marks non-numeric age as data quality issue', function(){
		const patient = makePatients({
			patient_id: 'BADAGE',
			age: 'fifty-three'
		});
		
		const result = api.processPatients([patient]);
		
		expect(result.high_risk_patients).toEqual([]);
		expect(result.fever_patients).toEqual([]);
		expect(result.data_quality_issues).toEqual(['BADAGE']);
	});
	
	it('marks invalid temperature as data quality issue', function(){
		const patient = makePatients({
			patient_id: 'BADTEMP',
			age: 'TEMPERROR'
		});
		
		const result = api.processPatients([patient]);
		
		expect(result.high_risk_patients).toEqual([]);
		expect(result.fever_patients).toEqual([]);
		expect(result.data_quality_issues).toEqual(['BADTEMP']);
	});
	
});


