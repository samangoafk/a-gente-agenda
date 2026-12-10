import { Component, inject, OnInit, OnDestroy, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

import { Header } from '../../shared/components/header/header';
import { CardStatusSala } from '../../shared/components/card-status-sala/card-status-sala';
import { PopUpReservaSala } from '../../shared/components/pop-up-reserva-sala/pop-up-reserva-sala';

import { AuthFacade } from '../../core/facades/auth.facades';
import { SalasService, SalaInfo, OcorrenciaTecnica } from '../../core/services/salas.services';

interface SalaExibicao {
  id: number;
  nome: string;
  tipo: string;
  capacidade: number;
  status: 'livre' | 'ocupado' | 'manutencao';
  proximoHorario?: string;
  recursos: string[];
  motivoManutencao?: string | null;
  ocorrenciaAberta?: OcorrenciaTecnica;
}

interface DiaCalendario {
  data: Date;
  numeroDia: number;
  mesAtual: boolean;
  desabilitado: boolean;
  selecionado: boolean;
  hoje: boolean;
  nomeFeriado?: string;
}

@Component({
  selector: 'app-salas',
  standalone: true,
  imports: [CommonModule, Header, CardStatusSala, PopUpReservaSala],
  templateUrl: './salas.html',
  styleUrl: './salas.css'
})
export class Salas implements OnInit, OnDestroy {
  private router = inject(Router);
  private authFacade = inject(AuthFacade);
  private salasService = inject(SalasService);

  nomeUsuario: string = '';
  perfilUsuario: string = '';

  dataAtualFormatada: string = '';
  private timerId: any;

  exibirCalendario: boolean = false;
  dataReservaSelecionada = signal<Date>(this.obterProximoDiaUtil(new Date()));
  mesExibicaoCalendario: Date = new Date();
  diasCalendario: DiaCalendario[] = [];
  feriadosDoMesExibido: { dia: string; nome: string }[] = [];
  diasDaSemana: string[] = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  exibirModal: boolean = false;
  salaSelecionadaId: number | null = null;
  salaSelecionadaNome: string = '';
  salaSelecionadaStatus: 'livre' | 'ocupado' | 'manutencao' = 'livre';

  filtroAtual = signal<'todos' | 'livre'>('todos');
  recursoSelecionado = signal<string>('Todos');

  readonly opcoesRecursos = ['Todos', '30 PCs', 'Projetor', 'Acessibilidade PCD', 'Ar-condicionado'];

  // Quantidade total de horários disponíveis por dia na tela de agendamentos
  private readonly totalHorariosPorDia = 6;

  sugestaoInteligente = signal<{
    salaOcupadaNome: string;
    motivo: string;
    salaAlternativa: SalaInfo;
  } | null>(null);

  salaParaManutencao = signal<SalaExibicao | null>(null);
  motivoManutencaoInput = signal<string>('');
  feedbackOcorrencia = signal<string | null>(null);

  private salasFallback: SalaInfo[] = [
    { id: 1, nome: 'Laboratório de Informática 01', tipo: 'Laboratório', capacidade: 30, recursos: ['30 PCs', 'Projetor', 'Ar-condicionado'], manutencao: false },
    { id: 2, nome: 'Laboratório de Informática 02', tipo: 'Laboratório', capacidade: 30, recursos: ['30 PCs', 'Projetor', 'Ar-condicionado', 'Acessibilidade PCD'], manutencao: false },
    { id: 3, nome: 'Sala Maker & Robótica', tipo: 'Laboratório', capacidade: 20, recursos: ['Bancadas', 'Impressora 3D', 'Ar-condicionado'], manutencao: false },
    { id: 4, nome: 'Auditório Principal', tipo: 'Auditório', capacidade: 120, recursos: ['Projetor', 'Som Profissional', 'Acessibilidade PCD', 'Ar-condicionado'], manutencao: false },
    { id: 5, nome: 'Sala de Aula 104', tipo: 'Sala Teórica', capacidade: 40, recursos: ['Projetor', 'Quadro Branco', 'Ar-condicionado'], manutencao: false }
  ];

  private formatarDataIso(data: Date): string {
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    const dia = String(data.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }

  listaSalas = computed<SalaExibicao[]>(() => {
    const salasBanco = this.salasService.salas();
    const baseSalas = salasBanco.length > 0 ? salasBanco : this.salasFallback;
    const dataIso = this.formatarDataIso(this.dataReservaSelecionada());
    const agendamentos = this.salasService.todosAgendamentos();
    const ocorrencias = this.salasService.ocorrenciasTecnicas().filter(o => !o.resolvida);

    return baseSalas.map((s) => {
      const recursosLimpos = (s.recursos || []).map(r => r === 'Projetor 4K' ? 'Projetor' : r);
      const ocorrenciaAberta = ocorrencias.find(o => Number(o.salaId) === Number(s.id));

      if (this.salasService.estaEmManutencaoNaData(s, dataIso)) {
        return {
          id: s.id,
          nome: s.nome,
          tipo: s.tipo,
          capacidade: s.capacidade,
          status: 'manutencao',
          recursos: recursosLimpos,
          motivoManutencao: this.salasService.obterMotivoManutencaoNaData(s, dataIso),
          ocorrenciaAberta
        };
      }

      const reservasNoDia = agendamentos.filter(
        (a) => Number(a.salaId) === Number(s.id) && a.data === dataIso && a.status !== 'Cancelado'
      );

      const horariosOcupados = new Set(reservasNoDia.map((a) => a.horario));

      if (horariosOcupados.size >= this.totalHorariosPorDia) {
        return {
          id: s.id,
          nome: s.nome,
          tipo: s.tipo,
          capacidade: s.capacidade,
          status: 'ocupado',
          proximoHorario: reservasNoDia[0]?.horario,
          recursos: recursosLimpos,
          ocorrenciaAberta
        };
      }

      return {
        id: s.id,
        nome: s.nome,
        tipo: s.tipo,
        capacidade: s.capacidade,
        status: 'livre',
        recursos: recursosLimpos,
        ocorrenciaAberta
      };
    });
  });

  salasExibidas = computed<SalaExibicao[]>(() => {
    let lista = this.listaSalas();

    if (this.filtroAtual() === 'livre') {
      lista = lista.filter((s) => s.status === 'livre');
    }

    const rec = this.recursoSelecionado();
    if (rec !== 'Todos') {
      lista = lista.filter((s) => s.recursos.includes(rec));
    }

    return lista;
  });

  ngOnInit(): void {
    const usuario = this.authFacade.obterUsuarioLogado() as any;

    if (usuario) {
      this.nomeUsuario = usuario.nome;
      this.perfilUsuario = usuario.perfil ?? '';
    }

    this.atualizarDataCompleta();
    this.timerId = setInterval(() => {
      this.atualizarDataCompleta();
    }, 1000);

    this.gerarCalendario();
  }

  ngOnDestroy(): void {
    if (this.timerId) clearInterval(this.timerId);
  }

  private atualizarDataCompleta(): void {
    const agora = new Date();
    const dataExtenso = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    const horaExtenso = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    this.dataAtualFormatada = `${dataExtenso} - ${horaExtenso}`.toUpperCase();
  }

  // --- MAPEAMENTO DE FERIADOS NACIONAIS (FIXOS + MÓVEIS) ---
  private obterFeriadoNacional(data: Date): string | undefined {
    const dia = data.getDate();
    const mes = data.getMonth() + 1;
    const ano = data.getFullYear();
    const chaveFixa = `${String(dia).padStart(2, '0')}-${String(mes).padStart(2, '0')}`;

    const feriadosFixos: Record<string, string> = {
      '01-01': 'Confraternização Universal (Ano Novo)',
      '21-04': 'Tiradentes',
      '01-05': 'Dia Mundial do Trabalho',
      '07-09': 'Independência do Brasil',
      '12-10': 'Nossa Senhora Aparecida',
      '02-11': 'Finados',
      '15-11': 'Proclamação da República',
      '20-11': 'Dia Nacional de Zumbi e da Consciência Negra',
      '25-12': 'Natal'
    };

    if (feriadosFixos[chaveFixa]) {
      return feriadosFixos[chaveFixa];
    }

    // Cálculo da Páscoa (Algoritmo de Meeus/Jones/Butcher) para feriados móveis
    const a = ano % 19;
    const b = Math.floor(ano / 100);
    const c = ano % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mesPascoa = Math.floor((h + l - 7 * m + 114) / 31);
    const diaPascoa = ((h + l - 7 * m + 114) % 31) + 1;
    const pascoa = new Date(ano, mesPascoa - 1, diaPascoa);

    const adicionarDias = (base: Date, qtd: number) => {
      const r = new Date(base);
      r.setDate(r.getDate() + qtd);
      return r;
    };

    if (this.mesmasDatas(data, adicionarDias(pascoa, -48))) return 'Segunda-feira de Carnaval';
    if (this.mesmasDatas(data, adicionarDias(pascoa, -47))) return 'Carnaval';
    if (this.mesmasDatas(data, adicionarDias(pascoa, -2))) return 'Paixão de Cristo (Sexta-feira Santa)';
    if (this.mesmasDatas(data, adicionarDias(pascoa, 60))) return 'Corpus Christi';

    return undefined;
  }

  private obterProximoDiaUtil(base: Date): Date {
    const candidata = new Date(base);
    candidata.setHours(0, 0, 0, 0);
    while (
      candidata.getDay() === 0 ||
      candidata.getDay() === 6 ||
      Boolean(this.obterFeriadoNacional(candidata))
    ) {
      candidata.setDate(candidata.getDate() + 1);
    }
    return candidata;
  }

  toggleCalendario(): void {
    this.exibirCalendario = !this.exibirCalendario;
  }

  mudarMes(delta: number): void {
    this.mesExibicaoCalendario = new Date(
      this.mesExibicaoCalendario.getFullYear(),
      this.mesExibicaoCalendario.getMonth() + delta,
      1
    );
    this.gerarCalendario();
  }

  selecionarData(dia: DiaCalendario): void {
    if (dia.desabilitado) return;

    this.dataReservaSelecionada.set(new Date(dia.data));
    this.exibirCalendario = false;
    this.sugestaoInteligente.set(null);
    this.gerarCalendario();
  }

  gerarCalendario(): void {
    const ano = this.mesExibicaoCalendario.getFullYear();
    const mes = this.mesExibicaoCalendario.getMonth();

    const primeiroDia = new Date(ano, mes, 1);
    const ultimoDia = new Date(ano, mes + 1, 0);

    const diaInicialSemana = primeiroDia.getDay();
    const totalDiasMes = ultimoDia.getDate();

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const dias: DiaCalendario[] = [];
    const feriadosMes: { dia: string; nome: string }[] = [];

    const diasMesAnterior = new Date(ano, mes, 0).getDate();
    for (let i = diaInicialSemana - 1; i >= 0; i--) {
      const d = new Date(ano, mes - 1, diasMesAnterior - i);
      dias.push({
        data: d,
        numeroDia: d.getDate(),
        mesAtual: false,
        desabilitado: true,
        selecionado: false,
        hoje: false
      });
    }

    for (let i = 1; i <= totalDiasMes; i++) {
      const d = new Date(ano, mes, i);
      const dataComparacao = new Date(ano, mes, i);
      dataComparacao.setHours(0, 0, 0, 0);

      const diaSemana = d.getDay();
      const ehFimDeSemana = diaSemana === 0 || diaSemana === 6;
      const ehPassado = dataComparacao < hoje;
      const nomeFeriado = this.obterFeriadoNacional(dataComparacao);

      if (nomeFeriado) {
        feriadosMes.push({
          dia: `${String(i).padStart(2, '0')}/${String(mes + 1).padStart(2, '0')}`,
          nome: nomeFeriado
        });
      }

      const desabilitado = ehPassado || ehFimDeSemana || Boolean(nomeFeriado);
      const selecionado = this.mesmasDatas(dataComparacao, this.dataReservaSelecionada());
      const ehHoje = this.mesmasDatas(dataComparacao, hoje);

      dias.push({
        data: d,
        numeroDia: i,
        mesAtual: true,
        desabilitado,
        selecionado,
        hoje: ehHoje,
        nomeFeriado
      });
    }

    const totalPreenchido = dias.length;
    const restante = 42 - totalPreenchido;
    for (let i = 1; i <= restante; i++) {
      const d = new Date(ano, mes + 1, i);
      dias.push({
        data: d,
        numeroDia: i,
        mesAtual: false,
        desabilitado: true,
        selecionado: false,
        hoje: false
      });
    }

    this.diasCalendario = dias;
    this.feriadosDoMesExibido = feriadosMes;
  }

  private mesmasDatas(d1: Date, d2: Date): boolean {
    if (!d1 || !d2) return false;
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  }

  get dataReservaTexto(): string {
    return this.dataReservaSelecionada().toLocaleDateString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: 'long'
    });
  }

  get mesAnoExibicao(): string {
    return this.mesExibicaoCalendario.toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric'
    });
  }

  alterarFiltro(status: 'todos' | 'livre') {
    this.filtroAtual.set(status);
  }

  selecionarRecurso(recurso: string) {
    this.recursoSelecionado.set(recurso);
  }

  abrirModalReserva(id: number) {
    const sala = this.listaSalas().find((s) => s.id === id);
    if (!sala) return;

    if (sala.status === 'ocupado' || sala.status === 'manutencao') {
      const dataIso = this.formatarDataIso(this.dataReservaSelecionada());
      const alternativa = this.salasService.sugerirSalaAlternativa(
        sala.id,
        dataIso,
        sala.proximoHorario || '07:30'
      );

      if (alternativa) {
        this.sugestaoInteligente.set({
          salaOcupadaNome: sala.nome,
          motivo:
            sala.status === 'manutencao'
              ? `em manutenção preventiva (${sala.motivoManutencao || 'verificação técnica'})`
              : `está com todos os horários ocupados neste dia`,
          salaAlternativa: alternativa
        });
      }
    } else {
      this.sugestaoInteligente.set(null);
    }

    this.salaSelecionadaId = sala.id;
    this.salaSelecionadaNome = sala.nome;
    this.salaSelecionadaStatus = sala.status;
    this.exibirModal = true;
  }

  aceitarSugestaoInteligente(salaAlt: SalaInfo): void {
    this.sugestaoInteligente.set(null);
    const dataIso = this.formatarDataIso(this.dataReservaSelecionada());
    this.router.navigate(['/agendamentos', salaAlt.id], {
      queryParams: { data: dataIso, nome: salaAlt.nome, tipo: salaAlt.tipo }
    });
  }

  fecharModal() {
    this.exibirModal = false;
    this.salaSelecionadaId = null;
  }

  confirmarReservaModal() {
    this.exibirModal = false;
    if (this.salaSelecionadaId) {
      const sala = this.listaSalas().find((s) => s.id === this.salaSelecionadaId);
      const dataIso = this.formatarDataIso(this.dataReservaSelecionada());
      this.router.navigate(['/agendamentos', this.salaSelecionadaId], {
        queryParams: { data: dataIso, nome: sala?.nome, tipo: sala?.tipo }
      });
    }
  }

  alterarDataModal() {
    this.exibirModal = false;
    this.exibirCalendario = true;
  }

  abrirModalManutencao(sala: SalaExibicao): void {
    this.salaParaManutencao.set(sala);
    this.motivoManutencaoInput.set('');
  }

  fecharModalManutencao(): void {
    this.salaParaManutencao.set(null);
  }

  atualizarMotivoManutencao(event: Event): void {
    this.motivoManutencaoInput.set((event.target as HTMLInputElement).value);
  }

  confirmarManutencao(): void {
    const sala = this.salaParaManutencao();
    if (!sala) return;

    const motivo = this.motivoManutencaoInput().trim() || 'Verificação técnica solicitada';

    if (this.perfilUsuario === 'Coordenador') {
      this.salasService.colocarSalaEmManutencao(sala.id, motivo);
    } else {
      this.salasService.registrarOcorrenciaTecnica(sala.id, sala.nome, motivo);
      this.feedbackOcorrencia.set(`Chamado técnico registrado para ${sala.nome}. A coordenação já foi notificada!`);
      setTimeout(() => this.feedbackOcorrencia.set(null), 5000);
    }

    this.fecharModalManutencao();
  }

  bloquearSalaPeloCoordenador(sala: SalaExibicao): void {
    const motivo = sala.ocorrenciaAberta?.motivo || 'Manutenção preventiva';
    this.salasService.colocarSalaEmManutencao(sala.id, motivo);
  }

  dispensarOcorrencia(ocorrenciaId: number): void {
    this.salasService.resolverOcorrenciaTecnica(ocorrenciaId);
  }

  liberarSalaManutencao(salaId: number): void {
    const dataIso = this.formatarDataIso(this.dataReservaSelecionada());
    this.salasService.resolverManutencao(salaId, dataIso);
  }
}