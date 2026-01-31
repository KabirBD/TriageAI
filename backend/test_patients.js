/**
 * Patient Triage Test Suite
 * Tests 20 patients across all ESI levels (1-5)
 * 
 * Run: node test_patients.js
 */

const API_BASE = 'http://127.0.0.1:3000/api';
const DELAY_MS = 50000; // 50 seconds between tests (safe for rate limit)

// ============ TEST CASES ============

const testCases = [
  // ===== ESI 1: Immediate life-threatening =====
  {
    id: 1,
    expectedESI: 1,
    type: 'no-vitals',
    description: 'Crushing chest pain, sweating, arm numbness',
    patient: {
      age: 58,
      gender: 'male',
      text: "I'm having crushing chest pain for the past 20 minutes. It's the worst pain I've ever felt, like an elephant sitting on my chest. I'm sweating a lot and my left arm feels numb and tingly. I feel like I might pass out.",
      vitals: {}
    }
  },
  {
    id: 6,
    expectedESI: 1,
    type: 'with-vitals',
    description: 'Severe trauma, unresponsive',
    patient: {
      age: 72,
      gender: 'male',
      text: "72 year old male found on the ground after a fall from ladder. He is barely responding, moaning. Visible head wound.",
      vitals: {
        heartRate: 140,
        systolicBp: 80,
        diastolicBp: 50,
        oxygenSaturation: 84,
        respiratoryRate: 28
      }
    }
  },
  {
    id: 11,
    expectedESI: 1,
    type: 'random',
    description: 'Unresponsive toddler',
    patient: {
      age: 3,
      gender: 'female',
      text: "My 3 year old daughter was playing and suddenly collapsed. She's not responding to me and her breathing looks weird and shallow. She was fine 5 minutes ago. Please help!",
      vitals: {}
    }
  },

  // ===== ESI 2: High-risk, severe pain, altered mental status =====
  {
    id: 2,
    expectedESI: 2,
    type: 'no-vitals',
    description: 'Thunderclap headache, meningitis signs',
    patient: {
      age: 45,
      gender: 'female',
      text: "I have the worst headache of my entire life. It came on suddenly about an hour ago. My neck is really stiff and the light is hurting my eyes. I feel nauseous and I'm having trouble thinking clearly.",
      vitals: {}
    }
  },
  {
    id: 7,
    expectedESI: 2,
    type: 'with-vitals',
    description: 'Diabetic with high fever, confused',
    patient: {
      age: 55,
      gender: 'female',
      text: "I'm diabetic and I've had a high fever for 2 days. My daughter says I'm not making sense when I talk. I feel very weak and confused. I can't remember what day it is.",
      vitals: {
        temperature: 104,
        heartRate: 110,
        systolicBp: 95,
        diastolicBp: 60,
        respiratoryRate: 22
      }
    }
  },
  {
    id: 12,
    expectedESI: 2,
    type: 'random',
    description: 'Stroke symptoms',
    patient: {
      age: 67,
      gender: 'male',
      text: "About 30 minutes ago I suddenly couldn't move my right arm and my speech got all slurred. My wife says my face looks droopy on one side. I have high blood pressure.",
      vitals: {
        systolicBp: 200,
        diastolicBp: 120,
        heartRate: 88
      }
    }
  },
  {
    id: 16,
    expectedESI: 2,
    type: 'edge-elderly',
    description: 'Elderly fall on blood thinners',
    patient: {
      age: 89,
      gender: 'female',
      text: "I fell at home this morning and I can't get up. My hip hurts terribly. I take Warfarin for my heart. I also hit my head but I didn't pass out. I've been on the floor for about an hour.",
      vitals: {
        heartRate: 88,
        systolicBp: 100,
        diastolicBp: 60
      }
    }
  },

  // ===== ESI 3: Stable, needs multiple resources =====
  {
    id: 3,
    expectedESI: 3,
    type: 'no-vitals',
    description: 'Abdominal pain with vomiting',
    patient: {
      age: 34,
      gender: 'male',
      text: "I've had stomach pain for 2 days now. It's in my lower right side and getting worse. I've been throwing up and can't keep any food or water down. The pain is maybe a 7 out of 10.",
      vitals: {}
    }
  },
  {
    id: 8,
    expectedESI: 3,
    type: 'with-vitals',
    description: 'Asthma attack, stable',
    patient: {
      age: 22,
      gender: 'male',
      text: "I'm having an asthma attack. I used my inhaler twice but I'm still wheezing and short of breath. I can talk in full sentences but it's hard. This has happened before but usually my inhaler helps.",
      vitals: {
        oxygenSaturation: 92,
        respiratoryRate: 24,
        heartRate: 95
      }
    }
  },
  {
    id: 13,
    expectedESI: 3,
    type: 'random',
    description: 'Deep laceration needing stitches',
    patient: {
      age: 40,
      gender: 'female',
      text: "I cut my arm pretty deeply while cooking about an hour ago. It's about 3 inches long and I can see some fat tissue. I've been holding pressure and the bleeding has mostly stopped. I think I need stitches.",
      vitals: {}
    }
  },
  {
    id: 17,
    expectedESI: 3,
    type: 'edge-pediatric',
    description: 'Child with ear infection',
    patient: {
      age: 8,
      gender: 'male',
      text: "My 8 year old son has been crying about his ear hurting for 2 days. He has a fever of 102. He keeps pulling at his right ear and couldn't sleep last night. He's had ear infections before.",
      vitals: {
        temperature: 102
      }
    }
  },
  {
    id: 19,
    expectedESI: 3,
    type: 'edge-comorbid',
    description: 'Chest discomfort with anxiety and GERD',
    patient: {
      age: 62,
      gender: 'female',
      text: "I have chest discomfort that comes and goes. I have a history of anxiety and GERD so I'm not sure if it's just that. But this feels a bit different. It's been going on for a few hours. I'm a bit worried.",
      vitals: {
        heartRate: 100,
        systolicBp: 150,
        diastolicBp: 95
      }
    }
  },

  // ===== ESI 4: Stable, needs one resource =====
  {
    id: 4,
    expectedESI: 4,
    type: 'no-vitals',
    description: 'Sore throat, mild fever',
    patient: {
      age: 28,
      gender: 'female',
      text: "I've had a sore throat for 3 days and a mild fever. My glands are a bit swollen. It hurts to swallow but I can still eat and drink. I think I might have strep throat and need a test.",
      vitals: {}
    }
  },
  {
    id: 9,
    expectedESI: 4,
    type: 'with-vitals',
    description: 'UTI symptoms, stable',
    patient: {
      age: 35,
      gender: 'female',
      text: "I've had burning when I urinate for the past 2 days. I have to go more frequently and there's some mild discomfort in my lower belly. No fever or back pain. I think it might be a UTI.",
      vitals: {
        temperature: 98.6,
        heartRate: 78,
        systolicBp: 120,
        diastolicBp: 80,
        respiratoryRate: 16,
        oxygenSaturation: 99
      }
    }
  },
  {
    id: 14,
    expectedESI: 4,
    type: 'random',
    description: 'Ankle sprain, can walk',
    patient: {
      age: 19,
      gender: 'male',
      text: "I twisted my ankle playing basketball about 2 hours ago. It's swollen and hurts when I walk but I can still put weight on it. I've been icing it. I just want to make sure it's not broken.",
      vitals: {}
    }
  },
  {
    id: 20,
    expectedESI: 4,
    type: 'edge-non-english-style',
    description: 'ESL-style description',
    patient: {
      age: 70,
      gender: 'female',
      text: "Stomach hurting bad, cannot sleep, many days now. Food makes worse. No blood, no fever. Just pain, here in middle. Sometimes burning feeling.",
      vitals: {}
    }
  },

  // ===== ESI 5: Stable, needs no resources =====
  {
    id: 5,
    expectedESI: 5,
    type: 'no-vitals',
    description: 'Medication refill request',
    patient: {
      age: 42,
      gender: 'male',
      text: "I ran out of my blood pressure medication and my pharmacy is closed. I feel fine, no symptoms. I just need a refill of my lisinopril to get me through until Monday.",
      vitals: {}
    }
  },
  {
    id: 10,
    expectedESI: 5,
    type: 'with-vitals',
    description: 'Routine checkup, feels fine',
    patient: {
      age: 50,
      gender: 'male',
      text: "I'm diabetic and I'm here for my routine checkup. I feel perfectly fine. No complaints. Blood sugars have been good. Just need my regular labs done.",
      vitals: {
        temperature: 98.4,
        heartRate: 72,
        systolicBp: 128,
        diastolicBp: 82,
        respiratoryRate: 14,
        oxygenSaturation: 98
      }
    }
  },
  {
    id: 15,
    expectedESI: 5,
    type: 'random',
    description: 'Splinter in finger',
    patient: {
      age: 25,
      gender: 'female',
      text: "I have a small splinter in my finger that I can't get out. It's been there for a day. It's not red or swollen, just a tiny bit sore. I tried tweezers but couldn't get it.",
      vitals: {}
    }
  },
  {
    id: 18,
    expectedESI: 2,
    type: 'edge-vague',
    description: 'Vague but concerning symptoms',
    patient: {
      age: 50,
      gender: 'male',
      text: "I just don't feel right. Something is off. I'm sweating and feel weak. Can't really explain it but I've never felt this way before. My wife made me come in.",
      vitals: {}
    }
  }
];

