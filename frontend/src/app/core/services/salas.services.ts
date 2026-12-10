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

  private agendamentosSignal = signal<AgendamentoCompleto[]>(this.carregarAgendamentosLocal());
  private salasSignal = signal<SalaInfo[]>([]);
  private ocorrenciasSignal = signal<OcorrenciaTecnica[]>(this.carregarOcorrenciasLocal());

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

  sincronizarComBanco(): void {
    this.http.get<SalaInfo[]>(`${this.apiUrl}/salas`).subscribe({
      next: (salas) => {
        const normalizadas = salas.map(s => ({
          ...s,
          recursos: (s.recursos || []).map(r => r === 'Projetor 4K' ? 'Projetor' : r)
        }));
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
    this.salasSignal.update((lista) =>
      lista.map(s => s.id === salaId ? { ...s, manutencao: true, motivoManutencao: motivo } : s)
    );
    this.http.patch(`${this.apiUrl}/salas/${salaId}/manutencao`, { motivo }).subscribe();
  }

  resolverManutencao(salaId: number): void {
    this.salasSignal.update((lista) =>
      lista.map(s => s.id === salaId ? { ...s, manutencao: false, motivoManutencao: null } : s)
    );
    this.ocorrenciasSignal.update(lista => {
      const atualizada = lista.map(o => o.salaId === salaId ? { ...o, resolvida: true } : o);
      this.salvarOcorrenciasLocal(atualizada);
      return atualizada;
    });
    this.http.patch(`${this.apiUrl}/salas/${salaId}/liberar`, {}).subscribe();
  }

  sugerirSalaAlternativa(salaOcupadaId: number, data: string, horario: string): SalaInfo | null {
    const todasSalas = this.salasSignal();
    const salaOriginal = todasSalas.find(s => s.id === salaOcupadaId);
    const agendamentosNoSlot = this.agendamentosSignal().filter(
      a => a.data === data && a.horario === horario && a.status !== 'Cancelado'
    );
    const idsOcupados = new Set(agendamentosNoSlot.map(a => a.salaId));

    const candidatas = todasSalas.filter(
      s => s.id !== salaOcupadaId && !s.manutencao && !idsOcupados.has(s.id)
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