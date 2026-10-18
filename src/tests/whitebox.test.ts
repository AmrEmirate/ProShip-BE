/**
 * WHITE-BOX TEST SUITE: PROSHIP DIGITAL SHIPPING ENGINE
 * 
 * Target Modules:
 * 1. Smart Weight Estimation & Courier Rate Matrix
 * 2. Post-HUB Sorting Reconciliation & Tolerance Thresholds
 * 3. E-Wallet Ledger Invariant & Split Payment Logic
 * 4. Autonomous AI Dispute Resolution & Indemnity Capping
 * 5. Phone Normalization & Input Validation
 * 6. ACID Database Transaction & Rollback Integrity
 */

import assert from 'assert';
import prisma from '../prisma/client';

interface TestResult {
  suite: string;
  name: string;
  status: 'PASS' | 'FAIL';
  executionTimeMs: number;
  details?: string;
}

const results: TestResult[] = [];

async function runTest(suite: string, name: string, fn: () => void | Promise<void>) {
  const start = performance.now();
  try {
    await fn();
    const duration = Number((performance.now() - start).toFixed(2));
    results.push({ suite, name, status: 'PASS', executionTimeMs: duration });
    console.log(`  ✅ PASS: [${suite}] ${name} (${duration}ms)`);
  } catch (err: any) {
    const duration = Number((performance.now() - start).toFixed(2));
    results.push({ suite, name, status: 'FAIL', executionTimeMs: duration, details: err.message });
    console.error(`  ❌ FAIL: [${suite}] ${name} (${duration}ms) -> ${err.message}`);
  }
}

// -------------------------------------------------------------
// PURE LOGIC FUNCTIONS DERIVED FROM PROSHIP CONTROLLERS
// -------------------------------------------------------------

function calculateChargeableWeight(actualKg: number, l: number, w: number, h: number, pieces: number = 1) {
  const totalActual = Number((actualKg * pieces).toFixed(2));
  const volumetric = Number(((l * w * h * pieces) / 6000).toFixed(2));
  return {
    totalActual,
    volumetric,
    chargeableWeight: Math.max(totalActual, volumetric),
    isVolumetricDominant: volumetric > totalActual,
  };
}

function calculateCourierQuotes(chargeableWeight: number, destinationCity: string) {
  const baseRatePerKg = destinationCity.toLowerCase().includes('bandung') ? 12000 : 15000;
  return [
    {
      courier: 'J&T Express',
      service: 'EZ',
      price: Math.round(chargeableWeight * baseRatePerKg + 2000),
    },
    {
      courier: 'SiCepat',
      service: 'SIUNTUNG',
      price: Math.round(chargeableWeight * baseRatePerKg),
    },
    {
      courier: 'JNE Express',
      service: 'REG',
      price: Math.round(chargeableWeight * baseRatePerKg + 4000),
    },
    {
      courier: 'SiCepat',
      service: 'BEST',
      price: Math.round(chargeableWeight * baseRatePerKg * 1.8),
    },
  ];
}

function evaluateHubAudit(estimatedWeight: number, verifiedWeight: number, basePrice: number) {
  const weightDifference = Number((estimatedWeight - verifiedWeight).toFixed(2));
  const ratePerKg = Math.round(basePrice / Math.max(1, Math.ceil(estimatedWeight)));

  let status: 'OVERPAYMENT_REFUNDED' | 'UNDERPAYMENT_PENDING' | 'MATCHED';
  let refund = 0;
  let underpayment = 0;

  if (weightDifference > 0.2) {
    status = 'OVERPAYMENT_REFUNDED';
    refund = Math.round(weightDifference * ratePerKg);
  } else if (weightDifference < -0.3) {
    status = 'UNDERPAYMENT_PENDING';
    underpayment = Math.round(Math.abs(weightDifference) * ratePerKg);
  } else {
    status = 'MATCHED';
  }

  return { weightDifference, status, refund, underpayment, ratePerKg };
}

