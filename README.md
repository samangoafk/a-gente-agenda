# 🏫 Sistema de Agendamento de Salas e Laboratórios

Sistema web full-stack desenvolvido com **Angular** e **NestJS** para gestão, consulta de disponibilidade, agendamento em tempo real de salas de aula e laboratórios acadêmicos, e envio de notificações por e-mail via **Brevo**.

---

## 🚀 Funcionalidades

- **Autenticação e Controle de Acesso (`/login`)**:
  - Autenticação de usuários centralizada via padrão *Facade* (`auth.facades.ts`).
  - Proteção de rotas por nível de permissão utilizando *Guards* (`auth.guard.ts` e `coordenador.guard.ts`).
  - Modal de informações do perfil do usuário (`pop-up-perfil`).

- **Dashboard de Salas (`/salas`)**:
  - Relógio digital em tempo real integrado ao cabeçalho.
  - Filtro rápido por status (*Todas* / *Disponíveis*).
  - Calendário customizado no tema do sistema (`#00a884`) com bloqueio automático de datas passadas e fins de semana.
  - Seletor de data dinâmico integrado ao fluxo de reservas.

- **Fluxo de Agendamento (`/agendamentos/:id`)**:
  - Recebe o ID do ambiente e a data selecionada via parâmetros de URL (`queryParams`).
  - Sincronização automática da data nos formatos extenso (cabeçalho) e curto (painel lateral de resumo).
  - Seleção de matéria ministrada e visualização de slots de horários (*Livre* / *Ocupado* com nome do professor e disciplina).
  - Modal de pré-reserva e confirmação (`pop-up-reserva-sala`) com atualização visual imediata.

- **Meus Agendamentos (`/meus-agendamentos`)**:
  - Listagem e acompanhamento das reservas vinculadas ao usuário autenticado.

- **Painel do Coordenador (`/coordenador`)**:
  - Área administrativa restrita ao perfil de coordenador para gerenciamento geral de salas e reservas.

- **Notificações por E-mail (Backend + Brevo)**:
  - API REST em NestJS (`POST /email`) integrada à plataforma **Brevo** para disparo de e-mails transacionais de confirmação de agendamento.

---

## 🛠️ Tecnologias Utilizadas

- **Frontend**:
  - [Angular](https://angular.dev/) (Standalone Components & SSR)
  - TypeScript
  - CSS3 (CSS Variables, Flexbox, CSS Grid)
  - Angular Router (`ActivatedRoute`, `Router`, Functional Guards)
- **Backend**:
  - [Node.js](https://nodejs.org/) & [NestJS](https://nestjs.com/)
  - TypeScript
  - [Brevo](https://www.brevo.com/) (Serviço de envio de e-mails transacionais)
  - [Vitest](https://vitest.dev/) (Testes unitários e E2E) & Oxlint

---

## 📁 Estrutura do Projeto

```text
a-gente-agenda-main/
├── backend/                          # API REST em NestJS
│   ├── src/
│   │   ├── email/
│   │   │   ├── email.controller.ts   # Endpoints de disparo de e-mail
│   │   │   ├── email.module.ts       # Módulo de e-mail
│   │   │   └── email.service.ts      # Integração com a API da Brevo
│   │   ├── app.controller.ts
│   │   ├── app.module.ts
│   │   ├── app.service.ts
│   │   └── main.ts                   # Ponto de entrada do servidor NestJS
│   ├── test/                         # Testes E2E
│   └── package.json
│
├── frontend/                         # Aplicação Web em Angular
│   ├── src/
│   │   └── app/
│   │       ├── core/
│   │       │   ├── facades/
│   │       │   │   └── auth.facades.ts       # Camada Facade de autenticação
│   │       │   ├── guards/
│   │       │   │   ├── auth.guard.ts         # Proteção de rotas autenticadas
│   │       │   │   └── coordenador.guard.ts  # Proteção de rota do coordenador
│   │       │   └── services/
│   │       │       ├── auth.services.ts      # Serviço de autenticação e sessão
│   │       │       └── salas.services.ts     # Serviço de salas e agendamentos
│   │       ├── features/
│   │       │   ├── agendamentos/             # Tela de horários e reserva da sala
│   │       │   ├── coordenador/              # Painel administrativo do coordenador
│   │       │   ├── login/                    # Tela de login
│   │       │   ├── meus-agendamentos/        # Histórico/reservas do usuário
│   │       │   └── salas/                    # Dashboard de salas e calendário
│   │       ├── models/
│   │       │   ├── agendamento.model.ts      # Tipagem de agendamentos e horários
│   │       │   └── usuarios.model.ts         # Tipagem de usuários e perfis
│   │       ├── shared/
│   │       │   └── components/
│   │       │       ├── card-status-sala/     # Card individual de status da sala
│   │       │       ├── header/               # Cabeçalho global com relógio
│   │       │       ├── pop-up-perfil/        # Modal de perfil do usuário
│   │       │       └── pop-up-reserva-sala/  # Modal de confirmação de reserva
│   │       ├── app.routes.ts                 # Mapeamento das rotas da aplicação
│   │       └── app.ts                        # Componente raiz
│   └── package.json
│
├── package.json
└── README.md
```

---

## ⚙️ Como Rodar o Projeto Localmente

### Pré-requisitos

- **Node.js**: v18.x ou superior
- **npm**: v9.x ou superior
- **Angular CLI**: v17.x ou superior
- Conta na **Brevo** com uma **API Key** ativa para envio de e-mails

### 1. Clonar o repositório

```bash
git clone https://github.com/seu-usuario/a-gente-agenda.git
cd a-gente-agenda-main
```

### 2. Configurar e iniciar o Backend (NestJS + Brevo)

Acesse a pasta `backend` e instale as dependências:

```bash
cd backend
npm install
```

Crie um arquivo `.env` na raiz da pasta `backend/` com as credenciais da Brevo (ajuste os nomes das variáveis conforme configurado no seu `email.service.ts`):

```env
BREVO_API_KEY=sua_chave_api_brevo_aqui
BREVO_SENDER_EMAIL=seu-email-remetente@dominio.com
BREVO_SENDER_NAME=A Gente Agenda
PORT=3000
```

Inicie o servidor backend em modo de desenvolvimento:

```bash
npm run start:dev
```

> A API estará disponível em `http://localhost:3000/` (ou na porta configurada no seu `main.ts`).

### 3. Configurar e iniciar o Frontend (Angular)

Em um novo terminal, acesse a pasta `frontend` e instale as dependências:

```bash
cd frontend
npm install
```

Inicie a aplicação Angular:

```bash
npm run start
```

Abra o navegador e acesse **`http://localhost:4200/`** para visualizar a aplicação.