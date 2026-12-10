import { Injectable, inject, PLATFORM_ID, signal, effect } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type FiltroDaltonismo = 'nenhum' | 'protanopia' | 'deuteranopia' | 'tritanopia';
export type EscalaFonte = 'normal' | 'grande' | 'extra';

@Injectable({
  providedIn: 'root'
})
export class AcessibilidadeService {
  private platformId = inject(PLATFORM_ID);

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  escalaFonte = signal<EscalaFonte>('normal');
  altoContraste = signal<boolean>(false);
  filtroDaltonismo = signal<FiltroDaltonismo>('nenhum');
  reduzirMovimento = signal<boolean>(false);

  constructor() {
    if (this.isBrowser) {
      this.carregarPreferencias();
      this.injetarFiltrosSvgDaltonismo();

      effect(() => {
        this.aplicarNoDocumento();
        this.salvarPreferencias();
      });
    }
  }

  alterarFonte(escala: EscalaFonte): void {
    this.escalaFonte.set(escala);
  }

  alternarAltoContraste(): void {
    this.altoContraste.update(v => !v);
  }

  alterarDaltonismo(filtro: FiltroDaltonismo): void {
    this.filtroDaltonismo.set(filtro);
  }

  alternarReduzirMovimento(): void {
    this.reduzirMovimento.update(v => !v);
  }

  resetarTudo(): void {
    this.escalaFonte.set('normal');
    this.altoContraste.set(false);
    this.filtroDaltonismo.set('nenhum');
    this.reduzirMovimento.set(false);
  }

  private aplicarNoDocumento(): void {
    if (!this.isBrowser) return;
    const html = document.documentElement;

    // 1. Tamanho de fonte (afeta todos os rem da aplicação)
    html.classList.remove('a11y-fonte-grande', 'a11y-fonte-extra');
    if (this.escalaFonte() === 'grande') html.classList.add('a11y-fonte-grande');
    if (this.escalaFonte() === 'extra') html.classList.add('a11y-fonte-extra');

    // 2. Alto Contraste (WCAG AAA)
    html.classList.toggle('a11y-alto-contraste', this.altoContraste());

    // 3. Redução de Movimento & Foco Reforçado
    html.classList.toggle('a11y-reduzir-movimento', this.reduzirMovimento());

    // 4. Filtro de Daltonismo
    html.classList.remove('a11y-protanopia', 'a11y-deuteranopia', 'a11y-tritanopia');
    if (this.filtroDaltonismo() !== 'nenhum') {
      html.classList.add(`a11y-${this.filtroDaltonismo()}`);
    }
  }

  private carregarPreferencias(): void {
    try {
      const salvo = localStorage.getItem('a11y_prefs');
      if (!salvo) return;
      const dados = JSON.parse(salvo);
      if (dados.escalaFonte) this.escalaFonte.set(dados.escalaFonte);
      if (typeof dados.altoContraste === 'boolean') this.altoContraste.set(dados.altoContraste);
      if (dados.filtroDaltonismo) this.filtroDaltonismo.set(dados.filtroDaltonismo);
      if (typeof dados.reduzirMovimento === 'boolean') this.reduzirMovimento.set(dados.reduzirMovimento);
    } catch {
      // Ignora erro de leitura
    }
  }

  private salvarPreferencias(): void {
    try {
      localStorage.setItem(
        'a11y_prefs',
        JSON.stringify({
          escalaFonte: this.escalaFonte(),
          altoContraste: this.altoContraste(),
          filtroDaltonismo: this.filtroDaltonismo(),
          reduzirMovimento: this.reduzirMovimento()
        })
      );
    } catch {
      // Ignora erro de escrita
    }
  }

  // Injeta matrizes de cores científicas para compensação/adaptação de daltonismo
  private injetarFiltrosSvgDaltonismo(): void {
    if (document.getElementById('svg-filtros-daltonismo')) return;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.id = 'svg-filtros-daltonismo';
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.style.width = '0';
    svg.style.height = '0';
    svg.style.pointerEvents = 'none';

    svg.innerHTML = `
      <defs>
        <filter id="filtro-protanopia">
          <feColorMatrix type="matrix" values="0.567, 0.433, 0, 0, 0  0.558, 0.442, 0, 0, 0  0, 0.242, 0.758, 0, 0  0, 0, 0, 1, 0"/>
        </filter>
        <filter id="filtro-deuteranopia">
          <feColorMatrix type="matrix" values="0.625, 0.375, 0, 0, 0  0.7, 0.3, 0, 0, 0  0, 0.3, 0.7, 0, 0  0, 0, 0, 1, 0"/>
        </filter>
        <filter id="filtro-tritanopia">
          <feColorMatrix type="matrix" values="0.95, 0.05, 0, 0, 0  0, 0.433, 0.567, 0, 0  0, 0.475, 0.525, 0, 0  0, 0, 0, 1, 0"/>
        </filter>
      </defs>
    `;

    document.body.appendChild(svg);
  }
}