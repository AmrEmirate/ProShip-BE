import prisma from './client';

async function main() {
  console.log('🧹 [Pembersihan Database Proship] Memulai penghapusan seluruh data dummy/sample...');

  // Delete all transaction and order records in order of foreign key constraints
  const deletedLogs = await prisma.hubAuditLog.deleteMany();
  const deletedTickets = await prisma.disputeTicket.deleteMany();
  const deletedLedgers = await prisma.eWalletTransaction.deleteMany();
  const deletedParcels = await prisma.parcel.deleteMany();
  const deletedOrders = await prisma.order.deleteMany();
  const deletedAddresses = await prisma.address.deleteMany();
  const deletedCustomers = await prisma.customer.deleteMany();

  console.log(`✓ Terhapus: ${deletedLogs.count} Hub Audit Logs`);
  console.log(`✓ Terhapus: ${deletedTickets.count} Dispute Tickets`);
  console.log(`✓ Terhapus: ${deletedLedgers.count} E-Wallet Transactions`);
  console.log(`✓ Terhapus: ${deletedParcels.count} Parcels (Koli)`);
  console.log(`✓ Terhapus: ${deletedOrders.count} Orders`);
  console.log(`✓ Terhapus: ${deletedAddresses.count} Saved Addresses`);
  console.log(`✓ Terhapus: ${deletedCustomers.count} Dummy Customers`);

  console.log('✨ [SUKSES] Database Proship kini 100% BERSIH (0 transaksi dummy) & siap untuk produksi riil!');
}

main()
  .catch((e) => {
    console.error('❌ Gagal membersihkan database Proship:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
