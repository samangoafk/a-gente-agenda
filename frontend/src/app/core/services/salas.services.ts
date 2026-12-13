import { Injectable, inject, PLATFORM_ID, signal, computed } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Agendamento } from '../../models/agendamento.model';
import { AuthService } from './auth.services';

export interface SalaInfo {
  id: number;
  nome: string;
  tipo: string;
  capacidade: number;
  recursos: string[];
  manutencao: boolean;
  motivoManutencao?: string | null;
  datasManutencao?: string[];
}

export interface AgendamentoCompleto extends Agendamento {
  checkinRealizado?: boolean;
  horarioCheckin?: string;
}

export interface OcorrenciaTecnica {
  id: number;
  salaId: number;
  salaNome: string;
  motivo: string;
  reportadoPor: string;
  dataHora: string;
  resolvida: boolean;
}

interface ConfigManutencaoSala {
  diasPorMes: number[][];
  motivo: string;
}

const SALAS_PADRAO: SalaInfo[] = [
  { id: 1, nome: 'Laboratório de Informática 01', tipo: 'Laboratório', capacidade: 30, recursos: ['30 PCs', 'Projetor', 'Ar-condicionado'], manutencao: false },
  { id: 2, nome: 'Laboratório de Informática 02', tipo: 'Laboratório', capacidade: 30, recursos: ['30 PCs', 'Projetor', 'Ar-condicionado', 'Acessibilidade PCD'], manutencao: false },
  { id: 3, nome: 'Sala Maker & Robótica', tipo: 'Laboratório', capacidade: 20, recursos: ['Bancadas', 'Impressora 3D', 'Ar-condicionado'], manutencao: false },
  { id: 4, nome: 'Auditório Principal', tipo: 'Auditório', capacidade: 120, recursos: ['Projetor', 'Som Profissional', 'Acessibilidade PCD', 'Ar-condicionado'], manutencao: false },
  { id: 5, nome: 'Sala de Aula 104', tipo: 'Sala Teórica', capacidade: 40, recursos: ['Projetor', 'Quadro Branco', 'Ar-condicionado'], manutencao: false }
];

// Os 3 horários reserváveis na tela de agendamentos
const HORARIOS_RESERVAVEIS = ['07:30', '13:30', '15:20'];

// Dias espalhados para o mês atual + próximos 5 meses (ajustados automaticamente se caírem no fim de semana)
const CONFIG_MANUTENCOES: Record<number, ConfigManutencaoSala> = {
  1: {
    diasPorMes: [[4, 16], [14, 27], [11, 24], [18, 30], [8, 22], [15, 29]],
    motivo: 'Manutenção preventiva nos computadores e rede elétrica'
  },
  2: {
    diasPorMes: [[8, 22], [7, 21], [9, 25], [12, 26], [14, 28], [6, 19]],
    motivo: 'Calibração do projetor e revisão do ar-condicionado'
  },
  3: {
    diasPorMes: [[11, 18], [12, 28], [4, 19], [11, 25], [6, 20], [10, 24]],
    motivo: 'Inspeção técnica de equipamentos e bancadas'
  },
  4: {
    diasPorMes: [[15, 29], [5, 19], [9, 23], [13, 24], [11, 27], [8, 21]],
    motivo: 'Manutenção periódica de climatização e iluminação'
  },
  5: {
    diasPorMes: [[9, 23], [8, 20], [4, 17], [5, 19], [7, 21], [11, 25]],
    motivo: 'Revisão do sistema de áudio, projetor e acústica'
  },
  6: {
    diasPorMes: [[14, 21], [15, 27], [10, 23], [16, 30], [12, 26], [9, 22]],
    motivo: 'Manutenção preventiva de infraestrutura'
  }
};

// Padrões de dias lotados nos próximos 4 meses distribuídos pelas salas do banco
const PADROES_DIAS_OCUPADOS: number[][][] = [
  [[17, 29], [12, 22], [10, 20], [16, 25]],
  [[16, 28], [13, 26], [12, 24], [17, 27]],
  [[18, 30], [15, 28], [13, 26], [19, 31]],
  [[19, 31], [16, 29], [18, 27], [20, 29]]
];

