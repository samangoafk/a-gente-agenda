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

  private agendamentosSignal = signal<AgendamentoCompleto[]>(this.carregarAgendamentosLocal());
  private salasSignal = signal<SalaInfo[]>([]);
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

  private formatarIsoLocal(data: Date): string {
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    const dia = String(data.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }

  private obterProximoDiaUtilIso(base: Date): string {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    while (d.getDay() === 0 || d.getDay() === 6) {
      d.setDate(d.getDate() + 1);
    }
    return this.formatarIsoLocal(d);
  }

  private ajustarParaDiaUtil(ano: number, mesIndex: number, dia: number): string {
    const ultimoDiaMes = new Date(ano, mesIndex + 1, 0).getDate();
    const diaSeguro = Math.min(dia, ultimoDiaMes);
    const data = new Date(ano, mesIndex, diaSeguro);

    if (data.getDay() === 6) data.setDate(data.getDate() + 2);
    else if (data.getDay() === 0) data.setDate(data.getDate() + 1);

    // Evita Natal e Ano Novo
    const mmdd = `${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
    if (mmdd === '12-25' || mmdd === '01-01') {
      data.setDate(data.getDate() + 1);
      while (data.getDay() === 0 || data.getDay() === 6) {
        data.setDate(data.getDate() + 1);
      }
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

      // Mantém a Sala 3 em manutenção no dia útil atual para visualização imediata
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
        const normalizadas = salas.map(s => {
          const cfg = this.obterConfigAgendaSala(Number(s.id));
          return {
            ...s,
            recursos: (s.recursos || []).map(r => r === 'Projetor 4K' ? 'Projetor' : r),
            datasManutencao: cfg.datas
          };
        });
        this.salasSignal.set(normalizadas);
      },
      error: () => console.warn('Backend offline: usando dados locais.')
    });

    this.http.get<AgendamentoCompleto[]>(`${this.apiUrl}/agendamentos`).subscribe({
      next: (lista) => {
        if (lista && lista.length > 0) {
          this.agendamentosSignal.set(lista);
          this.salvarNoStorage(lista);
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
          return JSON.parse(dados);
        } catch {
          return [];
        }
      }
    }
    return [];
  }

  private salvarNoStorage(lista: AgendamentoCompleto[]): void {
    if (this.isBrowser) {
      localStorage.setItem('agendamentos', JSON.stringify(lista));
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

    this.http.patch(`${this.apiUrl}/agendamentos/${id}/status`, { status }).subscribe();
  }

  // Professor registra ocorrência técnica SEM bloquear a sala automaticamente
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

  // Ação exclusiva do Coordenador: bloqueia de fato a sala em manutenção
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

  sugerirSalaAlternativa(salaOcupadaId: number, data: string, horario: string): SalaInfo | null {
    const todasSalas = this.salasSignal();
    const salaOriginal = todasSalas.find(s => Number(s.id) === Number(salaOcupadaId));
    const agendamentosNoSlot = this.agendamentosSignal().filter(
      a => a.data === data && a.horario === horario && a.status !== 'Cancelado'
    );
    const idsOcupados = new Set(agendamentosNoSlot.map(a => Number(a.salaId)));

    const candidatas = todasSalas.filter(
      s => Number(s.id) !== Number(salaOcupadaId) && !this.estaEmManutencaoNaData(s, data) && !idsOcupados.has(Number(s.id))
    );

    if (candidatas.length === 0) return null;

    if (salaOriginal) {
      const mesmoTipo = candidatas.find(s => s.tipo === salaOriginal.tipo);
      if (mesmoTipo) return mesmoTipo;
    }

    return candidatas[0];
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