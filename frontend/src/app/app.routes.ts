import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { coordenadorGuard } from './core/guards/coordenador.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./features/login/login').then(m => m.Login)
  },
  {
    path: 'salas',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/salas/salas').then(m => m.Salas)
  },
  {
    path: 'agendamentos/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/agendamentos/agendamentos')
        .then(m => m.Agendamentos)
  },
  {
    path: 'meus-agendamentos',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/meus-agendamentos/meus-agendamentos')
        .then(m => m.MeusAgendamentos)
  },
  {
    path: 'perfil',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/perfil/perfil')
        .then(m => m.Perfil)
  },
  {
    path: 'coordenador',
    canActivate: [authGuard, coordenadorGuard],
    loadComponent: () =>
      import('./features/coordenador/coordenador')
        .then(m => m.Coordenador)
  },
  {
    path: 'indicadores',
    canActivate: [authGuard, coordenadorGuard],
    loadComponent: () =>
      import('./features/indicadores/indicadores')
        .then(m => m.Indicadores)
  },
  {
    path: '**',
    redirectTo: 'login'
  }
];