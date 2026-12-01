import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {type DadosAgendamento, EmailService } from './email.service.js';

@Controller('email')
export class EmailController {
  constructor(private readonly emailService: EmailService) {}

  private validarEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async enviar(@Body() body: { email?: string; nome?: string }) {
    if (!body?.email || !this.validarEmail(body.email)) {
      throw new BadRequestException('Informe um endereço de e-mail válido.');
    }

    if (!body?.nome?.trim()) {
      throw new BadRequestException('O nome do destinatário é obrigatório.');
    }

    return this.emailService.enviarEmail(body.email.trim(), body.nome.trim());
  }

  @Post('agendamento')
  @HttpCode(HttpStatus.OK)
  async notificarAgendamento(@Body() body: DadosAgendamento) {
    if (!body?.professorNome?.trim()) {
      throw new BadRequestException('O nome do professor é obrigatório.');
    }

    if (!body?.professorEmail || !this.validarEmail(body.professorEmail)) {
      throw new BadRequestException('O e-mail do professor é inválido.');
    }

    if (body.coordenadorEmail && !this.validarEmail(body.coordenadorEmail)) {
      throw new BadRequestException('O e-mail da coordenação é inválido.');
    }

    if (!body?.sala?.trim() || !body?.dataHorario?.trim()) {
      throw new BadRequestException('Sala e data/horário são obrigatórios.');
    }

    return this.emailService.notificarNovoAgendamento(body);
  }
}