// Sort tests for round-robin execution by ESI
const sortedTests = [];
const esiGroups = { 1: [], 2: [], 3: [], 4: [], 5: [] };

testCases.forEach(tc => {
  esiGroups[tc.expectedESI].push(tc);
});

// Round-robin: take one from each ESI group at a time
const maxPerESI = Math.max(...Object.values(esiGroups).map(g => g.length));
for (let round = 0; round < maxPerESI; round++) {
  for (let esi = 1; esi <= 5; esi++) {
    if (esiGroups[esi][round]) {
      sortedTests.push(esiGroups[esi][round]);
    }
  }
}

// ============ TEST RUNNER ============

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function callExtractAPI(text) {
  try {
    const response = await fetch(`${API_BASE}/triage/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    return await response.json();
  } catch (error) {
    return { error: error.message };
  }
}

async function callTriageAPI(chiefComplaint, features) {
  try {
    const response = await fetch(`${API_BASE}/triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chiefComplaint, features })
    });
    return await response.json();
  } catch (error) {
    return { error: error.message };
  }
}

function formatVitals(vitals) {
  if (!vitals || Object.keys(vitals).length === 0) return 'None provided';
  const parts = [];
  if (vitals.heartRate) parts.push(`HR: ${vitals.heartRate}`);
  if (vitals.systolicBp) parts.push(`BP: ${vitals.systolicBp}/${vitals.diastolicBp || '?'}`);
  if (vitals.temperature) parts.push(`Temp: ${vitals.temperature}°F`);
  if (vitals.respiratoryRate) parts.push(`RR: ${vitals.respiratoryRate}`);
  if (vitals.oxygenSaturation) parts.push(`O2: ${vitals.oxygenSaturation}%`);
  return parts.join(', ') || 'None provided';
}

