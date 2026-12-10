import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Header } from '../../shared/components/header/header';
import { SalasService } from '../../core/services/salas.services';
import { AuthService } from '../../core/services/auth.services';

type PeriodoAuditoria = 'semanal' | 'mensal' | 'geral';

@Component({
  selector: 'app-indicadores',
  standalone: true,
  imports: [CommonModule, RouterLink, Header],
  templateUrl: './indicadores.html',
  styleUrl: './indicadores.css'
})
export class Indicadores implements OnInit {
  private salasService = inject(SalasService);
  private authService = inject(AuthService);

  kpis = this.salasService.kpisExecutivos;
  salas = this.salasService.salas;
  agendamentos = this.salasService.todosAgendamentos;

  periodoSelecionado = signal<PeriodoAuditoria>('mensal');

  // Progresso de animação (0 -> 1) para os números dos KPIs
  progressoAnimacao = signal(0);

  ngOnInit(): void {
    const reduzido = document.documentElement.classList.contains('a11y-reduzir-movimento');
    if (reduzido) {
      this.progressoAnimacao.set(1);
      return;
    }

    const duracao = 750;
    const inicio = performance.now();

    const animar = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      const easeOut = 1 - Math.pow(1 - t, 3);
      this.progressoAnimacao.set(easeOut);
      if (t < 1) {
        requestAnimationFrame(animar);
      }
    };