const SLOTS_LOTACAO_DIA = [
  {
    horario: '07:30 — 09:10',
    professorId: -101,
    professorNome: 'Prof. Ricardo Almeida',
    professorEmail: 'ricardo.almeida@escola.edu.br',
    materia: 'Banco de Dados'
  },
  {
    horario: '13:30 — 15:10',
    professorId: -102,
    professorNome: 'Profª. Fernanda Costa',
    professorEmail: 'fernanda.costa@escola.edu.br',
    materia: 'Desenvolvimento Web'
  },
  {
    horario: '15:20 — 17:00',
    professorId: -103,
    professorNome: 'Prof. Lucas Mendes',
    professorEmail: 'lucas.mendes@escola.edu.br',
    materia: 'Redes e Infraestrutura'
  }
];

@Injectable({
  providedIn: 'root'
})
export class SalasService {
  private authService = inject(AuthService);
  private platformId = inject(PLATFORM_ID);
  private http = inject(HttpClient);

  private readonly apiUrl = 'http://localhost:3001/api';

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  private readonly hojeUtilIso = this.obterProximoDiaUtilIso(new Date());
  private readonly agendaManutencoes = this.gerarAgendaManutencoes();

  private salasSignal = signal<SalaInfo[]>(this.criarSalasPadrao());
  private agendamentosSignal = signal<AgendamentoCompleto[]>(
    this.mesclarComOcupacoesSimuladas(this.carregarAgendamentosLocal(), this.salasSignal())
  );
  private ocorrenciasSignal = signal<OcorrenciaTecnica[]>(this.carregarOcorrenciasLocal());
  private manutencoesLiberadasSignal = signal<Record<string, boolean>>({});

  salas = this.salasSignal.asReadonly();
  todosAgendamentos = this.agendamentosSignal.asReadonly();
  ocorrenciasTecnicas = this.ocorrenciasSignal.asReadonly();

  meusAgendamentos = computed(() => {
    const usuario = this.authService.usuarioLogado();
    if (!usuario) return [];
    return this.agendamentosSignal().filter(
      a => Number(a.professorId) === Number(usuario.id)
    );
  });

  kpisExecutivos = computed(() => {
    const lista = this.agendamentosSignal();
    const total = lista.length;
    const confirmados = lista.filter(a => a.status === 'Confirmado').length;
    const pendentes = lista.filter(a => a.status === 'Pendente').length;
    const checkins = lista.filter(a => a.checkinRealizado).length;

    const horasEconomizadas = Number(((total * 8) / 60).toFixed(1));
    const taxaCheckin = confirmados > 0 ? Math.round((checkins / confirmados) * 100) : 100;

    const contagemPorSala: Record<string, number> = {};
    lista.forEach(a => {
      contagemPorSala[a.salaNome] = (contagemPorSala[a.salaNome] || 0) + 1;
    });

    const rankingSalas = Object.entries(contagemPorSala)
      .map(([nome, qtd]) => ({ nome, qtd }))
      .sort((a, b) => b.qtd - a.qtd);

    const salaMaisDisputada = rankingSalas[0] || { nome: 'Laboratório de Informática 01', qtd: 0 };

    return {
      total,
      confirmados,
      pendentes,
      checkins,
      horasEconomizadas,
      taxaCheckin,
      salaMaisDisputada,
      rankingSalas
    };
  });

  constructor() {
    if (this.isBrowser) {
      this.sincronizarComBanco();
    }
  }

  private criarSalasPadrao(): SalaInfo[] {
    return SALAS_PADRAO.map((s) => ({
      ...s,
      recursos: [...s.recursos],
      datasManutencao: this.obterConfigAgendaSala(s.id).datas
    }));
  }

