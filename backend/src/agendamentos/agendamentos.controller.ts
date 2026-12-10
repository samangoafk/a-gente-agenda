import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { AgendamentosService } from './agendamentos.service.js';

@Controller('api')
export class AgendamentosController {
  constructor(private readonly agendamentosService: AgendamentosService) {}

  @Get('salas')
  listarSalas() {
    return this.agendamentosService.listarSalas();
  }

  @Patch('salas/:id/manutencao')
  reportarManutencao(@Param('id') id: string, @Body('motivo') motivo: string) {
    return this.agendamentosService.reportarManutencao(Number(id), motivo);
  }

  @Patch('salas/:id/liberar')
  resolverManutencao(@Param('id') id: string) {
    return this.agendamentosService.resolverManutencao(Number(id));
  }

  @Get('agendamentos')
  listarAgendamentos() {
    return this.agendamentosService.listarAgendamentos();
  }

  @Post('agendamentos')
  criarAgendamento(@Body() dados: any) {
    return this.agendamentosService.criarAgendamento(dados);
  }

  @Patch('agendamentos/:id/status')
  atualizarStatus(@Param('id') id: string, @Body('status') status: string) {
    return this.agendamentosService.atualizarStatus(Number(id), status);
  }

  @Patch('agendamentos/:id/checkin')
  realizarCheckin(@Param('id') id: string) {
    return this.agendamentosService.realizarCheckin(Number(id));
  }
}