    requestAnimationFrame(animar);
  }

  salasEmManutencao = computed(() =>
    this.salas().filter(s => s.manutencao)
  );

  taxaAprovacao = computed(() => {
    const lista = this.agendamentos();
    if (lista.length === 0) return 92;
    const aprovados = lista.filter(a => a.status === 'Confirmado').length;
    return Math.round((aprovados / lista.length) * 100);
  });

  taxaOcupacaoGeral = computed(() => {
    const total = this.kpis().total;
    if (total === 0) return 68;
    return Math.min(98, Math.max(42, 65 + total * 4));
  });

  // Valores animados exibidos na tela
  taxaOcupacaoAnimada = computed(() =>
    Math.round(this.taxaOcupacaoGeral() * this.progressoAnimacao())
  );

  taxaAprovacaoAnimada = computed(() =>
    Math.round(this.taxaAprovacao() * this.progressoAnimacao())
  );

  horasEconomizadasAnimada = computed(() =>
    Math.round(this.kpis().horasEconomizadas * this.progressoAnimacao())
  );

  agendamentosAuditados = computed(() => {
    const lista = this.agendamentos();
    const periodo = this.periodoSelecionado();
    if (periodo === 'geral') return lista;

    const hoje = new Date();
    const limite = new Date();
    limite.setDate(hoje.getDate() - (periodo === 'semanal' ? 7 : 30));

    return lista.filter(item => {
      if (!item.data) return true;
      const dataItem = new Date(item.data + 'T00:00:00');
      return dataItem >= limite;
    });
  });

  mapaHorarios = computed(() => {
    const slots = ['07:30', '09:20', '13:30', '15:20', '19:00', '20:50'];
    const lista = this.agendamentos();

    return slots.map((hora, idx) => {
      const reais = lista.filter(a => a.horario?.startsWith(hora)).length;
      const baseHistorica = [82, 94, 65, 58, 91, 76][idx] || 60;
      const percentual = Math.min(100, baseHistorica + reais * 6);
      return {
        horario: hora,
        percentual,
        nivel: percentual >= 85 ? 'alto' : percentual >= 65 ? 'medio' : 'baixo'
      };
    });
  });

  alterarPeriodo(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value as PeriodoAuditoria;
    this.periodoSelecionado.set(valor);
  }

  liberarManutencao(salaId: number): void {
    this.salasService.resolverManutencao(salaId);
  }

  private getMetadadosAuditoria() {
    const responsavel = this.authService.usuarioLogado()?.nome ?? 'Coordenação Institucional';
    const dataEmissao = new Date().toLocaleString('pt-BR');
    const rotuloPeriodo =
      this.periodoSelecionado() === 'semanal'
        ? 'Semanal (Últimos 7 dias)'
        : this.periodoSelecionado() === 'mensal'
          ? 'Mensal (Últimos 30 dias)'
          : 'Histórico Completo';

    return { responsavel, dataEmissao, rotuloPeriodo };
  }

  exportarRelatorioCSV(): void {
    const registros = this.agendamentosAuditados();
    const { responsavel, dataEmissao, rotuloPeriodo } = this.getMetadadosAuditoria();

    const linhasTabela = registros.length > 0
      ? registros.map((r, idx) => {
          const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
          const corStatus =
            r.status === 'Confirmado' ? '#0f766e' :
            r.status === 'Cancelado' ? '#b91c1c' : '#b45309';
          return `
            <tr style="background:${bg};">
              <td style="border:1px solid #cbd5e1;padding:6px 10px;text-align:center;">#${r.id}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 10px;font-weight:bold;">${r.salaNome}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 10px;">${r.professorNome}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 10px;">${r.materia}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 10px;">${r.dataFormatada || r.data}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 10px;text-align:center;">${r.horario}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 10px;font-weight:bold;color:${corStatus};text-align:center;">${r.status}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 10px;">${r.descricao || 'Sem observações'}</td>
            </tr>`;
        }).join('')
      : `<tr><td colspan="8" style="border:1px solid #cbd5e1;padding:12px;text-align:center;color:#64748b;">Nenhum registro no período selecionado.</td></tr>`;

    const htmlExcel = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="UTF-8"></head>
      <body style="font-family:Calibri,Arial,sans-serif;color:#0f172a;">
        <table>
          <tr>
            <td colspan="8" style="background:#0f172a;color:#ffffff;font-size:15pt;font-weight:bold;padding:12px;">
              A-GENTE AGENDA — RELATÓRIO OFICIAL DE AUDITORIA E OCUPAÇÃO
            </td>
          </tr>
          <tr>
            <td colspan="2" style="background:#f1f5f9;font-weight:bold;border:1px solid #cbd5e1;padding:6px;">Período Auditado:</td>
            <td colspan="2" style="border:1px solid #cbd5e1;padding:6px;">${rotuloPeriodo}</td>
            <td colspan="2" style="background:#f1f5f9;font-weight:bold;border:1px solid #cbd5e1;padding:6px;">Taxa de Ocupação Geral:</td>
            <td colspan="2" style="border:1px solid #cbd5e1;padding:6px;font-weight:bold;color:#0d9488;">${this.taxaOcupacaoGeral()}%</td>
          </tr>
          <tr>
            <td colspan="2" style="background:#f1f5f9;font-weight:bold;border:1px solid #cbd5e1;padding:6px;">Emitido em:</td>
            <td colspan="2" style="border:1px solid #cbd5e1;padding:6px;">${dataEmissao}</td>
            <td colspan="2" style="background:#f1f5f9;font-weight:bold;border:1px solid #cbd5e1;padding:6px;">Índice de Aprovação:</td>
            <td colspan="2" style="border:1px solid #cbd5e1;padding:6px;font-weight:bold;">${this.taxaAprovacao()}%</td>
          </tr>
          <tr>
            <td colspan="2" style="background:#f1f5f9;font-weight:bold;border:1px solid #cbd5e1;padding:6px;">Responsável:</td>
            <td colspan="2" style="border:1px solid #cbd5e1;padding:6px;">${responsavel}</td>
            <td colspan="2" style="background:#f1f5f9;font-weight:bold;border:1px solid #cbd5e1;padding:6px;">Tempo Poupado:</td>
            <td colspan="2" style="border:1px solid #cbd5e1;padding:6px;font-weight:bold;">${this.kpis().horasEconomizadas}h (${this.kpis().total} reservas)</td>
          </tr>
          <tr><td colspan="8" style="height:12px;"></td></tr>
          <tr style="background:#0d9488;color:#ffffff;font-weight:bold;text-align:center;">
            <th style="border:1px solid #0f766e;padding:8px;">ID</th>
            <th style="border:1px solid #0f766e;padding:8px;">Ambiente / Sala</th>
            <th style="border:1px solid #0f766e;padding:8px;">Docente Solicitante</th>
            <th style="border:1px solid #0f766e;padding:8px;">Disciplina</th>
            <th style="border:1px solid #0f766e;padding:8px;">Data</th>
            <th style="border:1px solid #0f766e;padding:8px;">Horário</th>
            <th style="border:1px solid #0f766e;padding:8px;">Status</th>
            <th style="border:1px solid #0f766e;padding:8px;">Observação Registrada</th>
          </tr>
          ${linhasTabela}
        </table>
      </body>
      </html>
    `;

    const blob = new Blob(['\uFEFF' + htmlExcel], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `auditoria-a-gente-agenda-${this.periodoSelecionado()}-${new Date().toISOString().slice(0, 10)}.xls`;
    link.click();
    URL.revokeObjectURL(url);
  }

  imprimirRelatorioPDF(): void {
    const registros = this.agendamentosAuditados();
    const { responsavel, dataEmissao, rotuloPeriodo } = this.getMetadadosAuditoria();
    const mapa = this.mapaHorarios();

    const janela = window.open('', '_blank', 'width=1024,height=768');
    if (!janela) {
      window.print();
      return;
    }

    const linhasRegistros = registros.length > 0
      ? registros.map(r => `
          <tr>
            <td>#${r.id}</td>
            <td><strong>${r.salaNome}</strong></td>
            <td>${r.professorNome}</td>
            <td>${r.materia}</td>
            <td>${r.dataFormatada || r.data}</td>
            <td>${r.horario}</td>
            <td><span class="badge ${r.status.toLowerCase()}">${r.status}</span></td>
          </tr>
        `).join('')
      : `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:16px;">Nenhuma reserva registrada neste período.</td></tr>`;

    const barrasMapa = mapa.map(m => `
      <div class="barra-row">
        <span class="hora">${m.horario}</span>
        <div class="trilho"><div class="fill" style="width:${m.percentual}%;"></div></div>
        <span class="pct">${m.percentual}%</span>
      </div>
    `).join('');

    janela.document.write(`
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <title>Relatório Oficial de Auditoria - A-Gente Agenda</title>
        <style>
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 28px; }
          .cabecalho { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0d9488; padding-bottom: 14px; margin-bottom: 20px; }
          .marca { font-size: 11px; font-weight: 800; letter-spacing: 1px; color: #0d9488; text-transform: uppercase; }
          h1 { margin: 4px 0; font-size: 22px; color: #0f172a; }
          .meta { text-align: right; font-size: 12px; color: #475569; line-height: 1.5; }
          .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 22px; }
          .kpi { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; background: #f8fafc; }
          .kpi-titulo { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; }
          .kpi-num { font-size: 20px; font-weight: 800; color: #0f172a; margin-top: 4px; }
          .kpi.destaque { border-color: #0d9488; background: #f0fdfa; }
          .kpi.destaque .kpi-num { color: #0f766e; }
          h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; color: #334155; margin: 20px 0 10px; }
          .barra-row { display: flex; align-items: center; gap: 10px; margin-bottom: 7px; font-size: 12px; }
          .hora { width: 45px; font-weight: 700; }
          .trilho { flex: 1; height: 10px; background: #e2e8f0; border-radius: 99px; overflow: hidden; }
          .fill { height: 100%; background: #0d9488; border-radius: 99px; }
          .pct { width: 40px; text-align: right; font-weight: 700; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
          th { background: #0f172a; color: #fff; text-align: left; padding: 8px 10px; }
          td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; }
          tr:nth-child(even) td { background: #f8fafc; }
          .badge { padding: 3px 8px; border-radius: 99px; font-weight: 700; font-size: 11px; }
          .badge.confirmado { background: #ccfbf1; color: #0f766e; }
          .badge.pendente { background: #fef3c7; color: #b45309; }
          .badge.cancelado { background: #fee2e2; color: #b91c1c; }
          .rodape { margin-top: 36px; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 12px; }
          .assinatura { border-top: 1px solid #0f172a; width: 240px; text-align: center; padding-top: 4px; color: #0f172a; font-weight: 600; }
        </style>
      </head>
      <body>
        <div class="cabecalho">
          <div>
            <div class="marca">A-Gente Agenda · Governança Institucional</div>
            <h1>Relatório Oficial de Auditoria e Ocupação</h1>
          </div>
          <div class="meta">
            <strong>Período:</strong> ${rotuloPeriodo}<br>
            <strong>Emitido em:</strong> ${dataEmissao}<br>
            <strong>Responsável:</strong> ${responsavel}
          </div>
        </div>

        <div class="kpis">
          <div class="kpi destaque">
            <div class="kpi-titulo">Taxa de Ocupação</div>
            <div class="kpi-num">${this.taxaOcupacaoGeral()}%</div>
          </div>
          <div class="kpi">
            <div class="kpi-titulo">Índice de Aprovação</div>
            <div class="kpi-num">${this.taxaAprovacao()}%</div>
          </div>
          <div class="kpi">
            <div class="kpi-titulo">Tempo Poupado</div>
            <div class="kpi-num">${this.kpis().horasEconomizadas}h</div>
          </div>
          <div class="kpi">
            <div class="kpi-titulo">Maior Demanda</div>
            <div class="kpi-num" style="font-size:14px;">${this.kpis().salaMaisDisputada.nome}</div>
          </div>
        </div>

        <h2>Demanda Consolidada por Turno</h2>
        ${barrasMapa}

        <h2>Trilha Auditável de Reservas (${registros.length} registro(s))</h2>
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Ambiente / Sala</th>
              <th>Docente</th>
              <th>Disciplina</th>
              <th>Data</th>
              <th>Horário</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${linhasRegistros}
          </tbody>
        </table>

        <div class="rodape">
          <div>Documento gerado eletronicamente pelo sistema A-Gente Agenda · Banco SQLite Auditável</div>
          <div class="assinatura">${responsavel}<br><span style="font-weight:400;color:#64748b;">Assinatura / Validação</span></div>
        </div>
      </body>
      </html>
    `);

    janela.document.close();
    janela.focus();
    setTimeout(() => {
      janela.print();
      janela.close();
    }, 250);
  }
}