  private formatarIsoLocal(data: Date): string {
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    const dia = String(data.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }

  private ehDiaNaoUtil(data: Date): boolean {
    if (data.getDay() === 0 || data.getDay() === 6) return true;
    const mmdd = `${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
    return ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].includes(mmdd);
  }

  private obterProximoDiaUtilIso(base: Date): string {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    while (this.ehDiaNaoUtil(d)) {
      d.setDate(d.getDate() + 1);
    }
    return this.formatarIsoLocal(d);
  }

  private somarDiasUteisIso(dataIsoBase: string, qtdDiasUteis: number): string {
    const [ano, mes, dia] = dataIsoBase.split('-').map(Number);
    const d = new Date(ano, mes - 1, dia);
    let restantes = qtdDiasUteis;

    while (restantes > 0) {
      d.setDate(d.getDate() + 1);
      if (!this.ehDiaNaoUtil(d)) {
        restantes--;
      }
    }

    return this.formatarIsoLocal(d);
  }

  private ajustarParaDiaUtil(ano: number, mesIndex: number, dia: number): string {
    const ultimoDiaMes = new Date(ano, mesIndex + 1, 0).getDate();
    const diaSeguro = Math.min(dia, ultimoDiaMes);
    const data = new Date(ano, mesIndex, diaSeguro);

    while (this.ehDiaNaoUtil(data)) {
      data.setDate(data.getDate() + 1);
    }

    return this.formatarIsoLocal(data);
  }

  private gerarAgendaManutencoes(): Record<number, { datas: string[]; motivo: string }> {
    const agora = new Date();
    const anoBase = agora.getFullYear();
    const mesBase = agora.getMonth();
    const resultado: Record<number, { datas: string[]; motivo: string }> = {};

    Object.entries(CONFIG_MANUTENCOES).forEach(([idStr, cfg]) => {
      const id = Number(idStr);
      const datasSet = new Set<string>();

      cfg.diasPorMes.forEach((dias, offsetMes) => {
        const ref = new Date(anoBase, mesBase + offsetMes, 1);
        dias.forEach((dia) => {
          datasSet.add(this.ajustarParaDiaUtil(ref.getFullYear(), ref.getMonth(), dia));
        });
      });

      if (id === 3) {
        datasSet.add(this.hojeUtilIso);
      }

      resultado[id] = {
        datas: Array.from(datasSet).sort(),
        motivo: cfg.motivo
      };
    });

    return resultado;
  }

  private salaEmManutencaoBaseNaData(sala: SalaInfo, dataIso: string): boolean {
    if (sala.manutencao) return true;
    const datas = sala.datasManutencao ?? this.obterConfigAgendaSala(Number(sala.id)).datas;
    return datas.includes(dataIso);
  }

  private gerarOcupacoesSimuladas(salasAtuais: SalaInfo[]): AgendamentoCompleto[] {
    if (salasAtuais.length === 0) return [];

    const agora = new Date();
    const anoBase = agora.getFullYear();
    const mesBase = agora.getMonth();
    const simulados: AgendamentoCompleto[] = [];
    let proximoIdNegativo = -10001;

    // Garante que a 1ª sala operacional já apareça OCUPADA no próximo dia útil (hojeUtilIso)
    const candidatasHoje = salasAtuais.filter(
      (s) => !this.salaEmManutencaoBaseNaData(s, this.hojeUtilIso)
    );
    const salaOcupadaHojeId = candidatasHoje.length >= 2 ? Number(candidatasHoje[0].id) : null;

    salasAtuais.forEach((sala, index) => {
      const salaId = Number(sala.id);
      const datasOcupadas = new Set<string>();

      if (salaOcupadaHojeId !== null && salaId === salaOcupadaHojeId) {
        datasOcupadas.add(this.hojeUtilIso);
      }

      // Espalha dias ocupados logo nos próximos dias úteis para facilitar navegação no calendário
      const dataProxima = this.somarDiasUteisIso(this.hojeUtilIso, index + 1);
      if (!this.salaEmManutencaoBaseNaData(sala, dataProxima)) {
        datasOcupadas.add(dataProxima);
      }

      // Espalha dias ocupados nos próximos 4 meses
      const padrao = PADROES_DIAS_OCUPADOS[index % PADROES_DIAS_OCUPADOS.length];
      padrao.forEach((dias, offsetMes) => {
        const ref = new Date(anoBase, mesBase + offsetMes, 1);
        dias.forEach((dia) => {
          const dataIso = this.ajustarParaDiaUtil(ref.getFullYear(), ref.getMonth(), dia);
          if (!this.salaEmManutencaoBaseNaData(sala, dataIso)) {
            datasOcupadas.add(dataIso);
          }
        });
      });

      datasOcupadas.forEach((dataIso) => {
        const [ano, mes, dia] = dataIso.split('-').map(Number);
        const dataObj = new Date(ano, mes - 1, dia);
        const dataFormatada = dataObj.toLocaleDateString('pt-BR', {
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        });
        const mesCurto = dataObj
          .toLocaleDateString('pt-BR', { month: 'short' })
          .replace('.', '')
          .toUpperCase();

        SLOTS_LOTACAO_DIA.forEach((slot) => {
          simulados.push({
            id: proximoIdNegativo--,
            salaId: sala.id,
            salaNome: sala.nome,
            tipo: sala.tipo.toUpperCase(),
            professorId: slot.professorId,
            professorNome: slot.professorNome,
            professorEmail: slot.professorEmail,
            materia: slot.materia,
            data: dataIso,
            dataFormatada,
            dia: String(dia).padStart(2, '0'),
            mes: mesCurto,
            horario: slot.horario,
            status: 'Confirmado',
            checkinRealizado: true
          });
        });
      });
    });

    return simulados;
  }

  private mesclarComOcupacoesSimuladas(
    listaBase: AgendamentoCompleto[],
    salasAtuais: SalaInfo[]
  ): AgendamentoCompleto[] {
    const reais = listaBase.filter((a) => Number(a.id) > 0);
    const chavesExistentes = new Set(
      reais
        .filter((a) => a.status !== 'Cancelado')
        .map((a) => `${Number(a.salaId)}_${a.data}_${a.horario?.trim().slice(0, 5)}`)
    );

    const simulados = this.gerarOcupacoesSimuladas(salasAtuais).filter((sim) => {
      const chave = `${Number(sim.salaId)}_${sim.data}_${sim.horario.slice(0, 5)}`;
      return !chavesExistentes.has(chave);
    });

    return [...reais, ...simulados];
  }

  private obterConfigAgendaSala(salaId: number): { datas: string[]; motivo: string } {
    if (this.agendaManutencoes[salaId]) {
      return this.agendaManutencoes[salaId];
    }
    const chaves = Object.keys(this.agendaManutencoes).map(Number);
    const chaveFallback = chaves[(Math.abs(salaId - 1)) % chaves.length];
    return this.agendaManutencoes[chaveFallback] ?? { datas: [], motivo: 'Manutenção preventiva programada' };
  }

  estaEmManutencaoNaData(sala: SalaInfo | number, dataIso?: string): boolean {
    const salaObj = typeof sala === 'number'
      ? this.salasSignal().find(s => Number(s.id) === Number(sala))
      : sala;

    if (!salaObj) return false;

    const alvo = dataIso || this.hojeUtilIso;
    const liberadas = this.manutencoesLiberadasSignal();
    const chave = `${salaObj.id}_${alvo}`;

    if (liberadas[chave]) return false;
    if (salaObj.manutencao) return true;

    const datas = salaObj.datasManutencao ?? this.obterConfigAgendaSala(Number(salaObj.id)).datas;
    return datas.includes(alvo);
  }

  estaLotadaNaData(sala: SalaInfo | number, dataIso?: string): boolean {
    const salaId = typeof sala === 'number' ? Number(sala) : Number(sala.id);
    const alvo = dataIso || this.hojeUtilIso;

    const horariosOcupados = new Set(
      this.agendamentosSignal()
        .filter(
          (a) =>
            Number(a.salaId) === salaId &&
            a.data === alvo &&
            a.status !== 'Cancelado'
        )
        .map((a) => a.horario?.trim().slice(0, 5))
        .filter(Boolean)
    );

    return HORARIOS_RESERVAVEIS.every((h) => horariosOcupados.has(h));
  }

  obterMotivoManutencaoNaData(sala: SalaInfo | number, dataIso?: string): string | null {
    const salaObj = typeof sala === 'number'
      ? this.salasSignal().find(s => Number(s.id) === Number(sala))
      : sala;

    if (!salaObj) return null;

    const alvo = dataIso || this.hojeUtilIso;
    const liberadas = this.manutencoesLiberadasSignal();
    if (liberadas[`${salaObj.id}_${alvo}`]) return null;

    if (salaObj.manutencao) {
      return salaObj.motivoManutencao || 'Sala temporariamente em manutenção';
    }

    const cfg = this.obterConfigAgendaSala(Number(salaObj.id));
    const datas = salaObj.datasManutencao ?? cfg.datas;
    if (datas.includes(alvo)) {
      return cfg.motivo;
    }

    return null;
  }

  sincronizarComBanco(): void {
    this.http.get<SalaInfo[]>(`${this.apiUrl}/salas`).subscribe({
      next: (salas) => {
        if (!salas || salas.length === 0) return;
        const normalizadas = salas.map(s => {
          const cfg = this.obterConfigAgendaSala(Number(s.id));
          return {
            ...s,
            recursos: (s.recursos || []).map(r => r === 'Projetor 4K' ? 'Projetor' : r),
            datasManutencao: cfg.datas
          };
        });
        this.salasSignal.set(normalizadas);
        this.agendamentosSignal.update((atuais) =>
          this.mesclarComOcupacoesSimuladas(atuais, normalizadas)
        );
      },
      error: () => console.warn('Backend offline: usando dados locais.')
    });

    this.http.get<AgendamentoCompleto[]>(`${this.apiUrl}/agendamentos`).subscribe({
      next: (lista) => {
        if (Array.isArray(lista)) {
          if (lista.length > 0) {
            this.salvarNoStorage(lista);
          }
          const base = lista.length > 0 ? lista : this.carregarAgendamentosLocal();
          this.agendamentosSignal.set(
            this.mesclarComOcupacoesSimuladas(base, this.salasSignal())
          );
        }
      },
      error: () => console.warn('Usando agendamentos do localStorage.')
    });
  }

  private carregarAgendamentosLocal(): AgendamentoCompleto[] {
    if (this.isBrowser) {
      const dados = localStorage.getItem('agendamentos');
      if (dados) {
        try {
          const parsed = JSON.parse(dados);
          return Array.isArray(parsed) ? parsed.filter((a: AgendamentoCompleto) => Number(a.id) > 0) : [];
        } catch {
          return [];
        }
      }
    }
    return [];
  }

  private salvarNoStorage(lista: AgendamentoCompleto[]): void {
    if (this.isBrowser) {
      const apenasReais = lista.filter((a) => Number(a.id) > 0);
      localStorage.setItem('agendamentos', JSON.stringify(apenasReais));
    }
  }

  private carregarOcorrenciasLocal(): OcorrenciaTecnica[] {
    if (this.isBrowser) {
      const dados = localStorage.getItem('ocorrencias_tecnicas');
      if (dados) {
        try {
          return JSON.parse(dados);
        } catch {
          return [];
        }
      }
    }
    return [];
  }

  private salvarOcorrenciasLocal(lista: OcorrenciaTecnica[]): void {
    if (this.isBrowser) {
      localStorage.setItem('ocorrencias_tecnicas', JSON.stringify(lista));
    }
  }

  adicionarAgendamento(novoAgendamento: Omit<Agendamento, 'id'>): void {
    const agendamentoTemp: AgendamentoCompleto = {
      ...novoAgendamento,
      id: Date.now(),
      checkinRealizado: false
    };

    this.agendamentosSignal.update((lista) => {
      const novaLista = [agendamentoTemp, ...lista];
      this.salvarNoStorage(novaLista);
      return novaLista;
    });

    this.http.post<AgendamentoCompleto>(`${this.apiUrl}/agendamentos`, novoAgendamento).subscribe({
      next: (salvoNoBanco) => {
        this.agendamentosSignal.update((lista) => {
          const atualizada = lista.map(a => a.id === agendamentoTemp.id ? salvoNoBanco : a);
          this.salvarNoStorage(atualizada);
          return atualizada;
        });
      }
    });
  }

  atualizarStatus(id: number, status: 'Confirmado' | 'Pendente' | 'Cancelado'): void {
    this.agendamentosSignal.update((lista) => {
      const novaLista = lista.map((a) =>
        a.id === id ? { ...a, status } : a
      );
      this.salvarNoStorage(novaLista);
      return novaLista;
    });

    if (id > 0) {
      this.http.patch(`${this.apiUrl}/agendamentos/${id}/status`, { status }).subscribe();
    }
  }

  registrarOcorrenciaTecnica(salaId: number, salaNome: string, motivo: string): void {
    const usuario = this.authService.usuarioLogado();
    const nova: OcorrenciaTecnica = {
      id: Date.now(),
      salaId,
      salaNome,
      motivo,
      reportadoPor: usuario?.nome || 'Docente',
      dataHora: new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
      resolvida: false
    };

    this.ocorrenciasSignal.update(lista => {
      const atualizada = [nova, ...lista];
      this.salvarOcorrenciasLocal(atualizada);
      return atualizada;
    });
  }

  resolverOcorrenciaTecnica(ocorrenciaId: number): void {
    this.ocorrenciasSignal.update(lista => {
      const atualizada = lista.map(o => o.id === ocorrenciaId ? { ...o, resolvida: true } : o);
      this.salvarOcorrenciasLocal(atualizada);
      return atualizada;
    });
  }

  colocarSalaEmManutencao(salaId: number, motivo: string): void {
    this.manutencoesLiberadasSignal.update((mapa) => {
      const copia = { ...mapa };
      Object.keys(copia).forEach((k) => {
        if (k.startsWith(`${salaId}_`)) delete copia[k];
      });
      return copia;
    });

    this.salasSignal.update((lista) =>
      lista.map(s => Number(s.id) === Number(salaId) ? { ...s, manutencao: true, motivoManutencao: motivo } : s)
    );
    this.http.patch(`${this.apiUrl}/salas/${salaId}/manutencao`, { motivo }).subscribe();
  }

  resolverManutencao(salaId: number, dataIso?: string): void {
    const alvo = dataIso || this.hojeUtilIso;

    this.manutencoesLiberadasSignal.update((mapa) => ({
      ...mapa,
      [`${salaId}_${alvo}`]: true
    }));

    this.salasSignal.update((lista) =>
      lista.map(s => {
        if (Number(s.id) !== Number(salaId)) return s;
        return {
          ...s,
          manutencao: false,
          motivoManutencao: null,
          datasManutencao: (s.datasManutencao ?? []).filter(d => d !== alvo)
        };
      })
    );
    this.ocorrenciasSignal.update(lista => {
      const atualizada = lista.map(o => Number(o.salaId) === Number(salaId) ? { ...o, resolvida: true } : o);
      this.salvarOcorrenciasLocal(atualizada);
      return atualizada;
    });
    this.http.patch(`${this.apiUrl}/salas/${salaId}/liberar`, {}).subscribe();
  }

  // Recomendação inteligente: busca sala disponível mais semelhante (tipo + recursos + capacidade)
  sugerirSalaAlternativa(salaOcupadaId: number, data: string, horario?: string): SalaInfo | null {
    const todasSalas = this.salasSignal().length > 0 ? this.salasSignal() : this.criarSalasPadrao();
    const salaOriginal = todasSalas.find(s => Number(s.id) === Number(salaOcupadaId));
    const agendamentosNoDia = this.agendamentosSignal().filter(
      a => a.data === data && a.status !== 'Cancelado'
    );
    const inicioAlvo = horario ? horario.trim().slice(0, 5) : null;

    const candidatas = todasSalas.filter(s => {
      if (Number(s.id) === Number(salaOcupadaId)) return false;
      if (this.estaEmManutencaoNaData(s, data)) return false;
      if (this.estaLotadaNaData(s, data)) return false;

      if (inicioAlvo) {
        const ocupadoNoHorario = agendamentosNoDia.some(
          a => Number(a.salaId) === Number(s.id) && a.horario?.trim().slice(0, 5) === inicioAlvo
        );
        if (ocupadoNoHorario) return false;
      }

      return true;
    });

    if (candidatas.length === 0) return null;
    if (!salaOriginal) return candidatas[0];

    const recursosOriginais = new Set(
      (salaOriginal.recursos || []).map(r => r.toLowerCase())
    );

    const pontuar = (sala: SalaInfo): number => {
      let pontos = 0;
      if (sala.tipo === salaOriginal.tipo) pontos += 10;

      const recursosComuns = (sala.recursos || []).filter(r =>
        recursosOriginais.has(r.toLowerCase())
      ).length;
      pontos += recursosComuns * 3;

      if (sala.capacidade >= salaOriginal.capacidade) pontos += 2;
      return pontos;
    };

    const ordenadas = [...candidatas].sort((a, b) => {
      const diffPontos = pontuar(b) - pontuar(a);
      if (diffPontos !== 0) return diffPontos;
      return Math.abs(a.capacidade - salaOriginal.capacidade) - Math.abs(b.capacidade - salaOriginal.capacidade);
    });

    return ordenadas[0];
  }

  atualizarDescricao(id: number, descricao: string): boolean {
    const usuario = this.authService.usuarioLogado();
    if (!usuario) return false;

    let alterado = false;

    this.agendamentosSignal.update((lista) => {
      const novaLista = lista.map((a) => {
        if (a.id === id && Number(a.professorId) === Number(usuario.id) && a.status === 'Pendente') {
          alterado = true;
          return { ...a, descricao: descricao.trim() || undefined };
        }
        return a;
      });

      if (alterado) {
        this.salvarNoStorage(novaLista);
      }

      return novaLista;
    });

    return alterado;
  }
}