# CipherStack

A modern web application built with TanStack Start, React, TypeScript, and Supabase for dependency management and security scanning.

## Tech Stack

- **Framework**: [TanStack Start](https://tanstack.com/start) (React-based full-stack framework)
- **Frontend**: React 19 with TypeScript
- **Styling**: Tailwind CSS 4
- **UI Components**: Radix UI primitives
- **Backend**: Supabase (PostgreSQL database + Auth)
- **Build Tool**: Vite 8
- **Package Manager**: Bun (can also use npm/yarn)

## Prerequisites

Before running this project, ensure you have the following installed:

- **Node.js**: v18.0.0 or higher
- **Bun**: v1.0.0 or higher (recommended) OR npm/yarn

## Environment Setup

1. Clone the repository:
```bash
git clone <repository-url>
cd CipherStack
```

2. Create a `.env` file in the root directory with your Supabase credentials:
```env
SUPABASE_PROJECT_ID="your-project-id"
SUPABASE_PUBLISHABLE_KEY="your-publishable-key"
SUPABASE_URL="your-supabase-url"
VITE_SUPABASE_PROJECT_ID="your-project-id"
VITE_SUPABASE_PUBLISHABLE_KEY="your-publishable-key"
VITE_SUPABASE_URL="your-supabase-url"
```

## Installation

Install dependencies using Bun (recommended):
```bash
bun install
```

Or using npm:
```bash
npm install
```

Or using yarn:
```bash
yarn install
```

## Running the Project

### Development Mode

Start the development server with hot-reload:
```bash
bun run dev
```

Or with npm:
```bash
npm run dev
```

The application will be available at `http://localhost:3000` (or the port specified by Vite).

### Production Build

Build the application for production:
```bash
bun run build
```

Or with npm:
```bash
npm run build
```

### Preview Production Build

Preview the production build locally:
```bash
bun run preview
```

Or with npm:
```bash
npm run preview
```

## Available Scripts

- `bun run dev` - Start development server
- `bun run build` - Build for production
- `bun run build:dev` - Build in development mode
- `bun run preview` - Preview production build
- `bun run lint` - Run ESLint
- `bun run format` - Format code with Prettier

## Project Structure

```
CipherStack/
├── src/
│   ├── components/        # React components
│   │   └── ui/           # Reusable UI components (Radix UI)
│   ├── hooks/            # Custom React hooks
│   ├── integrations/     # Third-party integrations (Supabase)
│   ├── lib/              # Utility functions and helpers
│   ├── routes/           # TanStack Router routes
│   │   └── api/         # API routes
│   ├── router.tsx        # Router configuration
│   ├── server.ts         # Server entry point
│   └── styles.css        # Global styles
├── supabase/             # Supabase configuration and migrations
├── public/               # Static assets
├── .env                  # Environment variables
├── package.json          # Dependencies and scripts
├── tsconfig.json         # TypeScript configuration
└── vite.config.ts        # Vite configuration
```

## Features

- 🔐 Authentication with Supabase
- 📊 Dashboard for project management
- 🔍 Dependency scanning and security analysis
- 📅 Scan scheduling
- 📈 Upgrade planning
- 🎨 Modern UI with Tailwind CSS and Radix UI
- 🚀 Server-side rendering with TanStack Start
- 📱 Responsive design

## Database Setup

The project uses Supabase for the database. Migrations are located in the `supabase/migrations/` directory.

To apply migrations:
1. Install Supabase CLI
2. Link your project: `supabase link --project-ref your-project-id`
3. Apply migrations: `supabase db push`

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m 'Add some feature'`
4. Push to the branch: `git push origin feature/your-feature`
5. Open a pull request

## License

This project is private and proprietary.

## Support

For issues and questions, please open an issue in the repository.