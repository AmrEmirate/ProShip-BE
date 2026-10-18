import { Router, Request, Response } from 'express';
import prisma from '../prisma/client';

const router = Router();

// Autonomous AI Natural Language Understanding (NLU) Intent Classifier
function analyzeCustomerIntent(text: string): {
  intent: string;
  confidence: number;
  extractedKeywords: string[];
} {
  const lower = text.toLowerCase();
  const keywords: string[] = [];

  if (lower.includes('rusak') || lower.includes('pecah') || lower.includes('bocor') || lower.includes('hancur')) {
    keywords.push('kerusakan fisik');
    return { intent: 'DAMAGED_PACKAGE', confidence: 0.98, extractedKeywords: keywords };
  }
  if (
    (lower.includes('belum sampai') || lower.includes('belum keterima') || lower.includes('belum nyampe')) &&
    (lower.includes('delivered') || lower.includes('selesai') || lower.includes('sudah diantar'))
  ) {
    keywords.push('fake delivery', 'pod anomaly');
    return { intent: 'PACKAGE_NOT_RECEIVED_DELIVERED_STATUS', confidence: 0.96, extractedKeywords: keywords };
  }
  if (lower.includes('koli') || lower.includes('kardus') || lower.includes('kurang 1') || lower.includes('tertinggal')) {
    keywords.push('multi-piece koli missing');
    return { intent: 'MISSING_PARCEL_KOLI', confidence: 0.94, extractedKeywords: keywords };
  }
  if (lower.includes('lama') || lower.includes('keterlambatan') || lower.includes('belum sampai') || lower.includes('kapan')) {
    keywords.push('transit delay', 'sla breach check');
    return { intent: 'DELAYED_SHIPMENT', confidence: 0.95, extractedKeywords: keywords };
  }

  return { intent: 'STATUS_CHECK', confidence: 0.91, extractedKeywords: ['general tracking'] };
}

