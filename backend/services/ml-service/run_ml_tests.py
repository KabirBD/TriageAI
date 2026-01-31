#!/usr/bin/env python3
"""
ML Triage API Test Runner
=========================
Comprehensive test suite for the triage prediction API.
Runs 40 test cases with rate limiting and detailed logging.

Usage:
    python run_ml_tests.py [--base-url URL] [--rate-limit N] [--output FILE]

Options:
    --base-url URL      API base URL (default: http://localhost:8002)
    --rate-limit N      Requests per minute (default: 15 for Gemini rate limit)
    --output FILE       Output file for results (default: test_results.json)
    --verbose           Print detailed output for each test
"""

import json
import time
import argparse
import requests
from datetime import datetime
from pathlib import Path
from typing import Any
from dataclasses import dataclass, field, asdict
from collections import defaultdict


@dataclass
class TestResult:
    """Individual test result"""
    test_id: str
    category: str
    description: str
    expected_esi: int | None
    expected_esi_range: list[int] | None
    expected_model: str | None
    expected_override: str | None
    actual_esi: int | None
    actual_model: str | None
    actual_confidence: float | None
    probabilities: dict[str, float] | None
    flags: list[str]
    override_applied: bool
    override_reason: str | None
    passed: bool
    failure_reason: str | None
    response_time_ms: float
    payload: dict
    full_response: dict | None
    error: str | None


@dataclass
class TestSummary:
    """Overall test summary"""
    total_tests: int = 0
    passed: int = 0
    failed: int = 0
    errors: int = 0
    pass_rate: float = 0.0
    avg_response_time_ms: float = 0.0
    by_category: dict = field(default_factory=dict)
    by_esi_level: dict = field(default_factory=dict)
    failed_tests: list = field(default_factory=list)
    error_tests: list = field(default_factory=list)


