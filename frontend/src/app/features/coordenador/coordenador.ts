import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, TimeoutError } from 'rxjs';
import { Header } from '../../shared/components/header/header';
import { SalasService } from '../../core/services/salas.services';
import { AuthService } from '../../core/services/auth.services';
import { NotificacaoService } from '../../core/services/notificacao.services';
import { Agendamento } from '../../models/agendamento.model';

type FiltroStatus = 'Pendente' | 'Confirmado' | 'Cancelado' | 'Todos';

@Component({
  selector: 'app-coordenador',
  standalone: true,
  imports: [CommonModule, Header],
  templateUrl: './coordenador.html',
  styleUrl: './coordenador.css'
})
export class Coordenador {
  private salasService = inject(SalasService);
  private authService = inject(AuthService);
  private notificacaoService = inject(NotificacaoService);

  nomeUsuario = computed(() => this.authService.usuarioLogado()?.nome ?? '');

  filtroAtual = signal<FiltroStatus>('Pendente');
  busca = signal('');
  processandoId = signal<number | null>(null);
  feedbackEmail = signal<{ tipo: 'sucesso' | 'aviso'; texto: string } | null>(null);

  // Controla os cards que estão deslizando para fora ao serem aprovados/recusados
  cardsSaindo = signal<Record<number, 'aprovado' | 'recusado'>>({});

  // Modal de recusa com motivo opcional
  recusaAberta = signal<Agendamento | null>(null);
  motivoRecusa = signal('');

  filtros: FiltroStatus[] = ['Pendente', 'Confirmado', 'Cancelado', 'Todos'];

  private todos = this.salasService.todosAgendamentos;

  totalPendentes = computed(() => this.todos().filter(a => a.status === 'Pendente').length);
  totalConfirmados = computed(() => this.todos().filter(a => a.status === 'Confirmado').length);
  totalCancelados = computed(() => this.todos().filter(a => a.status === 'Cancelado').length);
  total = computed(() => this.todos().length);

  agendamentosFiltrados = computed(() => {
    const filtro = this.filtroAtual();
    const termo = this.busca().trim().toLowerCase();

    return this.todos().filter(a => {
      const passaStatus = filtro === 'Todos' || a.status === filtro;
      const passaBusca =
        !termo ||
        a.professorNome.toLowerCase().includes(termo) ||
        a.salaNome.toLowerCase().includes(termo) ||
        a.materia.toLowerCase().includes(termo);
      return passaStatus && passaBusca;
    });
  });