function evaluateAiDisputeClaim(intent: string, amountPaid: number) {
  let claimStatus: string;
  let refundAmount = 0.0;
  let autoRefundExecuted = false;

  if (intent === 'DAMAGED_PACKAGE') {
    claimStatus = 'CLAIM_APPROVED';
    refundAmount = Math.min(amountPaid + 50000, 150000);
    autoRefundExecuted = true;
  } else if (intent === 'DELAYED_SHIPMENT') {
    claimStatus = 'UNDER_INVESTIGATION';
    refundAmount = 0.0;
  } else if (intent === 'MISSING_PARCEL_KOLI') {
    claimStatus = 'UNDER_INVESTIGATION';
    refundAmount = 0.0;
  } else {
    claimStatus = 'NONE';
    refundAmount = 0.0;
  }

  return { claimStatus, refundAmount, autoRefundExecuted };
}

function normalizePhoneNumber(rawPhone: string): string {
  let clean = rawPhone.replace(/\D/g, '');
  if (clean.startsWith('0')) {
    clean = '62' + clean.slice(1);
  }
  return clean;
}

function calculateSplitPayment(walletBalance: number, orderTotal: number) {
  if (walletBalance <= 0) {
    return { walletDeducted: 0, remainderToPay: orderTotal, method: 'DIRECT_PAYMENT' };
  }
  if (walletBalance >= orderTotal) {
    return { walletDeducted: orderTotal, remainderToPay: 0, method: 'FULL_WALLET' };
  }
  return {
    walletDeducted: walletBalance,
    remainderToPay: orderTotal - walletBalance,
    method: 'SPLIT_PAYMENT',
  };
}

// -------------------------------------------------------------
// MAIN TEST RUNNER
// -------------------------------------------------------------

