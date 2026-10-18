import { Router, Request, Response } from 'express';
import prisma from '../prisma/client';

const router = Router();

const WALLET_DISCLAIMER_CLAUSE =
  'Seluruh dana kelebihan bayar (overpayment) yang timbul akibat selisih antara estimasi awal konsumen dengan hasil penimbangan resmi di HUB kurir akan disimpan ke dalam akun E-Wallet / Saldo Nasabah Proship. Dana saldo ini bersifat non-withdrawable (tidak dapat ditarik tunai atau ditransfer ke rekening bank pribadi) dan HANYA DAPAT DIGUNAKAN KEMBALI untuk pembayaran transaksi pengiriman berikutnya (repeat order) di platform Proship. Jika saldo tidak mencukupi untuk ongkir order berikutnya, sistem mendukung fitur Split Payment (Kombinasi Saldo E-Wallet + QRIS / Virtual Account).';

// Get E-Wallet Saldo Nasabah & Ledger History
router.get('/:customerId', async (req: Request, res: Response) => {
  try {
    const { customerId } = req.params;

    const customer = await prisma.customer.findFirst({
      where: {
        OR: [{ customerId }, { id: customerId }, { phone: customerId }],
      },
      include: {
        walletLedger: {
          orderBy: { createdAt: 'desc' },
          include: {
            order: {
              select: {
                proshipResi: true,
                partnerAwb: true,
                courierName: true,
              },
            },
          },
        },
      },
    });

    if (!customer) {
      return res.status(404).json({ success: false, message: 'Nasabah tidak ditemukan' });
    }

    const totalOverpaymentCredited = customer.walletLedger
      .filter((t) => t.type === 'CREDIT_OVERPAYMENT')
      .reduce((sum, t) => sum + t.amount, 0);

    const totalClaimsRefunded = customer.walletLedger
      .filter((t) => t.type === 'CREDIT_CLAIM_REFUND')
      .reduce((sum, t) => sum + t.amount, 0);

    const totalUsedForOrders = customer.walletLedger
      .filter((t) => t.type === 'DEBIT_ORDER_PAYMENT')
      .reduce((sum, t) => sum + t.amount, 0);

    res.json({
      success: true,
      wallet: {
        customerId: customer.customerId,
        customerName: customer.fullName,
        phone: customer.phone,
        activeBalance: customer.walletBalance,
        isWithdrawable: false,
        disclaimerClause: WALLET_DISCLAIMER_CLAUSE,
        statistics: {
          totalOverpaymentCredited,
          totalClaimsRefunded,
          totalUsedForOrders,
        },
        transactions: customer.walletLedger,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Deposit / Top-up Saldo E-Wallet (Simulasi QRIS/VA)
router.post('/topup', async (req: Request, res: Response) => {
  try {
    const { customerId, amount = 50000, paymentMethod = 'QRIS' } = req.body;
    if (!customerId) {
      return res.status(400).json({ success: false, message: 'ID Nasabah / Pelanggan wajib disertakan' });
    }
    const topupAmount = Number(amount);
    if (!topupAmount || topupAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Nominal top up tidak valid' });
    }

    const customer = await prisma.customer.findFirst({
      where: { OR: [{ customerId }, { phone: customerId }] },
    });
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Nasabah tidak ditemukan' });
    }

    const balanceBefore = customer.walletBalance;
    const balanceAfter = balanceBefore + topupAmount;

    await prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id: customer.id },
        data: { walletBalance: balanceAfter },
      });

      await tx.eWalletTransaction.create({
        data: {
          customerId: customer.id,
          type: 'CREDIT_TOPUP',
          amount: topupAmount,
          balanceBefore,
          balanceAfter,
          description: `Deposit Top Up Saldo via ${paymentMethod} (Khusus Ongkir)`,
          isWithdrawable: false,
        },
      });
    });

    res.json({
      success: true,
      message: `Deposit Top Up sebesar Rp ${topupAmount.toLocaleString('id-ID')} berhasil`,
      activeBalance: balanceAfter,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