  dataHoje = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });

  // Popup com a descrição completa enviada pelo professor
  descricaoAberta = signal<Agendamento | null>(null);

  abrirDescricao(item: Agendamento): void {
    this.descricaoAberta.set(item);
  }

  @HostListener('document:keydown.escape')
  fecharModais(): void {
    this.descricaoAberta.set(null);
    if (!this.processandoId()) {
      this.fecharRecusa();
    }
  }

  alterarFiltro(filtro: FiltroStatus): void {
    this.filtroAtual.set(filtro);
  }

  atualizarBusca(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  contagem(filtro: FiltroStatus): number {
    switch (filtro) {
      case 'Pendente': return this.totalPendentes();
      case 'Confirmado': return this.totalConfirmados();
      case 'Cancelado': return this.totalCancelados();
      default: return this.total();
    }
  }

  private resolverEmailProfessor(item: Agendamento): string | undefined {
    return item.professorEmail || this.authService.obterEmailPorId(item.professorId);
  }

  private animarEAtualizarStatus(
    id: number,
    direcao: 'aprovado' | 'recusado',
    novoStatus: Agendamento['status']
  ): void {
    const reduzido = document.documentElement.classList.contains('a11y-reduzir-movimento');
    if (reduzido) {
      this.salasService.atualizarStatus(id, novoStatus);
      return;
    }

    this.cardsSaindo.update(mapa => ({ ...mapa, [id]: direcao }));

    setTimeout(() => {
      this.salasService.atualizarStatus(id, novoStatus);
      this.cardsSaindo.update(mapa => {
        const copia = { ...mapa };
        delete copia[id];
        return copia;
      });
    }, 520);
  }

  async aprovar(item: Agendamento): Promise<void> {
    if (this.processandoId() !== null || this.cardsSaindo()[item.id]) return;

    this.processandoId.set(item.id);
    this.feedbackEmail.set(null);
    this.animarEAtualizarStatus(item.id, 'aprovado', 'Confirmado');

    const professorEmail = this.resolverEmailProfessor(item);
    if (!professorEmail) {
      this.processandoId.set(null);
      this.feedbackEmail.set({
        tipo: 'aviso',
        texto: 'Reserva aprovada, mas o e-mail do professor não foi encontrado para notificação.'
      });
      return;
    }

    try {
      await firstValueFrom(
        this.notificacaoService.enviarEmailAprovacao({
          professorNome: item.professorNome,
          professorEmail,
          sala: item.salaNome,
          materia: item.materia,
          dataHorario: `${item.dataFormatada} • ${item.horario}`,
          coordenadorNome: this.nomeUsuario() || undefined
        })
      );

      this.feedbackEmail.set({
        tipo: 'sucesso',
        texto: `Reserva aprovada e e-mail de confirmação enviado para ${item.professorNome}.`
      });
    } catch (erro) {
      console.error('Erro ao enviar e-mail de aprovação:', erro);
      const offline =
        erro instanceof TimeoutError || (erro instanceof HttpErrorResponse && erro.status === 0);
      this.feedbackEmail.set({
        tipo: 'aviso',
        texto: offline
          ? 'Reserva aprovada localmente, mas o servidor de e-mail está indisponível.'
          : 'Reserva aprovada, mas houve falha ao enviar o e-mail ao professor.'
      });
    } finally {
      this.processandoId.set(null);
    }
  }

  abrirModalRecusa(item: Agendamento): void {
    if (this.processandoId() !== null) return;
    this.motivoRecusa.set('');
    this.recusaAberta.set(item);
  }

  fecharRecusa(): void {
    this.recusaAberta.set(null);
    this.motivoRecusa.set('');
  }

  atualizarMotivoRecusa(evento: Event): void {
    this.motivoRecusa.set((evento.target as HTMLTextAreaElement).value);
  }

  async confirmarRecusa(): Promise<void> {
    const item = this.recusaAberta();
    if (!item || this.processandoId() !== null || this.cardsSaindo()[item.id]) return;

    this.processandoId.set(item.id);
    this.feedbackEmail.set(null);
    this.animarEAtualizarStatus(item.id, 'recusado', 'Cancelado');

    const professorEmail = this.resolverEmailProfessor(item);
    const motivo = this.motivoRecusa().trim();

    if (!professorEmail) {
      this.processandoId.set(null);
      this.fecharRecusa();
      this.feedbackEmail.set({
        tipo: 'aviso',
        texto: 'Solicitação recusada, mas o e-mail do professor não foi encontrado para notificação.'
      });
      return;
    }

    try {
      await firstValueFrom(
        this.notificacaoService.enviarEmailRecusa({
          professorNome: item.professorNome,
          professorEmail,
          sala: item.salaNome,
          materia: item.materia,
          dataHorario: `${item.dataFormatada} • ${item.horario}`,
          coordenadorNome: this.nomeUsuario() || undefined,
          motivoRecusa: motivo || undefined
        })
      );

      this.feedbackEmail.set({
        tipo: 'sucesso',
        texto: `Solicitação recusada e e-mail enviado para ${item.professorNome}.`
      });
    } catch (erro) {
      console.error('Erro ao enviar e-mail de recusa:', erro);
      const offline =
        erro instanceof TimeoutError || (erro instanceof HttpErrorResponse && erro.status === 0);
      this.feedbackEmail.set({
        tipo: 'aviso',
        texto: offline
          ? 'Solicitação recusada localmente, mas o servidor de e-mail está indisponível.'
          : 'Solicitação recusada, mas houve falha ao enviar o e-mail ao professor.'
      });
    } finally {
      this.processandoId.set(null);
      this.fecharRecusa();
    }
  }

  classeStatus(status: Agendamento['status']): string {
    return 'status-' + status.toLowerCase();
  }
}