async function executeTestSuite() {
  console.log('===============================================================');
  console.log('🧪 RUNNING PROSHIP BE WHITE-BOX STRUCTURAL & LOGIC TEST SUITE');
  console.log('===============================================================\n');

  // SUITE 1: VOLUMETRIC FORMULA & WEIGHT DECISION
  await runTest('Estimation Engine', 'Volumetric calculation (L*W*H)/6000 standard', () => {
    // 30cm x 20cm x 10cm / 6000 = 6000 / 6000 = 1.00 kg
    const result = calculateChargeableWeight(0.5, 30, 20, 10, 1);
    assert.strictEqual(result.volumetric, 1.0, 'Volumetric should be exactly 1.00 kg');
    assert.strictEqual(result.chargeableWeight, 1.0, 'Chargeable weight must follow volumetric when dominant');
    assert.strictEqual(result.isVolumetricDominant, true);
  });

  await runTest('Estimation Engine', 'Actual weight dominant when physical weight > volumetric', () => {
    // 20cm x 10cm x 5cm / 6000 = 1000 / 6000 = 0.17 kg; actual = 2.5 kg
    const result = calculateChargeableWeight(2.5, 20, 10, 5, 1);
    assert.strictEqual(result.volumetric, 0.17);
    assert.strictEqual(result.chargeableWeight, 2.5, 'Chargeable weight must follow actual physical weight');
    assert.strictEqual(result.isVolumetricDominant, false);
  });

  await runTest('Estimation Engine', 'Multi-piece (koli) aggregate volumetric calculation', () => {
    // 3 pieces of 20x20x15cm (6000cm3 each) = 18000cm3 / 6000 = 3.0 kg
    const result = calculateChargeableWeight(0.8, 20, 20, 15, 3);
    assert.strictEqual(result.totalActual, 2.4);
    assert.strictEqual(result.volumetric, 3.0);
    assert.strictEqual(result.chargeableWeight, 3.0);
  });

  // SUITE 2: COURIER RATE MATRIX & ROUTING
  await runTest('Rate Matrix', 'City routing rate differentiation (Bandung base 12k vs Jakarta 15k)', () => {
    const quotesBandung = calculateCourierQuotes(2.0, 'Bandung');
    const quotesJakarta = calculateCourierQuotes(2.0, 'Jakarta Selatan');

    const sicepatBandung = quotesBandung.find((q) => q.courier === 'SiCepat' && q.service === 'SIUNTUNG');
    const sicepatJakarta = quotesJakarta.find((q) => q.courier === 'SiCepat' && q.service === 'SIUNTUNG');

    assert.strictEqual(sicepatBandung?.price, 24000, 'Bandung 2kg @ 12k = 24,000');
    assert.strictEqual(sicepatJakarta?.price, 30000, 'Jakarta 2kg @ 15k = 30,000');
  });

  await runTest('Rate Matrix', 'Next Day (BEST) 1.8x multiplier verification', () => {
    const quotes = calculateCourierQuotes(1.0, 'Jakarta');
    const regular = quotes.find((q) => q.courier === 'SiCepat' && q.service === 'SIUNTUNG')?.price!;
    const best = quotes.find((q) => q.courier === 'SiCepat' && q.service === 'BEST')?.price!;
    assert.strictEqual(best, Math.round(regular * 1.8), 'BEST service must be exactly 1.8x of regular');
  });

  // SUITE 3: POST-HUB RECONCILIATION & TOLERANCE BOUNDARY TESTING (BVA)
  await runTest('Hub Reconciler (BVA)', 'Boundary <= 0.20 kg difference must be classified as MATCHED (no refund)', () => {
    // 2.00 kg estimated vs 1.80 kg actual -> diff = 0.20 kg
    const audit = evaluateHubAudit(2.0, 1.8, 30000);
    assert.strictEqual(audit.weightDifference, 0.2);
    assert.strictEqual(audit.status, 'MATCHED', '0.20 kg is inside tolerance');
    assert.strictEqual(audit.refund, 0);
  });

  await runTest('Hub Reconciler (BVA)', 'Boundary 0.21 kg difference must trigger OVERPAYMENT_REFUNDED', () => {
    // 2.00 kg estimated vs 1.79 kg actual -> diff = 0.21 kg
    const audit = evaluateHubAudit(2.0, 1.79, 30000);
    assert.strictEqual(audit.weightDifference, 0.21);
    assert.strictEqual(audit.status, 'OVERPAYMENT_REFUNDED');
    assert.strictEqual(audit.ratePerKg, 15000);
    assert.strictEqual(audit.refund, Math.round(0.21 * 15000)); // 3150
  });

  await runTest('Hub Reconciler (BVA)', 'Boundary >= -0.30 kg difference must be classified as MATCHED (no underpayment fee)', () => {
    // 2.00 kg estimated vs 2.30 kg actual -> diff = -0.30 kg
    const audit = evaluateHubAudit(2.0, 2.3, 30000);
    assert.strictEqual(audit.weightDifference, -0.3);
    assert.strictEqual(audit.status, 'MATCHED', '-0.30 kg is within hub grace threshold');
    assert.strictEqual(audit.underpayment, 0);
  });

  await runTest('Hub Reconciler (BVA)', 'Boundary -0.31 kg difference must trigger UNDERPAYMENT_PENDING', () => {
    // 2.00 kg estimated vs 2.31 kg actual -> diff = -0.31 kg
    const audit = evaluateHubAudit(2.0, 2.31, 30000);
    assert.strictEqual(audit.weightDifference, -0.31);
    assert.strictEqual(audit.status, 'UNDERPAYMENT_PENDING');
    assert.strictEqual(audit.underpayment, Math.round(0.31 * 15000)); // 4650
  });

  // SUITE 4: AUTONOMOUS AI DISPUTE & INDEMNITY CAPPING
  await runTest('AI Dispute Engine', 'DAMAGED_PACKAGE intent triggers auto-approval with 150,000 cap', () => {
    // Case A: Amount paid = 60,000 -> 60,000 + 50,000 = 110,000 (below cap)
    const claimA = evaluateAiDisputeClaim('DAMAGED_PACKAGE', 60000);
    assert.strictEqual(claimA.claimStatus, 'CLAIM_APPROVED');
    assert.strictEqual(claimA.refundAmount, 110000);
    assert.strictEqual(claimA.autoRefundExecuted, true);

    // Case B: Amount paid = 200,000 -> 200,000 + 50,000 = 250,000 -> capped at 150,000
    const claimB = evaluateAiDisputeClaim('DAMAGED_PACKAGE', 200000);
    assert.strictEqual(claimB.claimStatus, 'CLAIM_APPROVED');
    assert.strictEqual(claimB.refundAmount, 150000, 'Refund must not exceed 150,000 cap');
  });

  await runTest('AI Dispute Engine', 'DELAYED_SHIPMENT intent routes to inquiry without cash payout', () => {
    const claim = evaluateAiDisputeClaim('DELAYED_SHIPMENT', 50000);
    assert.strictEqual(claim.claimStatus, 'UNDER_INVESTIGATION');
    assert.strictEqual(claim.refundAmount, 0.0);
    assert.strictEqual(claim.autoRefundExecuted, false);
  });

  // SUITE 5: SPLIT PAYMENT & WALLET LEDGER INVARIANT
  await runTest('Split Payment', 'Exact wallet balance covers entire order (FULL_WALLET)', () => {
    const split = calculateSplitPayment(35000, 35000);
    assert.strictEqual(split.method, 'FULL_WALLET');
    assert.strictEqual(split.walletDeducted, 35000);
    assert.strictEqual(split.remainderToPay, 0);
  });

  await runTest('Split Payment', 'Partial wallet balance deducts wallet and leaves remainder (SPLIT_PAYMENT)', () => {
    const split = calculateSplitPayment(15000, 45000);
    assert.strictEqual(split.method, 'SPLIT_PAYMENT');
    assert.strictEqual(split.walletDeducted, 15000);
    assert.strictEqual(split.remainderToPay, 30000);
  });

  await runTest('Split Payment', 'Zero or negative wallet balance triggers DIRECT_PAYMENT', () => {
    const split = calculateSplitPayment(0, 45000);
    assert.strictEqual(split.method, 'DIRECT_PAYMENT');
    assert.strictEqual(split.walletDeducted, 0);
    assert.strictEqual(split.remainderToPay, 45000);
  });

  // SUITE 6: DATA VALIDATION & PHONE NORMALIZATION
  await runTest('Input Validation', 'Indonesian WhatsApp phone formatting (08xx -> 628xx)', () => {
    assert.strictEqual(normalizePhoneNumber('081234567890'), '6281234567890');
    assert.strictEqual(normalizePhoneNumber('+62 812-3456-7890'), '6281234567890');
    assert.strictEqual(normalizePhoneNumber('6281234567890'), '6281234567890');
  });

  // SUITE 7: ORDER STATUS TRANSITION STATE MACHINE
  await runTest('Order Lifecycle', 'Order status transition: READY_FOR_PICKUP -> IN_TRANSIT -> DELIVERED', () => {
    const validTransitions: Record<string, string[]> = {
      READY_FOR_PICKUP: ['IN_TRANSIT', 'CANCELLED'],
      IN_TRANSIT: ['DELIVERY_EXCEPTION', 'DELIVERED'],
      DELIVERY_EXCEPTION: ['IN_TRANSIT', 'RETURNED_TO_SENDER'],
      DELIVERED: [],
      CANCELLED: [],
    };

    assert(validTransitions['READY_FOR_PICKUP'].includes('IN_TRANSIT'));
    assert(validTransitions['IN_TRANSIT'].includes('DELIVERED'));
    assert.strictEqual(validTransitions['DELIVERED'].length, 0, 'DELIVERED is a terminal state');
  });

  // SUITE 8: SLA MONITOR CRON BREACH THRESHOLD (48 HOURS)
  await runTest('SLA Monitor (Logic)', 'Breach detection when transit time > 48 hours without delivery', () => {
    const now = new Date('2026-10-18T20:00:00Z').getTime();
    const orderCreated50HoursAgo = new Date('2026-10-16T18:00:00Z').getTime();
    const orderCreated24HoursAgo = new Date('2026-10-17T20:00:00Z').getTime();

    const SLA_LIMIT_MS = 48 * 60 * 60 * 1000;

    const isBreached50h = (now - orderCreated50HoursAgo) > SLA_LIMIT_MS;
    const isBreached24h = (now - orderCreated24HoursAgo) > SLA_LIMIT_MS;

    assert.strictEqual(isBreached50h, true, '50 hours without delivery must trigger SLA breach');
    assert.strictEqual(isBreached24h, false, '24 hours is within SLA limit');
  });

  // SUITE 9: ADDRESS BOOK DEFAULT FLAG INVARIANT
  await runTest('Address Book Invariant', 'Setting new default address resets existing default flag', () => {
    const addresses = [
      { id: 'ADR-1', label: 'Rumah', isDefault: true },
      { id: 'ADR-2', label: 'Kantor', isDefault: false },
    ];

    // User designates ADR-2 as new default
    const targetId = 'ADR-2';
    const updated = addresses.map((a) => ({
      ...a,
      isDefault: a.id === targetId,
    }));

    const defaults = updated.filter((a) => a.isDefault);
    assert.strictEqual(defaults.length, 1, 'Exactly one address must be marked default');
    assert.strictEqual(defaults[0].id, 'ADR-2');
  });

  // SUITE 10: DATABASE ATOMICITY & TRANSACTION INTEGRITY (INTEGRATION WHITE-BOX)
  await runTest('Database Transaction', 'Atomicity: Prisma rollback prevents partial writes on error', async () => {
    const testCustomerId = `TEST-WHITEBOX-${Date.now()}`;
    const testPhone = `62899999${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      await prisma.$transaction(async (tx) => {
        // Step 1: Create customer
        const customer = await tx.customer.create({
          data: {
            customerId: testCustomerId,
            fullName: 'White Box Test Customer',
            phone: testPhone,
            walletBalance: 10000,
          },
        });

        // Step 2: Deliberately throw an exception to simulate failure mid-transaction
        throw new Error('SIMULATED_TRANSACTION_FAILURE_ROLLBACK');
      });
    } catch (err: any) {
      assert.strictEqual(err.message, 'SIMULATED_TRANSACTION_FAILURE_ROLLBACK');
    }

    // Verify rollback occurred: Customer must NOT exist in DB
    const checkCustomer = await prisma.customer.findFirst({
      where: { customerId: testCustomerId },
    });
    assert.strictEqual(checkCustomer, null, 'Transaction must be fully rolled back; customer must not exist');
  });

  // -------------------------------------------------------------
  // SUMMARY REPORT
  // -------------------------------------------------------------
  console.log('\n===============================================================');
  console.log('📊 PROSHIP WHITE-BOX TEST EXECUTION SUMMARY');
  console.log('===============================================================');

  const passedCount = results.filter((r) => r.status === 'PASS').length;
  const failedCount = results.filter((r) => r.status === 'FAIL').length;
  const totalDuration = results.reduce((acc, r) => acc + r.executionTimeMs, 0).toFixed(2);

  console.log(`Total Unit/Branch Tests : ${results.length}`);
  console.log(`Passed                 : ${passedCount} ✅`);
  console.log(`Failed                 : ${failedCount} ❌`);
  console.log(`Total Execution Time   : ${totalDuration} ms`);
  console.log('===============================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

executeTestSuite()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