async function runTest(testCase, testNumber, total) {
  const { id, expectedESI, type, description, patient } = testCase;
  
  console.log('\n' + '='.repeat(80));
  console.log(`TEST ${testNumber}/${total} | ID: ${id} | Expected ESI: ${expectedESI} | Type: ${type}`);
  console.log('='.repeat(80));
  console.log(`Description: ${description}`);
  console.log(`Patient: ${patient.age}yo ${patient.gender}`);
  console.log(`Vitals: ${formatVitals(patient.vitals)}`);
  console.log(`Text: "${patient.text.substring(0, 100)}..."`);
  console.log('-'.repeat(40));

  // Step 1: Call extract API
  console.log('\n📤 Calling /extract API...');
  const extractResult = await callExtractAPI(patient.text);
  
  console.log('\n📥 LLM/Rule Extraction Result:');
  if (extractResult.error) {
    console.log(`  ❌ Error: ${extractResult.error}`);
  } else {
    // Extract API returns: extracted_features, demographics, debug
    console.log(`  Extracted Features: ${JSON.stringify(extractResult.extracted_features || {}, null, 2)}`);
    console.log(`  Demographics: ${JSON.stringify(extractResult.demographics || {}, null, 2)}`);
    console.log(`  Confidence: ${extractResult.extraction_confidence || 'N/A'}`);
    if (extractResult.debug) {
      console.log(`  Rule-based: ${JSON.stringify(extractResult.debug.rule_based_output || {}, null, 2)}`);
      console.log(`  LLM Output: ${JSON.stringify(extractResult.debug.llm_output_raw || {}, null, 2)}`);
    }
  }

  // Step 2: Build features for triage (merge extracted + provided vitals + demographics)
  const features = {
    ...extractResult.extracted_features,
    ...patient.vitals,
    age: patient.age,
    gender: patient.gender
  };

  // Step 3: Call triage API
  console.log('\n📤 Calling /triage API...');
  const triageResult = await callTriageAPI(patient.text, features);
  
  console.log('\n📥 Triage Result:');
  if (triageResult.error) {
    console.log(`  ❌ Error: ${triageResult.error}`);
  } else {
    // Triage API returns: triage object with esiLevel, confidence, softFlags, reasons, modelUsed
    const triage = triageResult.triage || {};
    console.log(`  ESI Level: ${triage.esiLevel}`);
    console.log(`  ESI Urgency: ${triage.esiUrgency}`);
    console.log(`  Confidence: ${((triage.confidence || 0) * 100).toFixed(1)}%`);
    console.log(`  Reasons: ${JSON.stringify(triage.reasons || [])}`);
    console.log(`  Soft Flags: ${JSON.stringify(triage.softFlags || {})}`);
    console.log(`  Model Used: ${triage.modelUsed}`);
    if (triageResult.probabilities) {
      console.log(`  Probabilities: ${JSON.stringify(triageResult.probabilities)}`);
    }
  }

  // Step 4: Evaluate result
  const triage = triageResult.triage || {};
  const actualESI = triage.esiLevel;
  const exactMatch = actualESI === expectedESI;
  const closeMatch = actualESI !== undefined && Math.abs(actualESI - expectedESI) <= 1;
  
  console.log('\n📊 EVALUATION:');
  console.log(`  Expected ESI: ${expectedESI}`);
  console.log(`  Actual ESI:   ${actualESI}`);
  
  if (exactMatch) {
    console.log(`  ✅ EXACT MATCH`);
  } else if (closeMatch) {
    console.log(`  🟡 CLOSE (within ±1)`);
  } else {
    console.log(`  ❌ MISMATCH (off by ${Math.abs(actualESI - expectedESI)})`);
  }

  return {
    id,
    expectedESI,
    actualESI,
    exactMatch,
    closeMatch,
    type,
    description,
    extractResult,
    triageResult
  };
}

