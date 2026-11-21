#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

let hasError = false;

function scanDir(dir, filter = () => true) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(scanDir(fullPath, filter));
    } else if (entry.isFile() && filter(fullPath)) {
      files.push(fullPath);
    }
  }
  return files;
}

// 1. Isolamento do Motor Matemático: src/engine/
const engineDir = path.resolve('src/engine');
if (fs.existsSync(engineDir)) {
  const engineFiles = scanDir(engineDir, (f) => f.endsWith('.ts') || f.endsWith('.js'));
  const forbiddenPatterns = [
    /from\s+['"]react['"]/,
    /from\s+['"]next(\/.*)?['"]/,
    /from\s+['"]lucide-react['"]/,
    /from\s+['"]@\/components(\/.*)?['"]/,
  ];

  for (const file of engineFiles) {
    const content = fs.readFileSync(file, 'utf-8');
    for (const pattern of forbiddenPatterns) {
      if (pattern.test(content)) {
        console.error(
          `\x1b[31m[ARCH-VIOLATION]\x1b[0m ${file}: src/engine/ deve ser 100% puro e livre de dependências de UI (detectado import proibido: ${pattern}). Mova a lógica de apresentação para src/components/.`
        );
        hasError = true;
      }
    }
  }
}

// 2. Conformidade com shadcn/ui: src/components/ (exceto ui/) e src/app/
const uiDirs = [path.resolve('src/components'), path.resolve('src/app')];
const forbiddenTags = [
  { tag: '<button', name: 'button', shadcn: '@/components/ui/button' },
  { tag: '<input', name: 'input', shadcn: '@/components/ui/input' },
  { tag: '<select', name: 'select', shadcn: '@/components/ui/select' },
  { tag: '<table', name: 'table', shadcn: '@/components/ui/table' },
];

for (const dir of uiDirs) {
  if (!fs.existsSync(dir)) continue;
  const files = scanDir(dir, (f) => (f.endsWith('.tsx') || f.endsWith('.jsx')) && !f.includes('/components/ui/'));
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf-8');
    for (const { tag, name, shadcn } of forbiddenTags) {
      // Procura por tag HTML nativa minúscula (<button, <input, <select, <table), permitindo componentes PascalCase do shadcn/ui (<Button, <Input, <Select, <Table)
      const regex = new RegExp(`${tag}(\\s|>|/)`);
      if (regex.test(content)) {
        console.error(
          `\x1b[31m[UI-VIOLATION]\x1b[0m ${file}: Detectado uso de tag HTML nativa '${name}'. Use componentes oficiais instalados via MCP shadcn (${shadcn}) em vez de tags HTML nativas.`
        );
        hasError = true;
      }
    }
  }
}

// 3. Integridade do feature_list.json
const featureListPath = path.resolve('feature_list.json');
if (fs.existsSync(featureListPath)) {
  try {
    const data = JSON.parse(fs.readFileSync(featureListPath, 'utf-8'));
    if (!Array.isArray(data)) {
      console.error('\x1b[31m[FEATURE-VIOLATION]\x1b[0m feature_list.json deve ser um array JSON de features.');
      hasError = true;
    } else {
      for (const item of data) {
        if (!item.id || !item.title || !Array.isArray(item.acceptance_criteria) || typeof item.passes !== 'boolean') {
          console.error(`\x1b[31m[FEATURE-VIOLATION]\x1b[0m Formato inválido na feature ${item.id || 'desconhecida'}.`);
          hasError = true;
        }
      }
    }
  } catch (err) {
    console.error('\x1b[31m[FEATURE-VIOLATION]\x1b[0m Erro ao parsear feature_list.json:', err.message);
    hasError = true;
  }
}

if (hasError) {
  process.exit(1);
} else {
  console.log('\x1b[32m✔ [ARCH-CHECK]\x1b[0m Todas as fronteiras de arquitetura e conformidade com shadcn/ui respeitadas.');
  process.exit(0);
}
