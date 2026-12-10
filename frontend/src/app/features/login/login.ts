import { Component, HostListener, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormGroup, ReactiveFormsModule, Validators, FormControl } from '@angular/forms';
import { AuthService } from '../../core/services/auth.services';
import { AuthFacade } from '../../core/facades/auth.facades';

@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-login',
  styleUrl: './login.css',
  templateUrl: './login.html',
})
export class Login {
  private authFacade = inject(AuthFacade);
  private authService = inject(AuthService);
  private router = inject(Router);

  formulario = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email]),
    senha: new FormControl('', [Validators.required, Validators.minLength(4)]),
  });

  erroLogin = signal(false);
  exibirModalLgpd = signal(false);

  abrirModalLgpd(evento?: Event): void {
    evento?.preventDefault();
    this.exibirModalLgpd.set(true);
  }

  fecharModalLgpd(): void {
    this.exibirModalLgpd.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.fecharModalLgpd();
  }

  entrar(): void {
    this.erroLogin.set(false);

    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const email = this.formulario.value.email ?? '';
    const senha = this.formulario.value.senha ?? '';

    const loginRealizado = this.authFacade.login(email, senha);

    if (!loginRealizado) {
      this.erroLogin.set(true);
      return;
    }

    this.router.navigate(['/salas']);
  }

  entrarRapido(email: string): void {
    this.erroLogin.set(false);

    const loginRealizado = this.authService.loginRapido(email);

    if (loginRealizado) {
      this.router.navigate(['/salas']);
    }
  }
}