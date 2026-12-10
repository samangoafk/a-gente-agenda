import { Component, computed, HostListener, inject, PLATFORM_ID, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.services';
import { AcessibilidadeService } from '../../../core/services/acessibilidade.service';
import { SalasService } from '../../../core/services/salas.services';
import { Usuario } from '../../../models/usuarios.model';
import { PopUpPerfil } from '../pop-up-perfil/pop-up-perfil';

export interface NotificacaoItem {
  id: string;
  titulo: string;
  descricao: string;
  tipo: 'pendente' | 'confirmado' | 'cancelado' | 'tecnico';
  rotaDestino: string;
  lida: boolean;
}

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, PopUpPerfil],
  templateUrl: './header.html',
  styleUrl: './header.css'
})
export class Header {
  private authService = inject(AuthService);
  private salasService = inject(SalasService);
  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);
  readonly a11y = inject(AcessibilidadeService);

  exibirPopUpPerfil: boolean = false;
  exibirMenuAcessibilidade: boolean = false;
  exibirNotificacoes: boolean = false;

  private readonly storageLidasKey = 'notif_lidas_ids';
  private readonly storageOcultasKey = 'notif_ocultas_ids';

  private idsLidos = signal<Set<string>>(this.carregarSetStorage(this.storageLidasKey));
  private idsOcultos = signal<Set<string>>(this.carregarSetStorage(this.storageOcultasKey));

  private carregarSetStorage(chave: string): Set<string> {
    if (!isPlatformBrowser(this.platformId)) return new Set();
    try {
      const raw = localStorage.getItem(chave);
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  }

  private salvarSetStorage(chave: string, dados: Set<string>): void {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem(chave, JSON.stringify(Array.from(dados)));
  }

  get usuario(): Usuario | null {
    return this.authService.obterUsuarioLogado();
  }

  get iniciais(): string {
    return this.authService.obterIniciais();
  }

  notificacoes = computed<NotificacaoItem[]>(() => {
    const user = this.authService.usuarioLogado();
    if (!user) return [];

    const lidos = this.idsLidos();
    const ocultos = this.idsOcultos();
    const itens: Omit<NotificacaoItem, 'lida'>[] = [];

    if (user.perfil === 'Coordenador') {
      const pendentes = this.salasService.todosAgendamentos().filter(a => a.status === 'Pendente');
      for (const p of pendentes) {
        itens.push({
          id: `pend-${p.id}`,
          titulo: `Nova solicitação · ${p.salaNome}`,
          descricao: `${p.professorNome} (${p.materia}) · ${p.dataFormatada || p.data} às ${p.horario}`,
          tipo: 'pendente',
          rotaDestino: '/coordenador'
        });
      }

      const ocorrencias = this.salasService.ocorrenciasTecnicas().filter(o => !o.resolvida);
      for (const o of ocorrencias) {
        itens.push({
          id: `tec-${o.id}`,
          titulo: `Alerta técnico · ${o.salaNome}`,
          descricao: `${o.motivo} (Reportado por ${o.reportadoPor} em ${o.dataHora})`,
          tipo: 'tecnico',
          rotaDestino: '/salas'
        });
      }
    } else {
      const minhas = this.salasService.meusAgendamentos().filter(a => a.status !== 'Pendente');
      for (const m of minhas) {
        itens.push({
          id: `resp-${m.id}-${m.status}`,
          titulo: m.status === 'Confirmado'
            ? `Reserva aprovada · ${m.salaNome}`
            : `Reserva recusada · ${m.salaNome}`,
          descricao: `${m.dataFormatada || m.data} · ${m.horario} (${m.materia})`,
          tipo: m.status === 'Confirmado' ? 'confirmado' : 'cancelado',
          rotaDestino: '/meus-agendamentos'
        });
      }
    }

    return itens
      .filter(i => !ocultos.has(i.id))
      .map(i => ({ ...i, lida: lidos.has(i.id) }))
      .sort((a, b) => Number(a.lida) - Number(b.lida));
  });

  naoLidasCount = computed(() => {
    return this.notificacoes().filter(n => !n.lida).length;
  });

  temLidas = computed(() => {
    return this.notificacoes().some(n => n.lida);
  });

  toggleNotificacoes(): void {
    this.exibirNotificacoes = !this.exibirNotificacoes;
    if (this.exibirNotificacoes) {
      this.exibirMenuAcessibilidade = false;
      this.exibirPopUpPerfil = false;
    }
  }

  marcarTodasComoLidas(): void {
    const atual = new Set(this.idsLidos());
    for (const n of this.notificacoes()) {
      atual.add(n.id);
    }
    this.idsLidos.set(atual);
    this.salvarSetStorage(this.storageLidasKey, atual);
  }

  limparNotificacoesLidas(): void {
    const atualOcultos = new Set(this.idsOcultos());
    for (const n of this.notificacoes()) {
      if (n.lida) atualOcultos.add(n.id);
    }
    this.idsOcultos.set(atualOcultos);
    this.salvarSetStorage(this.storageOcultasKey, atualOcultos);
  }

  abrirNotificacao(item: NotificacaoItem): void {
    const atual = new Set(this.idsLidos());
    atual.add(item.id);
    this.idsLidos.set(atual);
    this.salvarSetStorage(this.storageLidasKey, atual);

    this.exibirNotificacoes = false;
    this.router.navigate([item.rotaDestino]);
  }

  toggleMenuAcessibilidade(): void {
    this.exibirMenuAcessibilidade = !this.exibirMenuAcessibilidade;
    if (this.exibirMenuAcessibilidade) {
      this.exibirPopUpPerfil = false;
      this.exibirNotificacoes = false;
    }
  }

  @HostListener('document:keydown.escape')
  fecharMenus(): void {
    this.exibirMenuAcessibilidade = false;
    this.exibirPopUpPerfil = false;
    this.exibirNotificacoes = false;
  }

  abrirPopUpPerfil(): void {
    this.exibirMenuAcessibilidade = false;
    this.exibirNotificacoes = false;
    this.exibirPopUpPerfil = true;
  }

  fecharPopUpPerfil(): void {
    this.exibirPopUpPerfil = false;
  }

  verPerfil(): void {
    this.fecharPopUpPerfil();
    this.router.navigate(['/perfil']);
  }

  logout(): void {
    this.fecharPopUpPerfil();
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}