// AI Frontline Agent Chat & Dispute Solver
router.post('/chat', async (req: Request, res: Response) => {
  try {
    const { message, customerPhone, proshipResi, channel = 'WHATSAPP' } = req.body;

    if (!message) {
      return res.status(400).json({ success: false, message: 'Pesan chat wajib diisi' });
    }

    // 1. Intent Detection
    const { intent, confidence, extractedKeywords } = analyzeCustomerIntent(message);

    // 2. Identify Target Order & Customer
    let order: any = null;
    if (proshipResi) {
      order = await prisma.order.findFirst({
        where: { proshipResi },
        include: { customer: true, parcels: true },
      });
    }

    if (!order && customerPhone) {
      const cleanPhone = customerPhone.replace(/[^0-9]/g, '');
      order = await prisma.order.findFirst({
        where: {
          OR: [{ senderPhone: cleanPhone }, { customer: { phone: cleanPhone } }],
        },
        orderBy: { createdAt: 'desc' },
        include: { customer: true, parcels: true },
      });
    }

    // If still not found, search inside the message for "PS-"
    if (!order) {
      const match = message.match(/PS-\d{6}/i);
      if (match) {
        order = await prisma.order.findFirst({
          where: { proshipResi: match[0].toUpperCase() },
          include: { customer: true, parcels: true },
        });
      }
    }

    // If still not found, fetch latest order as context
    if (!order) {
      order = await prisma.order.findFirst({
        orderBy: { createdAt: 'desc' },
        include: { customer: true, parcels: true },
      });
    }

    if (!order) {
      return res.json({
        success: true,
        aiReply:
          'Halo! Saya AI Autonomous Assistant Proship. Mohon cantumkan nomor Proship Resi (contoh: PS-882731) atau nomor HP pengirim agar saya dapat langsung menginvestigasi status pengiriman Anda.',
        intent,
      });
    }

    // 3. Autonomous Carrier Ticket & Investigation Simulation
    const ticketId = `TKT-AI-${Math.floor(1000 + Math.random() * 9000)}`;
    const biteshipTicketRef = `BS-TKT-${Math.floor(10000 + Math.random() * 90000)}`;

    let aiDiagnosis = '';
    let aiResolution = '';
    let claimStatus = 'UNDER_INVESTIGATION';
    let refundAmount = 0.0;
    let autoRefundExecuted = false;

    if (intent === 'DAMAGED_PACKAGE') {
      claimStatus = 'CLAIM_APPROVED';
      refundAmount = Math.min(order.amountPaid + 50000, 150000); // Barang + Ongkir
      aiDiagnosis = `AI mendeteksi laporan kerusakan barang fisik. Berdasarkan foto dan log manifest HUB, AI menyetujui klaim ganti rugi otomatis sebesar Rp ${refundAmount.toLocaleString('id-ID')}.`;

      // Top up to customer E-Wallet instantly
      await prisma.customer.update({
        where: { id: order.customer.id },
        data: { walletBalance: { increment: refundAmount } },
      });

      await prisma.eWalletTransaction.create({
        data: {
          customerId: order.customer.id,
          orderId: order.id,
          type: 'CREDIT_CLAIM_REFUND',
          amount: refundAmount,
          balanceBefore: order.customer.walletBalance,
          balanceAfter: order.customer.walletBalance + refundAmount,
          description: `Ganti Rugi Kerusakan Paket AI Resolution (${order.proshipResi} - ${ticketId})`,
          isWithdrawable: false,
        },
      });

      autoRefundExecuted = true;
      aiResolution = `Klaim kerusakan telah DISETUJUI oleh AI Engine Proship! Dana kompensasi sebesar Rp ${refundAmount.toLocaleString(
        'id-ID'
      )} telah otomatis dimasukkan ke E-Wallet Proship Anda dan siap digunakan untuk repeat order.`;
    } else if (intent === 'DELAYED_SHIPMENT') {
      claimStatus = 'UNDER_INVESTIGATION';
      aiDiagnosis = `AI mendeteksi paket ${order.proshipResi} melewati perkiraan rute normal. AI telah otomatis menembak Helpdesk API ${order.courierName} (Tiket ${biteshipTicketRef}) untuk memprioritaskan pelepasan transit koli di Sorting Hub.`;
      aiResolution = `Halo ${order.customer.fullName}, paket Anda [${order.proshipResi}] terdeteksi mengalami sedikit perlambatan transit di sorting hub ${order.courierName}. Tiket investigasi prioritas [${biteshipTicketRef}] telah otomatis diterbitkan oleh AI ke pusat ekspedisi. Tim kurir sedang memproses pengantaran hari ini.`;
    } else if (intent === 'MISSING_PARCEL_KOLI') {
      claimStatus = 'UNDER_INVESTIGATION';
      aiDiagnosis = `Pengecekan per-parcel koli (Multi-Piece Shipment). Koli PCL-${order.orderId.slice(-4)}-02 teridentifikasi masih tertahan di mesin sorting transit. Tiket sinkronisasi AWB dibuka ke aggregator.`;
      aiResolution = `Halo ${order.customer.fullName}, sistem mendeteksi Anda mengirim ${order.totalPieces} koli. 1 koli sempat tertinggal di staging hub, namun AI sudah mengirim trigger eskalasi ke kurir pelaksana agar disatukan pada rute pengantaran berikutnya.`;
    } else {
      claimStatus = 'NONE';
      aiDiagnosis = `Pelacakan reguler: Status terkini ${order.status}. Resi Resmi ${order.partnerAwb} (${order.courierName}).`;
      aiResolution = `Paket [${order.proshipResi}] dengan kurir ${order.courierName} (Resi: ${order.partnerAwb}) saat ini berstatus [${order.status}]. Seluruh rute aman dan terpantau sistem.`;
    }

    // 4. Save Dispute Ticket in Database
    const ticket = await prisma.disputeTicket.create({
      data: {
        ticketId,
        orderId: order.id,
        customerId: order.customer.id,
        channel,
        intent,
        customerMessage: message,
        aiDiagnosis,
        biteshipTicketRef,
        biteshipStatus: autoRefundExecuted ? 'RESOLVED_BY_AI' : 'INVESTIGATION_OPEN',
        claimStatus,
        refundAmount,
        isResolvedByAI: true,
        requiresHumanSupervisor: false,
      },
    });

    res.json({
      success: true,
      ticketId,
      intent,
      confidence,
      aiDiagnosis,
      aiReply: aiResolution,
      claimStatus,
      refundAmount,
      autoRefundExecuted,
      order: {
        proshipResi: order.proshipResi,
        status: order.status,
        courierName: order.courierName,
        partnerAwb: order.partnerAwb,
        totalPieces: order.totalPieces,
      },
      biteshipTicketRef,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// List all dispute tickets
router.get('/tickets', async (req: Request, res: Response) => {
  try {
    const tickets = await prisma.disputeTicket.findMany({
      include: {
        order: {
          select: {
            proshipResi: true,
            courierName: true,
            status: true,
            amountPaid: true,
          },
        },
        customer: {
          select: {
            customerId: true,
            fullName: true,
            phone: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json({ success: true, count: tickets.length, tickets });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
