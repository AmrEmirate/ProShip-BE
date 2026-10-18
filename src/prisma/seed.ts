import prisma from './client';

async function main() {
  console.log('🌱 Seeding Proship Digital Logistics database...');

  // Clean existing data
  await prisma.hubAuditLog.deleteMany();
  await prisma.disputeTicket.deleteMany();
  await prisma.eWalletTransaction.deleteMany();
  await prisma.parcel.deleteMany();
  await prisma.order.deleteMany();
  await prisma.address.deleteMany();
  await prisma.customer.deleteMany();

  // 1. Create Primary Customer
  const customer = await prisma.customer.create({
    data: {
      customerId: 'CUS-00125',
      fullName: 'Bpk. Haryanto',
      phone: '081289001120',
      email: 'haryanto.kemang@example.com',
      walletBalance: 45000.0,
    },
  });

  // 2. Create Saved Addresses
  const addressHome = await prisma.address.create({
    data: {
      addressId: 'ADR-1092',
      customerId: customer.id,
      label: 'Rumah (Pengirim)',
      recipientName: 'Bpk. Haryanto',
      phone: '081289001120',
      fullAddress: 'Jl. Kemang Raya No. 12, RT 04/RW 02, Mampang Prapatan, Jaksel',
      district: 'Mampang Prapatan',
      city: 'Jakarta Selatan',
      postalCode: '12730',
      latitude: -6.2608,
      longitude: 106.8159,
      isDefault: true,
    },
  });

  await prisma.address.create({
    data: {
      addressId: 'ADR-1093',
      customerId: customer.id,
      label: 'Kantor Proyek',
      recipientName: 'Haryanto - Divisi Logistik',
      phone: '081289001120',
      fullAddress: 'Gedung Menara Palma Lt. 8, Jl. HR Rasuna Said Blok X-2 Kav. 6, Kuningan',
      district: 'Setiabudi',
      city: 'Jakarta Selatan',
      postalCode: '12950',
      latitude: -6.2297,
      longitude: 106.8331,
      isDefault: false,
    },
  });

  // 3. Create Orders
  // Order 1: Delivered / In Transit with Hub Verified Overpayment Refund
  const order1 = await prisma.order.create({
    data: {
      orderId: 'ORD-20261005-0088',
      customerId: customer.id,
      addressId: addressHome.id,
      senderName: 'Bpk. Haryanto',
      senderPhone: '0812-8900-1120',
      senderAddress: 'Jl. Kemang Raya No. 12, Mampang Prapatan, Jaksel',
      recipientName: 'Ibu Siti Rahmawati',
      recipientPhone: '0813-7722-9901',
      recipientAddress: 'Jl. Riau No. 45, Coblong, Kota Bandung',
      recipientCity: 'Kota Bandung',
      totalPieces: 3,
      estimatedWeight: 3.5,
      actualHubWeight: 2.8,
      weightCategory: 'BOX_INDOMIE',
      courierName: 'J&T Express',
      courierService: 'REGULAR',
      basePrice: 56000.0,
      walletDeduction: 14000.0,
      amountPaid: 42000.0,
      paymentMethod: 'SPLIT_PAYMENT',
      paymentStatus: 'PAID',
      proshipResi: 'PS-882731',
      pickupCode: 'P7K42',
      partnerAwb: 'JP9912038411',
      status: 'IN_TRANSIT',
      hubAuditStatus: 'OVERPAYMENT_REFUNDED',
      overpaymentAmount: 14000.0,
      underpaymentAmount: 0.0,
      slaDeadline: new Date(Date.now() + 24 * 3600 * 1000),
    },
  });

  // Parcels for Order 1 (Multi-piece 3 koli)
  await prisma.parcel.createMany({
    data: [
      {
        parcelId: 'PCL-0088-01',
        orderId: order1.id,
        pieceNumber: 1,
        boxType: 'Kardus Indomie (Sedang)',
        estWeight: 1.2,
        hubActualWeight: 1.0,
        lengthCm: 34,
        widthCm: 20,
        heightCm: 24,
        status: 'IN_TRANSIT',
      },
      {
        parcelId: 'PCL-0088-02',
        orderId: order1.id,
        pieceNumber: 2,
        boxType: 'Kardus Sepatu (Kecil)',
        estWeight: 1.3,
        hubActualWeight: 1.0,
        lengthCm: 30,
        widthCm: 18,
        heightCm: 12,
        status: 'IN_TRANSIT',
      },
      {
        parcelId: 'PCL-0088-03',
        orderId: order1.id,
        pieceNumber: 3,
        boxType: 'Pouch Dokumen & Aksesoris',
        estWeight: 1.0,
        hubActualWeight: 0.8,
        lengthCm: 25,
        widthCm: 15,
        heightCm: 5,
        status: 'IN_TRANSIT',
      },
    ],
  });

  // Order 2: Ready for Pickup
  const order2 = await prisma.order.create({
    data: {
      orderId: 'ORD-20261018-0095',
      customerId: customer.id,
      addressId: addressHome.id,
      senderName: 'Bpk. Haryanto',
      senderPhone: '0812-8900-1120',
      senderAddress: 'Jl. Kemang Raya No. 12, Mampang Prapatan, Jaksel',
      recipientName: 'PT Mandiri Sentosa (Up: Kevin)',
      recipientPhone: '0821-4455-6677',
      recipientAddress: 'Ruko Golden Boulevard Blok C No. 12, Serpong, Tangsel',
      recipientCity: 'Tangerang Selatan',
      totalPieces: 1,
      estimatedWeight: 1.0,
      weightCategory: 'LESS_1KG',
      courierName: 'SiCepat',
      courierService: 'BEST (Next Day)',
      basePrice: 22000.0,
      walletDeduction: 0.0,
      amountPaid: 22000.0,
      paymentMethod: 'QRIS',
      paymentStatus: 'PAID',
      proshipResi: 'PS-991823',
      pickupCode: 'Q8B21',
      partnerAwb: '004128912903',
      status: 'READY_FOR_PICKUP',
      hubAuditStatus: 'PENDING_AUDIT',
      slaDeadline: new Date(Date.now() + 48 * 3600 * 1000),
    },
  });

  await prisma.parcel.create({
    data: {
      parcelId: 'PCL-0095-01',
      orderId: order2.id,
      pieceNumber: 1,
      boxType: 'Paket Reguler ≤ 1 kg',
      estWeight: 1.0,
      lengthCm: 20,
      widthCm: 15,
      heightCm: 10,
      status: 'STAGED',
    },
  });

  // 4. Wallet Ledger Transactions
  await prisma.eWalletTransaction.createMany({
    data: [
      {
        customerId: customer.id,
        orderId: order1.id,
        type: 'CREDIT_OVERPAYMENT',
        amount: 14000.0,
        balanceBefore: 31000.0,
        balanceAfter: 45000.0,
        description: 'Pengembalian Dana Selisih Timbangan HUB Mitra (PS-882731 - 2.8kg vs Est 3.5kg)',
        isWithdrawable: false,
      },
      {
        customerId: customer.id,
        type: 'CREDIT_CLAIM_REFUND',
        amount: 31000.0,
        balanceBefore: 0.0,
        balanceAfter: 31000.0,
        description: 'Persetujuan Klaim AI Autonomous Resolusi Keterlambatan Ekspedisi (TKT-AI-8812)',
        isWithdrawable: false,
      },
    ],
  });

  // 5. Hub Audit Log
  await prisma.hubAuditLog.create({
    data: {
      orderId: order1.id,
      verifiedWeight: 2.8,
      hubLocation: 'HUB Sortir Utama J&T Cakung DC',
      operatorId: 'OP-CKG-88',
      rawPayload: JSON.stringify({
        event: 'HUB_WEIGHT_VERIFIED',
        partnerAwb: 'JP9912038411',
        declared_weight: 3.5,
        actual_weight: 2.8,
        sorter_machine_id: 'AUTOSCALE-04',
        timestamp: new Date().toISOString(),
      }),
    },
  });

  // 6. Autonomous AI Dispute Ticket
  await prisma.disputeTicket.create({
    data: {
      ticketId: 'TKT-AI-9021',
      orderId: order1.id,
      customerId: customer.id,
      channel: 'WHATSAPP',
      intent: 'DELAYED_SHIPMENT',
      customerMessage: 'Halo Proship, paket saya atas nama Ibu Siti kenapa belum sampai ya?',
      aiDiagnosis: 'Deteksi Intent: Keterlambatan Paket (SLA Breach). AI otomatis memverifikasi rute via Biteship Ticket API. Ditemukan koli PCL-0088-02 sempat antre di Sorting Hub Bandung DC. Estimasi delivery diperbarui.',
      biteshipTicketRef: 'BS-TKT-89102',
      biteshipStatus: 'CARRIER_INVESTIGATING',
      claimStatus: 'UNDER_INVESTIGATION',
      refundAmount: 0.0,
      isResolvedByAI: true,
      requiresHumanSupervisor: false,
    },
  });

  console.log('✅ Proship database seeded successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Error seeding Proship database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
