import { Router, Request, Response } from 'express';
import prisma from '../prisma/client';

const router = Router();

// Quick login/register via WhatsApp number
router.post('/login-wa', async (req: Request, res: Response) => {
  try {
    const { phone, fullName } = req.body;
    if (!phone) {
      return res.status(400).json({ success: false, message: 'Nomor WhatsApp wajib diisi' });
    }

    const cleanPhone = phone.replace(/[^0-9]/g, '');

    let customer = await prisma.customer.findFirst({
      where: {
        OR: [{ phone: cleanPhone }, { phone: phone }],
      },
      include: {
        addresses: true,
      },
    });

    if (!customer) {
      // Create new customer
      const count = await prisma.customer.count();
      const customerId = `CUS-${String(count + 1).padStart(5, '0')}`;

      customer = await prisma.customer.create({
        data: {
          customerId,
          fullName: fullName || 'Pelanggan Proship',
          phone: cleanPhone,
          walletBalance: 0.0,
        },
        include: {
          addresses: true,
        },
      });
    } else if (fullName && customer.fullName !== fullName) {
      customer = await prisma.customer.update({
        where: { id: customer.id },
        data: { fullName },
        include: {
          addresses: true,
        },
      });
    }

    res.json({
      success: true,
      message: 'Autentikasi WhatsApp berhasil',
      customer,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get customer profile and address book
router.get('/customer/:customerId', async (req: Request, res: Response) => {
  try {
    const { customerId } = req.params;
    const customer = await prisma.customer.findFirst({
      where: {
        OR: [{ customerId }, { id: customerId }, { phone: customerId }],
      },
      include: {
        addresses: {
          orderBy: { isDefault: 'desc' },
        },
        orders: {
          take: 5,
          orderBy: { createdAt: 'desc' },
        },
        walletLedger: {
          take: 5,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!customer) {
      return res.status(404).json({ success: false, message: 'Pelanggan tidak ditemukan' });
    }

    res.json({ success: true, customer });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add new address to address book
router.post('/customer/:customerId/address', async (req: Request, res: Response) => {
  try {
    const { customerId } = req.params;
    const { label, recipientName, phone, fullAddress, district, city, postalCode, isDefault } = req.body;

    const customer = await prisma.customer.findFirst({
      where: { OR: [{ customerId }, { id: customerId }] },
    });

    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });
    }

    const addrCount = await prisma.address.count();
    const addressId = `ADR-${String(addrCount + 1000)}`;

    if (isDefault) {
      await prisma.address.updateMany({
        where: { customerId: customer.id },
        data: { isDefault: false },
      });
    }

    const newAddress = await prisma.address.create({
      data: {
        addressId,
        customerId: customer.id,
        label: label || 'Alamat Baru',
        recipientName: recipientName || customer.fullName,
        phone: phone || customer.phone,
        fullAddress,
        district: district || 'Kebayoran Baru',
        city: city || 'Jakarta Selatan',
        postalCode: postalCode || '12000',
        isDefault: Boolean(isDefault),
      },
    });

    res.json({ success: true, address: newAddress });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
