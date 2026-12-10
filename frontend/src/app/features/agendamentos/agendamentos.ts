import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Header } from '../../shared/components/header/header';
import { SalasService } from '../../core/services/salas.services';
import { AuthService } from '../../core/services/auth.services';

interface SlotHorario {
  inicio: string;
  fim: string;
  livre: boolean;
  passado?: boolean;
  professor?: string;
  disciplina?: string;
}

@Component({
  selector: 'app-agendamentos',
  standalone: true,
  imports: [CommonModule, Header],
  templateUrl: './agendamentos.html',
  styleUrl: './agendamentos.css'
})
export class Agendamentos implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private salasService = inject(SalasService);
  private cdr = inject(ChangeDetectorRef);

  salaId: number | null = null;
  salaNome: string = 'Laboratório de Informática 01';
  salaTipo: string = 'Laboratório';

  dataSelecionada: Date = new Date();
  dataLargaFormatada: string = '';
  dataCurtaFormatada: string = '';

  mostrarModalSucesso: boolean = false;
  enviando: boolean = false;
  materia: string = '';

  descricaoAberta: boolean = false;
  descricao: string = '';
  readonly limiteDescricao = 300;

  horarios: SlotHorario[] = [
    { inicio: '07:30', fim: '09:10', livre: true },
    { inicio: '09:20', fim: '11:00', livre: false, professor: 'Prof. Carlos', disciplina: 'Sistemas Operacionais' },
    { inicio: '13:30', fim: '15:10', livre: true },
    { inicio: '15:20', fim: '17:00', livre: true },
    { inicio: '19:00', fim: '20:40', livre: false, professor: 'Profª. Ana', disciplina: 'Engenharia de Software' }
  ];

  horarioSelecionado: SlotHorario | null = null;

  ngOnInit(): void {
    this.materia = this.authService.usuarioLogado()?.materia ?? '';

    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      this.salaId = Number(idParam);
    }

    const dataQuery = this.route.snapshot.queryParamMap.get('data');
    if (dataQuery) {
      const partes = dataQuery.split('-');
      if (partes.length === 3) {
        this.dataSelecionada = new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]));
      }
    }

    const nomeQuery = this.route.snapshot.queryParamMap.get('nome');
    const tipoQuery = this.route.snapshot.queryParamMap.get('tipo');
    if (nomeQuery) this.salaNome = nomeQuery;
    if (tipoQuery) this.salaTipo = tipoQuery;

    this.formatarDatas();
    this.atualizarDisponibilidadePorHorario();
  }

  private formatarDatas(): void {
    const dataLarga = this.dataSelecionada.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
    this.dataLargaFormatada = dataLarga.charAt(0).toUpperCase() + dataLarga.slice(1);

    this.dataCurtaFormatada = this.dataSelecionada.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'long'
    });
  }

  isSlotPassado(slot: SlotHorario): boolean {
    const agora = new Date();
    const hojeSemHora = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    const dataEscolhidaSemHora = new Date(
      this.dataSelecionada.getFullYear(),
      this.dataSelecionada.getMonth(),
      this.dataSelecionada.getDate()
    );

    if (dataEscolhidaSemHora < hojeSemHora) return true;
    if (dataEscolhidaSemHora > hojeSemHora) return false;

    const [hora, minuto] = slot.inicio.split(':').map(Number);
    const inicioSlot = new Date(
      this.dataSelecionada.getFullYear(),
      this.dataSelecionada.getMonth(),
      this.dataSelecionada.getDate(),
      hora,
      minuto,
      0
    );

    return inicioSlot <= agora;
  }

  private atualizarDisponibilidadePorHorario(): void {
    const d = this.dataSelecionada;
    const dataIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const reservasReais = this.salasService.todosAgendamentos().filter(
      (a) => Number(a.salaId) === Number(this.salaId) && a.data === dataIso && a.status !== 'Cancelado'
    );

    this.horarios = this.horarios.map((slot) => {
      const reservaNoSlot = reservasReais.find((r) => r.horario?.startsWith(slot.inicio));
      if (reservaNoSlot) {
        return {
          ...slot,
          livre: false,
          professor: reservaNoSlot.professorNome,
          disciplina: reservaNoSlot.materia
        };
      }

      if (this.isSlotPassado(slot)) {
        return {
          ...slot,
          livre: false,
          passado: true,
          professor: slot.professor ?? 'Horário encerrado',
          disciplina: slot.disciplina ?? 'Indisponível'
        };
      }
      return slot;
    });
  }

  selecionarHorario(slot: SlotHorario): void {
    if (!slot.livre || this.isSlotPassado(slot)) return;
    this.horarioSelecionado = slot;
  }

  alternarDescricao(): void {
    this.descricaoAberta = !this.descricaoAberta;
  }

  atualizarDescricao(evento: Event): void {
    this.descricao = (evento.target as HTMLTextAreaElement).value;
  }

  voltar(): void {
    this.router.navigate(['/salas']);
  }

  async confirmarAgendamento(): Promise<void> {
    if (this.enviando || this.mostrarModalSucesso) return;

    const usuario = this.authService.usuarioLogado();
    if (!this.horarioSelecionado || !usuario || this.salaId === null || !this.materia) return;

    if (this.isSlotPassado(this.horarioSelecionado)) {
      this.atualizarDisponibilidadePorHorario();
      this.horarioSelecionado = null;
      return;
    }

    this.enviando = true;
    this.cdr.detectChanges();

    try {
      const d = this.dataSelecionada;
      const ano = d.getFullYear();
      const mesNum = String(d.getMonth() + 1).padStart(2, '0');
      const diaNum = String(d.getDate()).padStart(2, '0');
      const horario = `${this.horarioSelecionado.inicio} — ${this.horarioSelecionado.fim}`;
      const dataFormatada = d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

      this.salasService.adicionarAgendamento({
        salaId: this.salaId,
        salaNome: this.salaNome,
        tipo: this.salaTipo.toUpperCase(),
        professorId: usuario.id,
        professorNome: usuario.nome,
        materia: this.materia,
        data: `${ano}-${mesNum}-${diaNum}`,
        dataFormatada,
        dia: diaNum,
        mes: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').toUpperCase(),
        horario,
        status: 'Pendente',
        descricao: this.descricao.trim() || undefined
      });

      await fetch('http://localhost:3001/email/agendamento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          professorNome: usuario.nome,
          professorEmail: usuario.login,
          coordenadorEmail: 'yurim.contato@gmail.com',
          sala: this.salaNome,
          materia: this.materia,
          dataHorario: `${dataFormatada} • ${horario}`,
          descricao: this.descricao.trim() || 'Nenhuma observação adicional informada.'
        })
      });
    } catch (erro) {
      console.error('Erro ao disparar e-mails:', erro);
    } finally {
      this.enviando = false;
      this.mostrarModalSucesso = true;
      this.cdr.detectChanges();
    }
  }

  fecharEVoltar(): void {
    this.mostrarModalSucesso = false;
    this.router.navigate(['/meus-agendamentos']);
  }
}