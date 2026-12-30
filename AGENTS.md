# HRIS-Linaheim

React + Vite + Tailwind CSS v4 Human Resource Information System.

## Development Server

```bash
npm run dev
```

## Project Structure

- `src/main.tsx` - React entrypoint; imports `src/index.css` and mounts `src/App.tsx`
- `src/App.tsx` - Primary application router and shell
- `src/index.css` - Global CSS entrypoint and Tailwind CSS v4 theme tokens
- `src/types/hris.ts` - Shared TypeScript types
- `src/data/demoData.ts` - Demonstration HRIS data, schemas, and helpers
- `src/components/` - Reusable UI, layout, table, form, and calendar components
- `src/pages/` - Page components (`DashboardPage`, `EmployeeDetailPage`, `ReportsPage`, `SettingsPage`, `LoginPage`)
- `index.html` - Vite HTML shell
- `package.json` - Project dependencies and scripts
- `vite.config.ts` - Vite configuration with React, Tailwind CSS v4, and `@` alias for `src`
