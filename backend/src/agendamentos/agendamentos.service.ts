import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class AgendamentosService {
  constructor(private readonly dbService: DatabaseService) {}

  listarSalas() {
    const rows = this.dbService.db.prepare('SELECT * FROM salas').all() as any[];
    return rows.map((r) => ({
      ...r,
      recursos: JSON.parse(r.recursos),
      manutencao: Boolean(r.manutencao),
    }));
  }

  reportarManutencao(salaId: number, motivo: string) {
    this.dbService.db
      .prepare('UPDATE salas SET manutencao = 1, motivoManutencao = ? WHERE id = ?')
      .run(motivo, salaId);
    return { ok: true };
  }

  resolverManutencao(salaId: number) {
    this.dbService.db
      .prepare('UPDATE salas SET manutencao = 0, motivoManutencao = NULL WHERE id = ?')
      .run(salaId);
    return { ok: true };
  }

  listarAgendamentos() {
    const rows = this.dbService.db
      .prepare('SELECT * FROM agendamentos ORDER BY id DESC')
      .all() as any[];
    return rows.map((r) => ({
      ...r,
      checkinRealizado: Boolean(r.checkinRealizado),
    }));
  }

  criarAgendamento(dados: any) {
    const stmt = this.dbService.db.prepare(`
      INSERT INTO agendamentos (
        salaId, salaNome, tipo, professorId, professorNome, materia,
        data, dataFormatada, dia, mes, horario, status, descricao
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const info = stmt.run(
      dados.salaId,
      dados.salaNome,
      dados.tipo,
      dados.professorId,
      dados.professorNome,
      dados.materia,
      dados.data,
      dados.dataFormatada,
      dados.dia,
      dados.mes,
      dados.horario,
      dados.status || 'Pendente',
      dados.descricao || null
    );

    return { id: Number(info.lastInsertRowid), ...dados, checkinRealizado: false };
  }

  atualizarStatus(id: number, status: string) {
    this.dbService.db
      .prepare('UPDATE agendamentos SET status = ? WHERE id = ?')
      .run(status, id);
    return { id, status };
  }

  realizarCheckin(id: number) {
    const agora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    this.dbService.db
      .prepare('UPDATE agendamentos SET checkinRealizado = 1, horarioCheckin = ? WHERE id = ?')
      .run(agora, id);
    return { id, checkinRealizado: true, horarioCheckin: agora };
  }
}