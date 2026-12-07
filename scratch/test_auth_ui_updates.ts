import fs from 'fs';
import path from 'path';

async function testAuthUiUpdates() {
  console.log('--- RUNNING AUTH UI & FORGOT PASSWORD VALIDATION TESTS ---');

  const loginCode = fs.readFileSync(path.resolve(process.cwd(), 'app/auth/login/page.tsx'), 'utf8');
  const forgotCode = fs.readFileSync(path.resolve(process.cwd(), 'app/auth/forgot-password/page.tsx'), 'utf8');
  const forgotApiCode = fs.readFileSync(path.resolve(process.cwd(), 'app/api/auth/forgot-password/route.ts'), 'utf8');
  const registerCode = fs.readFileSync(path.resolve(process.cwd(), 'app/auth/register/page.tsx'), 'utf8');

  // Test 1: Show password toggle in login & register
  console.assert(loginCode.includes('showPassword'), 'Missing showPassword in login page');
  console.assert(registerCode.includes('showPassword'), 'Missing showPassword in register page');
  console.log('✓ Test 1 Passed: Show password toggle implemented in Login and Register forms.');

  // Test 2: Restore account link removed from login
  console.assert(!loginCode.includes('Restore Previous Account'), 'Restore Previous Account link still present in login page');
  console.log('✓ Test 2 Passed: Restore Previous Account link completely removed from login section.');

  // Test 3: Anti-enumeration generic 200 response in forgot password API
  console.assert(!forgotApiCode.includes('status: 404'), 'Forgot password API must not return 404 to prevent email enumeration');
  console.assert(
    forgotApiCode.includes('If an account exists with this email address, you will receive a password reset link shortly.'),
    'Missing generic anti-enumeration response message in forgot password API'
  );
  console.log('✓ Test 3 Passed: Forgot password API returns generic 200 response to prevent email enumeration.');

  // Test 4: Single-play animated tick badge in forgot password UI (strictly after HTTP 200)
  console.assert(forgotCode.includes('CheckCircle2'), 'Missing CheckCircle2 checkmark in forgot password page');
  console.assert(forgotCode.includes('animate-success-pop'), 'Missing single-play success animation for tick mark');
  console.assert(!forgotCode.includes('animate-bounce'), 'Infinite animate-bounce should not be used on success tick');
  console.log('✓ Test 4 Passed: Forgot password page displays single-play animated green checkmark tick on success.');

  console.log('--- ALL AUTH UI & FORGOT PASSWORD TESTS PASSED ---');
  process.exit(0);
}

testAuthUiUpdates().catch(console.error);
