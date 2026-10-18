import { Router, Request, Response } from 'express';
import prisma from '../prisma/client';

const router = Router();

// Post-HUB Verification Webhook from Carrier Sorting Center
router.post('/webhook', async (req: Request, res: Response) => {
  try {
    const {
      proshipResi,
      partnerAwb,
      actualWeightKg,
      actualDimensions,
      hubLocation = 'HUB Sortir Utama J&T Cakung DC',
      operatorId = 'AUTOSCALE-01',
    } = req.body;

    if (!proshipResi && !partnerAwb) {
      return res.status(400).json({
        success: false,
        message: 'Nomor Proship Resi atau Partner AWB wajib disertakan',
      });
    }

    const order = await prisma.order.findFirst({
      where: {
        OR: [{ proshipResi }, { partnerAwb }],
      },
      include: {
        customer: true,
        parcels: true,
      },
    });

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order tidak ditemukan dalam sistem Proship' });
    }

    const verifiedWeight = Number(actualWeightKg) || 1.0;
    const estimatedWeight = order.estimatedWeight;
    const weightDifference = Number((estimatedWeight - verifiedWeight).toFixed(2));

    // Rate per kg for difference calculation
    const ratePerKg = Math.round(order.basePrice / Math.max(1, Math.ceil(estimatedWeight)));

    let auditStatus = 'MATCHED';
    let overpaymentRefund = 0.0;
    let underpaymentFee = 0.0;
    let whatsAppNotification = '';

    const updatedOrder = await prisma.$transaction(async (tx) => {
      // 1. Log the incoming HUB audit payload
      await tx.hubAuditLog.create({
        data: {
          orderId: order.id,
          verifiedWeight,
          hubLocation,
          operatorId,
          rawPayload: JSON.stringify(req.body),
        },
      });

      // 2. Evaluate Overpayment vs Underpayment
      if (weightDifference > 0.2) {
        // OVERPAYMENT (Customer estimated heavier than actual weight)
        auditStatus = 'OVERPAYMENT_REFUNDED';
        overpaymentRefund = Math.round(weightDifference * ratePerKg);

        // Auto credit to customer's E-Wallet
        const updatedCustomer = await tx.customer.update({
          where: { id: order.customer.id },
          data: {
            walletBalance: {
              increment: overpaymentRefund,
            },
          },
        });

        // Record in ledger
        await tx.eWalletTransaction.create({
          data: {
            customerId: order.customer.id,
            orderId: order.id,
            type: 'CREDIT_OVERPAYMENT',
            amount: overpaymentRefund,
            balanceBefore: order.customer.walletBalance,
            balanceAfter: updatedCustomer.walletBalance,
            description: `Kelebihan Bayar Timbangan HUB (${order.proshipResi}: ${verifiedWeight}kg vs Est ${estimatedWeight}kg)`,
            isWithdrawable: false, // Per disclaimer non-withdrawable
          },
        });

        whatsAppNotification = `Halo ${order.customer.fullName}, paket Anda [${order.proshipResi}] telah diverifikasi di HUB ekspedisi (${hubLocation}) dengan berat ${verifiedWeight} kg (lebih ringan dari estimasi ${estimatedWeight} kg). Selisih dana sebesar Rp ${overpaymentRefund.toLocaleString('id-ID')} telah otomatis ditambahkan ke E-Wallet Proship Anda dan siap digunakan untuk pengiriman Anda berikutnya.`;
      } else if (weightDifference < -0.3) {
        // UNDERPAYMENT (Package heavier than customer estimated)
        auditStatus = 'UNDERPAYMENT_PENDING';
        underpaymentFee = Math.round(Math.abs(weightDifference) * ratePerKg);
        const payLink = `https://pay.proship.id/settle/${order.proshipResi}`;

        whatsAppNotification = `Halo ${order.customer.fullName}, paket Anda [${order.proshipResi}] diaudit di HUB ekspedisi dengan berat aktual ${verifiedWeight} kg (melebihi estimasi awal ${estimatedWeight} kg). Terdapat selisih kekurangan bayar sebesar Rp ${underpaymentFee.toLocaleString('id-ID')}. Mohon lunasi melalui link berikut: ${payLink}`;
      } else {
        auditStatus = 'MATCHED';
        whatsAppNotification = `Halo ${order.customer.fullName}, paket [${order.proshipResi}] telah terverifikasi akurat di HUB ekspedisi (${verifiedWeight} kg). Paket kini menuju alamat tujuan.`;
      }

      // 3. Update Order
      const resOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          actualHubWeight: verifiedWeight,
          hubAuditStatus: auditStatus,
          overpaymentAmount: overpaymentRefund,
          underpaymentAmount: underpaymentFee,
          status: 'HUB_AUDIT_COMPLETED',
        },
        include: {
          customer: true,
          parcels: true,
        },
      });

      return resOrder;
    });

    res.json({
      success: true,
      message: 'Audit timbangan HUB berhasil diproses secara otomatis',
      audit: {
        proshipResi: updatedOrder.proshipResi,
        estimatedWeight,
        actualHubWeight: verifiedWeight,
        weightDifference,
        auditStatus,
        overpaymentRefund,
        underpaymentFee,
        whatsAppNotification,
      },
      order: updatedOrder,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
