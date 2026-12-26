import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

export async function expenseEvidence(encoded:string) {
  try {
    const bytes = Buffer.from(encoded,'base64');
    if (!bytes.length || encoded.length>125000 || bytes.toString('base64')!==encoded) throw new Error('Invalid image');
    const image = sharp(bytes,{limitInputPixels:2_500_000,failOn:'warning'});
    if ((await image.metadata()).format!=='jpeg') throw new Error('Invalid image format');
    const jpeg = await image.jpeg({quality:82}).toBuffer();
    if (jpeg.length>100_000) throw new Error('Image too large');
    return jpeg;
  } catch {
    throw new BadRequestException('Attach a clear receipt image and try again.');
  }
}
