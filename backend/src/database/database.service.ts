import { Injectable, OnModuleInit } from '@nestjs/common';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';

@Injectable()
export class DatabaseService implements OnModuleInit {
  public db: DatabaseSync;

  constructor() {
    const dbPath = join(process.cwd(), 'database.sqlite');
    this.db = new DatabaseSync(dbPath);
  }

  onModuleInit() {
    this.criarTabelas();
    this.popularDadosIniciais();
  }

  private criarTabelas() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        login TEXT UNIQUE NOT NULL,
        senha TEXT NOT NULL,
        perfil TEXT NOT NULL,
        materia TEXT
      );

      CREATE TABLE IF NOT EXISTS salas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        tipo TEXT NOT NULL,
        capacidade INTEGER NOT NULL,
        recursos TEXT NOT NULL,
        manutencao INTEGER DEFAULT 0,
        motivoManutencao TEXT
      );

      CREATE TABLE IF NOT EXISTS agendamentos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        salaId INTEGER NOT NULL,
        salaNome TEXT NOT NULL,
        tipo TEXT NOT NULL,
        professorId INTEGER NOT NULL,
        professorNome TEXT NOT NULL,
        materia TEXT NOT NULL,
        data TEXT NOT NULL,
        dataFormatada TEXT NOT NULL,
        dia TEXT NOT NULL,
        mes TEXT NOT NULL,
        horario TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Pendente',
        descricao TEXT,
        checkinRealizado INTEGER DEFAULT 0,
        horarioCheckin TEXT
      );
    `);
  }

  private popularDadosIniciais() {
    const totalUsuarios = this.db.prepare('SELECT COUNT(*) as total FROM usuarios').get() as { total: number };
    if (totalUsuarios.total === 0) {
      const insertUser = this.db.prepare(
        'INSERT INTO usuarios (nome, login, senha, perfil, materia) VALUES (?, ?, ?, ?, ?)'
      );
      insertUser.run('Adam Castro', 'adamuscastro133@gmail.com', '12345', 'Professor', 'Design de Interfaces');
      insertUser.run('Matheus Dias', 'matheus.a.dias.contato@gmail.com', '12345', 'Professor', 'Desenvolvimento Web');
      insertUser.run('Yuri', 'yurim.contato@gmail.com', '12345', 'Coordenador', null);
    }

    const totalSalas = this.db.prepare('SELECT COUNT(*) as total FROM salas').get() as { total: number };
    if (totalSalas.total === 0) {
      const insertSala = this.db.prepare(
        'INSERT INTO salas (nome, tipo, capacidade, recursos, manutencao) VALUES (?, ?, ?, ?, ?)'
      );
      insertSala.run('Laboratório de Informática 01', 'Laboratório', 30, JSON.stringify(['30 PCs', 'Projetor 4K', 'Ar-condicionado']), 0);
      insertSala.run('Laboratório de Informática 02', 'Laboratório', 30, JSON.stringify(['30 PCs', 'Projetor 4K', 'Ar-condicionado', 'Acessibilidade PCD']), 0);
      insertSala.run('Sala Maker & Robótica', 'Laboratório', 20, JSON.stringify(['Bancadas', 'Impressora 3D', 'Ar-condicionado']), 0);
      insertSala.run('Auditório Principal', 'Auditório', 120, JSON.stringify(['Projetor 4K', 'Som Profissional', 'Acessibilidade PCD', 'Ar-condicionado']), 0);
      insertSala.run('Sala de Aula 104', 'Sala Teórica', 40, JSON.stringify(['Projetor', 'Quadro Branco', 'Ar-condicionado']), 0);
    }
  }
}