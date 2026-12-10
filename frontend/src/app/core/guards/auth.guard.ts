// import { inject } from '@angular/core';
// import { Router} from '@angular/router';
// import { CanActivateFn } from '@angular/router';
// import { AuthService } from '../services/auth.services';

// export const authGuard: CanActivateFn = () => {
//   const authService = inject(AuthService);
//   const router = inject(Router);

//   if (authService.estaAutenticado()){
//     return true;
//   }
//   return router.createUrlTree(['/login']);

// };
import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.services';

export const authGuard: CanActivateFn = () => {
  const platformId = inject(PLATFORM_ID);
  const authService = inject(AuthService);
  const router = inject(Router);

  // No servidor (SSR) não existe localStorage; deixa o navegador validar
  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  if (authService.estaAutenticado()) {
    return true;
  }

  return router.createUrlTree(['/login']);
};