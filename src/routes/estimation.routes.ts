import { Router, Request, Response } from 'express';

const router = Router();

interface EstimationRequest {
  weightCategory: 'LESS_1KG' | 'BOX_SEPATU' | 'BOX_INDOMIE' | 'BOX_JUMBO' | 'CUSTOM' | 'AI_CAMERA';
  customWeight?: number;
  pieces?: number;
  dimensions?: { length: number; width: number; height: number };
  originCity?: string;
  destinationCity?: string;
  itemDescription?: string;
  photoSimulation?: boolean;
}

// Smart Weight Estimation Engine & Carrier Recommendation
router.post('/calculate', (req: Request, res: Response) => {
  try {
    const {
      weightCategory = 'LESS_1KG',
      customWeight,
      pieces = 1,
      dimensions,
      originCity = 'Jakarta Selatan',
      destinationCity = 'Kota Bandung',
      itemDescription = 'Barang Umum',
      photoSimulation = false,
    }: EstimationRequest = req.body;

    let estimatedWeightPerPiece = 1.0;
    let estimatedDimensions = { length: 20, width: 15, height: 10 };
    let aiConfidence = 0.95;
    let categoryName = 'Paket Kecil (≤ 1 kg)';

    switch (weightCategory) {
      case 'LESS_1KG':
        estimatedWeightPerPiece = 0.8;
        estimatedDimensions = { length: 20, width: 15, height: 8 };
        categoryName = 'Paket Kecil / Dokumen (≤ 1 kg)';
        break;
      case 'BOX_SEPATU':
        estimatedWeightPerPiece = 1.4;
        estimatedDimensions = { length: 30, width: 18, height: 12 };
        categoryName = 'Kardus Sepatu (1 - 2 kg)';
        break;
      case 'BOX_INDOMIE':
        estimatedWeightPerPiece = 3.5;
        estimatedDimensions = { length: 34, width: 20, height: 24 };
        categoryName = 'Kardus Mie Instan (2 - 5 kg)';
        break;
      case 'BOX_JUMBO':
        estimatedWeightPerPiece = 7.5;
        estimatedDimensions = { length: 50, width: 35, height: 30 };
        categoryName = 'Kardus Pindahan Jumbo (5 - 10 kg)';
        break;
      case 'CUSTOM':
        estimatedWeightPerPiece = Number(customWeight) || 1.0;
        if (dimensions) estimatedDimensions = dimensions;
        categoryName = `Berat Manual (${estimatedWeightPerPiece} kg)`;
        break;
      case 'AI_CAMERA':
        // Simulated AI Computer Vision dimensional analysis
        estimatedWeightPerPiece = 2.3;
        estimatedDimensions = { length: 28, width: 22, height: 18 };
        aiConfidence = 0.94;
        categoryName = 'AI Camera Optical Estimation';
        break;
    }

    const totalEstimatedWeight = Number((estimatedWeightPerPiece * pieces).toFixed(2));
    const volumetricWeight = Number(
      ((estimatedDimensions.length * estimatedDimensions.width * estimatedDimensions.height * pieces) / 6000).toFixed(2)
    );
    const chargeableWeight = Math.max(totalEstimatedWeight, volumetricWeight);

    // Multi-carrier rates simulation (Biteship Routing Node)
    const baseRatePerKg = destinationCity.toLowerCase().includes('bandung') ? 12000 : 15000;

    const carrierQuotes = [
      {
        courierName: 'J&T Express',
        courierService: 'EZ (Regular)',
        estimatedDays: '1 - 2 Hari',
        price: Math.round(chargeableWeight * baseRatePerKg + 2000),
        isRecommended: true,
        recommendationBadge: 'Proship Recommended',
        badgeReason: 'Pickup Tercepat (Kurir siap jemput 15 mnt)',
      },
      {
        courierName: 'SiCepat',
        courierService: 'SIUNTUNG',
        estimatedDays: '1 - 2 Hari',
        price: Math.round(chargeableWeight * baseRatePerKg),
        isRecommended: false,
        recommendationBadge: 'Termurah',
        badgeReason: 'Tarif Hemat',
      },
      {
        courierName: 'JNE Express',
        courierService: 'REG',
        estimatedDays: '2 - 3 Hari',
        price: Math.round(chargeableWeight * baseRatePerKg + 4000),
        isRecommended: false,
        recommendationBadge: 'Jaringan Luas',
        badgeReason: 'Penetrasi HUB Terbanyak',
      },
      {
        courierName: 'SiCepat',
        courierService: 'BEST (Next Day)',
        estimatedDays: 'Besok Sampai',
        price: Math.round(chargeableWeight * baseRatePerKg * 1.8),
        isRecommended: false,
        recommendationBadge: 'Super Cepat',
        badgeReason: 'Garansi 24 Jam',
      },
    ];

    res.json({
      success: true,
      estimation: {
        weightCategory,
        categoryName,
        pieces,
        weightPerPiece: estimatedWeightPerPiece,
        totalEstimatedWeight,
        dimensions: estimatedDimensions,
        volumetricWeight,
        chargeableWeight,
        aiConfidence: weightCategory === 'AI_CAMERA' ? aiConfidence : undefined,
        note: 'Verifikasi berat dan volumetrik final akan diaudit otomatis di Sorting HUB ekspedisi.',
      },
      quotes: carrierQuotes,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
