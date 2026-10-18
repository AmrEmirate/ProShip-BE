import { Router, Request, Response } from 'express';
import prisma from '../prisma/client';

const router = Router();

// Generate alphanumeric Pickup Code (e.g. P7K42)
function generatePickupCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 5; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// Generate Proship Resi (e.g. PS-882731)
function generateProshipResi(): string {
  const digits = Math.floor(100000 + Math.random() * 900000);
  return `PS-${digits}`;
}

// Create new multi-piece shipment order
router.post('/', async (req: Request, res: Response) => {
  try {
    const {
      customerId,
      senderName,
      senderPhone,
      senderAddress,
      recipientName,
      recipientPhone,
      recipientAddress,
      recipientCity = 'Kota Bandung',
      totalPieces = 1,
      estimatedWeight = 1.0,
      weightCategory = 'LESS_1KG',
      boxType = 'Kardus Standar',
      courierName = 'J&T Express',
      courierService = 'REGULAR',
      basePrice = 25000,
      useWallet = true,
      parcels = [],
    } = req.body;

    if (!senderPhone || !recipientPhone || !recipientAddress) {
      return res.status(400).json({ success: false, message: 'Data pengirim dan penerima harus lengkap' });
    }

    // Find customer
    let customer = await prisma.customer.findFirst({
      where: {
        OR: [{ id: customerId }, { customerId }, { phone: senderPhone }],
      },
    });

    if (!customer) {
      const count = await prisma.customer.count();
      customer = await prisma.customer.create({
        data: {
          customerId: `CUS-${String(count + 1).padStart(5, '0')}`,
          fullName: senderName,
          phone: senderPhone,
          walletBalance: 0.0,
        },
      });
    }

    // Split payment computation with E-Wallet
    let walletDeduction = 0.0;
    if (useWallet && customer.walletBalance > 0) {
      walletDeduction = Math.min(customer.walletBalance, basePrice);
    }
    const amountPaid = basePrice - walletDeduction;
    let paymentMethod = 'QRIS';
    if (walletDeduction > 0 && amountPaid > 0) {
      paymentMethod = 'SPLIT_PAYMENT';
    } else if (walletDeduction >= basePrice) {
      paymentMethod = 'WALLET_ONLY';
    }

    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randNum = Math.floor(1000 + Math.random() * 9000);
    const orderId = `ORD-${todayStr}-${randNum}`;
    const proshipResi = generateProshipResi();
    const pickupCode = generatePickupCode();
    const partnerAwb = `JP${Math.floor(1000000000 + Math.random() * 9000000000)}`;

    const slaDeadline = new Date(Date.now() + 48 * 3600 * 1000); // 48h SLA

    // Transactional order creation
    const result = await prisma.$transaction(async (tx) => {
      // 1. Deduct wallet if used
      if (walletDeduction > 0) {
        await tx.customer.update({
          where: { id: customer!.id },
          data: {
            walletBalance: {
              decrement: walletDeduction,
            },
          },
        });

        await tx.eWalletTransaction.create({
          data: {
            customerId: customer!.id,
            type: 'DEBIT_ORDER_PAYMENT',
            amount: walletDeduction,
            balanceBefore: customer!.walletBalance,
            balanceAfter: customer!.walletBalance - walletDeduction,
            description: `Pembayaran Order Pengiriman ${proshipResi} (Split Payment)`,
            isWithdrawable: false,
          },
        });
      }

      // 2. Create order
      const order = await tx.order.create({
        data: {
          orderId,
          customerId: customer!.id,
          senderName,
          senderPhone,
          senderAddress,
          recipientName,
          recipientPhone,
          recipientAddress,
          recipientCity,
          totalPieces: Number(totalPieces),
          estimatedWeight: Number(estimatedWeight),
          weightCategory,
          courierName,
          courierService,
          basePrice: Number(basePrice),
          walletDeduction,
          amountPaid,
          paymentMethod,
          paymentStatus: 'PAID',
          proshipResi,
          pickupCode,
          partnerAwb,
          status: 'READY_FOR_PICKUP',
          hubAuditStatus: 'PENDING_AUDIT',
          slaDeadline,
        },
      });

      // 3. Create Parcels (Koli)
      const pieceCount = Number(totalPieces) || 1;
      const pieceWeight = Number((estimatedWeight / pieceCount).toFixed(2));

      for (let i = 1; i <= pieceCount; i++) {
        const parcelId = `PCL-${orderId.slice(-4)}-${String(i).padStart(2, '0')}`;
        await tx.parcel.create({
          data: {
            parcelId,
            orderId: order.id,
            pieceNumber: i,
            boxType: parcels[i - 1]?.boxType || boxType,
            estWeight: parcels[i - 1]?.estWeight || pieceWeight,
            lengthCm: parcels[i - 1]?.lengthCm || 25,
            widthCm: parcels[i - 1]?.widthCm || 20,
            heightCm: parcels[i - 1]?.heightCm || 15,
            status: 'READY_FOR_PICKUP',
          },
        });
      }

      return order;
    });

    const fullOrder = await prisma.order.findUnique({
      where: { id: result.id },
      include: {
        parcels: true,
        customer: true,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Order berhasil dibuat & resi digital diterbitkan',
      order: fullOrder,
      digitalReceipt: {
        proshipResi: fullOrder?.proshipResi,
        pickupCode: fullOrder?.pickupCode,
        partnerAwb: fullOrder?.partnerAwb,
        courier: fullOrder?.courierName,
        service: fullOrder?.courierService,
        markingInstructions: `Tulis kode pickup [${fullOrder?.pickupCode}] dengan spidol di kardus paket jika tidak mencetak label.`,
        walletDisclaimer:
          'Seluruh kelebihan bayar hasil audit HUB ekspedisi akan dikreditkan otomatis ke E-Wallet Saldo Nasabah dan hanya dapat digunakan untuk order berikutnya (Non-Withdrawable).',
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// List orders
router.get('/', async (req: Request, res: Response) => {
  try {
    const { customerId, status, search } = req.query;

    const whereClause: any = {};
    if (customerId) {
      whereClause.OR = [{ customerId: String(customerId) }, { customer: { customerId: String(customerId) } }];
    }
    if (status) {
      whereClause.status = String(status);
    }
    if (search) {
      whereClause.OR = [
        { proshipResi: { contains: String(search), mode: 'insensitive' } },
        { pickupCode: { contains: String(search), mode: 'insensitive' } },
        { partnerAwb: { contains: String(search), mode: 'insensitive' } },
        { recipientName: { contains: String(search), mode: 'insensitive' } },
      ];
    }

    const orders = await prisma.order.findMany({
      where: whereClause,
      include: {
        parcels: true,
        customer: { select: { customerId: true, fullName: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json({ success: true, count: orders.length, orders });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get order detail
router.get('/:identifier', async (req: Request, res: Response) => {
  try {
    const { identifier } = req.params;

    const order = await prisma.order.findFirst({
      where: {
        OR: [
          { proshipResi: identifier },
          { pickupCode: identifier },
          { orderId: identifier },
          { partnerAwb: identifier },
          { id: identifier },
        ],
      },
      include: {
        parcels: true,
        customer: true,
        walletTransactions: true,
        disputeTickets: true,
        hubAuditLogs: true,
      },
    });

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order tidak ditemukan' });
    }

    res.json({ success: true, order });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update order status (Pickup simulation / Transit / Delivered)
router.patch('/:id/status', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const updated = await prisma.order.update({
      where: { id },
      data: {
        status,
        deliveredAt: status === 'DELIVERED' ? new Date() : undefined,
      },
    });

    // Also update parcels
    await prisma.parcel.updateMany({
      where: { orderId: id },
      data: { status },
    });

    res.json({ success: true, order: updated });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
