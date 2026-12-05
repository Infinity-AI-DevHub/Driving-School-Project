import { Controller, Get, Module } from '@nestjs/common';
import { config } from '../infrastructure/config';

@Controller('payments')
class PaymentsController {
  @Get('availability')
  availability() {
    return { provider: config.PAYMENT_PROVIDER, onlineCheckout: false };
  }
}

@Module({ controllers: [PaymentsController] })
export class PaymentsModule {}
