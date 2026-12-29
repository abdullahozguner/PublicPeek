import type { Project } from './imports'

// A fictional web app. Simulated GitHub membership is fixed fixture data.
export const fixture: [string, string | number[], boolean][] = [
  [
    'public/icon.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">\n  <circle cx="16" cy="16" r="10" fill="#6266ff"/>\n</svg>\n',
    true,
  ],
  ['public/texture.bin', [0, 255, 80, 86, 0, 120, 32, 75], true],
  [
    'src/App.tsx',
    "import { formatTime } from './utils'\nimport './styles.css'\n\nexport default function App() {\n  const now = new Date()\n  return (\n    <main>\n      <h1>Orbit</h1>\n      <p>Local time: {formatTime(now)}</p>\n    </main>\n  )\n}\n",
    true,
  ],
  [
    'src/main.tsx',
    "import { createRoot } from 'react-dom/client'\nimport App from './App'\n\ncreateRoot(document.getElementById('root')!).render(<App />)\n",
    true,
  ],
  [
    'src/styles.css',
    'body {\n  font-family: system-ui, sans-serif;\n  background: #fafafa;\n  color: #121524;\n  margin: 0;\n}\n\nmain { max-width: 40rem; margin: 10vh auto; }\n',
    true,
  ],
  [
    'src/utils.ts',
    "export const formatTime = (date: Date) =>\n  date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })\n",
    true,
  ],
  [
    '.env.local',
    '# Fictional local settings\nORBIT_API_KEY=example_placeholder_value\nORBIT_MODE=development\n',
    false,
  ],
  ['.gitignore', 'node_modules/\n.env.local\ndist/\n', true],
  [
    'index.html',
    '<!doctype html>\n<title>Orbit</title>\n<div id="root"></div>\n<script type="module" src="./src/main.tsx"></script>\n',
    true,
  ],
  [
    'notes.md',
    '# Release notes\nDraft builds live in /Users/aria/Projects/orbit-web.\nContact aria@example.invalid before publishing.\n',
    true,
  ],
  [
    'package.json',
    '{\n  "name": "orbit-web",\n  "version": "1.0.0",\n  "private": true,\n  "type": "module",\n  "scripts": { "dev": "vite" }\n}\n',
    true,
  ],
  [
    'README.md',
    '# Orbit\n\nA minimal time display for the browser.\n\n## Development\n\nInstall the dependencies and run the local preview.\n',
    true,
  ],
  [
    'tsconfig.json',
    '{\n  "compilerOptions": {\n    "strict": true,\n    "jsx": "react-jsx",\n    "target": "ES2022"\n  }\n}\n',
    true,
  ],
]
export function sample(): Project {
  return {
    name: 'orbit-web',
    flat: false,
    sample: true,
    files: fixture.map(([path, content, simulated]) => ({
      path,
      simulated,
      file: new File(
        [typeof content === 'string' ? content : new Uint8Array(content)],
        path.split('/').at(-1)!,
      ),
    })),
  }
}
