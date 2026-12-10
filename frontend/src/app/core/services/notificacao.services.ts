import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';
import { environment } from '../../../environments/environments';

export interface PayloadEmailAgendamento {
  professorNome: string;
  professorEmail: string;
  sala: string;
  materia: string;
  dataHorario: string;
  descricao: string;
}

export interface PayloadEmailDecisao {
  professorNome: string;
  professorEmail: string;
  sala: string;
  materia?: string;
  dataHorario: string;
  coordenadorNome?: string;
  motivoRecusa?: string;
}

@Injectable({
  providedIn: 'root'
})
export class NotificacaoService {
  private http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  enviarEmailAgendamento(payload: PayloadEmailAgendamento): Observable<unknown> {
    return this.http
      .post(`${this.apiUrl}/email/agendamento`, payload)
      .pipe(timeout(5000));
  }

  enviarEmailAprovacao(payload: PayloadEmailDecisao): Observable<unknown> {
    return this.http
      .post(`${this.apiUrl}/email/aprovacao`, payload)
      .pipe(timeout(5000));
  }

  enviarEmailRecusa(payload: PayloadEmailDecisao): Observable<unknown> {
    return this.http
      .post(`${this.apiUrl}/email/recusa`, payload)
      .pipe(timeout(5000));
  }
}