async function runAllTests() {
  console.log('\n' + '#'.repeat(80));
  console.log('# PATIENT TRIAGE TEST SUITE');
  console.log('# Total Tests: ' + sortedTests.length);
  console.log('# Delay Between Tests: ' + (DELAY_MS / 1000) + ' seconds');
  console.log('# Execution Order: Round-robin by ESI (1→2→3→4→5, repeat)');
  console.log('#'.repeat(80));

  const results = [];
  const startTime = Date.now();

  for (let i = 0; i < sortedTests.length; i++) {
    const result = await runTest(sortedTests[i], i + 1, sortedTests.length);
    results.push(result);

    // Delay before next test (except for last one)
    if (i < sortedTests.length - 1) {
      console.log(`\n⏳ Waiting ${DELAY_MS / 1000} seconds before next test...`);
      await sleep(DELAY_MS);
    }
  }

  // ============ SUMMARY REPORT ============
  const endTime = Date.now();
  const duration = ((endTime - startTime) / 1000 / 60).toFixed(1);

  console.log('\n\n' + '#'.repeat(80));
  console.log('# FINAL SUMMARY REPORT');
  console.log('#'.repeat(80));

  // Overall stats
  const exactMatches = results.filter(r => r.exactMatch).length;
  const closeMatches = results.filter(r => r.closeMatch).length;
  const mismatches = results.filter(r => !r.closeMatch).length;

  console.log(`\n📈 OVERALL ACCURACY:`);
  console.log(`  Exact Matches: ${exactMatches}/${results.length} (${(exactMatches/results.length*100).toFixed(1)}%)`);
  console.log(`  Close Matches (±1): ${closeMatches}/${results.length} (${(closeMatches/results.length*100).toFixed(1)}%)`);
  console.log(`  Mismatches: ${mismatches}/${results.length}`);
  console.log(`  Total Duration: ${duration} minutes`);

  // By ESI level
  console.log(`\n📊 ACCURACY BY ESI LEVEL:`);
  for (let esi = 1; esi <= 5; esi++) {
    const esiResults = results.filter(r => r.expectedESI === esi);
    const esiExact = esiResults.filter(r => r.exactMatch).length;
    const esiClose = esiResults.filter(r => r.closeMatch).length;
    console.log(`  ESI ${esi}: ${esiExact}/${esiResults.length} exact, ${esiClose}/${esiResults.length} close`);
  }

  // By test type
  console.log(`\n📊 ACCURACY BY TEST TYPE:`);
  const types = [...new Set(results.map(r => r.type))];
  for (const type of types) {
    const typeResults = results.filter(r => r.type === type);
    const typeExact = typeResults.filter(r => r.exactMatch).length;
    console.log(`  ${type}: ${typeExact}/${typeResults.length} exact`);
  }

  // Problem cases
  const problems = results.filter(r => !r.closeMatch);
  if (problems.length > 0) {
    console.log(`\n❌ PROBLEM CASES (off by more than 1):`);
    problems.forEach(p => {
      console.log(`  - Test ${p.id}: Expected ESI ${p.expectedESI}, Got ${p.actualESI} (${p.description})`);
    });
  }

  // Detailed results table
  console.log(`\n📋 DETAILED RESULTS TABLE:`);
  console.log('-'.repeat(90));
  console.log('| ID | Expected | Actual | Match | Type           | Description                      |');
  console.log('-'.repeat(90));
  results.forEach(r => {
    const matchIcon = r.exactMatch ? '✅' : (r.closeMatch ? '🟡' : '❌');
    console.log(`| ${String(r.id).padEnd(2)} | ${String(r.expectedESI).padEnd(8)} | ${String(r.actualESI).padEnd(6)} | ${matchIcon}    | ${r.type.padEnd(14)} | ${r.description.substring(0, 32).padEnd(32)} |`);
  });
  console.log('-'.repeat(90));

  // Save results to file
  const fs = require('fs');
  const outputPath = './test_results.json';
  fs.writeFileSync(outputPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    duration: `${duration} minutes`,
    summary: {
      total: results.length,
      exactMatches,
      closeMatches,
      mismatches,
      exactMatchRate: (exactMatches / results.length * 100).toFixed(1) + '%',
      closeMatchRate: (closeMatches / results.length * 100).toFixed(1) + '%'
    },
    results: results.map(r => ({
      id: r.id,
      expectedESI: r.expectedESI,
      actualESI: r.actualESI,
      exactMatch: r.exactMatch,
      closeMatch: r.closeMatch,
      type: r.type,
      description: r.description,
      extractResult: r.extractResult,
      triageResult: r.triageResult
    }))
  }, null, 2));
  console.log(`\n💾 Full results saved to: ${outputPath}`);

  console.log('\n' + '#'.repeat(80));
  console.log('# TEST SUITE COMPLETE');
  console.log('#'.repeat(80));
}

// Run the tests
runAllTests().catch(console.error);