class MLTestRunner:
    """Test runner for ML triage API"""
    
    def __init__(self, base_url: str, rate_limit: int = 15, verbose: bool = False):
        self.base_url = base_url.rstrip('/')
        self.rate_limit = rate_limit
        self.delay = 60.0 / rate_limit  # seconds between requests
        self.verbose = verbose
        self.results: list[TestResult] = []
        self.session = requests.Session()
        
    def load_test_cases(self, file_path: str) -> list[dict]:
        """Load test cases from JSON file"""
        with open(file_path, 'r') as f:
            data = json.load(f)
        return data.get('test_cases', [])
    
    def run_single_test(self, test_case: dict) -> TestResult:
        """Run a single test case"""
        test_id = test_case['id']
        category = test_case['category']
        description = test_case['description']
        payload = test_case['payload']
        
        # Expected values
        expected_esi = test_case.get('expected_esi')
        expected_esi_range = test_case.get('expected_esi_range')
        expected_model = test_case.get('expected_model')
        expected_override = test_case.get('expected_override')
        
        # Initialize result
        result = TestResult(
            test_id=test_id,
            category=category,
            description=description,
            expected_esi=expected_esi,
            expected_esi_range=expected_esi_range,
            expected_model=expected_model,
            expected_override=expected_override,
            actual_esi=None,
            actual_model=None,
            actual_confidence=None,
            probabilities=None,
            flags=[],
            override_applied=False,
            override_reason=None,
            passed=False,
            failure_reason=None,
            response_time_ms=0,
            payload=payload,
            full_response=None,
            error=None
        )
        
        try:
            # Make API request
            start_time = time.time()
            response = self.session.post(
                f"{self.base_url}/triage",
                json=payload,
                timeout=60
            )
            elapsed_ms = (time.time() - start_time) * 1000
            result.response_time_ms = elapsed_ms
            
            if response.status_code != 200:
                result.error = f"HTTP {response.status_code}: {response.text}"
                return result
            
            data = response.json()
            result.full_response = data
            
            # Extract response data - handle nested response structure
            # The API returns data in model_output/resolved structure
            model_output = data.get('model_output', {})
            resolved = data.get('resolved', model_output)
            debug = data.get('debug', {})
            
            # ESI level can be in multiple places - check resolved first, then model_output
            result.actual_esi = resolved.get('final_class') or model_output.get('final_class') or model_output.get('pred_class')
            result.actual_confidence = resolved.get('model_confidence') or model_output.get('model_confidence') or resolved.get('pred_prob')
            result.actual_model = debug.get('model_used') or data.get('model', {}).get('model_used')
            
            # Get probabilities from debug or model section
            result.probabilities = debug.get('prediction_probabilities') or data.get('model', {}).get('rf_probabilities')
            
            # Flags and overrides
            result.flags = list(resolved.get('soft_flags', {}).keys()) if resolved.get('soft_flags') else []
            result.override_applied = resolved.get('clinical_override', False) or model_output.get('clinical_override', False)
            
            # Store override reason for validation
            result.override_reason = resolved.get('override_reason') or model_output.get('override_reason')
            
            # Evaluate pass/fail
            result.passed, result.failure_reason = self._evaluate_result(
                result, expected_esi, expected_esi_range, expected_model, expected_override
            )
            
        except requests.exceptions.Timeout:
            result.error = "Request timed out after 60 seconds"
        except requests.exceptions.ConnectionError as e:
            result.error = f"Connection error: {str(e)}"
        except Exception as e:
            result.error = f"Unexpected error: {str(e)}"
            
        return result
    
    def _evaluate_result(
        self,
        result: TestResult,
        expected_esi: int | None,
        expected_esi_range: list[int] | None,
        expected_model: str | None,
        expected_override: str | None
    ) -> tuple[bool, str | None]:
        """Evaluate if test passed"""
        
        if result.actual_esi is None:
            return False, "No ESI level returned"
        
        # Check ESI level
        if expected_esi is not None:
            # Allow ±1 tolerance for exact matches
            if abs(result.actual_esi - expected_esi) > 1:
                return False, f"ESI mismatch: expected {expected_esi}, got {result.actual_esi}"
        
        # Check ESI range
        if expected_esi_range is not None:
            min_esi, max_esi = min(expected_esi_range), max(expected_esi_range)
            # Allow ±1 tolerance on range bounds
            if result.actual_esi < min_esi - 1 or result.actual_esi > max_esi + 1:
                return False, f"ESI out of range: expected {expected_esi_range}, got {result.actual_esi}"
        
        # Check model selection
        if expected_model is not None:
            if result.actual_model and expected_model.lower() not in result.actual_model.lower():
                return False, f"Model mismatch: expected '{expected_model}', got '{result.actual_model}'"
        
        # Check override - if override expected, verify EITHER override was applied OR correct ESI was reached
        if expected_override is not None:
            override_reason = getattr(result, 'override_reason', None) or ''
            # Pass if: override was applied with correct type, OR model already predicts expected ESI
            if result.override_applied:
                # Override was applied - check it's the right type
                if expected_override.lower() not in override_reason.lower():
                    return False, f"Wrong override type: expected '{expected_override}', got '{override_reason}'"
            else:
                # Override not applied - only pass if model already predicts ESI 2 or lower
                # (since override tests expect escalation to ESI 2)
                if result.actual_esi > 2:
                    return False, f"Expected override '{expected_override}' was not applied and ESI={result.actual_esi}"
        
        return True, None
    
    def run_all_tests(self, test_cases: list[dict]) -> TestSummary:
        """Run all test cases with rate limiting"""
        print(f"\n{'='*60}")
        print(f"ML Triage API Test Suite")
        print(f"{'='*60}")
        print(f"Base URL: {self.base_url}")
        print(f"Rate limit: {self.rate_limit} requests/minute")
        print(f"Total tests: {len(test_cases)}")
        print(f"Started: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        print(f"{'='*60}\n")
        
        self.results = []
        total_time = 0
        
        for i, test_case in enumerate(test_cases, 1):
            test_id = test_case['id']
            category = test_case['category']
            
            print(f"[{i}/{len(test_cases)}] Running {test_id}...", end=" ", flush=True)
            
            result = self.run_single_test(test_case)
            self.results.append(result)
            total_time += result.response_time_ms
            
            # Print result
            if result.error:
                print(f"❌ ERROR - {result.error}")
            elif result.passed:
                print(f"✓ PASS (ESI: {result.actual_esi}, {result.response_time_ms:.0f}ms)")
            else:
                print(f"✗ FAIL - {result.failure_reason}")
            
            if self.verbose and result.full_response:
                print(f"    Response: {json.dumps(result.full_response, indent=2)}")
            
            # Rate limiting delay (except for last request)
            if i < len(test_cases):
                time.sleep(self.delay)
        
        # Generate summary
        summary = self._generate_summary()
        
        # Print summary
        self._print_summary(summary)
        
        return summary
    
    def _generate_summary(self) -> TestSummary:
        """Generate test summary"""
        summary = TestSummary()
        summary.total_tests = len(self.results)
        
        category_stats = defaultdict(lambda: {'passed': 0, 'failed': 0, 'errors': 0})
        esi_stats = defaultdict(lambda: {'passed': 0, 'failed': 0})
        response_times = []
        
        for result in self.results:
            if result.error:
                summary.errors += 1
                summary.error_tests.append(result.test_id)
                category_stats[result.category]['errors'] += 1
            elif result.passed:
                summary.passed += 1
                category_stats[result.category]['passed'] += 1
                if result.expected_esi:
                    esi_stats[result.expected_esi]['passed'] += 1
            else:
                summary.failed += 1
                summary.failed_tests.append({
                    'id': result.test_id,
                    'reason': result.failure_reason,
                    'expected': result.expected_esi or result.expected_esi_range,
                    'actual': result.actual_esi
                })
                category_stats[result.category]['failed'] += 1
                if result.expected_esi:
                    esi_stats[result.expected_esi]['failed'] += 1
            
            if result.response_time_ms > 0:
                response_times.append(result.response_time_ms)
        
        summary.pass_rate = (summary.passed / summary.total_tests * 100) if summary.total_tests > 0 else 0
        summary.avg_response_time_ms = sum(response_times) / len(response_times) if response_times else 0
        summary.by_category = dict(category_stats)
        summary.by_esi_level = dict(esi_stats)
        
        return summary
    
    def _print_summary(self, summary: TestSummary):
        """Print test summary"""
        print(f"\n{'='*60}")
        print("TEST SUMMARY")
        print(f"{'='*60}")
        print(f"Total: {summary.total_tests} | Passed: {summary.passed} | Failed: {summary.failed} | Errors: {summary.errors}")
        print(f"Pass Rate: {summary.pass_rate:.1f}%")
        print(f"Avg Response Time: {summary.avg_response_time_ms:.0f}ms")
        
        print(f"\n--- By Category ---")
        for category, stats in summary.by_category.items():
            total = stats['passed'] + stats['failed'] + stats['errors']
            pct = (stats['passed'] / total * 100) if total > 0 else 0
            print(f"  {category}: {stats['passed']}/{total} ({pct:.0f}%)")
        
        print(f"\n--- By ESI Level ---")
        for esi in sorted(summary.by_esi_level.keys()):
            stats = summary.by_esi_level[esi]
            total = stats['passed'] + stats['failed']
            pct = (stats['passed'] / total * 100) if total > 0 else 0
            print(f"  ESI {esi}: {stats['passed']}/{total} ({pct:.0f}%)")
        
        if summary.failed_tests:
            print(f"\n--- Failed Tests ---")
            for fail in summary.failed_tests:
                print(f"  {fail['id']}: {fail['reason']}")
        
        if summary.error_tests:
            print(f"\n--- Error Tests ---")
            for test_id in summary.error_tests:
                print(f"  {test_id}")
        
        print(f"\n{'='*60}")
        print(f"Completed: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        print(f"{'='*60}\n")
    
    def save_results(self, output_file: str, summary: TestSummary):
        """Save results to JSON file"""
        output = {
            'metadata': {
                'run_date': datetime.now().isoformat(),
                'base_url': self.base_url,
                'rate_limit': self.rate_limit
            },
            'summary': asdict(summary),
            'results': [asdict(r) for r in self.results]
        }
        
        with open(output_file, 'w') as f:
            json.dump(output, f, indent=2, default=str)
        
        print(f"Results saved to: {output_file}")


def main():
    parser = argparse.ArgumentParser(description='ML Triage API Test Runner')
    parser.add_argument('--base-url', default='http://localhost:8002',
                        help='API base URL (default: http://localhost:8002)')
    parser.add_argument('--rate-limit', type=int, default=15,
                        help='Requests per minute (default: 15)')
    parser.add_argument('--output', default='test_results.json',
                        help='Output file for results (default: test_results.json)')
    parser.add_argument('--verbose', '-v', action='store_true',
                        help='Print detailed output for each test')
    parser.add_argument('--test-file', default='test_cases.json',
                        help='Test cases file (default: test_cases.json)')
    
    args = parser.parse_args()
    
    # Initialize runner
    runner = MLTestRunner(
        base_url=args.base_url,
        rate_limit=args.rate_limit,
        verbose=args.verbose
    )
    
    # Load test cases
    test_file = Path(__file__).parent / args.test_file
    if not test_file.exists():
        print(f"Error: Test file not found: {test_file}")
        return 1
    
    test_cases = runner.load_test_cases(str(test_file))
    print(f"Loaded {len(test_cases)} test cases from {test_file}")
    
    # Run tests
    summary = runner.run_all_tests(test_cases)
    
    # Save results
    output_file = Path(__file__).parent / args.output
    runner.save_results(str(output_file), summary)
    
    # Return exit code based on results
    if summary.errors > 0:
        return 2  # Errors occurred
    elif summary.failed > 0:
        return 1  # Some tests failed
    return 0  # All passed


if __name__ == '__main__':
    exit(main())
